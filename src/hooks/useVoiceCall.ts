import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { getAuthenticatedHeaders } from '../lib/authHeaders';
import {
  playCallConnectedTone,
  playCallEndedTone,
  showPushNotification,
  startRingbackToneLoop,
  startRingtoneLoop,
} from '../lib/notifications';
import {
  createProcessedVideoStream,
  DEFAULT_VIDEO_EFFECTS,
  type ProcessedVideoController,
  type VideoEffectsOptions,
} from '../lib/videoEffects';
import type { CallMode, ChatRoom, VoiceCallSession } from '../types/chat';

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun3.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

let cachedRtcConfig: { uid: string; iceServers: RTCIceServer[]; turnConfigured: boolean } | null = null;

export function resetRtcConfigCache(): void {
  cachedRtcConfig = null;
}

async function fetchRtcConfiguration(uid: string): Promise<{
  iceServers: RTCIceServer[];
  turnConfigured: boolean;
}> {
  if (!uid) {
    cachedRtcConfig = null;
    return { iceServers: DEFAULT_ICE_SERVERS, turnConfigured: false };
  }
  if (cachedRtcConfig && cachedRtcConfig.uid === uid) {
    return {
      iceServers: cachedRtcConfig.iceServers,
      turnConfigured: cachedRtcConfig.turnConfigured,
    };
  }
  try {
    const headers = await getAuthenticatedHeaders();
    const res = await fetch('/api/rtc-config', { headers });
    if (res.ok) {
      const data = (await res.json()) as {
        iceServers?: RTCIceServer[];
        turnConfigured?: boolean;
      };
      if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
        cachedRtcConfig = {
          uid,
          iceServers: data.iceServers,
          turnConfigured: Boolean(data.turnConfigured),
        };
        return {
          iceServers: cachedRtcConfig.iceServers,
          turnConfigured: cachedRtcConfig.turnConfigured,
        };
      }
    }
  } catch {
    // Fall back to default STUN servers cleanly
  }
  return { iceServers: DEFAULT_ICE_SERVERS, turnConfigured: false };
}

export interface AudioProcessingPrefs {
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
}

export type SignalQualityLevel = 'excellent' | 'good' | 'fair' | 'poor';

export interface PeerMediaState {
  isMuted: boolean;
  isVideoEnabled: boolean;
  isOnHold: boolean;
  isScreenSharing: boolean;
}

export interface CallAudioDeviceOption {
  deviceId: string;
  label: string;
}

export interface CallQualityStats {
  rttMs: number | null;
  packetLossPct: number | null;
  jitterMs: number | null;
  resolution: string | null;
  bitrateKbps?: number | null;
  fps?: number | null;
  signalQuality: SignalQualityLevel;
  isHd: boolean;
  connectionState: string;
  turnConfigured?: boolean;
  reconnecting?: boolean;
  transportPath?: 'direct' | 'relay' | 'unknown';
}

export function classifyCallSignalQuality(input: {
  connectionState: string;
  rttMs: number | null;
  packetLossPct: number | null;
}): SignalQualityLevel {
  const { connectionState, rttMs, packetLossPct } = input;
  if (
    connectionState === 'disconnected' ||
    connectionState === 'failed' ||
    (rttMs !== null && rttMs > 380) ||
    (packetLossPct !== null && packetLossPct > 8)
  ) {
    return 'poor';
  }
  if (
    connectionState === 'checking' ||
    connectionState === 'reconnecting' ||
    (rttMs !== null && rttMs > 180) ||
    (packetLossPct !== null && packetLossPct > 3)
  ) {
    return 'fair';
  }
  if ((rttMs !== null && rttMs > 90) || (packetLossPct !== null && packetLossPct > 1)) {
    return 'good';
  }
  return 'excellent';
}

export function calculateAdaptiveVideoBitrate(
  saver: boolean,
  isScreenSharing: boolean
): { maxBitrate: number; maxFramerate: number } {
  if (isScreenSharing) {
    return { maxBitrate: 2_200_000, maxFramerate: 15 };
  }
  if (saver) {
    return { maxBitrate: 420_000, maxFramerate: 24 };
  }
  return { maxBitrate: 1_800_000, maxFramerate: 30 };
}

export interface UseVoiceCallOptions {
  resolveChatTitle?: (chat: ChatRoom) => string;
  onMissedCall?: (info: {
    callId: string;
    chatId: string;
    chatTitle: string;
    callerName: string;
    callMode: CallMode;
  }) => void;
  onCallLogged?: (info: {
    callId: string;
    chatId: string;
    chatTitle: string;
    peerUid?: string;
    peerName: string;
    direction: 'incoming' | 'outgoing' | 'missed';
    callMode: CallMode;
    startedAtMs: number;
  }) => void;
}

/**
 * Tunes WebRTC SDP for resilient clear voice (Opus in-band FEC, DTX, optimal bitrate)
 * and adaptive video bitrates so calls stay crisp under mobile packet loss.
 */
export function tuneOpusAndVideoSdp(sdp: string, saver = false): string {
  if (!sdp || typeof sdp !== 'string') return sdp;
  const lineBreak = sdp.includes('\r\n') ? '\r\n' : '\n';
  const lines = sdp.split(lineBreak);
  const opusPtMatch = lines.find((l) => /^a=rtpmap:(\d+)\s+opus\/48000/i.test(l));
  const opusPt = opusPtMatch ? /^a=rtpmap:(\d+)/.exec(opusPtMatch)?.[1] : null;
  const targetAudioBitrate = saver ? 28000 : 64000;

  let patchedFmtp = false;
  const updated = lines.map((line) => {
    if (opusPt && line.startsWith(`a=fmtp:${opusPt} `)) {
      patchedFmtp = true;
      let next = line;
      if (/useinbandfec=\d+/.test(next)) {
        next = next.replace(/useinbandfec=\d+/, 'useinbandfec=1');
      } else {
        next += ';useinbandfec=1';
      }
      if (/usedtx=\d+/.test(next)) {
        next = next.replace(/usedtx=\d+/, 'usedtx=1');
      } else {
        next += ';usedtx=1';
      }
      if (/maxaveragebitrate=\d+/.test(next)) {
        next = next.replace(/maxaveragebitrate=\d+/, `maxaveragebitrate=${targetAudioBitrate}`);
      } else {
        next += `;maxaveragebitrate=${targetAudioBitrate}`;
      }
      return next;
    }
    return line;
  });

  if (opusPt && !patchedFmtp) {
    const rtpmapIdx = updated.findIndex((l) => l.startsWith(`a=rtpmap:${opusPt} `));
    if (rtpmapIdx >= 0) {
      updated.splice(
        rtpmapIdx + 1,
        0,
        `a=fmtp:${opusPt} minptime=10;useinbandfec=1;usedtx=1;maxaveragebitrate=${targetAudioBitrate}`
      );
    }
  }
  return updated.join(lineBreak);
}

async function setLocalDescriptionSafe(
  pc: RTCPeerConnection,
  desc: RTCSessionDescriptionInit,
  saver: boolean
): Promise<string> {
  const originalSdp = desc.sdp || '';
  const tunedSdp = tuneOpusAndVideoSdp(originalSdp, saver);
  try {
    await pc.setLocalDescription({ type: desc.type, sdp: tunedSdp });
    return pc.localDescription?.sdp || tunedSdp;
  } catch {
    await pc.setLocalDescription(desc);
    return pc.localDescription?.sdp || originalSdp;
  }
}

function preferCallCodecs(pc: RTCPeerConnection): void {
  try {
    const transceivers = pc.getTransceivers?.() || [];
    const videoCaps =
      typeof RTCRtpSender !== 'undefined' && typeof RTCRtpSender.getCapabilities === 'function'
        ? RTCRtpSender.getCapabilities('video')
        : null;
    const audioCaps =
      typeof RTCRtpSender !== 'undefined' && typeof RTCRtpSender.getCapabilities === 'function'
        ? RTCRtpSender.getCapabilities('audio')
        : null;

    for (const t of transceivers) {
      if (typeof t.setCodecPreferences !== 'function') continue;
      const kind = t.sender?.track?.kind || t.receiver?.track?.kind;
      if (kind === 'video' && videoCaps?.codecs?.length) {
        const preferredOrder = ['video/VP9', 'video/H264', 'video/VP8'];
        const sorted = [...videoCaps.codecs].sort((a, b) => {
          const ia = preferredOrder.indexOf(a.mimeType);
          const ib = preferredOrder.indexOf(b.mimeType);
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        });
        t.setCodecPreferences(sorted);
      } else if (kind === 'audio' && audioCaps?.codecs?.length) {
        const sorted = [...audioCaps.codecs].sort((a, b) => {
          const aOpus = a.mimeType.toLowerCase() === 'audio/opus' ? 0 : 1;
          const bOpus = b.mimeType.toLowerCase() === 'audio/opus' ? 0 : 1;
          return aOpus - bOpus;
        });
        t.setCodecPreferences(sorted);
      }
    }
  } catch {
    // Codec preference selection is optional per browser engine
  }
}

async function applySenderQualityParameters(
  pc: RTCPeerConnection | null,
  saver: boolean,
  isScreenSharing = false
): Promise<void> {
  if (!pc) return;
  for (const sender of pc.getSenders()) {
    if (!sender.track) continue;
    try {
      if (sender.track.kind === 'audio') {
        sender.track.contentHint = 'speech';
      } else if (sender.track.kind === 'video') {
        sender.track.contentHint = isScreenSharing ? 'detail' : 'motion';
      }
    } catch {
      // Ignore readonly contentHint on some browsers
    }
    if (
      typeof sender.getParameters !== 'function' ||
      typeof sender.setParameters !== 'function'
    ) {
      continue;
    }
    try {
      const params = sender.getParameters();
      if (!params.encodings || params.encodings.length === 0) {
        params.encodings = [{}];
      }
      if (sender.track.kind === 'audio') {
        params.encodings[0].maxBitrate = saver ? 28_000 : 64_000;
      } else if (sender.track.kind === 'video') {
        const videoProfile = calculateAdaptiveVideoBitrate(saver, isScreenSharing);
        params.encodings[0].maxBitrate = videoProfile.maxBitrate;
        params.encodings[0].maxFramerate = videoProfile.maxFramerate;
        (params as RTCRtpSendParameters & { degradationPreference?: string }).degradationPreference =
          isScreenSharing ? 'maintain-resolution' : 'maintain-framerate';
      }
      await sender.setParameters(params);
    } catch {
      // Some browsers restrict setParameters updates on certain tracks
    }
  }
}

const CALL_VIDEO_EFFECTS_STORAGE_KEY = 'clearline_call_video_effects_v1';

export interface FloatingCallReaction {
  id: string;
  emoji: string;
  senderName: string;
  fromSelf: boolean;
  createdAtMs: number;
}

export interface ActiveCallState {
  callId: string;
  chatId: string;
  chatTitle: string;
  callerId: string;
  callerName: string;
  direction: 'outgoing' | 'incoming' | 'loopback';
  callMode: CallMode;
  status: 'ringing' | 'active' | 'ended';
  isMuted: boolean;
  isSpeakerMuted: boolean;
  isOnHold: boolean;
  isVideoEnabled: boolean;
  isScreenSharing: boolean;
  facingMode: 'user' | 'environment';
  startedAtMs: number;
}

export function useVoiceCall(
  currentUserId: string | null,
  currentUserName: string,
  chats: ChatRoom[],
  pushEnabled: boolean,
  options?: UseVoiceCallOptions
) {
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [incomingCall, setIncomingCall] = useState<
    (VoiceCallSession & { chatTitle: string }) | null
  >(null);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [remoteAudioLevel, setRemoteAudioLevel] = useState<number>(0);
  const [peerMediaState, setPeerMediaState] = useState<PeerMediaState | null>(null);
  const [audioInputDevices, setAudioInputDevices] = useState<CallAudioDeviceOption[]>([]);
  const [audioOutputDevices, setAudioOutputDevices] = useState<CallAudioDeviceOption[]>([]);
  const [selectedAudioInputId, setSelectedAudioInputId] = useState<string>('');
  const [selectedAudioOutputId, setSelectedAudioOutputId] = useState<string>('');
  const [callError, setCallError] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [videoEffects, setVideoEffects] = useState<VideoEffectsOptions>(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(CALL_VIDEO_EFFECTS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<VideoEffectsOptions>;
          return { ...DEFAULT_VIDEO_EFFECTS, ...parsed };
        }
      }
    } catch {
      // Ignore malformed stored preferences
    }
    return DEFAULT_VIDEO_EFFECTS;
  });
  const [floatingReactions, setFloatingReactions] = useState<FloatingCallReaction[]>([]);
  const [selfRaisedHand, setSelfRaisedHand] = useState<boolean>(false);
  const [peerRaisedHand, setPeerRaisedHand] = useState<boolean>(false);
  const [audioPrefs, setAudioPrefs] = useState<AudioProcessingPrefs>({
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  });
  const [dataSaverMode, setDataSaverMode] = useState<boolean>(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem('clearline_call_data_saver') === 'true';
    } catch {
      return false;
    }
  });
  const [callQualityStats, setCallQualityStats] = useState<CallQualityStats>({
    rttMs: null,
    packetLossPct: null,
    jitterMs: null,
    resolution: null,
    bitrateKbps: null,
    fps: null,
    signalQuality: 'good',
    isHd: false,
    connectionState: 'new',
    turnConfigured: false,
    reconnecting: false,
    transportPath: 'unknown',
  });
  const [remoteVolume, setRemoteVolume] = useState<number>(1);
  const remoteVolumeRef = useRef<number>(1);
  remoteVolumeRef.current = remoteVolume;
  const lastInboundBytesRef = useRef<{ bytes: number; ts: number } | null>(null);
  const adaptiveSaverActiveRef = useRef<boolean>(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const reactionTimeoutsRef = useRef<number[]>([]);
  const currentUserNameRef = useRef<string>(currentUserName);
  currentUserNameRef.current = currentUserName;
  const activeCallRef = useRef<ActiveCallState | null>(null);
  activeCallRef.current = activeCall;
  const selfRaisedHandRef = useRef<boolean>(false);
  selfRaisedHandRef.current = selfRaisedHand;
  const pushEnabledRef = useRef<boolean>(pushEnabled);
  pushEnabledRef.current = pushEnabled;
  const chatsMapRef = useRef<Map<string, ChatRoom>>(new Map());
  chatsMapRef.current = new Map(chats.map((c) => [c.id, c]));
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const stopScreenShareRef = useRef<() => Promise<void>>(async () => {});
  const processedVideoRef = useRef<ProcessedVideoController | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const stopRingtoneRef = useRef<(() => void) | null>(null);
  const callUnsubRef = useRef<(() => void) | null>(null);
  const candidatesUnsubRef = useRef<(() => void) | null>(null);
  const meterTimerRef = useRef<number | null>(null);
  const remoteMeterTimerRef = useRef<number | null>(null);
  const statsTimerRef = useRef<number | null>(null);
  const audioMeterCtxRef = useRef<AudioContext | null>(null);
  const remoteAudioMeterCtxRef = useRef<AudioContext | null>(null);
  const seenCallIdsRef = useRef<Set<string>>(new Set());
  const turnConfiguredRef = useRef<boolean>(false);
  const lastRemoteOfferSdpRef = useRef<string>('');
  const lastRemoteAnswerSdpRef = useRef<string>('');
  const lastLocalOfferSdpRef = useRef<string>('');
  const lastLocalAnswerSdpRef = useRef<string>('');
  const pendingRemoteCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const iceRestartCountRef = useRef<number>(0);
  const iceRestartInFlightRef = useRef<boolean>(false);
  const iceDisconnectTimerRef = useRef<number | null>(null);
  const ringTimeoutRef = useRef<number | null>(null);
  const stopRingbackRef = useRef<(() => void) | null>(null);
  const dataSaverModeRef = useRef<boolean>(dataSaverMode);
  dataSaverModeRef.current = dataSaverMode;
  const resolveChatTitleRef = useRef(options?.resolveChatTitle);
  resolveChatTitleRef.current = options?.resolveChatTitle;
  const onMissedCallRef = useRef(options?.onMissedCall);
  onMissedCallRef.current = options?.onMissedCall;
  const onCallLoggedRef = useRef(options?.onCallLogged);
  onCallLoggedRef.current = options?.onCallLogged;
  const manuallyDeclinedIdsRef = useRef<Set<string>>(new Set());
  const prevCallStatusRef = useRef<string | null>(null);
  const lastInboundPacketsRef = useRef<{ lost: number; received: number } | null>(null);

  const queueOrAddRemoteCandidate = useCallback(
    async (pc: RTCPeerConnection, candidateInit: RTCIceCandidateInit) => {
      if (pc.signalingState === 'closed') return;
      if (!pc.remoteDescription) {
        if (pendingRemoteCandidatesRef.current.length < 150) {
          pendingRemoteCandidatesRef.current.push(candidateInit);
        }
        return;
      }
      try {
        await pc.addIceCandidate(candidateInit);
      } catch {
        // Ignore stale or incompatible ICE candidate
      }
    },
    []
  );

  const flushPendingRemoteCandidates = useCallback(async (pc: RTCPeerConnection) => {
    if (pc.signalingState === 'closed' || !pc.remoteDescription) return;
    const queued = pendingRemoteCandidatesRef.current.splice(0);
    for (const candidateInit of queued) {
      try {
        await pc.addIceCandidate(candidateInit);
      } catch {
        // Ignore stale or incompatible queued candidate
      }
    }
  }, []);

  const stopProcessedVideo = useCallback(() => {
    if (processedVideoRef.current) {
      processedVideoRef.current.stop();
      processedVideoRef.current = null;
    }
  }, []);

  const cleanupMediaAndPeer = useCallback(() => {
    if (stopRingtoneRef.current) {
      stopRingtoneRef.current();
      stopRingtoneRef.current = null;
    }
    if (stopRingbackRef.current) {
      stopRingbackRef.current();
      stopRingbackRef.current = null;
    }
    if (callUnsubRef.current) {
      callUnsubRef.current();
      callUnsubRef.current = null;
    }
    if (candidatesUnsubRef.current) {
      candidatesUnsubRef.current();
      candidatesUnsubRef.current = null;
    }
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (remoteMeterTimerRef.current !== null) {
      window.clearInterval(remoteMeterTimerRef.current);
      remoteMeterTimerRef.current = null;
    }
    if (statsTimerRef.current !== null) {
      window.clearInterval(statsTimerRef.current);
      statsTimerRef.current = null;
    }
    if (iceDisconnectTimerRef.current !== null) {
      window.clearTimeout(iceDisconnectTimerRef.current);
      iceDisconnectTimerRef.current = null;
    }
    if (ringTimeoutRef.current !== null) {
      window.clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (audioMeterCtxRef.current) {
      void audioMeterCtxRef.current.close();
      audioMeterCtxRef.current = null;
    }
    if (remoteAudioMeterCtxRef.current) {
      void remoteAudioMeterCtxRef.current.close();
      remoteAudioMeterCtxRef.current = null;
    }
    reactionTimeoutsRef.current.forEach((tid) => window.clearTimeout(tid));
    reactionTimeoutsRef.current = [];
    if (dataChannelRef.current) {
      try {
        dataChannelRef.current.onopen = null;
        dataChannelRef.current.onmessage = null;
        dataChannelRef.current.onclose = null;
        dataChannelRef.current.close();
      } catch {
        // Ignore close error on ended DataChannel
      }
      dataChannelRef.current = null;
    }
    setFloatingReactions([]);
    setSelfRaisedHand(false);
    setPeerRaisedHand(false);
    setPeerMediaState(null);
    stopProcessedVideo();
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    lastRemoteOfferSdpRef.current = '';
    lastRemoteAnswerSdpRef.current = '';
    lastLocalOfferSdpRef.current = '';
    lastLocalAnswerSdpRef.current = '';
    pendingRemoteCandidatesRef.current = [];
    iceRestartCountRef.current = 0;
    iceRestartInFlightRef.current = false;
    lastInboundPacketsRef.current = null;
    lastInboundBytesRef.current = null;
    adaptiveSaverActiveRef.current = false;
    setLocalStream(null);
    setRemoteStream(null);
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    setAudioLevel(0);
    setRemoteAudioLevel(0);
    setCallQualityStats({
      rttMs: null,
      packetLossPct: null,
      jitterMs: null,
      resolution: null,
      bitrateKbps: null,
      fps: null,
      signalQuality: 'good',
      isHd: false,
      connectionState: 'new',
      turnConfigured: turnConfiguredRef.current,
      reconnecting: false,
      transportPath: 'unknown',
    });
  }, [stopProcessedVideo]);

  const sendMediaStateOverDataChannel = useCallback((override?: Partial<PeerMediaState>) => {
    const dc = dataChannelRef.current;
    const call = activeCallRef.current;
    if (!dc || dc.readyState !== 'open' || !call) return;
    try {
      dc.send(
        JSON.stringify({
          type: 'media-state',
          isMuted: override?.isMuted ?? call.isMuted,
          isVideoEnabled: override?.isVideoEnabled ?? call.isVideoEnabled,
          isOnHold: override?.isOnHold ?? call.isOnHold,
          isScreenSharing: override?.isScreenSharing ?? call.isScreenSharing,
        })
      );
    } catch {
      // Ignore transient DataChannel send errors
    }
  }, []);

  const pushFloatingReaction = useCallback(
    (emoji: string, fromSelf: boolean, senderName: string) => {
      const id = `rx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setFloatingReactions((prev) => [
        ...prev.slice(-9),
        { id, emoji, senderName, fromSelf, createdAtMs: Date.now() },
      ]);
      const tid = window.setTimeout(() => {
        setFloatingReactions((prev) => prev.filter((item) => item.id !== id));
      }, 2800);
      reactionTimeoutsRef.current.push(tid);
    },
    []
  );

  const attachCallDataChannel = useCallback(
    (dc: RTCDataChannel) => {
      dataChannelRef.current = dc;
      dc.onopen = () => {
        sendMediaStateOverDataChannel();
        if (selfRaisedHandRef.current) {
          try {
            dc.send(JSON.stringify({ type: 'hand', raised: true }));
          } catch {
            // Ignore transient DataChannel errors
          }
        }
      };
      dc.onmessage = (event) => {
        try {
          const payload = JSON.parse(String(event.data || '{}')) as {
            type?: string;
            emoji?: string;
            raised?: boolean;
            isMuted?: boolean;
            isVideoEnabled?: boolean;
            isOnHold?: boolean;
            isScreenSharing?: boolean;
          };
          if (payload.type === 'reaction' && typeof payload.emoji === 'string' && payload.emoji) {
            const peerLabel = activeCallRef.current?.chatTitle || activeCallRef.current?.callerName || 'Peer';
            pushFloatingReaction(payload.emoji, false, peerLabel);
          } else if (payload.type === 'hand') {
            setPeerRaisedHand(Boolean(payload.raised));
          } else if (payload.type === 'media-state') {
            setPeerMediaState({
              isMuted: Boolean(payload.isMuted),
              isVideoEnabled: payload.isVideoEnabled !== false,
              isOnHold: Boolean(payload.isOnHold),
              isScreenSharing: Boolean(payload.isScreenSharing),
            });
          }
        } catch {
          // Ignore malformed peer call event messages
        }
      };
      dc.onclose = () => {
        if (dataChannelRef.current === dc) {
          dataChannelRef.current = null;
        }
      };
    },
    [pushFloatingReaction, sendMediaStateOverDataChannel]
  );

  const sendCallReaction = useCallback(
    (emoji: string) => {
      if (!emoji) return;
      pushFloatingReaction(emoji, true, currentUserNameRef.current || 'You');
      const dc = dataChannelRef.current;
      if (dc && dc.readyState === 'open') {
        try {
          dc.send(JSON.stringify({ type: 'reaction', emoji }));
        } catch {
          // Ignore transient DataChannel send errors
        }
      }
    },
    [pushFloatingReaction]
  );

  const toggleRaiseHand = useCallback(() => {
    setSelfRaisedHand((prev) => {
      const next = !prev;
      const dc = dataChannelRef.current;
      if (dc && dc.readyState === 'open') {
        try {
          dc.send(JSON.stringify({ type: 'hand', raised: next }));
        } catch {
          // Ignore transient DataChannel send errors
        }
      }
      return next;
    });
  }, []);

  const startMicMeter = useCallback((stream: MediaStream) => {
    try {
      if (meterTimerRef.current !== null) {
        window.clearInterval(meterTimerRef.current);
        meterTimerRef.current = null;
      }
      if (audioMeterCtxRef.current) {
        void audioMeterCtxRef.current.close();
        audioMeterCtxRef.current = null;
      }
      if (stream.getAudioTracks().length === 0) return;
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      audioMeterCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      meterTimerRef.current = window.setInterval(() => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        setAudioLevel(Math.min(100, Math.round((sum / data.length / 128) * 100)));
      }, 90);
    } catch {
      // AudioContext meter is optional
    }
  }, []);

  const startRemoteMeter = useCallback((stream: MediaStream) => {
    try {
      if (remoteMeterTimerRef.current !== null) {
        window.clearInterval(remoteMeterTimerRef.current);
        remoteMeterTimerRef.current = null;
      }
      if (remoteAudioMeterCtxRef.current) {
        void remoteAudioMeterCtxRef.current.close();
        remoteAudioMeterCtxRef.current = null;
      }
      if (stream.getAudioTracks().length === 0) return;
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      remoteAudioMeterCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      remoteMeterTimerRef.current = window.setInterval(() => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        setRemoteAudioLevel(Math.min(100, Math.round((sum / data.length / 128) * 100)));
      }, 90);
    } catch {
      // Remote AudioContext meter is optional
    }
  }, []);

  const attachRemoteMedia = useCallback(
    (stream: MediaStream) => {
      remoteStreamRef.current = stream;
      setRemoteStream(stream);
      if (!remoteAudioRef.current) {
        const audio = new Audio();
        audio.autoplay = true;
        remoteAudioRef.current = audio;
      }
      remoteAudioRef.current.volume = Math.max(0, Math.min(1, remoteVolumeRef.current));
      remoteAudioRef.current.srcObject = stream;
      void remoteAudioRef.current.play().catch(() => {});
      startRemoteMeter(stream);
    },
    [startRemoteMeter]
  );

  const setRemoteAudioVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(vol) ? vol : 1));
    remoteVolumeRef.current = clamped;
    setRemoteVolume(clamped);
    if (remoteAudioRef.current) {
      remoteAudioRef.current.volume = clamped;
    }
  }, []);

  const refreshAudioDevices = useCallback(async () => {
    try {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.enumerateDevices !== 'function'
      ) {
        return;
      }
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs: CallAudioDeviceOption[] = [];
      const outputs: CallAudioDeviceOption[] = [];
      let micIdx = 1;
      let spkIdx = 1;
      devices.forEach((d) => {
        if (d.kind === 'audioinput') {
          inputs.push({
            deviceId: d.deviceId,
            label: d.label || `Microphone ${micIdx++}`,
          });
        } else if (d.kind === 'audiooutput') {
          outputs.push({
            deviceId: d.deviceId,
            label: d.label || `Speaker ${spkIdx++}`,
          });
        }
      });
      setAudioInputDevices(inputs);
      setAudioOutputDevices(outputs);
    } catch {
      // Ignore device enumeration restrictions
    }
  }, []);

  useEffect(() => {
    if (!activeCall) return;
    void refreshAudioDevices();
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (md && typeof md.addEventListener === 'function') {
      const onDeviceChange = () => void refreshAudioDevices();
      md.addEventListener('devicechange', onDeviceChange);
      return () => md.removeEventListener('devicechange', onDeviceChange);
    }
  }, [activeCall?.callId, refreshAudioDevices]);

  const switchAudioInputDevice = useCallback(
    async (deviceId: string) => {
      const current = activeCallRef.current;
      if (!current) return;
      try {
        const audioConstraint: MediaTrackConstraints = {
          ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
          echoCancellation: audioPrefs.echoCancellation,
          noiseSuppression: audioPrefs.noiseSuppression,
          autoGainControl: audioPrefs.autoGainControl,
          sampleRate: { ideal: 48000 },
          channelCount: { ideal: 1 },
        };
        const newMicStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
        const newAudioTrack = newMicStream.getAudioTracks()[0];
        if (!newAudioTrack) return;

        newAudioTrack.enabled = !current.isMuted && !current.isOnHold;
        const oldAudioTracks = localStreamRef.current?.getAudioTracks() || [];
        oldAudioTracks.forEach((t) => {
          t.stop();
          localStreamRef.current?.removeTrack(t);
        });
        if (!localStreamRef.current) {
          localStreamRef.current = new MediaStream([newAudioTrack]);
        } else {
          localStreamRef.current.addTrack(newAudioTrack);
        }

        if (pcRef.current) {
          const audioSender =
            pcRef.current.getSenders().find((s) => s.track?.kind === 'audio') ||
            pcRef.current.getTransceivers().find((t) => t.receiver.track.kind === 'audio')?.sender;
          if (audioSender) {
            await audioSender.replaceTrack(newAudioTrack);
            void applySenderQualityParameters(
              pcRef.current,
              dataSaverModeRef.current,
              current.isScreenSharing
            );
          }
        }
        setSelectedAudioInputId(deviceId);
        startMicMeter(localStreamRef.current);
        if (!processedVideoRef.current) {
          setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
        }
      } catch {
        setCallError('Unable to switch microphone on this device.');
      }
    },
    [audioPrefs, startMicMeter]
  );

  const switchAudioOutputDevice = useCallback(async (deviceId: string) => {
    const audioEl = remoteAudioRef.current as
      | (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> })
      | null;
    if (!audioEl || typeof audioEl.setSinkId !== 'function') {
      setCallError('Speaker output switching is controlled by your OS/browser.');
      return;
    }
    try {
      await audioEl.setSinkId(deviceId);
      setSelectedAudioOutputId(deviceId);
    } catch {
      setCallError('Unable to switch audio output device.');
    }
  }, []);

  const acquireUserMedia = useCallback(
    async (
      wantVideo: boolean,
      facingMode: 'user' | 'environment' = 'user',
      prefs: AudioProcessingPrefs = audioPrefs
    ) => {
      const saver = dataSaverModeRef.current;
      const audioConstraint: MediaTrackConstraints = {
        ...(selectedAudioInputId ? { deviceId: { exact: selectedAudioInputId } } : {}),
        echoCancellation: prefs.echoCancellation,
        noiseSuppression: prefs.noiseSuppression,
        autoGainControl: prefs.autoGainControl,
        sampleRate: { ideal: 48000 },
        channelCount: { ideal: 1 },
      };
      if (!wantVideo) {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
        return { stream: audioOnly, hasVideo: false };
      }

      try {
        const avStream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraint,
          video: {
            facingMode,
            width: { ideal: saver ? 640 : 1280 },
            height: { ideal: saver ? 360 : 720 },
            frameRate: { ideal: saver ? 24 : 30, max: 30 },
          },
        });
        return { stream: avStream, hasVideo: avStream.getVideoTracks().length > 0 };
      } catch {
        const audioFallback = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
        return { stream: audioFallback, hasVideo: false };
      }
    },
    [audioPrefs, selectedAudioInputId]
  );

  const syncVideoEffectsPipeline = useCallback(
    async (nextEffects: VideoEffectsOptions) => {
      const raw = localStreamRef.current;
      if (!raw || raw.getVideoTracks().length === 0) return;

      const needsCanvas =
        nextEffects.filterId !== 'none' ||
        nextEffects.backgroundId !== 'none' ||
        nextEffects.lowLightBoost ||
        nextEffects.touchUp ||
        (nextEffects.zoom ?? 1) !== 1;

      if (!needsCanvas) {
        stopProcessedVideo();
        setLocalStream(raw);
        const rawVideoTrack = raw.getVideoTracks()[0];
        if (pcRef.current && rawVideoTrack) {
          const sender = pcRef.current
            .getSenders()
            .find((s) => s.track && s.track.kind === 'video');
          if (sender) {
            await sender.replaceTrack(rawVideoTrack).catch(() => {});
          }
        }
        return;
      }

      const effectiveOptions: VideoEffectsOptions = {
        ...nextEffects,
        hdMode: !dataSaverModeRef.current,
      };
      if (processedVideoRef.current) {
        processedVideoRef.current.updateOptions(effectiveOptions);
        return;
      }

      const controller = createProcessedVideoStream(raw, effectiveOptions);
      processedVideoRef.current = controller;
      setLocalStream(controller.stream);
      if (pcRef.current && controller.videoTrack) {
        const sender = pcRef.current
          .getSenders()
          .find((s) => s.track && s.track.kind === 'video');
        if (sender) {
          await sender.replaceTrack(controller.videoTrack).catch(() => {});
        }
      }
    },
    [stopProcessedVideo]
  );

  const updateVideoEffects = useCallback(
    (next: VideoEffectsOptions) => {
      setVideoEffects(next);
      try {
        localStorage.setItem(CALL_VIDEO_EFFECTS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      void syncVideoEffectsPipeline(next);
    },
    [syncVideoEffectsPipeline]
  );

  const updateAudioPrefs = useCallback(async (next: AudioProcessingPrefs) => {
    setAudioPrefs(next);
    const audioTrack = localStreamRef.current?.getAudioTracks()[0];
    if (audioTrack && typeof audioTrack.applyConstraints === 'function') {
      try {
        await audioTrack.applyConstraints({
          echoCancellation: next.echoCancellation,
          noiseSuppression: next.noiseSuppression,
          autoGainControl: next.autoGainControl,
        });
      } catch {
        // Device browser constraints unchanged
      }
    }
  }, []);

  const toggleDataSaverMode = useCallback(() => {
    setDataSaverMode((prev) => {
      const next = !prev;
      dataSaverModeRef.current = next;
      try {
        localStorage.setItem('clearline_call_data_saver', String(next));
      } catch {
        // Ignore storage errors
      }
      const isScreen = Boolean(activeCallRef.current?.isScreenSharing);
      void applySenderQualityParameters(pcRef.current, next, isScreen);
      if (!isScreen) {
        const videoTrack = localStreamRef.current?.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.applyConstraints === 'function') {
          void videoTrack
            .applyConstraints({
              width: { ideal: next ? 640 : 1280 },
              height: { ideal: next ? 360 : 720 },
              frameRate: { ideal: next ? 24 : 30 },
            })
            .catch(() => {});
        }
      }
      return next;
    });
  }, []);

  const triggerIceRestart = useCallback(async (forceManual = false) => {
    const pc = pcRef.current;
    const call = activeCallRef.current;
    if (!pc || !call || call.direction === 'loopback' || call.status !== 'active') return;
    if (iceRestartInFlightRef.current) return;
    if (!forceManual && iceRestartCountRef.current >= 3) return;

    iceRestartInFlightRef.current = true;
    if (forceManual) {
      iceRestartCountRef.current = 0;
    }
    iceRestartCountRef.current += 1;

    setCallQualityStats((prev) => ({
      ...prev,
      reconnecting: true,
      connectionState: 'reconnecting',
    }));

    try {
      if (typeof pc.restartIce === 'function') {
        pc.restartIce();
      }
      // Both caller and callee are allowed by rules to publish a fresh renegotiation offer when signaling is stable
      if (pc.signalingState === 'stable') {
        const offer = await pc.createOffer({ iceRestart: true });
        const tunedSdp = await setLocalDescriptionSafe(pc, offer, dataSaverModeRef.current);
        lastLocalOfferSdpRef.current = tunedSdp;
        await updateDoc(doc(db, 'chats', call.chatId, 'calls', call.callId), {
          offerSdp: tunedSdp,
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Transient ICE restart failures will allow manual Reconnect retry
    } finally {
      iceRestartInFlightRef.current = false;
    }
  }, []);

  const reconnectCall = useCallback(async () => {
    await triggerIceRestart(true);
  }, [triggerIceRestart]);

  // Outgoing ringback loop & call connect / end audio cues
  useEffect(() => {
    const prev = prevCallStatusRef.current;
    const curr = activeCall ? `${activeCall.direction}:${activeCall.status}` : null;
    prevCallStatusRef.current = curr;

    if (activeCall?.direction === 'outgoing' && activeCall.status === 'ringing') {
      if (!stopRingbackRef.current) {
        stopRingbackRef.current = startRingbackToneLoop();
      }
    } else if (stopRingbackRef.current) {
      stopRingbackRef.current();
      stopRingbackRef.current = null;
    }

    if (prev === 'outgoing:ringing' && curr === 'outgoing:active') {
      playCallConnectedTone();
    } else if (prev && prev.endsWith(':active') && !curr) {
      playCallEndedTone();
    }
  }, [activeCall]);

  // Poll WebRTC RTT, packet loss, jitter & resolution stats cleanly
  useEffect(() => {
    if (!activeCall || activeCall.status !== 'active') return;
    if (activeCall.direction === 'loopback') {
      setCallQualityStats({
        rttMs: 4,
        packetLossPct: 0,
        jitterMs: 1,
        resolution: activeCall.isVideoEnabled ? '1280x720' : null,
        signalQuality: 'excellent',
        isHd: !dataSaverModeRef.current,
        connectionState: 'loopback',
        turnConfigured: turnConfiguredRef.current,
        reconnecting: false,
      });
      return;
    }

    const handleOnline = () => {
      const state = pcRef.current?.iceConnectionState;
      if (state === 'disconnected' || state === 'failed' || state === 'closed') {
        void triggerIceRestart(true);
      }
    };
    window.addEventListener('online', handleOnline);

    const timer = window.setInterval(async () => {
      const pc = pcRef.current;
      if (!pc) return;
      let rttMs: number | null = null;
      let packetLossPct: number | null = null;
      let jitterMs: number | null = null;
      let resolution: string | null = null;
      let bitrateKbps: number | null = null;
      let fps: number | null = null;
      let maxResHeight = 0;
      let transportPath: 'direct' | 'relay' | 'unknown' = 'unknown';

      try {
        const stats = await pc.getStats();
        let totalLost = 0;
        let totalReceived = 0;
        let totalInboundBytes = 0;
        const jitters: number[] = [];
        const localCandidates = new Map<string, string>();
        let activeLocalCandidateId: string | undefined;

        stats.forEach((report) => {
          if (report.type === 'local-candidate') {
            const lc = report as unknown as { id: string; candidateType?: string };
            if (lc.candidateType) localCandidates.set(lc.id, lc.candidateType);
          } else if (
            report.type === 'candidate-pair' &&
            (report as RTCIceCandidatePairStats).state === 'succeeded'
          ) {
            const pair = report as RTCIceCandidatePairStats & { nominated?: boolean };
            if (pair.nominated || activeLocalCandidateId === undefined) {
              activeLocalCandidateId = pair.localCandidateId;
            }
            if (typeof pair.currentRoundTripTime === 'number') {
              rttMs = Math.round(pair.currentRoundTripTime * 1000);
            }
          } else if (report.type === 'inbound-rtp') {
            const inRtp = report as RTCInboundRtpStreamStats & {
              frameWidth?: number;
              frameHeight?: number;
              framesPerSecond?: number;
              bytesReceived?: number;
            };
            if (typeof inRtp.packetsLost === 'number') totalLost += Math.max(0, inRtp.packetsLost);
            if (typeof inRtp.packetsReceived === 'number') {
              totalReceived += Math.max(0, inRtp.packetsReceived);
            }
            if (typeof inRtp.bytesReceived === 'number') {
              totalInboundBytes += Math.max(0, inRtp.bytesReceived);
            }
            if (typeof inRtp.jitter === 'number' && Number.isFinite(inRtp.jitter)) {
              jitters.push(inRtp.jitter * 1000);
            }
            if (inRtp.kind === 'video') {
              if (
                typeof inRtp.frameWidth === 'number' &&
                typeof inRtp.frameHeight === 'number' &&
                inRtp.frameHeight > 0
              ) {
                resolution = `${inRtp.frameWidth}x${inRtp.frameHeight}`;
                maxResHeight = Math.max(maxResHeight, inRtp.frameHeight);
              }
              if (typeof inRtp.framesPerSecond === 'number' && Number.isFinite(inRtp.framesPerSecond)) {
                fps = Math.round(inRtp.framesPerSecond);
              }
            }
          } else if (report.type === 'outbound-rtp' && !resolution) {
            const outRtp = report as RTCOutboundRtpStreamStats & {
              frameWidth?: number;
              frameHeight?: number;
              framesPerSecond?: number;
            };
            if (
              outRtp.kind === 'video' &&
              typeof outRtp.frameWidth === 'number' &&
              typeof outRtp.frameHeight === 'number' &&
              outRtp.frameHeight > 0
            ) {
              resolution = `${outRtp.frameWidth}x${outRtp.frameHeight}`;
              maxResHeight = Math.max(maxResHeight, outRtp.frameHeight);
              if (fps === null && typeof outRtp.framesPerSecond === 'number') {
                fps = Math.round(outRtp.framesPerSecond);
              }
            }
          }
        });

        if (activeLocalCandidateId) {
          const candType = localCandidates.get(activeLocalCandidateId);
          if (candType === 'relay') {
            transportPath = 'relay';
          } else if (candType) {
            transportPath = 'direct';
          }
        }

        const nowStatsTs = Date.now();
        if (lastInboundBytesRef.current && totalInboundBytes >= lastInboundBytesRef.current.bytes) {
          const dtSec = Math.max(0.5, (nowStatsTs - lastInboundBytesRef.current.ts) / 1000);
          bitrateKbps = Math.round(((totalInboundBytes - lastInboundBytesRef.current.bytes) * 8) / dtSec / 1000);
        }
        lastInboundBytesRef.current = { bytes: totalInboundBytes, ts: nowStatsTs };

        if (jitters.length > 0) {
          jitterMs = Math.round(jitters.reduce((a, b) => a + b, 0) / jitters.length);
        }
        const prevPkts = lastInboundPacketsRef.current;
        if (prevPkts) {
          const deltaLost = Math.max(0, totalLost - prevPkts.lost);
          const deltaRecv = Math.max(0, totalReceived - prevPkts.received);
          const deltaTotal = deltaLost + deltaRecv;
          packetLossPct =
            deltaTotal > 0 ? Math.min(100, Math.round((deltaLost / deltaTotal) * 1000) / 10) : 0;
        }
        lastInboundPacketsRef.current = { lost: totalLost, received: totalReceived };
      } catch {
        // Ignore transient stats errors
      }

      const connState = pc.iceConnectionState || pc.connectionState || 'connected';
      const reconnecting = connState === 'checking' || connState === 'disconnected';
      const signalQuality = classifyCallSignalQuality({
        connectionState: connState,
        rttMs,
        packetLossPct,
      });

      // Dynamic bitrate adaptation to preserve smooth voice & video fluidity on fluctuating links
      const isScreen = Boolean(activeCallRef.current?.isScreenSharing);
      if (signalQuality === 'poor' && !adaptiveSaverActiveRef.current) {
        adaptiveSaverActiveRef.current = true;
        void applySenderQualityParameters(pc, true, isScreen);
      } else if (signalQuality === 'excellent' && adaptiveSaverActiveRef.current && !dataSaverModeRef.current) {
        adaptiveSaverActiveRef.current = false;
        void applySenderQualityParameters(pc, false, isScreen);
      }

      const isHd =
        !dataSaverModeRef.current &&
        signalQuality !== 'poor' &&
        (activeCall.callMode === 'voice' || maxResHeight >= 700 || maxResHeight === 0);

      setCallQualityStats({
        rttMs,
        packetLossPct,
        jitterMs,
        resolution,
        bitrateKbps,
        fps,
        signalQuality,
        isHd,
        connectionState: connState,
        turnConfigured: turnConfiguredRef.current,
        reconnecting,
        transportPath,
      });
    }, 2500);
    statsTimerRef.current = timer;

    return () => {
      window.removeEventListener('online', handleOnline);
      window.clearInterval(timer);
      if (statsTimerRef.current === timer) statsTimerRef.current = null;
    };
  }, [activeCall, triggerIceRestart]);

  const watchedChatIdsKey = useMemo(
    () =>
      chats
        .filter((c) => c.type !== 'self')
        .slice(0, 20)
        .map((c) => c.id)
        .sort()
        .join(','),
    [chats]
  );

  // Reset seen call cache when user account changes
  useEffect(() => {
    seenCallIdsRef.current.clear();
    if (!currentUserId) {
      setIncomingCall(null);
      if (stopRingtoneRef.current) {
        stopRingtoneRef.current();
        stopRingtoneRef.current = null;
      }
    }
  }, [currentUserId]);

  // Listen for incoming ringing calls across user's chats using stable chat IDs
  useEffect(() => {
    if (!currentUserId || !watchedChatIdsKey) return;
    const chatIds = watchedChatIdsKey.split(',').filter(Boolean);
    const unsubs: (() => void)[] = [];

    chatIds.forEach((chatId) => {
      const callsRef = collection(db, 'chats', chatId, 'calls');
      const q = query(callsRef, where('memberUids', 'array-contains', currentUserId), limit(10));
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const chatMeta = chatsMapRef.current.get(chatId);
          const chatTitle =
            (chatMeta && resolveChatTitleRef.current?.(chatMeta)) ||
            chatMeta?.title ||
            'Encrypted Chat';
          const ringingDocs = snapshot.docs.filter(
            (d) => (d.data() as VoiceCallSession).status === 'ringing'
          );
          ringingDocs.forEach((docSnap) => {
            const data = docSnap.data() as Omit<VoiceCallSession, 'id' | 'chatId'>;
            if (data.callerId === currentUserId) return;
            if (activeCallRef.current) return;
            const callObj: VoiceCallSession & { chatTitle: string } = {
              id: docSnap.id,
              chatId,
              chatTitle,
              ...data,
            };
            setIncomingCall(callObj);
            if (!seenCallIdsRef.current.has(docSnap.id)) {
              seenCallIdsRef.current.add(docSnap.id);
              if (!stopRingtoneRef.current) {
                stopRingtoneRef.current = startRingtoneLoop();
              }
              if (pushEnabledRef.current) {
                const isVideo = data.callMode === 'video';
                void showPushNotification(
                  `Incoming ${isVideo ? 'Video' : 'Voice'} Call · ${data.callerName}`,
                  `Tap to answer encrypted ${isVideo ? 'video' : 'voice'} call in ${chatTitle}`,
                  `call-${docSnap.id}`,
                  { chatId }
                );
              }
            }
          });
          if (ringingDocs.length === 0) {
            setIncomingCall((prev) => {
              if (prev && prev.chatId === chatId) {
                if (stopRingtoneRef.current) {
                  stopRingtoneRef.current();
                  stopRingtoneRef.current = null;
                }
                const wasManualDecline = manuallyDeclinedIdsRef.current.has(prev.id);
                const latestDoc = snapshot.docs.find((d) => d.id === prev.id);
                const latestStatus = (latestDoc?.data() as VoiceCallSession | undefined)?.status;
                if (
                  !wasManualDecline &&
                  (!latestStatus || latestStatus === 'missed' || latestStatus === 'ended')
                ) {
                  onMissedCallRef.current?.({
                    callId: prev.id,
                    chatId,
                    chatTitle: prev.chatTitle,
                    callerName: prev.callerName,
                    callMode: prev.callMode === 'video' ? 'video' : 'voice',
                  });
                  onCallLoggedRef.current?.({
                    callId: prev.id,
                    chatId,
                    chatTitle: prev.chatTitle,
                    peerUid: prev.callerId,
                    peerName: prev.callerName,
                    direction: 'missed',
                    callMode: prev.callMode === 'video' ? 'video' : 'voice',
                    startedAtMs: Date.now(),
                  });
                }
                return null;
              }
              return prev;
            });
          }
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, `chats/${chatId}/calls`);
        }
      );
      unsubs.push(unsub);
    });

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [currentUserId, watchedChatIdsKey]);

  const attachIceStateMonitor = useCallback(
    (pc: RTCPeerConnection) => {
      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        if (state === 'connected' || state === 'completed') {
          if (iceDisconnectTimerRef.current !== null) {
            window.clearTimeout(iceDisconnectTimerRef.current);
            iceDisconnectTimerRef.current = null;
          }
          iceRestartCountRef.current = 0;
          setCallQualityStats((prev) => ({
            ...prev,
            connectionState: state,
            reconnecting: false,
          }));
        } else if (state === 'failed') {
          void triggerIceRestart(false);
        } else if (state === 'disconnected') {
          setCallQualityStats((prev) => ({
            ...prev,
            connectionState: 'disconnected',
            reconnecting: true,
          }));
          if (iceDisconnectTimerRef.current !== null) {
            window.clearTimeout(iceDisconnectTimerRef.current);
          }
          iceDisconnectTimerRef.current = window.setTimeout(() => {
            if (pcRef.current?.iceConnectionState === 'disconnected') {
              void triggerIceRestart(false);
            }
          }, 2800);
        }
      };
    },
    [triggerIceRestart]
  );

  const startCall = useCallback(
    async (chat: ChatRoom, mode: CallMode = 'voice') => {
      if (!currentUserId) return;
      setCallError(null);
      cleanupMediaAndPeer();

      const rtcConfig = await fetchRtcConfiguration(currentUserId);
      turnConfiguredRef.current = rtcConfig.turnConfigured;

      let stream: MediaStream;
      let hasVideo = false;
      try {
        const res = await acquireUserMedia(mode === 'video', 'user');
        stream = res.stream;
        hasVideo = res.hasVideo;
        if (mode === 'video' && !hasVideo) {
          setCallError('Camera unavailable — continuing call with encrypted voice audio.');
        }
      } catch (err) {
        setCallError(
          err instanceof Error
            ? `Microphone access needed for calls (${err.message}).`
            : 'Microphone access needed for calls.'
        );
        return;
      }

      localStreamRef.current = stream;
      setLocalStream(stream);
      startMicMeter(stream);

      const resolvedTitle = resolveChatTitleRef.current?.(chat) || chat.title;

      if (chat.type === 'self' || chat.memberUids.length === 1) {
        setActiveCall({
          callId: `loopback_${Date.now()}`,
          chatId: chat.id,
          chatTitle: resolvedTitle,
          callerId: currentUserId,
          callerName: currentUserName,
          direction: 'loopback',
          callMode: mode,
          status: 'active',
          isMuted: false,
          isSpeakerMuted: false,
          isOnHold: false,
          isVideoEnabled: hasVideo,
          isScreenSharing: false,
          facingMode: 'user',
          startedAtMs: Date.now(),
        });
        if (hasVideo) void syncVideoEffectsPipeline(videoEffects);
        return;
      }

      const pc = new RTCPeerConnection({
        iceServers: rtcConfig.iceServers,
        iceCandidatePoolSize: 4,
      });
      pcRef.current = pc;
      attachCallDataChannel(pc.createDataChannel('clearline-call-events', { ordered: true }));
      attachIceStateMonitor(pc);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      preferCallCodecs(pc);
      void applySenderQualityParameters(pc, dataSaverModeRef.current, false);

      const incomingMedia = new MediaStream();
      pc.ontrack = (event) => {
        const tracks = event.streams[0]?.getTracks() || [event.track];
        tracks.forEach((track) => {
          if (!incomingMedia.getTracks().some((t) => t.id === track.id)) {
            incomingMedia.addTrack(track);
          }
        });
        attachRemoteMedia(new MediaStream(incomingMedia.getTracks()));
      };

      const callId = `call_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const callDocRef = doc(db, 'chats', chat.id, 'calls', callId);
      const candidatesRef = collection(db, 'chats', chat.id, 'calls', callId, 'candidates');

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          void addDoc(candidatesRef, {
            senderId: currentUserId,
            memberUids: chat.memberUids,
            candidate: event.candidate.candidate,
            sdpMid: event.candidate.sdpMid ?? '',
            sdpMLineIndex: event.candidate.sdpMLineIndex ?? 0,
            createdAt: serverTimestamp(),
          }).catch((e) => console.warn('ICE candidate write warning:', e));
        }
      };

      const offer = await pc.createOffer();
      const tunedOfferSdp = await setLocalDescriptionSafe(pc, offer, dataSaverModeRef.current);
      lastLocalOfferSdpRef.current = tunedOfferSdp;

      try {
        await setDoc(callDocRef, {
          callerId: currentUserId,
          callerName: currentUserName,
          memberUids: chat.memberUids,
          status: 'ringing',
          callMode: mode,
          offerSdp: tunedOfferSdp,
          startedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        cleanupMediaAndPeer();
        handleFirestoreError(error, OperationType.CREATE, `chats/${chat.id}/calls/${callId}`);
      }

      setActiveCall({
        callId,
        chatId: chat.id,
        chatTitle: resolvedTitle,
        callerId: currentUserId,
        callerName: currentUserName,
        direction: 'outgoing',
        callMode: mode,
        status: 'ringing',
        isMuted: false,
        isSpeakerMuted: false,
        isOnHold: false,
        isVideoEnabled: hasVideo,
        isScreenSharing: false,
        facingMode: 'user',
        startedAtMs: Date.now(),
      });
      const peerUidForLog =
        chat.type === 'direct' ? chat.memberUids.find((u) => u !== currentUserId) : undefined;
      onCallLoggedRef.current?.({
        callId,
        chatId: chat.id,
        chatTitle: resolvedTitle,
        peerUid: peerUidForLog,
        peerName: resolvedTitle,
        direction: 'outgoing',
        callMode: mode,
        startedAtMs: Date.now(),
      });
      if (hasVideo) void syncVideoEffectsPipeline(videoEffects);

      ringTimeoutRef.current = window.setTimeout(() => {
        const current = activeCallRef.current;
        if (!current || current.callId !== callId || current.status !== 'ringing') return;
        cleanupMediaAndPeer();
        setActiveCall(null);
        setCallError(`No answer from ${resolvedTitle} — call marked as missed.`);
        void updateDoc(callDocRef, {
          status: 'missed',
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }, 60_000);

      callUnsubRef.current = onSnapshot(
        callDocRef,
        async (snap) => {
          const data = snap.data() as Omit<VoiceCallSession, 'id' | 'chatId'> | undefined;
          if (!data) return;
          if (
            data.status === 'active' &&
            data.answerSdp &&
            data.answerSdp !== lastRemoteAnswerSdpRef.current &&
            data.answerSdp !== lastLocalAnswerSdpRef.current &&
            pc.signalingState !== 'closed'
          ) {
            if (ringTimeoutRef.current !== null) {
              window.clearTimeout(ringTimeoutRef.current);
              ringTimeoutRef.current = null;
            }
            lastRemoteAnswerSdpRef.current = data.answerSdp;
            try {
              await pc.setRemoteDescription({ type: 'answer', sdp: data.answerSdp });
              await flushPendingRemoteCandidates(pc);
              setActiveCall((prev) =>
                prev
                  ? {
                      ...prev,
                      status: 'active',
                      callMode: data.callMode === 'video' ? 'video' : prev.callMode,
                      startedAtMs: prev.status === 'ringing' ? Date.now() : prev.startedAtMs,
                    }
                  : null
              );
            } catch {
              // Ignore stale SDP answer transitions during ICE restart or close
            }
          } else if (
            data.status === 'active' &&
            data.offerSdp &&
            data.offerSdp !== lastRemoteOfferSdpRef.current &&
            data.offerSdp !== lastLocalOfferSdpRef.current &&
            pc.signalingState !== 'closed'
          ) {
            lastRemoteOfferSdpRef.current = data.offerSdp;
            try {
              if (pc.signalingState !== 'stable') {
                await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
              }
              await pc.setRemoteDescription({ type: 'offer', sdp: data.offerSdp });
              await flushPendingRemoteCandidates(pc);
              const newAnswer = await pc.createAnswer();
              const tunedAnswerSdp = await setLocalDescriptionSafe(
                pc,
                newAnswer,
                dataSaverModeRef.current
              );
              lastLocalAnswerSdpRef.current = tunedAnswerSdp;
              setActiveCall((prev) =>
                prev
                  ? {
                      ...prev,
                      callMode: data.callMode === 'video' ? 'video' : prev.callMode,
                    }
                  : null
              );
              await updateDoc(callDocRef, {
                answerSdp: tunedAnswerSdp,
                updatedAt: serverTimestamp(),
              });
            } catch {
              // Ignore transient renegotiation collisions
            }
          } else if (
            data.status === 'ended' ||
            data.status === 'declined' ||
            data.status === 'missed'
          ) {
            cleanupMediaAndPeer();
            setActiveCall(null);
          }
        },
        (error) => handleFirestoreError(error, OperationType.GET, `chats/${chat.id}/calls/${callId}`)
      );

      const candQuery = query(
        candidatesRef,
        where('memberUids', 'array-contains', currentUserId),
        limit(100)
      );
      candidatesUnsubRef.current = onSnapshot(
        candQuery,
        (snapshot) => {
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const cand = change.doc.data();
              if (cand.senderId !== currentUserId && cand.candidate) {
                void queueOrAddRemoteCandidate(pc, {
                  candidate: cand.candidate as string,
                  sdpMid: (cand.sdpMid as string) || undefined,
                  sdpMLineIndex:
                    typeof cand.sdpMLineIndex === 'number' ? cand.sdpMLineIndex : undefined,
                });
              }
            }
          });
        },
        (error) =>
          handleFirestoreError(
            error,
            OperationType.LIST,
            `chats/${chat.id}/calls/${callId}/candidates`
          )
      );
    },
    [
      currentUserId,
      currentUserName,
      cleanupMediaAndPeer,
      acquireUserMedia,
      startMicMeter,
      attachRemoteMedia,
      attachIceStateMonitor,
      attachCallDataChannel,
      syncVideoEffectsPipeline,
      flushPendingRemoteCandidates,
      queueOrAddRemoteCandidate,
      videoEffects,
    ]
  );

  const answerIncomingCall = useCallback(async (answerOptions?: { startMuted?: boolean }) => {
    if (!incomingCall || !currentUserId) return;
    setCallError(null);
    const call = incomingCall;
    const mode: CallMode = call.callMode === 'video' ? 'video' : 'voice';
    const startMuted = Boolean(answerOptions?.startMuted);
    setIncomingCall(null);
    if (stopRingtoneRef.current) {
      stopRingtoneRef.current();
      stopRingtoneRef.current = null;
    }

    const rtcConfig = await fetchRtcConfiguration(currentUserId);
    turnConfiguredRef.current = rtcConfig.turnConfigured;

    let stream: MediaStream;
    let hasVideo = false;
    try {
      const res = await acquireUserMedia(mode === 'video', 'user');
      stream = res.stream;
      hasVideo = res.hasVideo;
      if (startMuted) {
        stream.getAudioTracks().forEach((t) => {
          t.enabled = false;
        });
      }
    } catch (err) {
      setCallError(
        err instanceof Error
          ? `Microphone access needed to answer (${err.message}).`
          : 'Microphone access needed to answer.'
      );
      return;
    }

    localStreamRef.current = stream;
    setLocalStream(stream);
    startMicMeter(stream);

    const pc = new RTCPeerConnection({
      iceServers: rtcConfig.iceServers,
      iceCandidatePoolSize: 4,
    });
    pcRef.current = pc;
    pc.ondatachannel = (event) => {
      if (event.channel.label === 'clearline-call-events') {
        attachCallDataChannel(event.channel);
      }
    };
    attachIceStateMonitor(pc);
    stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    preferCallCodecs(pc);
    void applySenderQualityParameters(pc, dataSaverModeRef.current, false);

    const incomingMedia = new MediaStream();
    pc.ontrack = (event) => {
      const tracks = event.streams[0]?.getTracks() || [event.track];
      tracks.forEach((track) => {
        if (!incomingMedia.getTracks().some((t) => t.id === track.id)) {
          incomingMedia.addTrack(track);
        }
      });
      attachRemoteMedia(new MediaStream(incomingMedia.getTracks()));
    };

    const callDocRef = doc(db, 'chats', call.chatId, 'calls', call.id);
    const candidatesRef = collection(db, 'chats', call.chatId, 'calls', call.id, 'candidates');

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        void addDoc(candidatesRef, {
          senderId: currentUserId,
          memberUids: call.memberUids,
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid ?? '',
          sdpMLineIndex: event.candidate.sdpMLineIndex ?? 0,
          createdAt: serverTimestamp(),
        }).catch(() => {});
      }
    };

    if (call.offerSdp) {
      lastRemoteOfferSdpRef.current = call.offerSdp;
      await pc.setRemoteDescription({ type: 'offer', sdp: call.offerSdp });
      await flushPendingRemoteCandidates(pc);
      const answer = await pc.createAnswer();
      const tunedAnswerSdp = await setLocalDescriptionSafe(pc, answer, dataSaverModeRef.current);
      lastLocalAnswerSdpRef.current = tunedAnswerSdp;
      try {
        await updateDoc(callDocRef, {
          status: 'active',
          answerSdp: tunedAnswerSdp,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        cleanupMediaAndPeer();
        handleFirestoreError(error, OperationType.UPDATE, `chats/${call.chatId}/calls/${call.id}`);
      }
    }

    setActiveCall({
      callId: call.id,
      chatId: call.chatId,
      chatTitle: call.chatTitle,
      callerId: call.callerId,
      callerName: call.callerName,
      direction: 'incoming',
      callMode: mode,
      status: 'active',
      isMuted: startMuted,
      isSpeakerMuted: false,
      isOnHold: false,
      isVideoEnabled: hasVideo,
      isScreenSharing: false,
      facingMode: 'user',
      startedAtMs: Date.now(),
    });
    onCallLoggedRef.current?.({
      callId: call.id,
      chatId: call.chatId,
      chatTitle: call.chatTitle,
      peerUid: call.callerId,
      peerName: call.callerName,
      direction: 'incoming',
      callMode: mode,
      startedAtMs: Date.now(),
    });
    if (hasVideo) void syncVideoEffectsPipeline(videoEffects);

    callUnsubRef.current = onSnapshot(
      callDocRef,
      async (snap) => {
        const data = snap.data() as Omit<VoiceCallSession, 'id' | 'chatId'> | undefined;
        if (!data) return;
        if (
          data.status === 'active' &&
          data.offerSdp &&
          data.offerSdp !== lastRemoteOfferSdpRef.current &&
          data.offerSdp !== lastLocalOfferSdpRef.current &&
          pc.signalingState !== 'closed'
        ) {
          lastRemoteOfferSdpRef.current = data.offerSdp;
          try {
            if (pc.signalingState !== 'stable') {
              await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
            }
            await pc.setRemoteDescription({ type: 'offer', sdp: data.offerSdp });
            await flushPendingRemoteCandidates(pc);
            const newAnswer = await pc.createAnswer();
            const tunedAnswerSdp = await setLocalDescriptionSafe(
              pc,
              newAnswer,
              dataSaverModeRef.current
            );
            lastLocalAnswerSdpRef.current = tunedAnswerSdp;
            setActiveCall((prev) =>
              prev
                ? {
                    ...prev,
                    callMode: data.callMode === 'video' ? 'video' : prev.callMode,
                  }
                : null
            );
            await updateDoc(callDocRef, {
              answerSdp: tunedAnswerSdp,
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Ignore transient renegotiation collisions
          }
        } else if (
          data.status === 'active' &&
          data.answerSdp &&
          data.answerSdp !== lastRemoteAnswerSdpRef.current &&
          data.answerSdp !== lastLocalAnswerSdpRef.current &&
          pc.signalingState !== 'closed'
        ) {
          lastRemoteAnswerSdpRef.current = data.answerSdp;
          try {
            await pc.setRemoteDescription({ type: 'answer', sdp: data.answerSdp });
            await flushPendingRemoteCandidates(pc);
          } catch {
            // Ignore transient answer collisions
          }
        } else if (
          data.status === 'ended' ||
          data.status === 'declined' ||
          data.status === 'missed'
        ) {
          cleanupMediaAndPeer();
          setActiveCall(null);
        }
      },
      (error) =>
        handleFirestoreError(error, OperationType.GET, `chats/${call.chatId}/calls/${call.id}`)
    );

    const candQuery = query(
      candidatesRef,
      where('memberUids', 'array-contains', currentUserId),
      limit(100)
    );
    candidatesUnsubRef.current = onSnapshot(
      candQuery,
      (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added') {
            const cand = change.doc.data();
            if (cand.senderId !== currentUserId && cand.candidate) {
              void queueOrAddRemoteCandidate(pc, {
                candidate: cand.candidate as string,
                sdpMid: (cand.sdpMid as string) || undefined,
                sdpMLineIndex:
                  typeof cand.sdpMLineIndex === 'number' ? cand.sdpMLineIndex : undefined,
              });
            }
          }
        });
      },
      (error) =>
        handleFirestoreError(
          error,
          OperationType.LIST,
          `chats/${call.chatId}/calls/${call.id}/candidates`
        )
    );
  }, [
    incomingCall,
    currentUserId,
    acquireUserMedia,
    startMicMeter,
    attachRemoteMedia,
    attachIceStateMonitor,
    attachCallDataChannel,
    cleanupMediaAndPeer,
    syncVideoEffectsPipeline,
    flushPendingRemoteCandidates,
    queueOrAddRemoteCandidate,
    videoEffects,
  ]);

  const declineIncomingCall = useCallback(async () => {
    if (!incomingCall) return;
    const call = incomingCall;
    manuallyDeclinedIdsRef.current.add(call.id);
    setIncomingCall(null);
    if (stopRingtoneRef.current) {
      stopRingtoneRef.current();
      stopRingtoneRef.current = null;
    }
    try {
      await updateDoc(doc(db, 'chats', call.chatId, 'calls', call.id), {
        status: 'declined',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `chats/${call.chatId}/calls/${call.id}`);
    }
  }, [incomingCall]);

  const endActiveCall = useCallback(async () => {
    if (!activeCall) return;
    const current = activeCall;
    setActiveCall(null);
    cleanupMediaAndPeer();
    if (current.direction === 'loopback') return;
    try {
      await updateDoc(doc(db, 'chats', current.chatId, 'calls', current.callId), {
        status: 'ended',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.warn('Call end update warning:', error);
    }
  }, [activeCall, cleanupMediaAndPeer]);

  const toggleMute = useCallback(() => {
    setActiveCall((prev) => {
      if (!prev) return null;
      const nextMuted = !prev.isMuted;
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted && !prev.isOnHold;
      });
      sendMediaStateOverDataChannel({ isMuted: nextMuted });
      return { ...prev, isMuted: nextMuted };
    });
  }, [sendMediaStateOverDataChannel]);

  const toggleHold = useCallback(() => {
    setActiveCall((prev) => {
      if (!prev) return null;
      const nextHold = !prev.isOnHold;
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = !nextHold && !prev.isMuted;
      });
      if (remoteAudioRef.current) {
        remoteAudioRef.current.muted = nextHold || prev.isSpeakerMuted;
      }
      sendMediaStateOverDataChannel({ isOnHold: nextHold });
      return { ...prev, isOnHold: nextHold };
    });
  }, [sendMediaStateOverDataChannel]);

  const toggleSpeaker = useCallback(() => {
    setActiveCall((prev) => {
      if (!prev) return null;
      const nextSpeakerMuted = !prev.isSpeakerMuted;
      if (remoteAudioRef.current) {
        remoteAudioRef.current.muted = nextSpeakerMuted || prev.isOnHold;
      }
      return { ...prev, isSpeakerMuted: nextSpeakerMuted };
    });
  }, []);

  const stopScreenShareInternal = useCallback(async () => {
    const current = activeCallRef.current;
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = null;
    }
    const camTracks = localStreamRef.current?.getVideoTracks() || [];
    const audioTracks = localStreamRef.current?.getAudioTracks() || [];

    if (camTracks.length > 0 && current) {
      camTracks.forEach((t) => {
        t.enabled = true;
      });
      if (pcRef.current) {
        const videoSender =
          pcRef.current.getSenders().find((s) => s.track?.kind === 'video') ||
          pcRef.current.getTransceivers().find((t) => t.receiver.track.kind === 'video')?.sender;
        if (videoSender) {
          await videoSender.replaceTrack(camTracks[0]).catch(() => {});
        }
      }
      if (localStreamRef.current) {
        setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      }
      setActiveCall((prev) =>
        prev
          ? {
              ...prev,
              isScreenSharing: false,
              isVideoEnabled: true,
            }
          : null
      );
      sendMediaStateOverDataChannel({ isScreenSharing: false, isVideoEnabled: true });
      void syncVideoEffectsPipeline(videoEffects);
      return;
    }

    if (pcRef.current) {
      const videoSender =
        pcRef.current.getSenders().find((s) => s.track?.kind === 'video') ||
        pcRef.current.getTransceivers().find((t) => t.receiver.track.kind === 'video')?.sender;
      if (videoSender) {
        await videoSender.replaceTrack(null).catch(() => {});
      }
    }
    setLocalStream(audioTracks.length > 0 ? new MediaStream(audioTracks) : null);
    setActiveCall((prev) =>
      prev
        ? {
            ...prev,
            isScreenSharing: false,
            isVideoEnabled: false,
          }
        : null
    );
    sendMediaStateOverDataChannel({ isScreenSharing: false, isVideoEnabled: false });
  }, [sendMediaStateOverDataChannel, syncVideoEffectsPipeline, videoEffects]);

  stopScreenShareRef.current = stopScreenShareInternal;

  const toggleScreenShare = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current) return;

    if (current.isScreenSharing) {
      await stopScreenShareInternal();
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getDisplayMedia !== 'function'
    ) {
      setCallError('Screen sharing is not supported in this browser.');
      return;
    }

    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: 'always' } as MediaTrackConstraints,
        audio: false,
      });
      const screenTrack = screenStream.getVideoTracks()[0];
      if (!screenTrack) {
        screenStream.getTracks().forEach((t) => t.stop());
        return;
      }

      stopProcessedVideo();
      screenStreamRef.current = screenStream;
      screenTrack.onended = () => {
        void stopScreenShareRef.current();
      };

      const audioTracks = localStreamRef.current?.getAudioTracks() || [];
      setLocalStream(new MediaStream([...audioTracks, screenTrack]));
      setActiveCall((prev) =>
        prev
          ? {
              ...prev,
              callMode: 'video',
              isVideoEnabled: true,
              isScreenSharing: true,
            }
          : null
      );
      sendMediaStateOverDataChannel({ isVideoEnabled: true, isScreenSharing: true });

      if (pcRef.current && current.direction !== 'loopback') {
        const videoSender =
          pcRef.current.getSenders().find((s) => s.track?.kind === 'video') ||
          pcRef.current.getTransceivers().find((t) => t.receiver.track.kind === 'video')?.sender;
        if (videoSender) {
          await videoSender.replaceTrack(screenTrack);
          void applySenderQualityParameters(pcRef.current, dataSaverModeRef.current, true);
        } else {
          pcRef.current.addTrack(screenTrack, new MediaStream([screenTrack]));
          void applySenderQualityParameters(pcRef.current, dataSaverModeRef.current, true);
          const offer = await pcRef.current.createOffer();
          const tunedOfferSdp = await setLocalDescriptionSafe(
            pcRef.current,
            offer,
            dataSaverModeRef.current
          );
          if (tunedOfferSdp) {
            lastLocalOfferSdpRef.current = tunedOfferSdp;
            await updateDoc(doc(db, 'chats', current.chatId, 'calls', current.callId), {
              callMode: 'video',
              offerSdp: tunedOfferSdp,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name !== 'AbortError' && name !== 'NotAllowedError') {
        setCallError('Unable to start screen sharing on this device.');
      }
    }
  }, [sendMediaStateOverDataChannel, stopProcessedVideo, stopScreenShareInternal]);

  const toggleVideo = useCallback(async () => {
    const current = activeCallRef.current;
    if (!current) return;
    if (current.isScreenSharing) {
      await stopScreenShareInternal();
      const existingCam = localStreamRef.current?.getVideoTracks() || [];
      if (existingCam.length > 0) return;
    }

    const tracks = localStreamRef.current?.getVideoTracks() || [];
    if (tracks.length > 0) {
      const nextEnabled = !current.isVideoEnabled;
      tracks.forEach((t) => {
        t.enabled = nextEnabled;
      });
      processedVideoRef.current?.stream.getVideoTracks().forEach((t) => {
        t.enabled = nextEnabled;
      });
      setActiveCall((prev) =>
        prev
          ? {
              ...prev,
              callMode: nextEnabled ? 'video' : prev.callMode,
              isVideoEnabled: nextEnabled,
            }
          : null
      );
      sendMediaStateOverDataChannel({ isVideoEnabled: nextEnabled });
      return;
    }

    // Upgrade voice call to live video call with 1 tap
    try {
      const saver = dataSaverModeRef.current;
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: current.facingMode,
          width: { ideal: saver ? 640 : 1280 },
          height: { ideal: saver ? 360 : 720 },
          frameRate: { ideal: saver ? 24 : 30, max: 30 },
        },
      });
      const camTrack = camStream.getVideoTracks()[0];
      if (!camTrack) return;

      if (!localStreamRef.current) {
        localStreamRef.current = new MediaStream([camTrack]);
      } else {
        localStreamRef.current.addTrack(camTrack);
      }
      const nextLocal = new MediaStream(localStreamRef.current.getTracks());
      setLocalStream(nextLocal);
      setActiveCall((prev) =>
        prev
          ? {
              ...prev,
              callMode: 'video',
              isVideoEnabled: true,
            }
          : null
      );
      sendMediaStateOverDataChannel({ isVideoEnabled: true });

      if (pcRef.current && current.direction !== 'loopback') {
        const existingSender =
          pcRef.current.getSenders().find((s) => s.track?.kind === 'video') ||
          pcRef.current.getTransceivers().find((t) => t.receiver.track.kind === 'video')?.sender;
        if (existingSender) {
          await existingSender.replaceTrack(camTrack);
          void applySenderQualityParameters(pcRef.current, dataSaverModeRef.current, false);
        } else {
          pcRef.current.addTrack(camTrack, localStreamRef.current);
          void applySenderQualityParameters(pcRef.current, dataSaverModeRef.current, false);
          const offer = await pcRef.current.createOffer();
          const tunedOfferSdp = await setLocalDescriptionSafe(
            pcRef.current,
            offer,
            dataSaverModeRef.current
          );
          if (tunedOfferSdp) {
            lastLocalOfferSdpRef.current = tunedOfferSdp;
            await updateDoc(doc(db, 'chats', current.chatId, 'calls', current.callId), {
              callMode: 'video',
              offerSdp: tunedOfferSdp,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      void syncVideoEffectsPipeline(videoEffects);
    } catch {
      setCallError('Camera access is needed to switch to video.');
    }
  }, [sendMediaStateOverDataChannel, stopScreenShareInternal, syncVideoEffectsPipeline, videoEffects]);

  const switchCamera = useCallback(async () => {
    if (!activeCall || activeCall.callMode !== 'video') return;
    if (activeCall.isScreenSharing) {
      await stopScreenShareInternal();
    }
    const nextFacing: 'user' | 'environment' =
      activeCall.facingMode === 'user' ? 'environment' : 'user';
    try {
      const saver = dataSaverModeRef.current;
      const nextCamStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: nextFacing,
          width: { ideal: saver ? 640 : 1280 },
          height: { ideal: saver ? 360 : 720 },
          frameRate: { ideal: saver ? 24 : 30, max: 30 },
        },
      });
      const newTrack = nextCamStream.getVideoTracks()[0];
      if (!newTrack) return;

      stopProcessedVideo();
      const oldTracks = localStreamRef.current?.getVideoTracks() || [];
      oldTracks.forEach((t) => {
        t.stop();
        localStreamRef.current?.removeTrack(t);
      });
      localStreamRef.current?.addTrack(newTrack);
      newTrack.enabled = activeCall.isVideoEnabled;

      if (pcRef.current) {
        const sender =
          pcRef.current.getSenders().find((s) => s.track?.kind === 'video') ||
          pcRef.current.getTransceivers().find((t) => t.receiver.track.kind === 'video')?.sender;
        if (sender) {
          await sender.replaceTrack(newTrack);
        }
      }

      if (localStreamRef.current) {
        setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
      }
      setActiveCall((prev) => (prev ? { ...prev, facingMode: nextFacing } : null));
      void syncVideoEffectsPipeline(videoEffects);
    } catch {
      setCallError('Unable to switch camera on this device.');
    }
  }, [activeCall, stopProcessedVideo, stopScreenShareInternal, syncVideoEffectsPipeline, videoEffects]);

  useEffect(() => {
    return () => {
      cleanupMediaAndPeer();
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = null;
        remoteAudioRef.current = null;
      }
    };
  }, [cleanupMediaAndPeer]);

  return {
    activeCall,
    incomingCall,
    audioLevel,
    remoteAudioLevel,
    peerMediaState,
    audioInputDevices,
    audioOutputDevices,
    selectedAudioInputId,
    selectedAudioOutputId,
    callError,
    localStream,
    remoteStream,
    remoteVolume,
    videoEffects,
    floatingReactions,
    selfRaisedHand,
    peerRaisedHand,
    audioPrefs,
    dataSaverMode,
    callQualityStats,
    clearCallError: () => setCallError(null),
    startCall,
    answerIncomingCall,
    declineIncomingCall,
    endActiveCall,
    toggleMute,
    toggleHold,
    toggleSpeaker,
    setRemoteAudioVolume,
    switchAudioInputDevice,
    switchAudioOutputDevice,
    toggleVideo,
    toggleScreenShare,
    switchCamera,
    reconnectCall,
    updateVideoEffects,
    updateAudioPrefs,
    toggleDataSaverMode,
    sendCallReaction,
    toggleRaiseHand,
  };
}
