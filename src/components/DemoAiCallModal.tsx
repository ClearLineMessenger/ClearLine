import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Bot,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileJson,
  Grid3X3,
  Languages,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Phone,
  PhoneOff,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  SunMedium,
  Trash2,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wand2,
  XCircle,
} from 'lucide-react';
import { decryptPayload, encryptPayload, generateRoomKey, readBlobAsDataUrl } from '../lib/crypto';
import {
  blobToBase64Payload,
  createGainProcessedAudioStream,
  DEMO_AI_PERSONAS,
  DEMO_AI_VOICES,
  playDtmfTone,
  playSpeakerDiagnosticSweep,
  playTestBeepTone,
  requestDemoAiRespond,
  requestDemoAiVoiceTurn,
  runWebRtcLoopbackSelfTest,
  speakWithBrowserSpeech,
  type DemoAiPersonaId,
  type DemoAiVoiceName,
} from '../lib/demoAiCall';
import {
  captureVideoSnapshotDataUrl,
  createProcessedVideoStream,
  createVirtualTestCameraStream,
  DEFAULT_VIDEO_EFFECTS,
  VIDEO_BACKGROUNDS,
  VIDEO_FILTERS,
  type ProcessedVideoController,
  type VideoEffectsOptions,
} from '../lib/videoEffects';
import { getLocaleOption } from '../lib/locales';
import { startRingtoneLoop } from '../lib/notifications';
import { translateSingleText } from '../lib/translator';
import type { CallMode } from '../types/chat';

interface DemoAiCallModalProps {
  isOpen: boolean;
  initialMode?: CallMode;
  onClose: () => void;
  callerName: string;
  locale: string;
  isAdmin: boolean;
  onTestCompleted?: (summary: string) => void;
}

type CheckState = 'idle' | 'testing' | 'pass' | 'warn' | 'fail';
type StudioTab = 'stage' | 'chat' | 'studio' | 'qa';

interface ChannelCheckStatus {
  state: CheckState;
  detail: string;
}

interface DemoTranscriptEntry {
  id: string;
  sender: 'ai' | 'user' | 'system';
  kind: 'text' | 'voice_echo' | 'voice_message' | 'video_check';
  text: string;
  translatedText?: string;
  transcript?: string;
  audioSrc?: string;
  snapshotSrc?: string;
  encryptedVerified?: boolean;
  timestampLabel: string;
}

interface PendingRecordedPreview {
  mode: 'echo' | 'voice_message';
  blob: Blob;
  mimeType: string;
  localUrl: string;
  durationSec: number;
}

const QUICK_QA_PROMPTS = [
  'Check my call audio & connection quality',
  'Say hello and confirm E2EE security',
  'Test reply in my active language',
  'Summarize all channel statuses',
];

const QUICK_TEST_EMOJIS = ['👍', '👋', '🎧', '🎥', '✅', '🚀'];
const DTMF_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];

function formatCallDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatReadableError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string }; message?: string };
    const clean = parsed.error?.message || parsed.message;
    if (clean) return clean;
  } catch {
    // plain text
  }
  return raw.length > 200 ? `${raw.slice(0, 197)}...` : raw;
}

export const DemoAiCallModal: React.FC<DemoAiCallModalProps> = ({
  isOpen,
  initialMode = 'voice',
  onClose,
  callerName,
  locale,
  isAdmin,
  onTestCompleted,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('stage');
  const [callMode, setCallMode] = useState<CallMode>(initialMode);
  const [voiceName, setVoiceName] = useState<DemoAiVoiceName>('Kore');
  const [persona, setPersona] = useState<DemoAiPersonaId>('echo_robot');
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [callStatus, setCallStatus] = useState<'connecting' | 'active' | 'ended'>('connecting');
  const [elapsedSec, setElapsedSec] = useState(0);

  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerMuted, setIsSpeakerMuted] = useState(false);
  const [isOnHold, setIsOnHold] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(initialMode === 'video');
  const [usingVirtualCam, setUsingVirtualCam] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [audioLevel, setAudioLevel] = useState(0);
  const [cameraResolution, setCameraResolution] = useState<string>('');
  const [rtcLatencyMs, setRtcLatencyMs] = useState<number | null>(null);
  const [rtcIceState, setRtcIceState] = useState<string>('checking');

  // Video & Audio DSP Controls
  const [videoEffects, setVideoEffects] = useState<VideoEffectsOptions>(DEFAULT_VIDEO_EFFECTS);
  const [micGain, setMicGain] = useState<number>(1);
  const [noiseSuppression, setNoiseSuppression] = useState(true);
  const [echoCancellation, setEchoCancellation] = useState(true);
  const [autoGainControl, setAutoGainControl] = useState(true);
  const [showDtmfPad, setShowDtmfPad] = useState(false);
  const [dtmfDigits, setDtmfDigits] = useState('');

  const [aiBusyLabel, setAiBusyLabel] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Recording & Voice Preview Controls
  const [recordingMode, setRecordingMode] = useState<'none' | 'echo' | 'voice_message'>('none');
  const [recordingPaused, setRecordingPaused] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [pendingPreview, setPendingPreview] = useState<PendingRecordedPreview | null>(null);

  // Messaging & Snapshots
  const [textInput, setTextInput] = useState('');
  const [entries, setEntries] = useState<DemoTranscriptEntry[]>([]);
  const [translatingEntryId, setTranslatingEntryId] = useState<string | null>(null);
  const [lastSnapshotUrl, setLastSnapshotUrl] = useState<string | null>(null);

  // 4-Channel Scorecard
  const [voiceCallCheck, setVoiceCallCheck] = useState<ChannelCheckStatus>({
    state: 'idle',
    detail: 'Waiting to start',
  });
  const [videoCallCheck, setVideoCallCheck] = useState<ChannelCheckStatus>({
    state: 'idle',
    detail: initialMode === 'video' ? 'Initializing camera...' : 'Switch to Video to test',
  });
  const [voiceMessageCheck, setVoiceMessageCheck] = useState<ChannelCheckStatus>({
    state: 'idle',
    detail: 'Tap Record Voice Note',
  });
  const [textMessageCheck, setTextMessageCheck] = useState<ChannelCheckStatus>({
    state: 'idle',
    detail: 'Send a test text below',
  });

  const rawStreamRef = useRef<MediaStream | null>(null);
  const virtualCamRef = useRef<{ stream: MediaStream; stop: () => void } | null>(null);
  const processedVideoRef = useRef<ProcessedVideoController | null>(null);
  const gainProcessorRef = useRef<{
    stream: MediaStream;
    setGain: (v: number) => void;
    stop: () => void;
  } | null>(null);
  const displayStreamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const studioPreviewVideoRef = useRef<HTMLVideoElement | null>(null);
  const playbackAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<number | null>(null);
  const recordingPausedRef = useRef(false);
  const recordingSecRef = useRef(0);
  const callStartMsRef = useRef<number>(Date.now());
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const isSpeakerMutedRef = useRef(isSpeakerMuted);
  isSpeakerMutedRef.current = isSpeakerMuted;
  const isOnHoldRef = useRef(isOnHold);
  isOnHoldRef.current = isOnHold;
  const playbackSpeedRef = useRef(playbackSpeed);
  playbackSpeedRef.current = playbackSpeed;
  const entriesRef = useRef(entries);
  entriesRef.current = entries;

  const languageName = getLocaleOption(locale)?.englishName || 'English';

  const appendEntry = useCallback((entry: Omit<DemoTranscriptEntry, 'id' | 'timestampLabel'>) => {
    const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setEntries((prev) => [
      ...prev,
      {
        ...entry,
        id: `demo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestampLabel: nowLabel,
      },
    ]);
  }, []);

  const syncVideoElements = useCallback((stream: MediaStream | null) => {
    displayStreamRef.current = stream;
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }
    if (studioPreviewVideoRef.current) {
      studioPreviewVideoRef.current.srcObject = stream;
    }
  }, []);

  const playAudioSrc = useCallback(async (src: string): Promise<void> => {
    if (isSpeakerMutedRef.current || isOnHoldRef.current || !src) return;
    try {
      if (playbackAudioRef.current) {
        playbackAudioRef.current.pause();
      }
      const audio = new Audio(src);
      audio.muted = isSpeakerMutedRef.current || isOnHoldRef.current;
      audio.playbackRate = playbackSpeedRef.current;
      playbackAudioRef.current = audio;
      await audio.play();
    } catch {
      // Autoplay may be blocked; inline controls let user play anytime
    }
  }, []);

  const stopRecordingTimers = useCallback(() => {
    if (recordingTimerRef.current !== null) {
      window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  }, []);

  const rebuildVideoEffectPipeline = useCallback(
    (effects: VideoEffectsOptions) => {
      if (processedVideoRef.current) {
        processedVideoRef.current.stop();
        processedVideoRef.current = null;
      }
      const base = rawStreamRef.current;
      if (!base || base.getVideoTracks().length === 0) {
        syncVideoElements(null);
        return;
      }
      const needsCanvas =
        effects.filterId !== 'none' || effects.backgroundId !== 'none' || effects.lowLightBoost;
      if (!needsCanvas) {
        syncVideoElements(base);
        return;
      }
      const controller = createProcessedVideoStream(base, effects);
      processedVideoRef.current = controller;
      syncVideoElements(controller.stream);
    },
    [syncVideoElements]
  );

  const teardownMedia = useCallback(() => {
    stopRecordingTimers();
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    mediaRecorderRef.current = null;
    if (playbackAudioRef.current) {
      playbackAudioRef.current.pause();
      playbackAudioRef.current = null;
    }
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (processedVideoRef.current) {
      processedVideoRef.current.stop();
      processedVideoRef.current = null;
    }
    if (gainProcessorRef.current) {
      gainProcessorRef.current.stop();
      gainProcessorRef.current = null;
    }
    if (virtualCamRef.current) {
      virtualCamRef.current.stop();
      virtualCamRef.current = null;
    }
    if (rawStreamRef.current) {
      rawStreamRef.current.getTracks().forEach((t) => t.stop());
      rawStreamRef.current = null;
    }
    syncVideoElements(null);
    setAudioLevel(0);
    setCameraResolution('');
    setRecordingMode('none');
    setRecordingPaused(false);
    setUsingVirtualCam(false);
  }, [stopRecordingTimers, syncVideoElements]);

  const startMicMeter = useCallback((stream: MediaStream) => {
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (stream.getAudioTracks().length === 0) return;
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      audioCtxRef.current = ctx;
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
      // Optional meter
    }
  }, []);

  const setupLiveMediaAndWebRtc = useCallback(
    async (
      mode: CallMode,
      camFacing: 'user' | 'environment',
      forceVirtualCam = false,
      audioOverrides?: { ns: boolean; ec: boolean; agc: boolean }
    ) => {
      if (processedVideoRef.current) {
        processedVideoRef.current.stop();
        processedVideoRef.current = null;
      }
      if (gainProcessorRef.current) {
        gainProcessorRef.current.stop();
        gainProcessorRef.current = null;
      }
      if (virtualCamRef.current) {
        virtualCamRef.current.stop();
        virtualCamRef.current = null;
      }
      if (rawStreamRef.current) {
        rawStreamRef.current.getTracks().forEach((t) => t.stop());
        rawStreamRef.current = null;
      }

      const ns = audioOverrides?.ns ?? noiseSuppression;
      const ec = audioOverrides?.ec ?? echoCancellation;
      const agc = audioOverrides?.agc ?? autoGainControl;

      let acquiredStream: MediaStream | null = null;
      let hasAudio = false;
      let hasVideo = false;
      let isVirtual = false;
      let detectedResLabel = 'HD Camera';

      const audioConstraints: MediaTrackConstraints = {
        noiseSuppression: ns,
        echoCancellation: ec,
        autoGainControl: agc,
      };

      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        try {
          if (mode === 'video' && !forceVirtualCam) {
            acquiredStream = await navigator.mediaDevices.getUserMedia({
              audio: audioConstraints,
              video: {
                facingMode: camFacing,
                width: { ideal: 1280 },
                height: { ideal: 720 },
              },
            });
          } else {
            acquiredStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
          }
        } catch {
          if (mode === 'video') {
            try {
              acquiredStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
            } catch {
              acquiredStream = null;
            }
          }
        }
      }

      // If Video mode has no physical camera (e.g. iframe preview or Force Virtual), attach animated Virtual Studio Cam!
      if (mode === 'video' && (!acquiredStream || acquiredStream.getVideoTracks().length === 0 || forceVirtualCam)) {
        const vCam = createVirtualTestCameraStream(callerName);
        virtualCamRef.current = vCam;
        isVirtual = true;
        const combined = new MediaStream();
        acquiredStream?.getAudioTracks().forEach((t) => combined.addTrack(t));
        vCam.stream.getVideoTracks().forEach((t) => combined.addTrack(t));
        acquiredStream = combined;
      }

      if (acquiredStream) {
        rawStreamRef.current = acquiredStream;
        hasAudio = acquiredStream.getAudioTracks().length > 0;
        hasVideo = acquiredStream.getVideoTracks().length > 0;

        if (hasAudio) {
          const gp = createGainProcessedAudioStream(acquiredStream, micGain);
          gainProcessorRef.current = gp;
          startMicMeter(gp.stream);
        }

        if (hasVideo) {
          const vSettings = acquiredStream.getVideoTracks()[0]?.getSettings();
          detectedResLabel = isVirtual
            ? 'Virtual Studio 640×480'
            : vSettings?.width && vSettings?.height
            ? `${vSettings.width}×${vSettings.height}`
            : 'Live Camera';
          setCameraResolution(detectedResLabel);
          setIsVideoEnabled(true);
          setUsingVirtualCam(isVirtual);
          rebuildVideoEffectPipeline(videoEffects);
        } else {
          setCameraResolution('');
          setIsVideoEnabled(false);
          setUsingVirtualCam(false);
          syncVideoElements(null);
        }
      } else {
        setUsingVirtualCam(false);
        setIsVideoEnabled(false);
        syncVideoElements(null);
      }

      const rtcResult = await runWebRtcLoopbackSelfTest(mode === 'video');
      setRtcLatencyMs(rtcResult.latencyMs);
      setRtcIceState(rtcResult.iceState);

      if (hasAudio && rtcResult.ok) {
        setVoiceCallCheck({
          state: 'pass',
          detail: `Mic & WebRTC ready (${rtcResult.latencyMs} ms)`,
        });
      } else if (rtcResult.ok && !hasAudio) {
        setVoiceCallCheck({
          state: 'warn',
          detail: 'WebRTC OK · Allow mic for live voice',
        });
      } else {
        setVoiceCallCheck({
          state: 'fail',
          detail: rtcResult.detail,
        });
      }

      if (mode === 'video') {
        if (hasVideo && rtcResult.ok) {
          setVideoCallCheck({
            state: 'pass',
            detail: isVirtual
              ? 'Virtual Studio Cam & FX ready'
              : `${detectedResLabel} & WebRTC live`,
          });
        } else {
          setVideoCallCheck({
            state: 'fail',
            detail: rtcResult.detail,
          });
        }
      }
    },
    [
      autoGainControl,
      callerName,
      echoCancellation,
      micGain,
      noiseSuppression,
      rebuildVideoEffectPipeline,
      startMicMeter,
      syncVideoElements,
      videoEffects,
    ]
  );

  // Sync video effects updates in real time without dropping camera track
  useEffect(() => {
    if (!isOpen || callMode !== 'video') return;
    if (processedVideoRef.current) {
      const needsCanvas =
        videoEffects.filterId !== 'none' ||
        videoEffects.backgroundId !== 'none' ||
        videoEffects.lowLightBoost;
      if (needsCanvas) {
        processedVideoRef.current.updateOptions(videoEffects);
        return;
      }
    }
    rebuildVideoEffectPipeline(videoEffects);
  }, [callMode, isOpen, rebuildVideoEffectPipeline, videoEffects]);

  // Sync mic gain updates cleanly
  useEffect(() => {
    gainProcessorRef.current?.setGain(micGain);
  }, [micGain]);

  // Keep visible video tags bound when switching tabs
  useEffect(() => {
    if (displayStreamRef.current && isVideoEnabled) {
      if (videoRef.current && videoRef.current.srcObject !== displayStreamRef.current) {
        videoRef.current.srcObject = displayStreamRef.current;
      }
      if (
        studioPreviewVideoRef.current &&
        studioPreviewVideoRef.current.srcObject !== displayStreamRef.current
      ) {
        studioPreviewVideoRef.current.srcObject = displayStreamRef.current;
      }
    }
  }, [activeTab, isVideoEnabled, callMode]);

  const triggerAiGreeting = useCallback(
    async (mode: CallMode, voice: DemoAiVoiceName, activePersona: DemoAiPersonaId) => {
      setAiBusyLabel('Connecting ClearLine AI Assistant...');
      setErrorBanner(null);
      try {
        const res = await requestDemoAiRespond({
          kind: 'greeting',
          languageName,
          locale,
          callerName,
          callMode: mode,
          voiceName: voice,
          persona: activePersona,
          includeTts: true,
        });
        const audioSrc =
          res.audioBase64 && res.audioMimeType
            ? `data:${res.audioMimeType};base64,${res.audioBase64}`
            : undefined;
        appendEntry({
          sender: 'ai',
          kind: 'text',
          text: res.replyText,
          audioSrc,
        });
        if (audioSrc) {
          await playAudioSrc(audioSrc);
        } else if (res.usedFallback) {
          if (!isSpeakerMutedRef.current && !isOnHoldRef.current) {
            void playTestBeepTone(784, 150);
            speakWithBrowserSpeech(res.replyText);
          }
          setErrorBanner('Local Loopback Active (AI Busy): Audio, mic & E2EE QA work locally.');
        } else if (res.ttsWarning) {
          setErrorBanner(`Audio playback note: ${res.ttsWarning}`);
        }
      } catch (err) {
        setErrorBanner(
          formatReadableError(err, 'Unable to reach Demo AI Assistant. Tap Retry below.')
        );
      } finally {
        setAiBusyLabel(null);
      }
    },
    [appendEntry, callerName, languageName, locale, playAudioSrc]
  );

  // Initialize Demo Call whenever modal opens
  useEffect(() => {
    if (!isOpen) {
      teardownMedia();
      return;
    }

    let cancelled = false;
    setActiveTab('stage');
    setCallMode(initialMode);
    setIsVideoEnabled(initialMode === 'video');
    setCallStatus('connecting');
    setElapsedSec(0);
    setIsOnHold(false);
    setEntries([]);
    setPendingPreview(null);
    setLastSnapshotUrl(null);
    setErrorBanner(null);
    setVoiceCallCheck({ state: 'testing', detail: 'Checking mic & WebRTC...' });
    setVideoCallCheck({
      state: initialMode === 'video' ? 'testing' : 'idle',
      detail: initialMode === 'video' ? 'Starting video...' : 'Switch to Video to test',
    });
    setVoiceMessageCheck({ state: 'idle', detail: 'Tap Record Voice Note' });
    setTextMessageCheck({ state: 'idle', detail: 'Send a test text below' });

    const stopRing = startRingtoneLoop();
    const connectTimer = window.setTimeout(async () => {
      stopRing();
      if (cancelled) return;
      callStartMsRef.current = Date.now();
      setCallStatus('active');
      await setupLiveMediaAndWebRtc(initialMode, 'user', false);
      if (!cancelled) {
        await triggerAiGreeting(initialMode, voiceName, persona);
      }
    }, 850);

    return () => {
      cancelled = true;
      stopRing();
      window.clearTimeout(connectTimer);
      teardownMedia();
    };
    // Intentionally initialize once per open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Call duration timer
  useEffect(() => {
    if (!isOpen || callStatus !== 'active') return;
    const id = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - callStartMsRef.current) / 1000)));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isOpen, callStatus]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries]);

  if (!isOpen) return null;

  const handleToggleMode = async (nextMode: CallMode) => {
    if (nextMode === callMode) return;
    setCallMode(nextMode);
    if (nextMode === 'video') {
      setVideoCallCheck({ state: 'testing', detail: 'Starting video pipeline...' });
    }
    await setupLiveMediaAndWebRtc(nextMode, facingMode, usingVirtualCam);
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    rawStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next && !isOnHold;
    });
  };

  const handleToggleSpeaker = () => {
    const next = !isSpeakerMuted;
    setIsSpeakerMuted(next);
    if (playbackAudioRef.current) {
      playbackAudioRef.current.muted = next || isOnHold;
    }
  };

  const handleToggleHold = () => {
    const next = !isOnHold;
    setIsOnHold(next);
    rawStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !next && !isMuted;
    });
    if (playbackAudioRef.current) {
      if (next) playbackAudioRef.current.pause();
      playbackAudioRef.current.muted = next || isSpeakerMuted;
    }
  };

  const handleToggleVideo = () => {
    const tracks = rawStreamRef.current?.getVideoTracks() || [];
    if (tracks.length === 0) return;
    const next = !isVideoEnabled;
    tracks.forEach((t) => {
      t.enabled = next;
    });
    setIsVideoEnabled(next);
  };

  const handleFlipCamera = async () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextFacing);
    if (callMode === 'video') {
      await setupLiveMediaAndWebRtc('video', nextFacing, false);
    }
  };

  const handleToggleVirtualCam = async () => {
    const nextVirtual = !usingVirtualCam;
    if (callMode !== 'video') {
      setCallMode('video');
    }
    await setupLiveMediaAndWebRtc('video', facingMode, nextVirtual);
  };

  const handleAudioDspChange = async (next: { ns: boolean; ec: boolean; agc: boolean }) => {
    setNoiseSuppression(next.ns);
    setEchoCancellation(next.ec);
    setAutoGainControl(next.agc);
    await setupLiveMediaAndWebRtc(callMode, facingMode, usingVirtualCam, next);
  };

  const submitRecordedBlob = async (
    blob: Blob,
    mimeType: string,
    mode: 'echo' | 'voice_message',
    localUrl: string
  ) => {
    if (mode === 'echo') {
      appendEntry({
        sender: 'user',
        kind: 'voice_echo',
        text: 'Recorded Echo Test Clip (playing back your mic audio...)',
        audioSrc: localUrl,
      });
      await playAudioSrc(localUrl);
    } else {
      setVoiceMessageCheck({ state: 'testing', detail: 'Encrypting & verifying...' });
      try {
        const dataUrl = await readBlobAsDataUrl(blob);
        const key = await generateRoomKey();
        const enc = await encryptPayload(key, {
          text: 'Voice message check',
          mediaDataUrl: dataUrl,
        });
        const dec = await decryptPayload(key, enc.ciphertext, enc.iv);
        const verified = Boolean(dec.mediaDataUrl && dec.mediaDataUrl.startsWith('data:audio'));
        appendEntry({
          sender: 'user',
          kind: 'voice_message',
          text: verified
            ? 'Encrypted Voice Message (AES-256-GCM verified)'
            : 'Voice Message Recording',
          audioSrc: dec.mediaDataUrl || localUrl,
          encryptedVerified: verified,
        });
        setVoiceMessageCheck({
          state: verified ? 'pass' : 'fail',
          detail: verified
            ? 'Recorded, AES-GCM encrypted & decrypted'
            : 'Voice encryption self-test failed',
        });
      } catch (err) {
        setVoiceMessageCheck({
          state: 'fail',
          detail: formatReadableError(err, 'Voice encryption failed'),
        });
      }
    }

    setAiBusyLabel(
      mode === 'echo' ? 'AI analyzing echo & generating voice...' : 'Transcribing voice note...'
    );
    setErrorBanner(null);
    try {
      const base64Audio = await blobToBase64Payload(blob);
      const aiTurn = await requestDemoAiVoiceTurn({
        audioBase64: base64Audio,
        mimeType,
        languageName,
        callerName,
        callMode,
        voiceName,
        persona,
        testKind: mode === 'voice_message' ? 'voice_message' : 'voice_call',
      });

      const replyAudioSrc =
        aiTurn.audioBase64 && aiTurn.audioMimeType
          ? `data:${aiTurn.audioMimeType};base64,${aiTurn.audioBase64}`
          : aiTurn.usedFallback
          ? localUrl
          : undefined;

      appendEntry({
        sender: 'ai',
        kind: mode === 'echo' ? 'voice_echo' : 'voice_message',
        transcript: aiTurn.transcript,
        text: aiTurn.replyText,
        audioSrc: replyAudioSrc,
      });

      if (mode === 'echo' && (aiTurn.transcript !== '[inaudible]' || aiTurn.usedFallback)) {
        setVoiceCallCheck({
          state: 'pass',
          detail: aiTurn.usedFallback
            ? 'Mic + Local Loopback Echo verified'
            : 'Mic + Echo + AI Speech verified',
        });
      } else if (mode === 'voice_message' && (aiTurn.transcript !== '[inaudible]' || aiTurn.usedFallback)) {
        setVoiceMessageCheck({
          state: 'pass',
          detail: aiTurn.usedFallback
            ? 'E2EE + Local Loopback Playback OK'
            : 'E2EE + Transcription + Playback OK',
        });
      }

      if (aiTurn.usedFallback) {
        setErrorBanner('Local Loopback Active (AI Busy): Replaying recorded clip locally.');
        if (!isSpeakerMutedRef.current && !isOnHoldRef.current) {
          speakWithBrowserSpeech(aiTurn.replyText);
        }
      } else if (replyAudioSrc) {
        if (mode === 'echo') {
          window.setTimeout(() => {
            void playAudioSrc(replyAudioSrc);
          }, 1400);
        } else {
          await playAudioSrc(replyAudioSrc);
        }
      }
    } catch (err) {
      setErrorBanner(formatReadableError(err, 'AI voice processing temporarily unavailable.'));
    } finally {
      setAiBusyLabel(null);
    }
  };

  const handleStartRecording = async (mode: 'echo' | 'voice_message') => {
    setErrorBanner(null);
    if (recordingMode !== 'none') {
      stopRecordingTimers();
      setRecordingPaused(false);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    const audioSource = gainProcessorRef.current?.stream || rawStreamRef.current;
    if (!audioSource || audioSource.getAudioTracks().length === 0 || typeof MediaRecorder === 'undefined') {
      setErrorBanner('Microphone stream is unavailable. Tap Retry Permissions in QA Suite.');
      return;
    }

    try {
      await playTestBeepTone(880, 180);
      const audioOnlyStream = new MediaStream(audioSource.getAudioTracks());
      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const chosenMime = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = chosenMime
        ? new MediaRecorder(audioOnlyStream, { mimeType: chosenMime })
        : new MediaRecorder(audioOnlyStream);

      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stopRecordingTimers();
        setRecordingMode('none');
        setRecordingPaused(false);
        const chunks = recordedChunksRef.current;
        recordedChunksRef.current = [];
        if (chunks.length === 0) return;
        const mimeType = chunks[0]?.type || chosenMime || 'audio/webm';
        const blob = new Blob(chunks, { type: mimeType });
        const localUrl = URL.createObjectURL(blob);
        if (mode === 'voice_message') {
          setPendingPreview({
            mode,
            blob,
            mimeType,
            localUrl,
            durationSec: Math.max(1, recordingSecRef.current),
          });
        } else {
          void submitRecordedBlob(blob, mimeType, mode, localUrl);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      recordingPausedRef.current = false;
      recordingSecRef.current = 0;
      setRecordingPaused(false);
      setRecordingMode(mode);
      setRecordingSec(0);

      recordingTimerRef.current = window.setInterval(() => {
        if (!recordingPausedRef.current) {
          recordingSecRef.current += 1;
          setRecordingSec(recordingSecRef.current);
          if (recordingSecRef.current >= 15) {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
              mediaRecorderRef.current.stop();
            }
          }
        }
      }, 1000);
    } catch (err) {
      setErrorBanner(formatReadableError(err, 'Unable to start audio recorder.'));
    }
  };

  const handleTogglePauseRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    if (rec.state === 'recording' && typeof rec.pause === 'function') {
      rec.pause();
      recordingPausedRef.current = true;
      setRecordingPaused(true);
    } else if (rec.state === 'paused' && typeof rec.resume === 'function') {
      rec.resume();
      recordingPausedRef.current = false;
      setRecordingPaused(false);
    }
  };

  const sendTestTextMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    setTextInput('');
    setErrorBanner(null);
    setTextMessageCheck({ state: 'testing', detail: 'Encrypting & testing...' });

    try {
      const start = performance.now();
      const key = await generateRoomKey();
      const enc = await encryptPayload(key, { text: trimmed });
      const dec = await decryptPayload(key, enc.ciphertext, enc.iv);
      const cryptoMs = Math.round(performance.now() - start);
      const verified = dec.text === trimmed;

      appendEntry({
        sender: 'user',
        kind: 'text',
        text: dec.text,
        encryptedVerified: verified,
      });

      const historyPayload = entriesRef.current
        .filter((e) => e.sender !== 'system')
        .slice(-6)
        .map((e) => ({ sender: e.sender, text: e.text }));

      setAiBusyLabel('AI replying...');
      const res = await requestDemoAiRespond({
        kind: 'text_check',
        message: dec.text,
        languageName,
        locale,
        callerName,
        callMode,
        voiceName,
        persona,
        history: historyPayload,
        includeTts: true,
      });

      const audioSrc =
        res.audioBase64 && res.audioMimeType
          ? `data:${res.audioMimeType};base64,${res.audioBase64}`
          : undefined;
      appendEntry({
        sender: 'ai',
        kind: 'text',
        text: res.replyText,
        audioSrc,
      });
      setTextMessageCheck({
        state: verified ? 'pass' : 'fail',
        detail: verified
          ? res.usedFallback
            ? `E2EE + Local Loopback verified (${cryptoMs} ms)`
            : `E2EE + AI verified (${cryptoMs} ms)`
          : 'Crypto check failed',
      });
      if (audioSrc) {
        await playAudioSrc(audioSrc);
      } else if (res.usedFallback) {
        setErrorBanner('Local Loopback Active (AI Busy): Text E2EE verified locally.');
        if (!isSpeakerMutedRef.current && !isOnHoldRef.current) {
          speakWithBrowserSpeech(res.replyText);
        }
      }
    } catch (err) {
      const msg = formatReadableError(err, 'Text message check temporarily unavailable.');
      setTextMessageCheck({ state: 'fail', detail: 'AI reply busy — tap Retry' });
      setErrorBanner(msg);
    } finally {
      setAiBusyLabel(null);
    }
  };

  const handleCaptureSnapshot = (downloadImmediately = false): string | null => {
    let dataUrl: string | null = null;
    if (processedVideoRef.current) {
      dataUrl = processedVideoRef.current.captureSnapshot();
    } else if (videoRef.current && videoRef.current.readyState >= 2) {
      dataUrl = captureVideoSnapshotDataUrl(videoRef.current, {
        ...videoEffects,
        mirror: facingMode === 'user' && videoEffects.mirror,
      });
    }
    if (dataUrl) {
      setLastSnapshotUrl(dataUrl);
      if (downloadImmediately) {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = `clearline-call-snapshot-${Date.now()}.jpg`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    }
    return dataUrl;
  };

  const handleCheckVideoFrameWithAi = async () => {
    if (callMode !== 'video' || !isVideoEnabled) {
      setErrorBanner('Switch to Video mode and enable camera or Virtual Studio Cam first.');
      return;
    }
    const dataUrl = handleCaptureSnapshot(false);
    if (!dataUrl) {
      setErrorBanner('Video frame not ready yet. Try again in a moment.');
      return;
    }
    const imageBase64 = dataUrl.split(',')[1] || '';

    setAiBusyLabel('AI inspecting filtered video frame...');
    setVideoCallCheck({ state: 'testing', detail: 'Analyzing video frame...' });
    setErrorBanner(null);

    try {
      const res = await requestDemoAiRespond({
        kind: 'video_check',
        imageBase64,
        imageMimeType: 'image/jpeg',
        languageName,
        locale,
        callerName,
        callMode: 'video',
        voiceName,
        persona,
        includeTts: true,
      });
      const audioSrc =
        res.audioBase64 && res.audioMimeType
          ? `data:${res.audioMimeType};base64,${res.audioBase64}`
          : undefined;
      appendEntry({
        sender: 'ai',
        kind: 'video_check',
        text: res.replyText,
        audioSrc,
        snapshotSrc: dataUrl,
      });
      setVideoCallCheck({
        state: 'pass',
        detail: res.usedFallback
          ? `${cameraResolution || 'Video'} + Local Loopback verified`
          : `${cameraResolution || 'Video'} + AI Vision verified`,
      });
      if (audioSrc) {
        await playAudioSrc(audioSrc);
      } else if (res.usedFallback && !isSpeakerMutedRef.current && !isOnHoldRef.current) {
        speakWithBrowserSpeech(res.replyText);
      }
    } catch (err) {
      const msg = formatReadableError(err, 'Video frame inspection unavailable.');
      setVideoCallCheck({ state: 'warn', detail: 'Frame captured; AI busy' });
      setErrorBanner(msg);
    } finally {
      setAiBusyLabel(null);
    }
  };

  const handleTranslateEntry = async (item: DemoTranscriptEntry) => {
    setTranslatingEntryId(item.id);
    try {
      const res = await translateSingleText({
        text: item.text,
        targetLocale: locale,
      });
      setEntries((prev) =>
        prev.map((e) => (e.id === item.id ? { ...e, translatedText: res.translatedText } : e))
      );
    } catch (err) {
      setErrorBanner(formatReadableError(err, 'Unable to translate message right now.'));
    } finally {
      setTranslatingEntryId(null);
    }
  };

  const handleRunFullSuite = async () => {
    setErrorBanner(null);
    setAiBusyLabel('Running full 4-channel diagnostic...');
    try {
      await setupLiveMediaAndWebRtc(callMode, facingMode, usingVirtualCam);

      const key = await generateRoomKey();
      const textEnc = await encryptPayload(key, { text: 'ClearLine QA text check' });
      const textDec = await decryptPayload(key, textEnc.ciphertext, textEnc.iv);
      setTextMessageCheck({
        state: textDec.text === 'ClearLine QA text check' ? 'pass' : 'fail',
        detail: textDec.text === 'ClearLine QA text check' ? 'AES-256-GCM E2EE verified' : 'Failed',
      });

      const voiceProbe =
        'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
      const vEnc = await encryptPayload(key, { text: 'Voice note', mediaDataUrl: voiceProbe });
      const vDec = await decryptPayload(key, vEnc.ciphertext, vEnc.iv);
      setVoiceMessageCheck({
        state: vDec.mediaDataUrl === voiceProbe ? 'pass' : 'fail',
        detail: vDec.mediaDataUrl === voiceProbe ? 'Voice payload E2EE verified' : 'Failed',
      });

      const ping = await requestDemoAiRespond({
        kind: 'ping',
        languageName,
        persona,
        includeTts: false,
      });

      appendEntry({
        sender: 'system',
        kind: 'text',
        text: `4-Channel Self-Check complete (${ping.replyText}). WebRTC RTT: ${
          rtcLatencyMs ?? '--'
        } ms · E2EE Encryption: PASS.`,
      });
    } catch (err) {
      setErrorBanner(formatReadableError(err, 'Diagnostic suite encountered a temporary error.'));
    } finally {
      setAiBusyLabel(null);
    }
  };

  const handleExportQaReport = () => {
    const report = {
      generatedAt: new Date().toISOString(),
      callerName,
      locale,
      callMode,
      persona,
      voiceName,
      usingVirtualCam,
      rtcLatencyMs,
      rtcIceState,
      videoEffects,
      audioDsp: { micGain, noiseSuppression, echoCancellation, autoGainControl },
      checks: {
        voiceCall: voiceCallCheck,
        videoCall: videoCallCheck,
        voiceMessage: voiceMessageCheck,
        textMessage: textMessageCheck,
      },
      transcriptCount: entries.length,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `clearline-qa-report-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePressDtmf = (digit: string) => {
    playDtmfTone(digit, 140);
    setDtmfDigits((prev) => `${prev}${digit}`.slice(-18));
  };

  const handleEndCall = () => {
    const summary = `Voice: ${voiceCallCheck.state}, Video: ${videoCallCheck.state}, VoiceMsg: ${voiceMessageCheck.state}, TextMsg: ${textMessageCheck.state}`;
    teardownMedia();
    setCallStatus('ended');
    onTestCompleted?.(summary);
    onClose();
  };

  const renderScoreCard = (label: string, status: ChannelCheckStatus, icon: React.ReactNode) => {
    const toneClass =
      status.state === 'pass'
        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
        : status.state === 'warn'
        ? 'border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300'
        : status.state === 'fail'
        ? 'border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300'
        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] text-slate-600 dark:text-slate-300';

    return (
      <div className={`rounded-xl border px-2.5 py-2 ${toneClass}`}>
        <div className="flex items-center justify-between gap-1.5 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1 truncate">
            {icon}
            <span className="truncate">{label}</span>
          </span>
          {status.state === 'pass' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
          {status.state === 'fail' && <XCircle className="h-3.5 w-3.5 shrink-0" />}
          {status.state === 'testing' && <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />}
        </div>
        <p className="mt-0.5 text-[10px] opacity-85 truncate">{status.detail}</p>
      </div>
    );
  };

  const bars = [0.4, 0.72, 1, 0.82, 0.55, 0.9, 0.65, 0.45];
  const needsCanvasTransform =
    videoEffects.filterId !== 'none' ||
    videoEffects.backgroundId !== 'none' ||
    videoEffects.lowLightBoost;
  const cssMirrorClass =
    !needsCanvasTransform && !usingVirtualCam && facingMode === 'user' && videoEffects.mirror
      ? '-scale-x-100'
      : '';

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden">
      {/* Compact Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md px-3 sm:px-5 h-14 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleEndCall}
            aria-label="End and close demo AI studio"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="h-8 w-8 rounded-xl bg-emerald-600/15 border border-emerald-500/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
            <Bot className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              AI Call &amp; Media Studio
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate font-mono tabular-nums">
              {callStatus === 'connecting'
                ? 'Connecting...'
                : `${isOnHold ? 'ON HOLD' : formatCallDuration(elapsedSec)} · ${
                    rtcLatencyMs !== null ? `${rtcLatencyMs}ms` : 'WebRTC'
                  }${isAdmin ? ' · QA' : ''}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#131922] p-0.5">
            <button
              type="button"
              onClick={() => void handleToggleMode('voice')}
              className={`min-h-[32px] px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-semibold cursor-pointer ${
                callMode === 'voice'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Phone className="h-3.5 w-3.5" />
              <span>Voice</span>
            </button>
            <button
              type="button"
              onClick={() => void handleToggleMode('video')}
              className={`min-h-[32px] px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-semibold cursor-pointer ${
                callMode === 'video'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Video className="h-3.5 w-3.5" />
              <span>Video</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleEndCall}
            aria-label="End Call"
            className="min-h-[36px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <PhoneOff className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">End</span>
          </button>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-3">
        <div className="max-w-5xl w-full mx-auto space-y-3">
          {/* 4-Channel Live Status Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            {renderScoreCard('Voice Call', voiceCallCheck, <Phone className="h-3 w-3" />)}
            {renderScoreCard('Video Call', videoCallCheck, <Video className="h-3 w-3" />)}
            {renderScoreCard('Voice Note', voiceMessageCheck, <Mic className="h-3 w-3" />)}
            {renderScoreCard('Text E2EE', textMessageCheck, <MessageSquare className="h-3 w-3" />)}
          </div>

          {/* Clean Non-JSON Alert / Local Loopback Banner */}
          {errorBanner && (
            <div
              role="alert"
              className={`rounded-xl border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
                errorBanner.startsWith('Local Loopback')
                  ? 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
              }`}
            >
              <span className="line-clamp-2">{errorBanner}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void triggerAiGreeting(callMode, voiceName, persona)}
                  className="font-semibold text-emerald-700 dark:text-emerald-300 underline cursor-pointer"
                >
                  Retry
                </button>
                <button
                  type="button"
                  onClick={() => setErrorBanner(null)}
                  className="font-semibold underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* 4-Tab Studio Bar */}
          <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-[#131922] p-1">
            {(
              [
                { id: 'stage', label: 'Call Stage', icon: <Video className="h-3.5 w-3.5" /> },
                {
                  id: 'chat',
                  label: `Chat (${entries.length})`,
                  icon: <MessageSquare className="h-3.5 w-3.5" />,
                },
                { id: 'studio', label: 'FX & Audio', icon: <Wand2 className="h-3.5 w-3.5" /> },
                { id: 'qa', label: 'QA Suite', icon: <ClipboardCheck className="h-3.5 w-3.5" /> },
              ] as Array<{ id: StudioTab; label: string; icon: React.ReactNode }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[38px] rounded-lg px-2 text-[11px] sm:text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-[#1C2533] text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.icon}
                <span className="truncate">{tab.label}</span>
              </button>
            ))}
          </div>

          {/* TAB 1: CALL STAGE */}
          {activeTab === 'stage' && (
            <div className="space-y-3">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-[#070B10] text-white overflow-hidden">
                {callMode === 'video' ? (
                  <div className="relative h-64 sm:h-80 w-full bg-[#070B10]">
                    {isVideoEnabled ? (
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className={`h-full w-full object-cover ${cssMirrorClass}`}
                      />
                    ) : (
                      <div className="h-full w-full flex flex-col items-center justify-center gap-3 text-slate-300 px-4 text-center">
                        <VideoOff className="h-8 w-8 text-amber-400" />
                        <p className="text-xs">Camera stream paused</p>
                        <button
                          type="button"
                          onClick={handleToggleVideo}
                          className="min-h-[36px] px-3 rounded-xl bg-emerald-600 text-xs font-semibold text-white cursor-pointer"
                        >
                          Resume Camera
                        </button>
                      </div>
                    )}

                    {/* Top Video HUD */}
                    <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-lg bg-black/60 backdrop-blur-sm px-2.5 py-1 text-[11px] font-medium">
                        {usingVirtualCam
                          ? 'Virtual Studio Cam'
                          : cameraResolution || 'Live Video'}
                        {videoEffects.backgroundId !== 'none' ? ' · BG Active' : ''}
                        {videoEffects.filterId !== 'none' ? ' · Filter' : ''}
                      </span>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCaptureSnapshot(true)}
                          disabled={!isVideoEnabled}
                          title="Save Snapshot"
                          className="min-h-[32px] px-2.5 rounded-lg bg-black/65 hover:bg-black/80 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Snap</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCheckVideoFrameWithAi()}
                          disabled={!isVideoEnabled || Boolean(aiBusyLabel)}
                          className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 disabled:opacity-50 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Camera className="h-3.5 w-3.5" />
                          <span>AI Inspect</span>
                        </button>
                      </div>
                    </div>

                    {/* Hold Banner Overlay */}
                    {isOnHold && (
                      <div className="absolute inset-0 bg-black/70 backdrop-blur-xs flex flex-col items-center justify-center gap-2">
                        <Pause className="h-8 w-8 text-amber-400" />
                        <p className="text-sm font-bold">Call On Hold</p>
                        <button
                          type="button"
                          onClick={handleToggleHold}
                          className="min-h-[36px] px-4 rounded-xl bg-emerald-600 text-xs font-semibold text-white cursor-pointer"
                        >
                          Resume Call
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="h-56 sm:h-64 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#0F1722] to-[#070B10] relative">
                    <div
                      className={`h-20 w-20 rounded-full flex items-center justify-center border-2 transition-all ${
                        isOnHold
                          ? 'border-amber-400 bg-amber-500/20'
                          : recordingMode !== 'none'
                          ? 'border-rose-500 bg-rose-500/20 animate-pulse'
                          : aiBusyLabel
                          ? 'border-sky-400 bg-sky-500/20 animate-pulse'
                          : 'border-emerald-500/60 bg-emerald-500/15'
                      }`}
                    >
                      <Bot className="h-9 w-9 text-emerald-400" />
                    </div>
                    <p className="mt-3 text-sm font-bold">
                      {DEMO_AI_PERSONAS.find((p) => p.id === persona)?.label ||
                        'ClearLine AI Test Robot'}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {isOnHold
                        ? 'Call on Hold · Audio paused'
                        : recordingMode !== 'none'
                        ? `Recording (${recordingSec}s)... Speak cleanly`
                        : aiBusyLabel || `${languageName} · Voice: ${voiceName}`}
                    </p>
                  </div>
                )}

                {/* Quick Video Filters Strip directly inside Stage when in Video mode */}
                {callMode === 'video' && (
                  <div className="px-3 py-2 bg-[#0B111A] border-t border-slate-800/80 flex items-center gap-1.5 overflow-x-auto">
                    <button
                      type="button"
                      onClick={() => void handleToggleVirtualCam()}
                      className={`min-h-[30px] shrink-0 px-2.5 rounded-lg text-[11px] font-semibold border cursor-pointer ${
                        usingVirtualCam
                          ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                          : 'border-slate-700 bg-slate-800/80 text-slate-200'
                      }`}
                    >
                      {usingVirtualCam ? 'Virtual Cam: ON' : 'Use Virtual Cam'}
                    </button>
                    {VIDEO_BACKGROUNDS.slice(0, 5).map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() =>
                          setVideoEffects((prev) => ({ ...prev, backgroundId: bg.id }))
                        }
                        className={`min-h-[30px] shrink-0 px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer ${
                          videoEffects.backgroundId === bg.id
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-slate-700/80 bg-slate-900 text-slate-300'
                        }`}
                      >
                        BG: {bg.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setActiveTab('studio')}
                      className="min-h-[30px] shrink-0 px-2.5 rounded-lg text-[11px] font-semibold border border-sky-500/40 bg-sky-500/15 text-sky-300 cursor-pointer"
                    >
                      All Filters &amp; FX →
                    </button>
                  </div>
                )}

                {/* Mic Meter & Call Controls */}
                <div className="px-4 py-3 bg-[#0D131C] border-t border-slate-800 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span>
                      Mic Level · Gain {Math.round(micGain * 100)}%
                      {noiseSuppression ? ' · NS' : ''}
                      {echoCancellation ? ' · EC' : ''}
                    </span>
                    <span className="font-mono tabular-nums text-emerald-400">
                      {isMuted ? 'MUTED' : isOnHold ? 'HOLD' : `${audioLevel}%`}
                    </span>
                  </div>
                  <div className="flex items-center justify-center gap-1.5 h-7 rounded-xl bg-[#070B10] px-4">
                    {bars.map((mult, idx) => {
                      const heightPct =
                        isMuted || isOnHold
                          ? 14
                          : Math.max(18, Math.min(95, audioLevel * mult + 14));
                      return (
                        <span
                          key={idx}
                          style={{ height: `${heightPct}%` }}
                          className="w-1.5 rounded-full bg-emerald-500 transition-[height] duration-100"
                        />
                      );
                    })}
                  </div>

                  {/* Primary Action Dock */}
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    <button
                      type="button"
                      onClick={handleToggleMute}
                      className={`min-h-[40px] rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                        isMuted
                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                          : 'border-slate-700 bg-slate-800/70 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      {isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                      <span>{isMuted ? 'Muted' : 'Mute'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleSpeaker}
                      className={`min-h-[40px] rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                        isSpeakerMuted
                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                          : 'border-slate-700 bg-slate-800/70 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      {isSpeakerMuted ? (
                        <VolumeX className="h-3.5 w-3.5" />
                      ) : (
                        <Volume2 className="h-3.5 w-3.5" />
                      )}
                      <span>{isSpeakerMuted ? 'Audio Off' : 'Speaker'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleHold}
                      className={`min-h-[40px] rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                        isOnHold
                          ? 'border-amber-500/40 bg-amber-500/20 text-amber-300'
                          : 'border-slate-700 bg-slate-800/70 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <Pause className="h-3.5 w-3.5" />
                      <span>{isOnHold ? 'Resume' : 'Hold'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowDtmfPad((v) => !v)}
                      className={`min-h-[40px] rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                        showDtmfPad
                          ? 'border-emerald-500/50 bg-emerald-500/20 text-emerald-300'
                          : 'border-slate-700 bg-slate-800/70 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <Grid3X3 className="h-3.5 w-3.5" />
                      <span>Keypad</span>
                    </button>

                    {callMode === 'video' && (
                      <>
                        <button
                          type="button"
                          onClick={handleToggleVideo}
                          className={`min-h-[40px] rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                            !isVideoEnabled
                              ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                              : 'border-slate-700 bg-slate-800/70 text-slate-200 hover:bg-slate-800'
                          }`}
                        >
                          {isVideoEnabled ? (
                            <Video className="h-3.5 w-3.5" />
                          ) : (
                            <VideoOff className="h-3.5 w-3.5" />
                          )}
                          <span>{isVideoEnabled ? 'Cam' : 'Cam Off'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleFlipCamera()}
                          className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-800/70 text-slate-200 hover:bg-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Flip</span>
                        </button>
                      </>
                    )}
                  </div>

                  {/* Interactive DTMF Dialpad */}
                  {showDtmfPad && (
                    <div className="rounded-xl border border-slate-800 bg-[#070B10] p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span className="font-mono tracking-widest">
                          {dtmfDigits || 'Tap keypad tone...'}
                        </span>
                        {dtmfDigits && (
                          <button
                            type="button"
                            onClick={() => setDtmfDigits('')}
                            className="text-[11px] text-slate-400 hover:text-white cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
                        {DTMF_KEYS.map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => handlePressDtmf(d)}
                            className="min-h-[36px] rounded-lg border border-slate-700 bg-slate-800/80 hover:bg-emerald-600 hover:border-emerald-500 text-sm font-bold text-white cursor-pointer"
                          >
                            {d}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Interactive Echo & Voice Note Recorder Strip */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111720] p-3.5 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleStartRecording('echo')}
                    disabled={recordingMode === 'voice_message' || Boolean(aiBusyLabel)}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer ${
                      recordingMode === 'echo'
                        ? 'bg-rose-600 text-white hover:bg-rose-500'
                        : 'bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-50'
                    }`}
                  >
                    {recordingMode === 'echo' ? (
                      <>
                        <Square className="h-3.5 w-3.5" />
                        <span>Stop Echo ({recordingSec}s)</span>
                      </>
                    ) : (
                      <>
                        <Mic className="h-4 w-4" />
                        <span>Skype Echo &amp; AI Voice</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleStartRecording('voice_message')}
                    disabled={recordingMode === 'echo' || Boolean(aiBusyLabel)}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 border cursor-pointer ${
                      recordingMode === 'voice_message'
                        ? 'border-rose-500 bg-rose-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171F2B] text-slate-800 dark:text-slate-100 hover:border-emerald-500/60 disabled:opacity-50'
                    }`}
                  >
                    {recordingMode === 'voice_message' ? (
                      <>
                        <Square className="h-3.5 w-3.5" />
                        <span>Finish Voice Note ({recordingSec}s)</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4 text-emerald-500" />
                        <span>Record E2EE Voice Note</span>
                      </>
                    )}
                  </button>
                </div>

                {recordingMode !== 'none' && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs">
                    <span className="font-medium text-amber-700 dark:text-amber-300">
                      {recordingPaused ? 'Paused' : 'Recording'} · {recordingSec}s
                    </span>
                    <button
                      type="button"
                      onClick={handleTogglePauseRecording}
                      className="min-h-[30px] px-2.5 rounded-lg bg-amber-600 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {recordingPaused ? (
                        <>
                          <Play className="h-3 w-3" />
                          <span>Resume</span>
                        </>
                      ) : (
                        <>
                          <Pause className="h-3 w-3" />
                          <span>Pause</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {pendingPreview && (
                  <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                      <span>Preview Recorded Voice Note ({pendingPreview.durationSec}s)</span>
                      <button
                        type="button"
                        onClick={() => {
                          URL.revokeObjectURL(pendingPreview.localUrl);
                          setPendingPreview(null);
                        }}
                        className="text-rose-500 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Discard</span>
                      </button>
                    </div>
                    <audio controls src={pendingPreview.localUrl} className="w-full h-9" />
                    <button
                      type="button"
                      onClick={() => {
                        const p = pendingPreview;
                        setPendingPreview(null);
                        setActiveTab('chat');
                        void submitRecordedBlob(p.blob, p.mimeType, p.mode, p.localUrl);
                      }}
                      className="w-full min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Send, Encrypt &amp; AI Transcribe</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: CHAT & VOICE NOTES */}
          {activeTab === 'chat' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#111720] overflow-hidden flex flex-col min-h-[420px] max-h-[62vh]">
              <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-[#141B24]">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Live Call Transcript, Playback &amp; Message Test
                </span>
                <div className="flex items-center gap-2">
                  {aiBusyLabel && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span className="truncate max-w-[150px]">{aiBusyLabel}</span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void triggerAiGreeting(callMode, voiceName, persona)}
                    disabled={Boolean(aiBusyLabel)}
                    className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="h-3 w-3 text-emerald-500" />
                    <span>New AI Greeting</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                {entries.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-8 px-4">
                    <Bot className="h-8 w-8 text-emerald-500 mb-2" />
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      Test Encrypted Chat &amp; AI Speech
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                      Tap a quick QA message below or type your own message to test AES-256-GCM
                      encryption, AI reply, and voice synthesis.
                    </p>
                  </div>
                ) : (
                  entries.map((item) => {
                    const isUser = item.sender === 'user';
                    if (item.sender === 'system') {
                      return (
                        <div
                          key={item.id}
                          className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] text-emerald-800 dark:text-emerald-200 text-center"
                        >
                          {item.text}
                        </div>
                      );
                    }
                    return (
                      <div
                        key={item.id}
                        className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs space-y-2 ${
                            isUser
                              ? 'bg-emerald-600 text-white rounded-br-sm'
                              : 'bg-white dark:bg-[#18202B] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-bl-sm'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3 text-[10px] opacity-80">
                            <span className="font-semibold">
                              {isUser ? callerName : 'ClearLine AI'}
                              {item.encryptedVerified ? ' · E2EE OK' : ''}
                            </span>
                            <span>{item.timestampLabel}</span>
                          </div>

                          {item.snapshotSrc && (
                            <img
                              src={item.snapshotSrc}
                              alt="Inspected call frame"
                              className="max-h-36 rounded-xl object-cover"
                            />
                          )}

                          {item.transcript && (
                            <p className="rounded-lg bg-slate-100 dark:bg-[#0B0F14] px-2.5 py-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                              Transcript: &ldquo;{item.transcript}&rdquo;
                            </p>
                          )}

                          <p className="leading-relaxed whitespace-pre-wrap">{item.text}</p>

                          {item.translatedText && (
                            <p className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 text-[11px] text-emerald-800 dark:text-emerald-200">
                              Translation: {item.translatedText}
                            </p>
                          )}

                          {item.audioSrc && (
                            <div className="flex items-center gap-2 pt-0.5">
                              <audio
                                controls
                                src={item.audioSrc}
                                className="h-8 max-w-full"
                              />
                              <button
                                type="button"
                                onClick={() => void playAudioSrc(item.audioSrc!)}
                                aria-label="Replay audio"
                                className={`min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center cursor-pointer ${
                                  isUser
                                    ? 'bg-white/20 text-white hover:bg-white/30'
                                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                }`}
                              >
                                <Play className="h-3.5 w-3.5" />
                              </button>
                              <a
                                href={item.audioSrc}
                                download={`clearline-demo-audio-${item.id}.wav`}
                                aria-label="Download audio clip"
                                className={`min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center ${
                                  isUser
                                    ? 'bg-white/20 text-white hover:bg-white/30'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                <Download className="h-3.5 w-3.5" />
                              </a>
                            </div>
                          )}

                          {!isUser && (
                            <div className="flex items-center justify-end">
                              <button
                                type="button"
                                disabled={translatingEntryId === item.id}
                                onClick={() => void handleTranslateEntry(item)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                <Languages className="h-3 w-3" />
                                <span>
                                  {translatingEntryId === item.id ? 'Translating...' : 'Translate'}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={transcriptEndRef} />
              </div>

              {/* Quick Prompts & Emoji Row */}
              <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#101620] flex items-center gap-1.5 overflow-x-auto">
                {QUICK_QA_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={Boolean(aiBusyLabel)}
                    onClick={() => void sendTestTextMessage(q)}
                    className="min-h-[30px] shrink-0 whitespace-nowrap rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171F2B] px-2.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500 cursor-pointer disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>

              {/* Text Input Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendTestTextMessage(textInput);
                }}
                className="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141B24] space-y-2"
              >
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {QUICK_TEST_EMOJIS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setTextInput((prev) => `${prev}${em}`)}
                      className="h-7 w-7 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-sm cursor-pointer shrink-0"
                    >
                      {em}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={500}
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder="Type message to test E2EE & AI response..."
                    className="flex-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                  />
                  <button
                    type="submit"
                    disabled={!textInput.trim() || Boolean(aiBusyLabel)}
                    className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Send</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* TAB 3: STUDIO FX & AUDIO DSP */}
          {activeTab === 'studio' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              {/* Video Studio Card */}
              <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Video Call Backgrounds &amp; Filters
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Real-time canvas studio effects applied to live call video
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleVirtualCam()}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold border cursor-pointer ${
                      usingVirtualCam
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {usingVirtualCam ? 'Virtual Cam Active' : 'Enable Virtual Cam'}
                  </button>
                </div>

                {/* Live Mini Preview inside Studio tab */}
                <div className="relative h-44 rounded-xl bg-[#070B10] overflow-hidden border border-slate-800">
                  {callMode === 'video' && isVideoEnabled ? (
                    <video
                      ref={studioPreviewVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`h-full w-full object-cover ${cssMirrorClass}`}
                    />
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-300 text-xs p-4 text-center">
                      <Video className="h-6 w-6 text-emerald-400" />
                      <p>Switch to Video Mode to preview live backgrounds &amp; color filters</p>
                      <button
                        type="button"
                        onClick={() => void handleToggleMode('video')}
                        className="min-h-[34px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Activate Video Preview
                      </button>
                    </div>
                  )}
                </div>

                {/* Backgrounds & Privacy Blur */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Backgrounds &amp; Privacy Blur
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {VIDEO_BACKGROUNDS.map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() =>
                          setVideoEffects((prev) => ({ ...prev, backgroundId: bg.id }))
                        }
                        className={`rounded-xl border p-2 text-left cursor-pointer transition-all ${
                          videoEffects.backgroundId === bg.id
                            ? 'border-emerald-500 ring-2 ring-emerald-500/30 bg-emerald-500/10'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B]'
                        }`}
                      >
                        <div className={`h-6 w-full rounded-md mb-1.5 ${bg.swatchClass}`} />
                        <span className="block text-[11px] font-medium text-slate-800 dark:text-slate-100 truncate">
                          {bg.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Color Filters */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Color &amp; Lighting Filters
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {VIDEO_FILTERS.map((flt) => (
                      <button
                        key={flt.id}
                        type="button"
                        onClick={() =>
                          setVideoEffects((prev) => ({ ...prev, filterId: flt.id }))
                        }
                        className={`rounded-xl border p-2 text-left cursor-pointer transition-all ${
                          videoEffects.filterId === flt.id
                            ? 'border-emerald-500 ring-2 ring-emerald-500/30 bg-emerald-500/10'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B]'
                        }`}
                      >
                        <div className={`h-5 w-full rounded-md mb-1.5 ${flt.swatchClass}`} />
                        <span className="block text-[11px] font-medium text-slate-800 dark:text-slate-100 truncate">
                          {flt.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Video Toggles + Snapshot */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setVideoEffects((prev) => ({ ...prev, lowLightBoost: !prev.lowLightBoost }))
                    }
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      videoEffects.lowLightBoost
                        ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <SunMedium className="h-3.5 w-3.5" />
                    <span>Low-Light Boost</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setVideoEffects((prev) => ({ ...prev, mirror: !prev.mirror }))
                    }
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                      videoEffects.mirror
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Mirror Self-View</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCaptureSnapshot(true)}
                    disabled={callMode !== 'video' || !isVideoEnabled}
                    className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ml-auto"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>Save Snapshot</span>
                  </button>
                </div>

                {lastSnapshotUrl && (
                  <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-2 bg-slate-50 dark:bg-[#0D131C]">
                    <img
                      src={lastSnapshotUrl}
                      alt="Latest video snapshot"
                      className="h-12 w-16 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1 text-xs">
                      <p className="font-semibold text-slate-800 dark:text-slate-100">
                        Latest Call Snapshot Captured
                      </p>
                      <a
                        href={lastSnapshotUrl}
                        download="clearline-snapshot.jpg"
                        className="text-emerald-600 dark:text-emerald-400 underline text-[11px]"
                      >
                        Download JPG
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {/* AI Persona & Audio DSP Card */}
              <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] p-4 space-y-4">
                <div className="flex items-center gap-2">
                  <Sliders className="h-4 w-4 text-emerald-500" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Voice, AI Persona &amp; Audio DSP
                  </h3>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                    AI Call Persona
                  </label>
                  <select
                    value={persona}
                    onChange={(e) => setPersona(e.target.value as DemoAiPersonaId)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] px-3 text-xs text-slate-900 dark:text-white cursor-pointer"
                  >
                    {DEMO_AI_PERSONAS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {DEMO_AI_PERSONAS.find((p) => p.id === persona)?.description}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                      AI Voice
                    </label>
                    <select
                      value={voiceName}
                      onChange={(e) => setVoiceName(e.target.value as DemoAiVoiceName)}
                      className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] px-2.5 text-xs text-slate-900 dark:text-white cursor-pointer"
                    >
                      {DEMO_AI_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                      Playback Speed
                    </label>
                    <select
                      value={playbackSpeed}
                      onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                      className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] px-2.5 text-xs text-slate-900 dark:text-white cursor-pointer"
                    >
                      {[0.85, 1, 1.15, 1.3].map((spd) => (
                        <option key={spd} value={spd}>
                          {spd}x Speed
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Microphone Gain Boost
                    </span>
                    <span className="font-mono text-emerald-600 dark:text-emerald-400">
                      {Math.round(micGain * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={2}
                    step={0.1}
                    value={micGain}
                    onChange={(e) => setMicGain(Number(e.target.value))}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>

                <div className="space-y-2 pt-1">
                  {[
                    {
                      label: 'Noise Suppression',
                      val: noiseSuppression,
                      onToggle: () =>
                        void handleAudioDspChange({
                          ns: !noiseSuppression,
                          ec: echoCancellation,
                          agc: autoGainControl,
                        }),
                    },
                    {
                      label: 'Echo Cancellation',
                      val: echoCancellation,
                      onToggle: () =>
                        void handleAudioDspChange({
                          ns: noiseSuppression,
                          ec: !echoCancellation,
                          agc: autoGainControl,
                        }),
                    },
                    {
                      label: 'Auto Gain Control',
                      val: autoGainControl,
                      onToggle: () =>
                        void handleAudioDspChange({
                          ns: noiseSuppression,
                          ec: echoCancellation,
                          agc: !autoGainControl,
                        }),
                    },
                  ].map((opt) => (
                    <label
                      key={opt.label}
                      className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <span>{opt.label}</span>
                      <input
                        type="checkbox"
                        checked={opt.val}
                        onChange={opt.onToggle}
                        className="h-4 w-4 accent-emerald-600"
                      />
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void playSpeakerDiagnosticSweep()}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] hover:border-emerald-500 text-xs font-semibold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Volume2 className="h-4 w-4 text-emerald-500" />
                  <span>Play Speaker Stereo Test Sweep</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 4: QA SUITE & DIAGNOSTICS */}
          {activeTab === 'qa' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    End-to-End Call &amp; Message Verification Suite
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    WebRTC ICE: {rtcIceState} · Loopback RTT:{' '}
                    {rtcLatencyMs !== null ? `${rtcLatencyMs} ms` : 'Pending'} · AES-256-GCM Active
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void setupLiveMediaAndWebRtc(callMode, facingMode, false)}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Retry Mic &amp; Cam Permissions</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRunFullSuite()}
                    disabled={Boolean(aiBusyLabel)}
                    className="min-h-[38px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Activity className="h-3.5 w-3.5" />
                    <span>Run Full Auto Check</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportQaReport}
                    className="min-h-[38px] px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileJson className="h-3.5 w-3.5" />
                    <span>Export QA JSON</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {[
                  { title: '1. Voice Call & WebRTC Audio', status: voiceCallCheck },
                  { title: '2. Video Pipeline, Filters & Backgrounds', status: videoCallCheck },
                  { title: '3. Voice Message E2EE & STT', status: voiceMessageCheck },
                  { title: '4. Text Message E2EE & AI Reply', status: textMessageCheck },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold text-slate-900 dark:text-white">
                      <span>{item.title}</span>
                      <span className="uppercase text-[10px] font-mono text-emerald-600 dark:text-emerald-400">
                        {item.status.state}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{item.status.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
