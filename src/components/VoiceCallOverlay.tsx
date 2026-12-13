import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  Phone,
  PhoneOff,
  RefreshCw,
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
import type { VoiceCallSession } from '../types/chat';

interface VoiceCallOverlayProps {
  activeCall: ActiveCallState | null;
  incomingCall: (VoiceCallSession & { chatTitle: string }) | null;
  audioLevel: number;
  callError: string | null;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  videoEffects?: VideoEffectsOptions;
  audioPrefs?: AudioProcessingPrefs;
  callQualityStats?: CallQualityStats;
  onClearError: () => void;
  onAnswer: () => void;
  onDecline: () => void;
  onEnd: () => void;
  onToggleMute: () => void;
  onToggleHold?: () => void;
  onToggleSpeaker: () => void;
  onToggleVideo: () => void;
  onSwitchCamera: () => void;
  onReconnect?: () => void;
  onUpdateVideoEffects?: (next: VideoEffectsOptions) => void;
  onUpdateAudioPrefs?: (next: AudioProcessingPrefs) => void;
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
  videoEffects = DEFAULT_VIDEO_EFFECTS,
  audioPrefs = { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  callQualityStats,
  onClearError,
  onAnswer,
  onDecline,
  onEnd,
  onToggleMute,
  onToggleHold,
  onToggleSpeaker,
  onToggleVideo,
  onSwitchCamera,
  onReconnect,
  onUpdateVideoEffects,
  onUpdateAudioPrefs,
}) => {
  const [elapsed, setElapsed] = useState(0);
  const [expandedVideo, setExpandedVideo] = useState(true);
  const [theaterMode, setTheaterMode] = useState(false);
  const [showStudioDrawer, setShowStudioDrawer] = useState(false);
  const [dockCorner, setDockCorner] = useState<'top' | 'bottom'>(() => {
    if (typeof localStorage === 'undefined') return 'top';
    return localStorage.getItem('clearline_call_dock') === 'bottom' ? 'bottom' : 'top';
  });

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showStudioDrawer) {
          setShowStudioDrawer(false);
        } else if (theaterMode) {
          setTheaterMode(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showStudioDrawer, theaterMode]);

  useEffect(() => {
    if (!activeCall) {
      setTheaterMode(false);
      setShowStudioDrawer(false);
      setExpandedVideo(true);
    }
  }, [activeCall?.callId]);

  const toggleDockCorner = () => {
    setDockCorner((prev) => {
      const next = prev === 'top' ? 'bottom' : 'top';
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem('clearline_call_dock', next);
        } catch {
          // Ignore storage error
        }
      }
      return next;
    });
  };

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
  }, [localStream, activeCall?.callId, expandedVideo, theaterMode, activeCall?.isVideoEnabled]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream, activeCall?.callId, expandedVideo, theaterMode]);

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

  if (incomingCall && !activeCall) {
    const isIncomingVideo = incomingCall.callMode === 'video';
    const initials = (incomingCall.callerName || incomingCall.chatTitle || 'CL')
      .slice(0, 2)
      .toUpperCase();
    return (
      <div
        role="dialog"
        aria-modal="false"
        aria-label="Incoming call"
        className="fixed inset-x-3 top-3 sm:inset-x-auto sm:right-6 sm:top-5 sm:w-[400px] z-50 rounded-2xl border border-emerald-500/40 bg-white/95 dark:bg-[#131922]/95 backdrop-blur-md p-4 sm:p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="relative h-12 w-12 rounded-full bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-sm font-bold shrink-0">
            {initials}
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full border-2 border-emerald-500/50 animate-ping"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              {isIncomingVideo ? (
                <Video className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Phone className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>Incoming {isIncomingVideo ? 'Video Call' : 'Voice Call'}</span>
            </p>
            <h3 className="mt-0.5 text-base font-bold text-slate-900 dark:text-white truncate">
              {incomingCall.callerName}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {incomingCall.chatTitle} · Private call
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onDecline}
            aria-label="Decline call"
            className="min-h-[48px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <PhoneOff className="h-4 w-4 shrink-0" />
            <span>Decline</span>
          </button>
          <button
            type="button"
            onClick={onAnswer}
            aria-label={isIncomingVideo ? 'Answer video call' : 'Answer voice call'}
            className="min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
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
  const showVideoStage = (isVideoCall || hasRemoteVideo) && expandedVideo;
  const bars = [0.45, 0.75, 1, 0.8, 0.55, 0.9, 0.6];

  const needsCanvasTransform =
    videoEffects.filterId !== 'none' ||
    videoEffects.backgroundId !== 'none' ||
    videoEffects.lowLightBoost;
  const selfViewMirrorClass =
    !needsCanvasTransform && activeCall.facingMode === 'user' && videoEffects.mirror
      ? '-scale-x-100'
      : '';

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

  const containerPositionClass =
    showVideoStage && theaterMode
      ? 'fixed inset-2 sm:inset-5 lg:inset-10 z-50 flex flex-col'
      : `fixed z-50 transition-all ${
          dockCorner === 'bottom'
            ? showVideoStage
              ? 'inset-x-3 bottom-3 sm:inset-x-auto sm:right-6 sm:bottom-5 sm:w-[440px]'
              : 'inset-x-4 bottom-4 sm:inset-x-auto sm:right-6 sm:bottom-5 sm:w-[390px]'
            : showVideoStage
            ? 'inset-x-3 top-3 sm:inset-x-auto sm:right-6 sm:top-4 sm:w-[440px]'
            : 'inset-x-4 top-4 sm:inset-x-auto sm:right-6 sm:top-4 sm:w-[390px]'
        }`;

  return (
    <>
      {showVideoStage && theaterMode && (
        <div
          aria-hidden="true"
          onClick={() => setTheaterMode(false)}
          className="fixed inset-0 z-40 bg-black/75 backdrop-blur-xs"
        />
      )}

      <div
        className={`${containerPositionClass} rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#131922]/95 backdrop-blur-md shadow-2xl overflow-hidden`}
      >
        {/* Video Stage for Encrypted Video Calls */}
        {showVideoStage && (
          <div
            className={`relative w-full bg-[#070B10] overflow-hidden ${
              theaterMode ? 'flex-1 min-h-[260px]' : 'h-60 sm:h-68'
            }`}
          >
            {activeCall.direction === 'loopback' && hasLocalVideo && activeCall.isVideoEnabled ? (
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className={`h-full w-full object-cover ${selfViewMirrorClass}`}
              />
            ) : hasRemoteVideo ? (
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                muted={activeCall.isSpeakerMuted || activeCall.isOnHold}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full flex flex-col items-center justify-center gap-2.5 text-center px-6">
                <div className="h-16 w-16 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <Video className="h-7 w-7" />
                </div>
                <p className="text-sm font-semibold text-white">{activeCall.chatTitle}</p>
                <p className="text-xs text-slate-300">
                  {activeCall.status === 'ringing'
                    ? 'Ringing...'
                    : activeCall.isVideoEnabled
                    ? 'Connecting camera stream...'
                    : 'Your camera is paused'}
                </p>
              </div>
            )}

            {/* Local PiP self-view when connected to a peer */}
            {activeCall.direction !== 'loopback' && hasLocalVideo && activeCall.isVideoEnabled && (
              <div
                className={`absolute bottom-3 right-3 rounded-xl overflow-hidden border-2 border-white/75 bg-black shadow-lg ${
                  theaterMode ? 'h-32 w-24 sm:h-40 sm:w-28' : 'h-24 w-18 sm:h-28 sm:w-20'
                }`}
              >
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${selfViewMirrorClass}`}
                />
              </div>
            )}

            {activeCall.isOnHold && (
              <div className="absolute inset-0 bg-black/70 backdrop-blur-xs flex flex-col items-center justify-center gap-1.5 text-white">
                <Pause className="h-7 w-7 text-amber-400" />
                <p className="text-xs font-bold">Call Paused / On Hold</p>
              </div>
            )}

            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
              <span className="rounded-lg bg-black/60 backdrop-blur-sm px-2.5 py-1 text-[11px] font-medium text-white">
                {activeCall.direction === 'loopback' ? 'Camera Check' : 'Video Call'}
                {videoEffects.backgroundId !== 'none' ? ' · BG' : ''}
                {videoEffects.filterId !== 'none' ? ' · FX' : ''}
              </span>
              <div className="flex items-center gap-1.5">
                {hasLocalVideo && (
                  <button
                    type="button"
                    onClick={handleDownloadSnapshot}
                    aria-label="Save video call snapshot"
                    title="Capture Snapshot"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                  >
                    <Camera className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTheaterMode((v) => !v)}
                  aria-label={theaterMode ? 'Exit full screen video' : 'Expand video to full screen'}
                  title={theaterMode ? 'Compact Video' : 'Full Screen Video'}
                  className="min-h-[36px] px-2.5 flex items-center justify-center gap-1 rounded-lg bg-black/60 text-xs font-semibold text-white hover:bg-black/80 cursor-pointer"
                >
                  {theaterMode ? (
                    <Minimize2 className="h-4 w-4" />
                  ) : (
                    <Maximize2 className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">{theaterMode ? 'Compact' : 'Expand'}</span>
                </button>
                {!theaterMode && (
                  <button
                    type="button"
                    onClick={() => setExpandedVideo(false)}
                    aria-label="Hide video stage"
                    title="Minimize to audio bar"
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="p-3.5 sm:p-4 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                {activeCall.isOnHold
                  ? 'Call on Hold'
                  : activeCall.direction === 'loopback'
                  ? isVideoCall
                    ? 'Camera & Mic Check'
                    : 'Mic & Audio Check'
                  : activeCall.status === 'ringing'
                  ? 'Ringing...'
                  : isVideoCall || hasRemoteVideo
                  ? 'Video Call · Private'
                  : 'Voice Call · Private'}
              </p>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                {activeCall.chatTitle}
              </h3>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onReconnect &&
                activeCall.direction !== 'loopback' &&
                (callQualityStats?.connectionState === 'disconnected' ||
                  callQualityStats?.connectionState === 'failed' ||
                  callQualityStats?.connectionState === 'reconnecting') && (
                  <button
                    type="button"
                    onClick={onReconnect}
                    title="Reconnect this call"
                    className="min-h-[34px] px-2.5 rounded-lg border border-amber-500/40 bg-amber-500/15 text-[11px] font-semibold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="h-3 w-3 animate-spin" />
                    <span>Reconnect</span>
                  </button>
                )}
              {!theaterMode && (
                <button
                  type="button"
                  onClick={toggleDockCorner}
                  aria-label={
                    dockCorner === 'top' ? 'Dock call to bottom corner' : 'Dock call to top corner'
                  }
                  title={dockCorner === 'top' ? 'Move to bottom' : 'Move to top'}
                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  {dockCorner === 'top' ? (
                    <ChevronDown className="h-4 w-4" />
                  ) : (
                    <ChevronUp className="h-4 w-4" />
                  )}
                </button>
              )}
              {(isVideoCall || hasRemoteVideo) && !expandedVideo && (
                <button
                  type="button"
                  onClick={() => setExpandedVideo(true)}
                  aria-label="Show video stage"
                  title="Show Video"
                  className="min-h-[34px] px-2.5 flex items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Video</span>
                </button>
              )}
              <div
                title={
                  callQualityStats?.rttMs !== null && callQualityStats?.rttMs !== undefined
                    ? `Signal delay: ${callQualityStats.rttMs} ms`
                    : undefined
                }
                className="text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums pl-1"
              >
                <span>{activeCall.status === 'active' ? formatDuration(elapsed) : '00:00'}</span>
                <span className="block text-[10px] font-sans text-slate-400">
                  {activeCall.status === 'ringing'
                    ? 'Ringing'
                    : callQualityStats?.connectionState === 'reconnecting'
                    ? 'Reconnecting'
                    : callQualityStats?.connectionState === 'disconnected' ||
                      callQualityStats?.connectionState === 'failed'
                    ? 'Tap Reconnect'
                    : 'Connected'}
                </span>
              </div>
            </div>
          </div>

          {callError && (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-amber-500/10 border border-amber-500/30 px-2.5 py-1.5 text-[11px] text-amber-700 dark:text-amber-300">
              <span className="truncate">{callError}</span>
              <button type="button" onClick={onClearError} className="font-semibold cursor-pointer">
                OK
              </button>
            </div>
          )}

          {/* Compact Live Voice Waveform when video stage is hidden */}
          {!showVideoStage && (
            <div className="flex items-center justify-center gap-1.5 h-8 rounded-xl bg-slate-100 dark:bg-[#0B0F14] px-4">
              {bars.map((mult, idx) => {
                const heightPct =
                  activeCall.isMuted || activeCall.isOnHold
                    ? 14
                    : Math.max(18, Math.min(95, audioLevel * mult + 16));
                return (
                  <span
                    key={idx}
                    style={{ height: `${heightPct}%` }}
                    className="w-1.5 rounded-full bg-emerald-500 transition-[height] duration-100"
                  />
                );
              })}
            </div>
          )}

          {/* Expandable Video Effects & Audio DSP Studio Panel */}
          {showStudioDrawer && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E141C] p-3 space-y-2.5 max-h-52 overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Call Controls &amp; Effects
                </p>
                <div className="flex items-center gap-1.5">
                  {onToggleHold && (
                    <button
                      type="button"
                      onClick={onToggleHold}
                      className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        activeCall.isOnHold
                          ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171F2B] text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <Pause className="h-3 w-3" />
                      <span>{activeCall.isOnHold ? 'Resume Call' : 'Hold Call'}</span>
                    </button>
                  )}
                  {hasLocalVideo && (
                    <button
                      type="button"
                      onClick={() => void onSwitchCamera()}
                      className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171F2B] text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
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
                    <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      Backgrounds &amp; Privacy Blur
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
                              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171F2B] text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {bg.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      Color Filters
                    </p>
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
                              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171F2B] text-slate-700 dark:text-slate-300'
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
                          ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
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
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Mirror</span>
                    </button>
                  </div>
                </>
              )}

              {onUpdateAudioPrefs && (
                <div className="space-y-1 pt-1 border-t border-slate-200 dark:border-slate-800">
                  <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
                    <Sliders className="h-3 w-3 text-emerald-500" />
                    <span>Audio Cleanup</span>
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
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {item.label}: {audioPrefs[item.key] ? 'ON' : 'OFF'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Clean Ergonomic Primary Call Controls */}
          <div className="grid grid-cols-5 gap-1.5">
            <button
              type="button"
              onClick={onToggleMute}
              className={`min-h-[46px] px-1.5 inline-flex flex-col items-center justify-center gap-0.5 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                activeCall.isMuted
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {activeCall.isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              <span className="truncate max-w-full">
                {activeCall.isMuted ? 'Muted' : 'Mute'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleVideo}
              title={
                hasLocalVideo
                  ? activeCall.isVideoEnabled
                    ? 'Turn off camera'
                    : 'Turn on camera'
                  : 'Switch to Video Call'
              }
              className={`min-h-[46px] px-1.5 inline-flex flex-col items-center justify-center gap-0.5 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                hasLocalVideo && !activeCall.isVideoEnabled
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : hasLocalVideo && activeCall.isVideoEnabled
                  ? 'border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {hasLocalVideo && !activeCall.isVideoEnabled ? (
                <VideoOff className="h-4 w-4" />
              ) : (
                <Video className="h-4 w-4" />
              )}
              <span className="truncate max-w-full">
                {hasLocalVideo ? (activeCall.isVideoEnabled ? 'Cam On' : 'Cam Off') : 'Video'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleSpeaker}
              aria-label="Toggle speaker"
              className={`min-h-[46px] px-1.5 inline-flex flex-col items-center justify-center gap-0.5 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                activeCall.isSpeakerMuted
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {activeCall.isSpeakerMuted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
              <span className="truncate max-w-full">
                {activeCall.isSpeakerMuted ? 'Muted' : 'Audio'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowStudioDrawer((v) => !v)}
              aria-label="Hold, Flip Camera & Call Effects"
              title="Hold, Flip Camera, Backgrounds & Audio Filters"
              className={`min-h-[46px] px-1.5 inline-flex flex-col items-center justify-center gap-0.5 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer ${
                showStudioDrawer ||
                activeCall.isOnHold ||
                videoEffects.backgroundId !== 'none' ||
                videoEffects.filterId !== 'none'
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Wand2 className="h-4 w-4" />
              <span className="truncate max-w-full">
                {activeCall.isOnHold ? 'On Hold' : 'More'}
              </span>
            </button>

            <button
              type="button"
              onClick={onEnd}
              className="min-h-[46px] px-1.5 inline-flex flex-col items-center justify-center gap-0.5 rounded-xl bg-rose-600 text-[11px] font-semibold text-white hover:bg-rose-500 transition-colors cursor-pointer"
            >
              <PhoneOff className="h-4 w-4" />
              <span>End</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
