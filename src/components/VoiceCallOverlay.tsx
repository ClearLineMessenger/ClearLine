import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Camera,
  ChevronDown,
  Hand,
  Headphones,
  Lock,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorOff,
  MonitorUp,
  Pause,
  Phone,
  PhoneOff,
  RefreshCw,
  RotateCcw,
  Scaling,
  Sliders,
  SmilePlus,
  Sparkles,
  SunMedium,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wand2,
  ZoomIn,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type {
  ActiveCallState,
  AudioProcessingPrefs,
  CallAudioDeviceOption,
  CallQualityStats,
  FloatingCallReaction,
  PeerMediaState,
} from '../hooks/useVoiceCall';
import {
  captureVideoSnapshotDataUrl,
  DEFAULT_VIDEO_EFFECTS,
  VIDEO_BACKGROUNDS,
  VIDEO_FILTERS,
  type VideoEffectsOptions,
} from '../lib/videoEffects';
import { AnimatedPresenceBadge } from './PresenceIndicator';
import { ProfileAvatar } from './ProfileMediaVisuals';
import type { VoiceCallSession } from '../types/chat';

interface VoiceCallOverlayProps {
  activeCall: ActiveCallState | null;
  incomingCall: (VoiceCallSession & { chatTitle: string }) | null;
  audioLevel: number;
  remoteAudioLevel?: number;
  peerMediaState?: PeerMediaState | null;
  audioInputDevices?: CallAudioDeviceOption[];
  audioOutputDevices?: CallAudioDeviceOption[];
  selectedAudioInputId?: string;
  selectedAudioOutputId?: string;
  callError: string | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  peerAvatarDataUrl?: string;
  peerPhotoURL?: string;
  peerPhotoFrameId?: string;
  peerPhotoFrameExpiresAtMs?: number;
  videoEffects?: VideoEffectsOptions;
  floatingReactions?: FloatingCallReaction[];
  selfRaisedHand?: boolean;
  peerRaisedHand?: boolean;
  audioPrefs?: AudioProcessingPrefs;
  dataSaverMode?: boolean;
  callQualityStats?: CallQualityStats;
  remoteVolume?: number;
  onChangeRemoteVolume?: (volume: number) => void;
  onSelectAudioInput?: (deviceId: string) => void;
  onSelectAudioOutput?: (deviceId: string) => void;
  onClearError: () => void;
  onAnswer: (options?: { startMuted?: boolean }) => void;
  onDecline: () => void;
  onEnd: () => void;
  onToggleMute: () => void;
  onToggleHold?: () => void;
  onToggleSpeaker: () => void;
  onToggleVideo: () => void;
  onToggleScreenShare?: () => void;
  onSwitchCamera: () => void;
  onReconnect?: () => void;
  onUpdateVideoEffects?: (next: VideoEffectsOptions) => void;
  onUpdateAudioPrefs?: (next: AudioProcessingPrefs) => void;
  onToggleDataSaver?: () => void;
  onSendReaction?: (emoji: string) => void;
  onToggleRaiseHand?: () => void;
}

const CALL_QUICK_REACTIONS = ['❤️', '😂', '👏', '🔥', '🎉', '👍'];

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const VoiceCallOverlay: React.FC<VoiceCallOverlayProps> = ({
  activeCall,
  incomingCall,
  audioLevel,
  remoteAudioLevel = 0,
  peerMediaState = null,
  audioInputDevices = [],
  audioOutputDevices = [],
  selectedAudioInputId = '',
  selectedAudioOutputId = '',
  callError,
  localStream,
  remoteStream,
  peerAvatarDataUrl,
  peerPhotoURL,
  peerPhotoFrameId,
  peerPhotoFrameExpiresAtMs,
  videoEffects = DEFAULT_VIDEO_EFFECTS,
  floatingReactions = [],
  selfRaisedHand = false,
  peerRaisedHand = false,
  audioPrefs = { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  dataSaverMode = false,
  callQualityStats,
  remoteVolume = 1,
  onChangeRemoteVolume,
  onSelectAudioInput,
  onSelectAudioOutput,
  onClearError,
  onAnswer,
  onDecline,
  onEnd,
  onToggleMute,
  onToggleHold,
  onToggleSpeaker,
  onToggleVideo,
  onToggleScreenShare,
  onSwitchCamera,
  onReconnect,
  onUpdateVideoEffects,
  onUpdateAudioPrefs,
  onToggleDataSaver,
  onSendReaction,
  onToggleRaiseHand,
}) => {
  const [elapsed, setElapsed] = useState(0);
  const [minimized, setMinimized] = useState(false);
  const [fullscreenDesktop, setFullscreenDesktop] = useState(false);
  const [showStudioDrawer, setShowStudioDrawer] = useState(false);
  const [studioTab, setStudioTab] = useState<'filters' | 'backgrounds' | 'audio'>('filters');
  const [showReactionBar, setShowReactionBar] = useState(false);
  const [showQualityPopover, setShowQualityPopover] = useState(false);
  const [hideChrome, setHideChrome] = useState(false);
  const [fitRemoteVideo, setFitRemoteVideo] = useState(false);
  const [swapVideoFeeds, setSwapVideoFeeds] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showQualityPopover) {
          setShowQualityPopover(false);
        } else if (showReactionBar) {
          setShowReactionBar(false);
        } else if (showStudioDrawer) {
          setShowStudioDrawer(false);
        } else if (fullscreenDesktop) {
          setFullscreenDesktop(false);
        } else if (activeCall && !minimized) {
          setMinimized(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showQualityPopover, showReactionBar, showStudioDrawer, fullscreenDesktop, activeCall, minimized]);

  useEffect(() => {
    if (!activeCall) {
      setMinimized(false);
      setFullscreenDesktop(false);
      setShowStudioDrawer(false);
      setShowReactionBar(false);
      setShowQualityPopover(false);
      setHideChrome(false);
      setSwapVideoFeeds(false);
    }
  }, [activeCall?.callId]);

  useEffect(() => {
    if (activeCall?.callMode === 'voice' && studioTab !== 'audio') {
      setStudioTab('audio');
    } else if (activeCall?.callMode === 'video' && studioTab === 'audio' && !showStudioDrawer) {
      setStudioTab('filters');
    }
  }, [activeCall?.callMode, showStudioDrawer, studioTab]);

  useEffect(() => {
    if (!activeCall || activeCall.status !== 'active') {
      setElapsed(0);
      return;
    }
    const update = () =>
      setElapsed(Math.max(0, Math.floor((Date.now() - activeCall.startedAtMs) / 1000)));
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [activeCall]);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [
    localStream,
    activeCall?.callId,
    minimized,
    fullscreenDesktop,
    swapVideoFeeds,
    activeCall?.isVideoEnabled,
    activeCall?.isScreenSharing,
  ]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
      remoteVideoRef.current.volume = Math.max(0, Math.min(1, remoteVolume));
    }
  }, [remoteStream, remoteVolume, activeCall?.callId, minimized, fullscreenDesktop, swapVideoFeeds]);

  if (callError && !activeCall && !incomingCall) {
    return (
      <div className="fixed top-4 right-4 z-50 max-w-sm rounded-2xl border border-rose-500/30 bg-white dark:bg-[#131922] p-4 shadow-xl">
        <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{callError}</p>
        <button
          type="button"
          onClick={onClearError}
          className="mt-2 text-xs font-medium text-slate-600 dark:text-slate-300 underline cursor-pointer"
        >
          Dismiss
        </button>
      </div>
    );
  }

  // Incoming Call Banner (WhatsApp dark emerald call card)
  if (incomingCall && !activeCall) {
    const isIncomingVideo = incomingCall.callMode === 'video';
    const callerDisplay = incomingCall.callerName || incomingCall.chatTitle || 'ClearLine Caller';
    return (
      <div
        role="dialog"
        aria-modal="false"
        aria-label="Incoming call"
        className="fixed inset-x-3 top-3 sm:inset-x-auto sm:right-6 sm:top-5 sm:w-[390px] z-50 rounded-3xl border border-[#25D366]/35 bg-[#111B21]/95 backdrop-blur-xl text-white p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="relative h-14 w-14 shrink-0">
            <ProfileAvatar
              avatarDataUrl={peerAvatarDataUrl}
              photoURL={peerPhotoURL}
              displayName={callerDisplay}
              photoFrameId={peerPhotoFrameId}
              photoFrameExpiresAtMs={peerPhotoFrameExpiresAtMs}
              className="h-14 w-14 rounded-full border border-[#25D366]/55"
              textClassName="text-base font-bold"
              iconClassName="h-6 w-6"
              emojiClassName="text-2xl leading-none"
              fallbackBgClassName="bg-[#005C4B] text-white"
            />
            {!prefersReducedMotion && (
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-full border-2 border-[#25D366]/60 animate-ping"
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#25D366] flex items-center gap-1.5">
              {isIncomingVideo ? (
                <Video className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Phone className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>WhatsApp-style {isIncomingVideo ? 'Video Call' : 'Voice Call'}</span>
            </p>
            <h3 className="mt-0.5 text-lg font-bold text-white truncate">{callerDisplay}</h3>
            <p className="text-xs text-slate-300 truncate flex items-center gap-1">
              <Lock className="h-3 w-3 text-[#25D366] shrink-0" />
              <span>{incomingCall.chatTitle} · End-to-end encrypted</span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onDecline}
            aria-label="Decline call"
            className="flex-1 min-h-[48px] rounded-full bg-[#EA0038] hover:bg-rose-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md"
          >
            <PhoneOff className="h-4 w-4 shrink-0" />
            <span>Decline</span>
          </button>
          <button
            type="button"
            onClick={() => onAnswer({ startMuted: true })}
            aria-label="Accept call with microphone muted"
            title="Answer Muted"
            className="min-h-[48px] min-w-[48px] px-3 rounded-full bg-[#1F2C34] hover:bg-[#2A3942] border border-white/15 text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-md shrink-0"
          >
            <MicOff className="h-4 w-4 shrink-0" />
            <span className="sr-only sm:not-sr-only">Muted</span>
          </button>
          <button
            type="button"
            onClick={() => onAnswer()}
            aria-label={isIncomingVideo ? 'Answer video call' : 'Answer voice call'}
            className="flex-1 min-h-[48px] rounded-full bg-[#00A884] hover:bg-[#25D366] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md"
          >
            {isIncomingVideo ? (
              <Video className="h-4 w-4 shrink-0" />
            ) : (
              <Phone className="h-4 w-4 shrink-0" />
            )}
            <span>Accept</span>
          </button>
        </div>
      </div>
    );
  }

  if (!activeCall) return null;

  const isVideoCall = activeCall.callMode === 'video';
  const hasRemoteVideo = Boolean(remoteStream && remoteStream.getVideoTracks().length > 0);
  const hasLocalVideo = Boolean(localStream && localStream.getVideoTracks().length > 0);
  const showVideoStage = isVideoCall || hasRemoteVideo || activeCall.isScreenSharing;

  const needsCanvasTransform =
    videoEffects.filterId !== 'none' ||
    videoEffects.backgroundId !== 'none' ||
    videoEffects.lowLightBoost ||
    videoEffects.touchUp ||
    (videoEffects.zoom ?? 1) !== 1;

  const hasAnyVideoEffect =
    videoEffects.filterId !== 'none' ||
    videoEffects.backgroundId !== 'none' ||
    videoEffects.lowLightBoost ||
    videoEffects.touchUp ||
    (videoEffects.zoom ?? 1) !== 1;

  const chromeHidden =
    hideChrome &&
    showVideoStage &&
    !showStudioDrawer &&
    !showReactionBar &&
    !showQualityPopover &&
    !activeCall.isOnHold &&
    !callError;

  const selfViewMirrorClass =
    !activeCall.isScreenSharing &&
    !needsCanvasTransform &&
    activeCall.facingMode === 'user' &&
    videoEffects.mirror
      ? '-scale-x-100'
      : '';

  const statusText = activeCall.isOnHold
    ? 'Call on Hold'
    : activeCall.direction === 'loopback'
    ? activeCall.status === 'active'
      ? `${isVideoCall ? 'Camera Preview' : 'Audio Check'} · ${formatDuration(elapsed)}`
      : 'Starting check...'
    : activeCall.status === 'ringing'
    ? activeCall.direction === 'outgoing'
      ? 'Calling...'
      : 'Connecting...'
    : callQualityStats?.connectionState === 'reconnecting'
    ? `Reconnecting... ${formatDuration(elapsed)}`
    : callQualityStats?.connectionState === 'disconnected' ||
      callQualityStats?.connectionState === 'failed'
    ? 'Connection paused · Tap Reconnect'
    : formatDuration(elapsed);

  const handleDownloadSnapshot = () => {
    const targetVideo = localVideoRef.current || remoteVideoRef.current;
    if (!targetVideo || targetVideo.readyState < 2) return;
    const dataUrl = captureVideoSnapshotDataUrl(targetVideo, videoEffects);
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `clearline-call-${Date.now()}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSelectStudioTab = (tab: 'filters' | 'backgrounds' | 'audio') => {
    if (showStudioDrawer && studioTab === tab) {
      setShowStudioDrawer(false);
    } else {
      setStudioTab(tab);
      setShowStudioDrawer(true);
      setShowReactionBar(false);
    }
  };

  // Minimized WhatsApp Emerald Top Banner (lets you chat effortlessly during a call)
  if (minimized) {
    return (
      <div
        role="region"
        aria-label="Active call bar"
        className="fixed inset-x-3 top-2.5 sm:inset-x-auto sm:right-5 sm:top-3 sm:w-[390px] z-50 rounded-2xl bg-[#008069] text-white shadow-2xl border border-[#25D366]/40 px-3 py-2 flex items-center justify-between gap-2.5"
      >
        <button
          type="button"
          onClick={() => setMinimized(false)}
          aria-label="Return to full call screen"
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer rounded-xl py-0.5 pr-1 hover:bg-white/10 transition-colors"
        >
          <div className="relative h-9 w-9 shrink-0">
            <ProfileAvatar
              avatarDataUrl={peerAvatarDataUrl}
              photoURL={peerPhotoURL}
              displayName={activeCall.chatTitle}
              photoFrameId={peerPhotoFrameId}
              photoFrameExpiresAtMs={peerPhotoFrameExpiresAtMs}
              showFrameEmblem={false}
              className="h-9 w-9 rounded-full border border-white/40"
              textClassName="text-xs font-bold"
              iconClassName="h-4 w-4"
              emojiClassName="text-base leading-none"
              fallbackBgClassName="bg-[#005C4B] text-white"
            />
            <AnimatedPresenceBadge
              presence="online"
              isWatching={hasRemoteVideo || activeCall.isScreenSharing}
              size="sm"
              ringClassName="ring-[#008069]"
              className="absolute -bottom-0.5 -right-0.5"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold truncate">
              {activeCall.chatTitle}
              {activeCall.isScreenSharing ? ' · Sharing Screen' : ''}
            </p>
            <p className="text-[11px] text-emerald-100 font-mono tabular-nums truncate">
              {statusText} · Tap to return
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={activeCall.isMuted ? 'Unmute microphone' : 'Mute microphone'}
            className={`min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              activeCall.isMuted
                ? 'bg-white text-[#008069]'
                : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            {activeCall.isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onEnd}
            aria-label="End call"
            className="min-h-[40px] min-w-[40px] rounded-full bg-[#EA0038] hover:bg-rose-500 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <PhoneOff className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  const effectiveRemoteLevel =
    activeCall.direction === 'loopback' ? audioLevel : Math.max(remoteAudioLevel, audioLevel * 0.35);

  const pulseScale =
    activeCall.isOnHold || (activeCall.isMuted && activeCall.direction === 'loopback')
      ? 1
      : 1 + Math.min(0.24, Math.max(0, effectiveRemoteLevel / 340));

  const raisedHandLabel =
    selfRaisedHand && peerRaisedHand
      ? `You and ${activeCall.chatTitle} raised hands`
      : selfRaisedHand
      ? 'You raised your hand'
      : `${activeCall.chatTitle} raised hand`;

  return (
    <>
      <div
        aria-hidden="true"
        onClick={() => !fullscreenDesktop && setMinimized(true)}
        className="hidden sm:block fixed inset-0 z-40 bg-black/75 backdrop-blur-xs"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${isVideoCall ? 'Video' : 'Voice'} call with ${activeCall.chatTitle}`}
        className={`fixed z-50 flex flex-col bg-[#0B141A] text-white overflow-hidden transition-all ${
          fullscreenDesktop
            ? 'inset-0'
            : 'inset-0 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-[92vw] sm:max-w-3xl sm:h-[88dvh] sm:max-h-[780px] sm:rounded-3xl sm:border sm:border-white/15 sm:shadow-2xl'
        }`}
      >
        {/* Top WhatsApp Call Header */}
        <div
          className={`relative z-20 px-3 sm:px-5 pt-3 pb-2 flex items-center justify-between gap-2 bg-gradient-to-b from-black/75 via-black/40 to-transparent shrink-0 transition-opacity duration-200 ${
            chromeHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={() => setMinimized(true)}
            aria-label="Minimize call to keep chatting"
            title="Minimize call and return to chat"
            className="min-h-[44px] px-3 rounded-full bg-white/12 hover:bg-white/20 backdrop-blur-md text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ChevronDown className="h-4 w-4" />
            <span className="hidden sm:inline">Chat</span>
          </button>

          <div className="text-center min-w-0 px-2">
            <div className="inline-flex items-center justify-center gap-1.5 flex-wrap">
              <p className="text-[11px] font-medium text-[#25D366] inline-flex items-center gap-1">
                <Lock className="h-3 w-3 shrink-0" />
                <span>End-to-end encrypted</span>
              </p>
              {activeCall.status === 'active' && (
                <button
                  type="button"
                  onClick={() => setShowQualityPopover((v) => !v)}
                  aria-label={`Call signal: ${callQualityStats?.signalQuality || 'good'}. Tap for network details`}
                  aria-expanded={showQualityPopover}
                  title="Tap for live network & WebRTC stats"
                  className="inline-flex items-center gap-1 min-h-[28px] px-2 py-0.5 rounded-full bg-white/12 hover:bg-white/20 transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-end gap-[2px] h-3.5">
                    {[1, 2, 3, 4].map((bar) => {
                      const q = callQualityStats?.signalQuality || 'good';
                      const filledBars =
                        q === 'excellent' ? 4 : q === 'good' ? 3 : q === 'fair' ? 2 : 1;
                      const activeColor =
                        q === 'poor'
                          ? 'bg-rose-400'
                          : q === 'fair'
                          ? 'bg-amber-400'
                          : 'bg-[#25D366]';
                      return (
                        <span
                          key={bar}
                          style={{ height: `${bar * 2 + 2}px` }}
                          className={`w-[2.5px] rounded-full ${
                            bar <= filledBars ? activeColor : 'bg-white/25'
                          }`}
                        />
                      );
                    })}
                  </span>
                  {dataSaverMode ? (
                    <span className="text-[9px] font-bold tracking-wide text-amber-300">
                      SAVER
                    </span>
                  ) : callQualityStats?.isHd ? (
                    <span className="text-[9px] font-bold tracking-wide text-[#25D366]">
                      HD
                    </span>
                  ) : null}
                  {callQualityStats?.rttMs !== null && callQualityStats?.rttMs !== undefined ? (
                    <span className="hidden sm:inline text-[9px] font-mono text-slate-200">
                      {callQualityStats.rttMs}ms
                    </span>
                  ) : null}
                </button>
              )}
            </div>
            {showVideoStage && (
              <p className="text-xs sm:text-sm font-semibold text-white truncate">
                {activeCall.chatTitle} ·{' '}
                <span className="font-mono tabular-nums text-emerald-200">{statusText}</span>
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {hasRemoteVideo && (
              <button
                type="button"
                onClick={() => setFitRemoteVideo((v) => !v)}
                aria-label={fitRemoteVideo ? 'Fill video frame' : 'Fit full video'}
                title={fitRemoteVideo ? 'Fill Frame' : 'Fit Full Video'}
                className={`min-h-[44px] min-w-[44px] rounded-full backdrop-blur-md text-white flex items-center justify-center cursor-pointer transition-colors ${
                  fitRemoteVideo ? 'bg-[#00A884] text-white' : 'bg-white/12 hover:bg-white/20'
                }`}
              >
                <Scaling className="h-4 w-4" />
              </button>
            )}
            {showVideoStage && hasLocalVideo && (
              <button
                type="button"
                onClick={handleDownloadSnapshot}
                aria-label="Save video call snapshot"
                title="Save Snapshot"
                className="min-h-[44px] min-w-[44px] rounded-full bg-white/12 hover:bg-white/20 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
              >
                <Camera className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setFullscreenDesktop((v) => !v)}
              aria-label={fullscreenDesktop ? 'Exit full screen' : 'Full screen'}
              title={fullscreenDesktop ? 'Windowed' : 'Full Screen'}
              className="hidden sm:flex min-h-[44px] min-w-[44px] rounded-full bg-white/12 hover:bg-white/20 backdrop-blur-md text-white items-center justify-center cursor-pointer"
            >
              {fullscreenDesktop ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Expandable Live Network & Call Telemetry Popover */}
        {showQualityPopover && activeCall.status === 'active' && (
          <div className="relative z-30 mx-auto w-[92%] max-w-sm mt-1 rounded-2xl border border-white/15 bg-[#111B21]/95 backdrop-blur-xl p-3 text-xs text-white shadow-2xl space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#25D366] inline-flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5" />
                <span>Live Call Quality ({(callQualityStats?.signalQuality || 'good').toUpperCase()})</span>
              </span>
              <button
                type="button"
                onClick={() => setShowQualityPopover(false)}
                className="min-h-[28px] px-2 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] font-mono">
              <div className="flex justify-between text-slate-300">
                <span>Latency</span>
                <span className="text-white">
                  {callQualityStats?.rttMs !== null && callQualityStats?.rttMs !== undefined
                    ? `${callQualityStats.rttMs} ms`
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Packet Loss</span>
                <span className="text-white">
                  {callQualityStats?.packetLossPct !== null &&
                  callQualityStats?.packetLossPct !== undefined
                    ? `${callQualityStats.packetLossPct}%`
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Jitter</span>
                <span className="text-white">
                  {callQualityStats?.jitterMs !== null && callQualityStats?.jitterMs !== undefined
                    ? `${callQualityStats.jitterMs} ms`
                    : '—'}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Bitrate</span>
                <span className="text-white">
                  {callQualityStats?.bitrateKbps ? `${callQualityStats.bitrateKbps} kbps` : '—'}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Video</span>
                <span className="text-white">
                  {callQualityStats?.resolution
                    ? `${callQualityStats.resolution}${callQualityStats.fps ? `@${callQualityStats.fps}` : ''}`
                    : 'Audio Only'}
                </span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Route</span>
                <span className="text-[#25D366]">
                  {activeCall.direction === 'loopback'
                    ? 'Loopback'
                    : callQualityStats?.transportPath === 'relay'
                    ? 'TURN Relay'
                    : callQualityStats?.transportPath === 'direct'
                    ? 'P2P Direct'
                    : 'Connecting'}
                </span>
              </div>
            </div>
            {onReconnect && activeCall.direction !== 'loopback' && (
              <button
                type="button"
                onClick={() => {
                  onReconnect();
                  setShowQualityPopover(false);
                }}
                className="w-full min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh Connection (ICE Restart)</span>
              </button>
            )}
          </div>
        )}

        {/* Center Stage: Video Feed OR Voice Avatar Ring */}
        <div
          onClick={() => {
            if (showVideoStage && !showStudioDrawer && !showReactionBar && !showQualityPopover) {
              setHideChrome((v) => !v);
            }
          }}
          className="relative flex-1 min-h-0 flex flex-col items-center justify-center overflow-hidden"
        >
          {/* Active Screen Share Banner */}
          {activeCall.isScreenSharing && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="absolute top-3 left-1/2 -translate-x-1/2 z-20 rounded-full bg-[#008069]/95 border border-emerald-300/40 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xl flex items-center gap-2.5 whitespace-nowrap"
            >
              <MonitorUp className="h-3.5 w-3.5 text-emerald-200 shrink-0" />
              <span>Sharing your screen</span>
              {onToggleScreenShare && (
                <button
                  type="button"
                  onClick={() => void onToggleScreenShare()}
                  className="rounded-full bg-white text-[#008069] px-2.5 py-0.5 text-[11px] font-bold hover:bg-emerald-50 cursor-pointer"
                >
                  Stop
                </button>
              )}
            </div>
          )}

          {/* Peer Media Status Pills (Muted / On Hold / Camera Off) */}
          {(peerMediaState?.isOnHold ||
            peerMediaState?.isMuted ||
            (showVideoStage && peerMediaState && !peerMediaState.isVideoEnabled)) && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`absolute ${
                activeCall.isScreenSharing ? 'top-14' : 'top-3'
              } left-3 z-20 flex flex-wrap items-center gap-1.5`}
            >
              {peerMediaState?.isOnHold && (
                <span className="rounded-full bg-amber-500/90 text-slate-950 px-2.5 py-1 text-[11px] font-bold inline-flex items-center gap-1 shadow">
                  <Pause className="h-3 w-3" />
                  <span>Peer paused call</span>
                </span>
              )}
              {peerMediaState?.isMuted && (
                <span className="rounded-full bg-black/70 border border-white/15 text-slate-100 px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1 shadow">
                  <MicOff className="h-3 w-3 text-rose-400" />
                  <span>Peer muted</span>
                </span>
              )}
              {showVideoStage && peerMediaState && !peerMediaState.isVideoEnabled && (
                <span className="rounded-full bg-black/70 border border-white/15 text-slate-100 px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1 shadow">
                  <VideoOff className="h-3 w-3 text-slate-300" />
                  <span>Camera off</span>
                </span>
              )}
            </div>
          )}

          {/* Raised Hand Indicator */}
          {(selfRaisedHand || peerRaisedHand) && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`absolute ${
                activeCall.isScreenSharing ? 'top-14' : 'top-3'
              } left-1/2 -translate-x-1/2 z-20 rounded-full bg-[#1F2C34]/95 border border-amber-400/50 px-3.5 py-1.5 text-xs font-semibold text-amber-200 shadow-lg flex items-center gap-2 whitespace-nowrap`}
            >
              <span aria-hidden="true">✋</span>
              <span>{raisedHandLabel}</span>
            </div>
          )}

          {/* Live Floating Call Reactions */}
          <div
            aria-live="polite"
            className="pointer-events-none absolute inset-x-4 bottom-8 z-30 flex justify-center overflow-visible"
          >
            <AnimatePresence>
              {floatingReactions.map((rx, index) => {
                const offsetX = ((index % 5) - 2) * 34;
                return (
                  <motion.div
                    key={rx.id}
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: 20, scale: 0.65, x: offsetX }
                    }
                    animate={
                      prefersReducedMotion
                        ? { opacity: 1 }
                        : { opacity: [0, 1, 1, 0], y: -155, scale: [0.85, 1.2, 1.05, 0.9], x: offsetX }
                    }
                    exit={{ opacity: 0 }}
                    transition={{ duration: prefersReducedMotion ? 0.2 : 2.5, ease: 'easeOut' }}
                    className="absolute bottom-0 flex flex-col items-center gap-0.5"
                  >
                    <span className="text-4xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]">
                      {rx.emoji}
                    </span>
                    <span className="rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white whitespace-nowrap">
                      {rx.fromSelf ? 'You' : rx.senderName}
                    </span>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>

          {showVideoStage ? (
            <div className="absolute inset-0 bg-[#060B10]">
              {activeCall.direction === 'loopback' && hasLocalVideo && activeCall.isVideoEnabled ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`h-full w-full ${
                    activeCall.isScreenSharing ? 'object-contain' : 'object-cover'
                  } ${selfViewMirrorClass}`}
                />
              ) : swapVideoFeeds && hasLocalVideo && activeCall.isVideoEnabled ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`h-full w-full ${
                    activeCall.isScreenSharing || fitRemoteVideo ? 'object-contain' : 'object-cover'
                  } ${selfViewMirrorClass}`}
                />
              ) : hasRemoteVideo ? (
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`h-full w-full ${fitRemoteVideo ? 'object-contain' : 'object-cover'}`}
                />
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center gap-3 text-center px-6 bg-[radial-gradient(circle_at_center,rgba(0,168,132,0.18),transparent_65%)]">
                  <div
                    style={{ transform: `scale(${prefersReducedMotion ? 1 : pulseScale})` }}
                    className="relative h-28 w-28 transition-transform duration-100"
                  >
                    <ProfileAvatar
                      avatarDataUrl={peerAvatarDataUrl}
                      photoURL={peerPhotoURL}
                      displayName={activeCall.chatTitle}
                      photoFrameId={peerPhotoFrameId}
                      photoFrameExpiresAtMs={peerPhotoFrameExpiresAtMs}
                      className="h-28 w-28 rounded-full border-2 border-[#00A884]/60"
                      textClassName="text-2xl font-bold"
                      iconClassName="h-10 w-10"
                      emojiClassName="text-4xl leading-none"
                      fallbackBgClassName="bg-[#1F2C34] text-white"
                    />
                    <AnimatedPresenceBadge
                      presence="online"
                      isWatching={activeCall.status === 'active'}
                      size="lg"
                      ringClassName="ring-[#060B10]"
                      className="absolute bottom-1 right-1"
                    />
                  </div>
                  <p className="text-xl font-bold text-white">{activeCall.chatTitle}</p>
                  <p className="text-sm text-emerald-200 font-mono tabular-nums">{statusText}</p>
                </div>
              )}

              {/* WhatsApp-Style Floating Vertical Effects Rail on Video Stage */}
              {hasLocalVideo && activeCall.isVideoEnabled && !activeCall.isScreenSharing && !chromeHidden && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-3 top-4 z-20 flex flex-col items-center gap-2"
                >
                  {onUpdateVideoEffects && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSelectStudioTab('filters')}
                        aria-label="Live video filters and backgrounds"
                        title="Video Filters & Backgrounds"
                        className={`min-h-[44px] min-w-[44px] rounded-full backdrop-blur-md border shadow-lg flex items-center justify-center transition-colors cursor-pointer ${
                          showStudioDrawer && (studioTab === 'filters' || studioTab === 'backgrounds')
                            ? 'bg-[#00A884] border-[#25D366] text-white'
                            : hasAnyVideoEffect
                            ? 'bg-[#008069]/90 border-emerald-300/50 text-white'
                            : 'bg-black/45 hover:bg-black/65 border-white/20 text-white'
                        }`}
                      >
                        <Wand2 className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onUpdateVideoEffects({
                            ...videoEffects,
                            touchUp: !videoEffects.touchUp,
                          })
                        }
                        aria-label={videoEffects.touchUp ? 'Disable Touch Up lighting' : 'Enable Touch Up lighting'}
                        title="Touch Up Portrait"
                        className={`min-h-[44px] min-w-[44px] rounded-full backdrop-blur-md border shadow-lg flex items-center justify-center transition-colors cursor-pointer ${
                          videoEffects.touchUp
                            ? 'bg-[#00A884] border-[#25D366] text-white'
                            : 'bg-black/45 hover:bg-black/65 border-white/20 text-white'
                        }`}
                      >
                        <Sparkles className="h-4 w-4" />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => void onSwitchCamera()}
                    aria-label="Flip camera"
                    title="Flip Camera"
                    className="min-h-[44px] min-w-[44px] rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/20 text-white shadow-lg flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Tap-to-swap PiP View */}
              {activeCall.direction !== 'loopback' && hasLocalVideo && activeCall.isVideoEnabled && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (hasRemoteVideo) setSwapVideoFeeds((v) => !v);
                  }}
                  aria-label="Swap main and picture-in-picture video"
                  title={hasRemoteVideo ? 'Tap to swap camera views' : undefined}
                  className={`absolute bottom-4 right-3 sm:right-4 z-10 rounded-2xl overflow-hidden border-2 border-white/85 bg-black shadow-2xl transition-transform active:scale-95 ${
                    hasRemoteVideo ? 'cursor-pointer' : 'cursor-default'
                  } ${
                    activeCall.isScreenSharing
                      ? 'h-28 w-44 sm:h-36 sm:w-56'
                      : 'h-32 w-24 sm:h-44 sm:w-32'
                  }`}
                >
                  {swapVideoFeeds && hasRemoteVideo ? (
                    <video
                      ref={remoteVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <video
                      ref={localVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`h-full w-full ${
                        activeCall.isScreenSharing ? 'object-contain' : 'object-cover'
                      } ${selfViewMirrorClass}`}
                    />
                  )}
                  <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-[#25D366]">
                    {swapVideoFeeds ? activeCall.chatTitle : activeCall.isScreenSharing ? 'Your Screen' : 'You'}
                  </span>
                </button>
              )}

              {onReconnect &&
                activeCall.direction !== 'loopback' &&
                (callQualityStats?.connectionState === 'disconnected' ||
                  callQualityStats?.connectionState === 'failed' ||
                  callQualityStats?.connectionState === 'reconnecting') && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onReconnect();
                    }}
                    className="absolute top-14 left-1/2 -translate-x-1/2 z-20 min-h-[40px] px-4 rounded-full bg-amber-500/90 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 shadow-xl cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Reconnecting · Tap to Retry</span>
                  </button>
                )}

              {activeCall.isOnHold && (
                <div className="absolute inset-0 bg-black/70 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-white z-20">
                  <Pause className="h-9 w-9 text-amber-400" />
                  <p className="text-sm font-bold">Call Paused / On Hold</p>
                </div>
              )}
            </div>
          ) : (
            /* WhatsApp Voice Call Center Stage */
            <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center bg-[radial-gradient(circle_at_center,rgba(0,168,132,0.18),transparent_62%)]">
              <div className="relative flex items-center justify-center mb-6">
                {activeCall.status === 'ringing' && !activeCall.isOnHold && !prefersReducedMotion && (
                  <span
                    aria-hidden="true"
                    className="absolute h-40 w-40 rounded-full border-2 border-[#25D366]/45 animate-ping"
                  />
                )}
                <div
                  style={{ transform: `scale(${prefersReducedMotion ? 1 : pulseScale})` }}
                  className="rounded-full p-2 bg-[#00A884]/15 transition-transform duration-100"
                >
                  <ProfileAvatar
                    avatarDataUrl={peerAvatarDataUrl}
                    photoURL={peerPhotoURL}
                    displayName={activeCall.chatTitle}
                    photoFrameId={peerPhotoFrameId}
                    photoFrameExpiresAtMs={peerPhotoFrameExpiresAtMs}
                    className="h-32 w-32 sm:h-36 sm:w-36 rounded-full border-2 border-[#00A884]/60 shadow-2xl"
                    textClassName="text-3xl font-bold"
                    iconClassName="h-12 w-12"
                    emojiClassName="text-5xl leading-none"
                    fallbackBgClassName="bg-[#1F2C34] text-white"
                  />
                </div>
              </div>

              <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight max-w-md truncate">
                {activeCall.chatTitle}
              </h2>
              <div className="mt-2 flex items-center justify-center gap-2">
                <p className="text-sm sm:text-base font-mono tabular-nums text-[#25D366]">
                  {statusText}
                </p>
                {activeCall.status === 'active' && !activeCall.isOnHold && (
                  <span aria-hidden="true" className="inline-flex items-end gap-[2.5px] h-4">
                    {[0.45, 0.8, 1, 0.75, 0.5].map((weight, idx) => {
                      const barH = Math.max(
                        3,
                        Math.round(3 + (effectiveRemoteLevel / 100) * 13 * weight)
                      );
                      return (
                        <span
                          key={idx}
                          style={{ height: `${barH}px` }}
                          className="w-[3px] rounded-full bg-[#25D366] transition-all duration-100"
                        />
                      );
                    })}
                  </span>
                )}
              </div>

              {onReconnect &&
                activeCall.direction !== 'loopback' &&
                (callQualityStats?.connectionState === 'disconnected' ||
                  callQualityStats?.connectionState === 'failed' ||
                  callQualityStats?.connectionState === 'reconnecting') && (
                  <button
                    type="button"
                    onClick={onReconnect}
                    className="mt-4 min-h-[44px] px-4 rounded-full bg-amber-500/20 border border-amber-400/50 text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5 hover:bg-amber-500/30 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Tap to Reconnect</span>
                  </button>
                )}
            </div>
          )}
        </div>

        {/* Bottom Dock + WhatsApp Effects Carousel & Reactions */}
        <div
          className={`relative z-20 px-2.5 sm:px-5 pb-3.5 pt-2 bg-gradient-to-t from-black/90 via-black/60 to-transparent space-y-2.5 shrink-0 transition-opacity duration-200 ${
            chromeHidden ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          {callError && (
            <div className="mx-auto max-w-md flex items-center justify-between gap-2 rounded-xl bg-amber-500/20 border border-amber-400/40 px-3 py-2 text-xs text-amber-100">
              <span className="truncate">{callError}</span>
              <button
                type="button"
                onClick={onClearError}
                className="font-semibold cursor-pointer min-h-[32px] px-2"
              >
                OK
              </button>
            </div>
          )}

          {/* Live Reactions & Raise Hand Strip */}
          {showReactionBar && (onSendReaction || onToggleRaiseHand) && (
            <div
              role="toolbar"
              aria-label="Live call reactions"
              className="mx-auto max-w-lg rounded-2xl border border-white/15 bg-[#1F2C34]/95 backdrop-blur-xl px-2.5 py-2 flex items-center justify-between gap-1.5 shadow-2xl"
            >
              <div className="flex items-center gap-1 overflow-x-auto">
                {CALL_QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      onSendReaction?.(emoji);
                      setShowReactionBar(false);
                    }}
                    aria-label={`Send ${emoji} reaction`}
                    className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/15 active:scale-90 text-2xl flex items-center justify-center transition-transform cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              {onToggleRaiseHand && (
                <button
                  type="button"
                  onClick={() => {
                    onToggleRaiseHand();
                    setShowReactionBar(false);
                  }}
                  aria-label={selfRaisedHand ? 'Lower hand' : 'Raise hand'}
                  className={`min-h-[40px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                    selfRaisedHand
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/12 hover:bg-white/20 text-white'
                  }`}
                >
                  <Hand className="h-3.5 w-3.5" />
                  <span>{selfRaisedHand ? 'Lower' : 'Raise'}</span>
                </button>
              )}
            </div>
          )}

          {/* WhatsApp-Style Effects Carousel & Audio Settings Drawer */}
          {showStudioDrawer && (
            <div className="mx-auto max-w-lg rounded-2xl border border-white/15 bg-[#111B21]/95 backdrop-blur-xl p-3 space-y-2.5 text-white shadow-2xl">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1">
                  {isVideoCall && onUpdateVideoEffects && (
                    <>
                      <button
                        type="button"
                        onClick={() => setStudioTab('filters')}
                        className={`min-h-[34px] px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          studioTab === 'filters'
                            ? 'bg-[#00A884] text-white'
                            : 'bg-white/10 text-slate-300 hover:bg-white/15'
                        }`}
                      >
                        Filters
                      </button>
                      <button
                        type="button"
                        onClick={() => setStudioTab('backgrounds')}
                        className={`min-h-[34px] px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          studioTab === 'backgrounds'
                            ? 'bg-[#00A884] text-white'
                            : 'bg-white/10 text-slate-300 hover:bg-white/15'
                        }`}
                      >
                        Backgrounds
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setStudioTab('audio')}
                    className={`min-h-[34px] px-3 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      studioTab === 'audio'
                        ? 'bg-[#00A884] text-white'
                        : 'bg-white/10 text-slate-300 hover:bg-white/15'
                    }`}
                  >
                    {isVideoCall ? 'Touch-Up & Audio' : 'Audio & Controls'}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {isVideoCall && onUpdateVideoEffects && hasAnyVideoEffect && (
                    <button
                      type="button"
                      onClick={() => onUpdateVideoEffects(DEFAULT_VIDEO_EFFECTS)}
                      title="Reset all visual filters and backgrounds"
                      className="min-h-[32px] px-2.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset</span>
                    </button>
                  )}
                  {onToggleHold && (
                    <button
                      type="button"
                      onClick={onToggleHold}
                      className={`min-h-[32px] px-2.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        activeCall.isOnHold
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-white/15 bg-white/10 text-white'
                      }`}
                    >
                      <Pause className="h-3 w-3" />
                      <span>{activeCall.isOnHold ? 'Resume' : 'Hold'}</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Filters Carousel */}
              {isVideoCall && onUpdateVideoEffects && studioTab === 'filters' && (
                <div className="flex items-start gap-2.5 overflow-x-auto pb-1 pt-0.5">
                  {VIDEO_FILTERS.map((flt) => {
                    const active = videoEffects.filterId === flt.id;
                    return (
                      <button
                        key={flt.id}
                        type="button"
                        onClick={() => onUpdateVideoEffects({ ...videoEffects, filterId: flt.id })}
                        className="shrink-0 flex flex-col items-center gap-1.5 w-14 cursor-pointer group"
                      >
                        <span
                          className={`relative h-12 w-12 rounded-full ${flt.swatchClass} transition-transform group-hover:scale-105 ${
                            active
                              ? 'ring-2 ring-[#25D366] ring-offset-2 ring-offset-[#111B21]'
                              : 'border border-white/25'
                          }`}
                        />
                        <span
                          className={`text-[10px] font-medium leading-tight text-center line-clamp-1 ${
                            active ? 'text-[#25D366] font-bold' : 'text-slate-300'
                          }`}
                        >
                          {flt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Virtual Backgrounds Carousel */}
              {isVideoCall && onUpdateVideoEffects && studioTab === 'backgrounds' && (
                <div className="flex items-start gap-2.5 overflow-x-auto pb-1 pt-0.5">
                  {VIDEO_BACKGROUNDS.map((bg) => {
                    const active = videoEffects.backgroundId === bg.id;
                    return (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() =>
                          onUpdateVideoEffects({ ...videoEffects, backgroundId: bg.id })
                        }
                        className="shrink-0 flex flex-col items-center gap-1.5 w-16 cursor-pointer group"
                      >
                        <span
                          className={`h-12 w-14 rounded-xl ${bg.swatchClass} transition-transform group-hover:scale-105 ${
                            active
                              ? 'ring-2 ring-[#25D366] ring-offset-2 ring-offset-[#111B21]'
                              : 'border border-white/25'
                          }`}
                        />
                        <span
                          className={`text-[10px] font-medium leading-tight text-center line-clamp-1 ${
                            active ? 'text-[#25D366] font-bold' : 'text-slate-300'
                          }`}
                        >
                          {bg.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Touch-Up, Lighting & Crystal Clear Audio Controls */}
              {studioTab === 'audio' && (
                <div className="space-y-2.5">
                  {isVideoCall && onUpdateVideoEffects && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateVideoEffects({
                              ...videoEffects,
                              touchUp: !videoEffects.touchUp,
                            })
                          }
                          className={`min-h-[34px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                            videoEffects.touchUp
                              ? 'border-[#25D366] bg-[#00A884]/25 text-[#25D366]'
                              : 'border-white/15 text-slate-300 hover:bg-white/5'
                          }`}
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Touch Up</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateVideoEffects({
                              ...videoEffects,
                              lowLightBoost: !videoEffects.lowLightBoost,
                            })
                          }
                          className={`min-h-[34px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                            videoEffects.lowLightBoost
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-white/15 text-slate-300 hover:bg-white/5'
                          }`}
                        >
                          <SunMedium className="h-3.5 w-3.5" />
                          <span>Low-Light</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateVideoEffects({ ...videoEffects, mirror: !videoEffects.mirror })
                          }
                          className={`min-h-[34px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                            videoEffects.mirror
                              ? 'border-[#25D366] bg-[#00A884]/25 text-[#25D366]'
                              : 'border-white/15 text-slate-300 hover:bg-white/5'
                          }`}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Mirror</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-medium text-slate-300 inline-flex items-center gap-1 mr-1">
                          <ZoomIn className="h-3 w-3 text-[#25D366]" />
                          <span>Framing</span>
                        </span>
                        {([1, 1.25, 1.5] as const).map((level) => {
                          const activeZoom = (videoEffects.zoom ?? 1) === level;
                          return (
                            <button
                              key={level}
                              type="button"
                              onClick={() =>
                                onUpdateVideoEffects({ ...videoEffects, zoom: level })
                              }
                              className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                activeZoom
                                  ? 'border-[#25D366] bg-[#00A884]/25 text-[#25D366]'
                                  : 'border-white/15 text-slate-300 hover:bg-white/5'
                              }`}
                            >
                              {level}x
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {onUpdateAudioPrefs && (
                    <div className="space-y-1.5 pt-1 border-t border-white/10">
                      <p className="text-[11px] font-semibold text-slate-300 inline-flex items-center gap-1">
                        <Sliders className="h-3 w-3 text-[#25D366]" />
                        <span>Voice Enhancement &amp; Quality</span>
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { key: 'noiseSuppression' as const, label: 'Noise Filter' },
                          { key: 'echoCancellation' as const, label: 'Echo Cancel' },
                          { key: 'autoGainControl' as const, label: 'Auto Gain' },
                        ].map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() =>
                              onUpdateAudioPrefs({
                                ...audioPrefs,
                                [item.key]: !audioPrefs[item.key],
                              })
                            }
                            className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                              audioPrefs[item.key]
                                ? 'border-[#25D366] bg-[#00A884]/25 text-[#25D366]'
                                : 'border-white/15 text-slate-400'
                            }`}
                          >
                            {item.label}: {audioPrefs[item.key] ? 'ON' : 'OFF'}
                          </button>
                        ))}
                        {onToggleDataSaver && (
                          <button
                            type="button"
                            onClick={onToggleDataSaver}
                            className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                              dataSaverMode
                                ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                                : 'border-[#25D366] bg-[#00A884]/20 text-[#25D366]'
                            }`}
                          >
                            {dataSaverMode ? 'Data Saver: ON' : 'Quality: HD'}
                          </button>
                        )}
                      </div>
                      {onChangeRemoteVolume && (
                        <div className="pt-1 flex items-center gap-2.5">
                          <Volume2 className="h-3.5 w-3.5 text-[#25D366] shrink-0" />
                          <label htmlFor="call-remote-volume" className="text-[11px] text-slate-300 shrink-0">
                            Speaker Level
                          </label>
                          <input
                            id="call-remote-volume"
                            type="range"
                            min={0}
                            max={100}
                            value={Math.round(remoteVolume * 100)}
                            onChange={(e) => onChangeRemoteVolume(Number(e.target.value) / 100)}
                            className="flex-1 accent-[#00A884] cursor-pointer"
                          />
                          <span className="text-[11px] font-mono tabular-nums text-[#25D366] w-9 text-right">
                            {Math.round(remoteVolume * 100)}%
                          </span>
                        </div>
                      )}

                      {(audioInputDevices.length > 0 || audioOutputDevices.length > 0) && (
                        <div className="pt-1.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {audioInputDevices.length > 0 && onSelectAudioInput && (
                            <label className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/30 px-2 py-1 text-[11px]">
                              <Mic className="h-3 w-3 text-[#25D366] shrink-0" />
                              <select
                                aria-label="Select microphone device"
                                value={selectedAudioInputId}
                                onChange={(e) => onSelectAudioInput(e.target.value)}
                                className="w-full bg-transparent text-slate-100 outline-none truncate cursor-pointer"
                              >
                                <option value="" className="bg-[#111B21]">
                                  Default Mic
                                </option>
                                {audioInputDevices.map((d) => (
                                  <option key={d.deviceId} value={d.deviceId} className="bg-[#111B21]">
                                    {d.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                          {audioOutputDevices.length > 0 && onSelectAudioOutput && (
                            <label className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/30 px-2 py-1 text-[11px]">
                              <Headphones className="h-3 w-3 text-[#25D366] shrink-0" />
                              <select
                                aria-label="Select speaker output device"
                                value={selectedAudioOutputId}
                                onChange={(e) => onSelectAudioOutput(e.target.value)}
                                className="w-full bg-transparent text-slate-100 outline-none truncate cursor-pointer"
                              >
                                <option value="" className="bg-[#111B21]">
                                  Default Speaker
                                </option>
                                {audioOutputDevices.map((d) => (
                                  <option key={d.deviceId} value={d.deviceId} className="bg-[#111B21]">
                                    {d.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* WhatsApp Circular Bottom Action Dock */}
          <div className="mx-auto w-full max-w-lg rounded-3xl bg-[#1F2C34]/95 backdrop-blur-xl border border-white/10 px-1.5 sm:px-4 py-2.5 shadow-2xl">
            <div className="flex items-center justify-around gap-1">
              <button
                type="button"
                onClick={() => {
                  setShowStudioDrawer((v) => !v);
                  setShowReactionBar(false);
                }}
                aria-label="Filters, backgrounds & audio controls"
                title="Filters, Backgrounds & Audio"
                className="flex flex-col items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-200 cursor-pointer group min-w-[44px]"
              >
                <span
                  className={`h-10 w-10 sm:h-12 sm:w-12 rounded-full flex items-center justify-center transition-colors ${
                    showStudioDrawer || activeCall.isOnHold || hasAnyVideoEffect
                      ? 'bg-[#00A884] text-white'
                      : 'bg-white/12 group-hover:bg-white/20 text-white'
                  }`}
                >
                  <Wand2 className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                </span>
                <span className="truncate max-w-[52px]">
                  {activeCall.isOnHold ? 'Hold' : 'Effects'}
                </span>
              </button>

              {(onSendReaction || onToggleRaiseHand) && (
                <button
                  type="button"
                  onClick={() => {
                    setShowReactionBar((v) => !v);
                    setShowStudioDrawer(false);
                  }}
                  aria-label="Send call reaction or raise hand"
                  title="Reactions & Raise Hand"
                  className="flex flex-col items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-200 cursor-pointer group min-w-[44px]"
                >
                  <span
                    className={`h-10 w-10 sm:h-12 sm:w-12 rounded-full flex items-center justify-center transition-colors ${
                      showReactionBar || selfRaisedHand
                        ? 'bg-[#00A884] text-white'
                        : 'bg-white/12 group-hover:bg-white/20 text-white'
                    }`}
                  >
                    <SmilePlus className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                  </span>
                  <span className="truncate max-w-[52px]">React</span>
                </button>
              )}

              {onToggleScreenShare && (
                <button
                  type="button"
                  onClick={onToggleScreenShare}
                  aria-label={activeCall.isScreenSharing ? 'Stop sharing screen' : 'Share screen'}
                  title={activeCall.isScreenSharing ? 'Stop sharing screen' : 'Share screen'}
                  className="flex flex-col items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-200 cursor-pointer group min-w-[44px]"
                >
                  <span
                    className={`h-10 w-10 sm:h-12 sm:w-12 rounded-full flex items-center justify-center transition-colors ${
                      activeCall.isScreenSharing
                        ? 'bg-[#00A884] text-white'
                        : 'bg-white/12 group-hover:bg-white/20 text-white'
                    }`}
                  >
                    {activeCall.isScreenSharing ? (
                      <MonitorOff className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                    ) : (
                      <MonitorUp className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                    )}
                  </span>
                  <span className="truncate max-w-[52px]">
                    {activeCall.isScreenSharing ? 'Stop' : 'Screen'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onToggleVideo}
                title={
                  activeCall.isScreenSharing
                    ? 'Switch from screen share to camera'
                    : hasLocalVideo
                    ? activeCall.isVideoEnabled
                      ? 'Turn off camera'
                      : 'Turn on camera'
                    : 'Switch to Video Call'
                }
                className="flex flex-col items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-200 cursor-pointer group min-w-[44px]"
              >
                <span
                  className={`h-10 w-10 sm:h-12 sm:w-12 rounded-full flex items-center justify-center transition-colors ${
                    hasLocalVideo && !activeCall.isVideoEnabled
                      ? 'bg-white text-slate-900'
                      : hasLocalVideo && activeCall.isVideoEnabled && !activeCall.isScreenSharing
                      ? 'bg-[#00A884] text-white'
                      : 'bg-white/12 group-hover:bg-white/20 text-white'
                  }`}
                >
                  {hasLocalVideo && !activeCall.isVideoEnabled ? (
                    <VideoOff className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                  ) : (
                    <Video className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                  )}
                </span>
                <span className="truncate max-w-[52px]">
                  {hasLocalVideo && !activeCall.isScreenSharing
                    ? activeCall.isVideoEnabled
                      ? 'Cam'
                      : 'Cam Off'
                    : 'Video'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleSpeaker}
                aria-label="Toggle speaker"
                className="flex flex-col items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-200 cursor-pointer group min-w-[44px]"
              >
                <span
                  className={`h-10 w-10 sm:h-12 sm:w-12 rounded-full flex items-center justify-center transition-colors ${
                    activeCall.isSpeakerMuted
                      ? 'bg-white text-slate-900'
                      : 'bg-white/12 group-hover:bg-white/20 text-white'
                  }`}
                >
                  {activeCall.isSpeakerMuted ? (
                    <VolumeX className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                  ) : (
                    <Volume2 className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                  )}
                </span>
                <span className="truncate max-w-[52px]">
                  {activeCall.isSpeakerMuted ? 'Muted' : 'Speaker'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleMute}
                aria-label={activeCall.isMuted ? 'Unmute microphone' : 'Mute microphone'}
                className="flex flex-col items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-200 cursor-pointer group min-w-[44px]"
              >
                <span
                  className={`h-10 w-10 sm:h-12 sm:w-12 rounded-full flex items-center justify-center transition-colors ${
                    activeCall.isMuted
                      ? 'bg-white text-slate-900'
                      : 'bg-white/12 group-hover:bg-white/20 text-white'
                  }`}
                >
                  {activeCall.isMuted ? (
                    <MicOff className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                  ) : (
                    <Mic className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                  )}
                </span>
                <span className="truncate max-w-[52px]">
                  {activeCall.isMuted ? 'Muted' : 'Mute'}
                </span>
              </button>

              <button
                type="button"
                onClick={onEnd}
                aria-label="End call"
                className="flex flex-col items-center gap-1 text-[10px] sm:text-[11px] font-medium text-slate-200 cursor-pointer group min-w-[44px]"
              >
                <span className="h-10 w-10 sm:h-12 sm:w-12 rounded-full bg-[#EA0038] hover:bg-rose-500 text-white flex items-center justify-center transition-colors shadow-lg">
                  <PhoneOff className="h-4.5 w-4.5 sm:h-5 sm:w-5" />
                </span>
                <span>End</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
