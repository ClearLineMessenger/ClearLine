import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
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
  Scaling,
  Sliders,
  SunMedium,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import type {
  ActiveCallState,
  AudioProcessingPrefs,
  CallQualityStats,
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
  callError: string | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  peerAvatarDataUrl?: string;
  peerPhotoURL?: string;
  videoEffects?: VideoEffectsOptions;
  audioPrefs?: AudioProcessingPrefs;
  dataSaverMode?: boolean;
  callQualityStats?: CallQualityStats;
  remoteVolume?: number;
  onChangeRemoteVolume?: (volume: number) => void;
  onClearError: () => void;
  onAnswer: () => void;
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
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const VoiceCallOverlay: React.FC<VoiceCallOverlayProps> = ({
  activeCall,
  incomingCall,
  audioLevel,
  callError,
  localStream,
  remoteStream,
  peerAvatarDataUrl,
  peerPhotoURL,
  videoEffects = DEFAULT_VIDEO_EFFECTS,
  audioPrefs = { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  dataSaverMode = false,
  callQualityStats,
  remoteVolume = 1,
  onChangeRemoteVolume,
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
}) => {
  const [elapsed, setElapsed] = useState(0);
  const [minimized, setMinimized] = useState(false);
  const [fullscreenDesktop, setFullscreenDesktop] = useState(false);
  const [showStudioDrawer, setShowStudioDrawer] = useState(false);
  const [fitRemoteVideo, setFitRemoteVideo] = useState(false);
  const [swapVideoFeeds, setSwapVideoFeeds] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showStudioDrawer) {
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
  }, [showStudioDrawer, fullscreenDesktop, activeCall, minimized]);

  useEffect(() => {
    if (!activeCall) {
      setMinimized(false);
      setFullscreenDesktop(false);
      setShowStudioDrawer(false);
      setSwapVideoFeeds(false);
    }
  }, [activeCall?.callId]);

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

  // Incoming Call Banner
  if (incomingCall && !activeCall) {
    const isIncomingVideo = incomingCall.callMode === 'video';
    const callerDisplay = incomingCall.callerName || incomingCall.chatTitle || 'ClearLine Caller';
    return (
      <div
        role="dialog"
        aria-modal="false"
        aria-label="Incoming call"
        className="fixed inset-x-3 top-3 sm:inset-x-auto sm:right-6 sm:top-5 sm:w-[390px] z-50 rounded-3xl border border-emerald-500/35 bg-[#111B21]/95 backdrop-blur-xl text-white p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="relative h-14 w-14 shrink-0">
            <ProfileAvatar
              avatarDataUrl={peerAvatarDataUrl}
              photoURL={peerPhotoURL}
              displayName={callerDisplay}
              className="h-14 w-14 rounded-full border border-emerald-400/50"
              textClassName="text-base font-bold"
              iconClassName="h-6 w-6"
              emojiClassName="text-2xl leading-none"
              fallbackBgClassName="bg-emerald-700/60 text-white"
            />
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full border-2 border-emerald-400/60 animate-ping"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
              {isIncomingVideo ? (
                <Video className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Phone className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>Incoming {isIncomingVideo ? 'Video Call' : 'Voice Call'}</span>
            </p>
            <h3 className="mt-0.5 text-lg font-bold text-white truncate">{callerDisplay}</h3>
            <p className="text-xs text-slate-300 truncate flex items-center gap-1">
              <Lock className="h-3 w-3 text-emerald-400 shrink-0" />
              <span>{incomingCall.chatTitle} · End-to-end encrypted</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onDecline}
            aria-label="Decline call"
            className="min-h-[48px] rounded-full bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md"
          >
            <PhoneOff className="h-4 w-4 shrink-0" />
            <span>Decline</span>
          </button>
          <button
            type="button"
            onClick={onAnswer}
            aria-label={isIncomingVideo ? 'Answer video call' : 'Answer voice call'}
            className="min-h-[48px] rounded-full bg-emerald-500 hover:bg-emerald-400 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md"
          >
            {isIncomingVideo ? (
              <Video className="h-4 w-4 shrink-0" />
            ) : (
              <Phone className="h-4 w-4 shrink-0" />
            )}
            <span>Answer</span>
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
    videoEffects.lowLightBoost;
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
      ? `${isVideoCall ? 'Camera Check' : 'Audio Check'} · ${formatDuration(elapsed)}`
      : 'Starting test...'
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

  // Minimized Emerald Top Banner (lets you chat effortlessly during a call!)
  if (minimized) {
    return (
      <div
        role="region"
        aria-label="Active call bar"
        className="fixed inset-x-3 top-2.5 sm:inset-x-auto sm:right-5 sm:top-3 sm:w-[390px] z-50 rounded-2xl bg-[#008069] text-white shadow-2xl border border-emerald-400/35 px-3 py-2 flex items-center justify-between gap-2.5"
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
              className="h-9 w-9 rounded-full border border-white/40"
              textClassName="text-xs font-bold"
              iconClassName="h-4 w-4"
              emojiClassName="text-base leading-none"
              fallbackBgClassName="bg-emerald-800 text-white"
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
              {statusText} · Tap to expand
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={activeCall.isMuted ? 'Unmute microphone' : 'Mute microphone'}
            className={`min-h-[38px] min-w-[38px] rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              activeCall.isMuted
                ? 'bg-white text-emerald-800'
                : 'bg-white/15 hover:bg-white/25 text-white'
            }`}
          >
            {activeCall.isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onEnd}
            aria-label="End call"
            className="min-h-[38px] min-w-[38px] rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <PhoneOff className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  const pulseScale =
    activeCall.isMuted || activeCall.isOnHold
      ? 1
      : 1 + Math.min(0.26, Math.max(0, audioLevel / 320));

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
            : 'inset-0 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:w-[92vw] sm:max-w-3xl sm:h-[86dvh] sm:max-h-[760px] sm:rounded-3xl sm:border sm:border-white/15 sm:shadow-2xl'
        }`}
      >
        {/* Top Call Header */}
        <div className="relative z-20 px-3 sm:px-5 pt-3 pb-2 flex items-center justify-between gap-2 bg-gradient-to-b from-black/70 via-black/35 to-transparent shrink-0">
          <button
            type="button"
            onClick={() => setMinimized(true)}
            aria-label="Minimize call to keep chatting"
            title="Minimize call and return to chat"
            className="min-h-[44px] px-3 rounded-full bg-white/12 hover:bg-white/20 backdrop-blur-md text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ChevronDown className="h-4 w-4" />
            <span className="hidden sm:inline">Minimize</span>
          </button>

          <div className="text-center min-w-0 px-2">
            <div className="inline-flex items-center justify-center gap-1.5 flex-wrap">
              <p className="text-[11px] font-medium text-emerald-300 inline-flex items-center gap-1">
                <Lock className="h-3 w-3 shrink-0" />
                <span>End-to-end encrypted</span>
              </p>
              {activeCall.status === 'active' && (
                <span
                  aria-label={`Call signal: ${callQualityStats?.signalQuality || 'good'}`}
                  title={
                    callQualityStats?.rttMs !== null && callQualityStats?.rttMs !== undefined
                      ? `Signal: ${callQualityStats.signalQuality} · ${callQualityStats.rttMs}ms`
                      : `Signal: ${callQualityStats?.signalQuality || 'good'}`
                  }
                  className="inline-flex items-end gap-[2px] h-3 px-1.5 py-0.5 rounded-full bg-white/10"
                >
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
                  {dataSaverMode ? (
                    <span className="ml-1 text-[9px] font-bold tracking-wide text-amber-300">
                      SAVER
                    </span>
                  ) : callQualityStats?.isHd ? (
                    <span className="ml-1 text-[9px] font-bold tracking-wide text-emerald-300">
                      HD
                    </span>
                  ) : null}
                  {callQualityStats?.bitrateKbps ? (
                    <span className="ml-1 hidden sm:inline text-[9px] font-mono text-slate-200">
                      {callQualityStats.bitrateKbps}kbps
                    </span>
                  ) : null}
                </span>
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
                aria-label={fitRemoteVideo ? 'Fill video frame' : 'Fit full screen or video'}
                title={fitRemoteVideo ? 'Fill Frame' : 'Fit Full Screen/Video'}
                className={`min-h-[44px] min-w-[44px] rounded-full backdrop-blur-md text-white flex items-center justify-center cursor-pointer transition-colors ${
                  fitRemoteVideo
                    ? 'bg-[#00A884] text-white'
                    : 'bg-white/12 hover:bg-white/20'
                }`}
              >
                <Scaling className="h-4 w-4" />
              </button>
            )}
            {hasLocalVideo && !activeCall.isScreenSharing && (
              <button
                type="button"
                onClick={() => void onSwitchCamera()}
                aria-label="Flip camera"
                title="Flip Camera"
                className="min-h-[44px] min-w-[44px] rounded-full bg-white/12 hover:bg-white/20 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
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

        {/* Center Stage: Video Feed OR Voice Avatar Ring */}
        <div className="relative flex-1 min-h-0 flex flex-col items-center justify-center overflow-hidden">
          {activeCall.isScreenSharing && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 rounded-full bg-[#008069]/95 border border-emerald-300/40 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xl flex items-center gap-2.5 whitespace-nowrap">
              <MonitorUp className="h-3.5 w-3.5 text-emerald-200 animate-pulse shrink-0" />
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
                  muted={activeCall.isSpeakerMuted || activeCall.isOnHold}
                  className={`h-full w-full ${fitRemoteVideo ? 'object-contain' : 'object-cover'}`}
                />
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center gap-3 text-center px-6 bg-[radial-gradient(circle_at_center,rgba(0,168,132,0.18),transparent_65%)]">
                  <div className="relative h-28 w-28">
                    <ProfileAvatar
                      avatarDataUrl={peerAvatarDataUrl}
                      photoURL={peerPhotoURL}
                      displayName={activeCall.chatTitle}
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

              {/* Tap-to-swap PiP View */}
              {activeCall.direction !== 'loopback' && hasLocalVideo && activeCall.isVideoEnabled && (
                <button
                  type="button"
                  onClick={() => hasRemoteVideo && setSwapVideoFeeds((v) => !v)}
                  aria-label="Swap main and picture-in-picture video"
                  title={hasRemoteVideo ? 'Tap to swap camera views' : undefined}
                  className={`absolute bottom-4 right-4 z-10 rounded-2xl overflow-hidden border-2 border-white/80 bg-black shadow-2xl transition-transform active:scale-95 ${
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
                      muted={activeCall.isSpeakerMuted || activeCall.isOnHold}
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
                  <span className="absolute bottom-1.5 left-1.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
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
                    onClick={onReconnect}
                    className="absolute top-4 left-1/2 -translate-x-1/2 z-20 min-h-[38px] px-4 rounded-full bg-amber-500/90 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 shadow-xl cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Reconnecting · Tap to Retry</span>
                  </button>
                )}

              {activeCall.isOnHold && (
                <div className="absolute inset-0 bg-black/70 backdrop-blur-xs flex flex-col items-center justify-center gap-2 text-white">
                  <Pause className="h-9 w-9 text-amber-400" />
                  <p className="text-sm font-bold">Call Paused / On Hold</p>
                </div>
              )}
            </div>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center px-6 text-center bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.18),transparent_62%)]">
              <div className="relative flex items-center justify-center mb-6">
                {activeCall.status === 'ringing' && !activeCall.isOnHold && (
                  <span
                    aria-hidden="true"
                    className="absolute h-40 w-40 rounded-full border-2 border-emerald-400/45 animate-ping"
                  />
                )}
                <div
                  style={{ transform: `scale(${pulseScale})` }}
                  className="rounded-full p-2 bg-emerald-500/15 transition-transform duration-100"
                >
                  <ProfileAvatar
                    avatarDataUrl={peerAvatarDataUrl}
                    photoURL={peerPhotoURL}
                    displayName={activeCall.chatTitle}
                    className="h-32 w-32 sm:h-36 sm:w-36 rounded-full border-2 border-emerald-400/50 shadow-2xl"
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
              <p className="mt-2 text-sm sm:text-base font-mono tabular-nums text-emerald-300">
                {statusText}
              </p>

              {onReconnect &&
                activeCall.direction !== 'loopback' &&
                (callQualityStats?.connectionState === 'disconnected' ||
                  callQualityStats?.connectionState === 'failed' ||
                  callQualityStats?.connectionState === 'reconnecting') && (
                  <button
                    type="button"
                    onClick={onReconnect}
                    className="mt-4 min-h-[40px] px-4 rounded-full bg-amber-500/20 border border-amber-400/50 text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5 hover:bg-amber-500/30 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Tap to Reconnect</span>
                  </button>
                )}
            </div>
          )}
        </div>

        {/* Error banner & Effects Drawer */}
        <div className="relative z-20 px-3 sm:px-5 pb-4 pt-2 bg-gradient-to-t from-black/85 via-black/55 to-transparent space-y-2.5 shrink-0">
          {callError && (
            <div className="mx-auto max-w-md flex items-center justify-between gap-2 rounded-xl bg-amber-500/20 border border-amber-400/40 px-3 py-2 text-xs text-amber-100">
              <span className="truncate">{callError}</span>
              <button type="button" onClick={onClearError} className="font-semibold cursor-pointer">
                OK
              </button>
            </div>
          )}

          {showStudioDrawer && (
            <div className="mx-auto max-w-lg rounded-2xl border border-white/15 bg-[#111B21]/95 backdrop-blur-xl p-3.5 space-y-2.5 max-h-52 overflow-y-auto text-white shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Call Controls &amp; Effects
                </p>
                <div className="flex items-center gap-1.5">
                  {onToggleHold && (
                    <button
                      type="button"
                      onClick={onToggleHold}
                      className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        activeCall.isOnHold
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-white/15 bg-white/10 text-white'
                      }`}
                    >
                      <Pause className="h-3 w-3" />
                      <span>{activeCall.isOnHold ? 'Resume' : 'Hold'}</span>
                    </button>
                  )}
                  {hasLocalVideo && (
                    <button
                      type="button"
                      onClick={() => void onSwitchCamera()}
                      className="min-h-[30px] px-2.5 rounded-lg border border-white/15 bg-white/10 text-[11px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Flip Cam</span>
                    </button>
                  )}
                </div>
              </div>

              {isVideoCall && onUpdateVideoEffects && (
                <>
                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold text-slate-300">
                      Backgrounds &amp; Blur
                    </p>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      {VIDEO_BACKGROUNDS.map((bg) => (
                        <button
                          key={bg.id}
                          type="button"
                          onClick={() =>
                            onUpdateVideoEffects({ ...videoEffects, backgroundId: bg.id })
                          }
                          className={`min-h-[28px] shrink-0 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                            videoEffects.backgroundId === bg.id
                              ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                              : 'border-white/15 bg-white/5 text-slate-300'
                          }`}
                        >
                          {bg.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold text-slate-300">Color Filters</p>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      {VIDEO_FILTERS.map((flt) => (
                        <button
                          key={flt.id}
                          type="button"
                          onClick={() =>
                            onUpdateVideoEffects({ ...videoEffects, filterId: flt.id })
                          }
                          className={`min-h-[28px] shrink-0 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                            videoEffects.filterId === flt.id
                              ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                              : 'border-white/15 bg-white/5 text-slate-300'
                          }`}
                        >
                          {flt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateVideoEffects({
                          ...videoEffects,
                          lowLightBoost: !videoEffects.lowLightBoost,
                        })
                      }
                      className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                        videoEffects.lowLightBoost
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-white/15 text-slate-300'
                      }`}
                    >
                      <SunMedium className="h-3 w-3" />
                      <span>Low-Light</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateVideoEffects({ ...videoEffects, mirror: !videoEffects.mirror })
                      }
                      className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                        videoEffects.mirror
                          ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
                          : 'border-white/15 text-slate-300'
                      }`}
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Mirror</span>
                    </button>
                  </div>
                </>
              )}

              {onUpdateAudioPrefs && (
                <div className="space-y-1 pt-1 border-t border-white/10">
                  <p className="text-[11px] font-semibold text-slate-300 inline-flex items-center gap-1">
                    <Sliders className="h-3 w-3 text-emerald-400" />
                    <span>Audio Cleanup &amp; Bandwidth</span>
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
                        className={`min-h-[28px] px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                          audioPrefs[item.key]
                            ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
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
                        className={`min-h-[28px] px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                          dataSaverMode
                            ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                            : 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                        }`}
                      >
                        {dataSaverMode ? 'Data Saver: ON' : 'Quality: HD'}
                      </button>
                    )}
                  </div>
                  {onChangeRemoteVolume && (
                    <div className="pt-1.5 flex items-center gap-2.5">
                      <Volume2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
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
                      <span className="text-[11px] font-mono tabular-nums text-emerald-300 w-9 text-right">
                        {Math.round(remoteVolume * 100)}%
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Circular Bottom Action Dock */}
          <div className="mx-auto w-full max-w-lg rounded-3xl bg-[#1F2C34]/95 backdrop-blur-xl border border-white/10 px-2 sm:px-5 py-3 shadow-2xl">
            <div className={`grid gap-1.5 sm:gap-2 ${onToggleScreenShare ? 'grid-cols-6' : 'grid-cols-5'}`}>
              <button
                type="button"
                onClick={() => setShowStudioDrawer((v) => !v)}
                aria-label="Hold, Flip Camera & Call Effects"
                title="Hold, Flip Camera, Backgrounds & Audio Filters"
                className="flex flex-col items-center gap-1 text-[11px] font-medium text-slate-200 cursor-pointer group"
              >
                <span
                  className={`h-11 w-11 sm:h-12 sm:w-12 rounded-full flex items-center justify-center transition-colors ${
                    showStudioDrawer ||
                    activeCall.isOnHold ||
                    videoEffects.backgroundId !== 'none' ||
                    videoEffects.filterId !== 'none'
                      ? 'bg-[#00A884] text-white'
                      : 'bg-white/12 group-hover:bg-white/20 text-white'
                  }`}
                >
                  <Wand2 className="h-5 w-5" />
                </span>
                <span className="truncate max-w-full">
                  {activeCall.isOnHold ? 'On Hold' : 'More'}
                </span>
              </button>

              {onToggleScreenShare && (
                <button
                  type="button"
                  onClick={onToggleScreenShare}
                  aria-label={activeCall.isScreenSharing ? 'Stop sharing screen' : 'Share screen'}
                  title={activeCall.isScreenSharing ? 'Stop sharing screen' : 'Share screen'}
                  className="flex flex-col items-center gap-1 text-[11px] font-medium text-slate-200 cursor-pointer group"
                >
                  <span
                    className={`h-11 w-11 sm:h-12 sm:w-12 rounded-full flex items-center justify-center transition-colors ${
                      activeCall.isScreenSharing
                        ? 'bg-[#00A884] text-white'
                        : 'bg-white/12 group-hover:bg-white/20 text-white'
                    }`}
                  >
                    {activeCall.isScreenSharing ? (
                      <MonitorOff className="h-5 w-5" />
                    ) : (
                      <MonitorUp className="h-5 w-5" />
                    )}
                  </span>
                  <span className="truncate max-w-full">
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
                className="flex flex-col items-center gap-1 text-[11px] font-medium text-slate-200 cursor-pointer group"
              >
                <span
                  className={`h-11 w-11 sm:h-12 sm:w-12 rounded-full flex items-center justify-center transition-colors ${
                    hasLocalVideo && !activeCall.isVideoEnabled
                      ? 'bg-white text-slate-900'
                      : hasLocalVideo && activeCall.isVideoEnabled && !activeCall.isScreenSharing
                      ? 'bg-[#00A884] text-white'
                      : 'bg-white/12 group-hover:bg-white/20 text-white'
                  }`}
                >
                  {hasLocalVideo && !activeCall.isVideoEnabled ? (
                    <VideoOff className="h-5 w-5" />
                  ) : (
                    <Video className="h-5 w-5" />
                  )}
                </span>
                <span className="truncate max-w-full">
                  {hasLocalVideo && !activeCall.isScreenSharing
                    ? activeCall.isVideoEnabled
                      ? 'Camera'
                      : 'Cam Off'
                    : 'Video'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleSpeaker}
                aria-label="Toggle speaker"
                className="flex flex-col items-center gap-1 text-[11px] font-medium text-slate-200 cursor-pointer group"
              >
                <span
                  className={`h-11 w-11 sm:h-12 sm:w-12 rounded-full flex items-center justify-center transition-colors ${
                    activeCall.isSpeakerMuted
                      ? 'bg-white text-slate-900'
                      : 'bg-white/12 group-hover:bg-white/20 text-white'
                  }`}
                >
                  {activeCall.isSpeakerMuted ? (
                    <VolumeX className="h-5 w-5" />
                  ) : (
                    <Volume2 className="h-5 w-5" />
                  )}
                </span>
                <span className="truncate max-w-full">
                  {activeCall.isSpeakerMuted ? 'Muted' : 'Speaker'}
                </span>
              </button>

              <button
                type="button"
                onClick={onToggleMute}
                aria-label={activeCall.isMuted ? 'Unmute microphone' : 'Mute microphone'}
                className="flex flex-col items-center gap-1 text-[11px] font-medium text-slate-200 cursor-pointer group"
              >
                <span
                  className={`h-11 w-11 sm:h-12 sm:w-12 rounded-full flex items-center justify-center transition-colors ${
                    activeCall.isMuted
                      ? 'bg-white text-slate-900'
                      : 'bg-white/12 group-hover:bg-white/20 text-white'
                  }`}
                >
                  {activeCall.isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </span>
                <span className="truncate max-w-full">
                  {activeCall.isMuted ? 'Muted' : 'Mute'}
                </span>
              </button>

              <button
                type="button"
                onClick={onEnd}
                aria-label="End call"
                className="flex flex-col items-center gap-1 text-[11px] font-medium text-slate-200 cursor-pointer group"
              >
                <span className="h-11 w-11 sm:h-12 sm:w-12 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-colors shadow-lg">
                  <PhoneOff className="h-5 w-5" />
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
