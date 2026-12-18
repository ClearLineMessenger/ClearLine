import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileText, Loader2, Mic, Pause, Play, X } from 'lucide-react';
import { requestAudioTranscription } from '../lib/demoAiCall';

interface VoiceMessagePlayerProps {
  src: string;
  isMine: boolean;
  messageId?: string;
  mediaName?: string;
  languageName?: string;
  senderName?: string;
  senderPhotoUrl?: string;
  defaultPlaybackSpeed?: 1 | 1.5 | 2;
  waveform?: number[];
  durationSec?: number;
  autoPlayTrigger?: number;
  onPlaybackEnded?: () => void;
}

const VOICE_SPEED_STORAGE_KEY = 'clearline_voice_speed';
const VOICE_LISTENED_STORAGE_KEY = 'clearline_voice_listened_v1';
const VOICE_PLAY_EVENT = 'clearline:voice-play';

function readInitialVoiceSpeed(fallback?: number): number {
  if (typeof localStorage === 'undefined') return fallback || 1;
  const raw = Number(localStorage.getItem(VOICE_SPEED_STORAGE_KEY) || fallback || 1);
  return raw === 1.5 || raw === 2 ? raw : 1;
}

function isVoiceMessageListened(messageId?: string): boolean {
  if (!messageId || typeof localStorage === 'undefined') return false;
  try {
    const raw = localStorage.getItem(VOICE_LISTENED_STORAGE_KEY);
    if (!raw) return false;
    const arr = JSON.parse(raw);
    return Array.isArray(arr) && arr.includes(messageId);
  } catch {
    return false;
  }
}

function markVoiceMessageListened(messageId?: string): void {
  if (!messageId || typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(VOICE_LISTENED_STORAGE_KEY);
    const prev: string[] = raw ? JSON.parse(raw) : [];
    const safePrev = Array.isArray(prev) ? prev.filter((x) => typeof x === 'string') : [];
    if (safePrev.includes(messageId)) return;
    const next = [messageId, ...safePrev].slice(0, 200);
    localStorage.setItem(VOICE_LISTENED_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

function formatAudioSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

const DEFAULT_WAVEFORM_BARS = [
  32, 62, 88, 48, 76, 100, 58, 86, 44, 72, 94, 54, 82, 42, 68, 52, 74, 46, 80, 56, 70, 48,
];

export const VoiceMessagePlayer: React.FC<VoiceMessagePlayerProps> = React.memo(({
  src,
  isMine,
  messageId,
  mediaName,
  languageName,
  senderName,
  senderPhotoUrl,
  defaultPlaybackSpeed,
  waveform,
  durationSec,
  autoPlayTrigger = 0,
  onPlaybackEnded,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const waveformRef = useRef<HTMLDivElement | null>(null);
  const scrubbingRef = useRef(false);
  const rafLoopRef = useRef<number | null>(null);
  const playerIdRef = useRef(`vmp_${Math.random().toString(36).slice(2, 10)}`);

  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(
    typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0
      ? durationSec
      : 0
  );
  const [currentTime, setCurrentTime] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [speed, setSpeed] = useState<number>(() => readInitialVoiceSpeed(defaultPlaybackSpeed));
  const [listened, setListened] = useState<boolean>(() =>
    isMine ? true : isVoiceMessageListened(messageId)
  );
  const [transcribing, setTranscribing] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);

  const activeWaveform =
    Array.isArray(waveform) && waveform.length >= 6
      ? waveform.slice(0, 32).map((n) => Math.max(15, Math.min(100, Math.round(n))))
      : DEFAULT_WAVEFORM_BARS;

  // 60fps smooth progress interpolation while playing
  useEffect(() => {
    if (!isPlaying) {
      if (rafLoopRef.current !== null) {
        window.cancelAnimationFrame(rafLoopRef.current);
        rafLoopRef.current = null;
      }
      return;
    }
    const tick = () => {
      const audio = audioRef.current;
      if (audio && !audio.paused && !scrubbingRef.current) {
        setCurrentTime(audio.currentTime || 0);
      }
      rafLoopRef.current = window.requestAnimationFrame(tick);
    };
    rafLoopRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafLoopRef.current !== null) {
        window.cancelAnimationFrame(rafLoopRef.current);
        rafLoopRef.current = null;
      }
    };
  }, [isPlaying]);

  useEffect(() => {
    if (defaultPlaybackSpeed && (defaultPlaybackSpeed === 1 || defaultPlaybackSpeed === 1.5 || defaultPlaybackSpeed === 2)) {
      setSpeed(defaultPlaybackSpeed);
    }
  }, [defaultPlaybackSpeed]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    const onOtherPlay = (ev: Event) => {
      const custom = ev as CustomEvent<string>;
      if (custom.detail !== playerIdRef.current && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        setIsPlaying(false);
      }
    };
    window.addEventListener(VOICE_PLAY_EVENT, onOtherPlay);
    return () => window.removeEventListener(VOICE_PLAY_EVENT, onOtherPlay);
  }, []);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setAudioError(null);
    setDuration(
      typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0
        ? durationSec
        : 0
    );
  }, [src, durationSec]);

  const markPlayed = useCallback(() => {
    if (!listened) {
      setListened(true);
      markVoiceMessageListened(messageId);
    }
  }, [listened, messageId]);

  const startPlayback = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      setAudioError(null);
      window.dispatchEvent(
        new CustomEvent<string>(VOICE_PLAY_EVENT, { detail: playerIdRef.current })
      );
      const latestSavedSpeed = readInitialVoiceSpeed(defaultPlaybackSpeed);
      if (latestSavedSpeed !== speed) {
        setSpeed(latestSavedSpeed);
      }
      audio.playbackRate = latestSavedSpeed;
      await audio.play();
      setIsPlaying(true);
      markPlayed();
    } catch {
      setIsPlaying(false);
      setAudioError('Audio playback unavailable here — tap Download to open.');
    }
  }, [defaultPlaybackSpeed, markPlayed, speed]);

  // Triggered automatically when previous queued voice message finishes (autoPlayTrigger increments)
  useEffect(() => {
    if (autoPlayTrigger > 0) {
      void startPlayback();
    }
  }, [autoPlayTrigger, startPlayback]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }
    await startPlayback();
  };

  const handleCycleSpeed = () => {
    const order = [1, 1.5, 2];
    const next = order[(order.indexOf(speed) + 1) % order.length];
    setSpeed(next);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(VOICE_SPEED_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
    }
  };

  const seekToClientX = (clientX: number) => {
    const audio = audioRef.current;
    const bar = waveformRef.current;
    if (!audio || !bar || !duration || !Number.isFinite(duration)) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    audio.currentTime = ratio * duration;
    setCurrentTime(audio.currentTime);
  };

  const handlePointerDownBar = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    scrubbingRef.current = true;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
    seekToClientX(e.clientX);
  };

  const handlePointerMoveBar = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) return;
    e.stopPropagation();
    seekToClientX(e.clientX);
  };

  const handlePointerUpBar = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbingRef.current) return;
    e.stopPropagation();
    scrubbingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handleSeekBarKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration || !Number.isFinite(duration)) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      audio.currentTime = Math.min(duration, audio.currentTime + 5);
      setCurrentTime(audio.currentTime);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      audio.currentTime = Math.max(0, audio.currentTime - 5);
      setCurrentTime(audio.currentTime);
    } else if (e.key === 'Home') {
      e.preventDefault();
      audio.currentTime = 0;
      setCurrentTime(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      audio.currentTime = duration;
      setCurrentTime(duration);
    } else if (e.key === ' ') {
      e.preventDefault();
      void togglePlay();
    }
  };

  const handleTranscribe = async () => {
    if (transcribing) return;
    setTranscribeError(null);
    setTranscribing(true);
    try {
      let audioBase64 = '';
      let mimeType = 'audio/webm';
      if (src.startsWith('data:')) {
        const commaIdx = src.indexOf(',');
        const header = src.slice(5, commaIdx);
        const semiIdx = header.indexOf(';');
        if (semiIdx > 0) mimeType = header.slice(0, semiIdx);
        audioBase64 = commaIdx >= 0 ? src.slice(commaIdx + 1) : '';
      } else {
        const resp = await fetch(src);
        const blob = await resp.blob();
        mimeType = blob.type || 'audio/webm';
        audioBase64 = await new Promise<string>((resolve, reject) => {
          const r = new FileReader();
          r.onloadend = () => {
            const s = typeof r.result === 'string' ? r.result : '';
            const idx = s.indexOf(',');
            resolve(idx >= 0 ? s.slice(idx + 1) : s);
          };
          r.onerror = () => reject(new Error('Unable to read voice note audio.'));
          r.readAsDataURL(blob);
        });
      }
      if (!audioBase64) throw new Error('Audio payload unavailable for transcription.');
      const res = await requestAudioTranscription({
        audioBase64,
        mimeType,
        languageName,
      });
      setTranscript(res.transcript);
    } catch (err) {
      setTranscribeError(
        err instanceof Error ? err.message : 'Unable to transcribe this voice note.'
      );
    } finally {
      setTranscribing(false);
    }
  };

  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const senderInitial = (senderName || 'U').trim().charAt(0).toUpperCase();

  return (
    <div className="mb-1.5 min-w-[248px] max-w-full space-y-2">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
        onError={() => {
          setIsPlaying(false);
          setAudioError('Voice format unsupported in this browser — tap Download to save.');
        }}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
          onPlaybackEnded?.();
        }}
        className="hidden"
      />

      <div className="flex items-center gap-2.5 py-0.5 text-[#111B21] dark:text-[#E9EDEF]">
        {/* Sender avatar + WhatsApp mic badge (emerald unplayed -> blue played) */}
        <div className="relative h-11 w-11 shrink-0">
          {senderPhotoUrl ? (
            <img
              src={senderPhotoUrl}
              alt={senderName || 'Voice sender'}
              className="h-11 w-11 rounded-full object-cover border border-black/10 dark:border-white/15"
            />
          ) : (
            <div className="h-11 w-11 rounded-full bg-[#008069]/18 dark:bg-[#00A884]/25 text-[#008069] dark:text-[#00A884] font-bold text-sm flex items-center justify-center">
              {senderInitial}
            </div>
          )}
          <span
            aria-hidden="true"
            className={`absolute -bottom-0.5 -right-0.5 h-[18px] w-[18px] rounded-full flex items-center justify-center ring-2 ${
              isMine
                ? 'ring-[#D9FDD3] dark:ring-[#005C4B]'
                : 'ring-white dark:ring-[#202C33]'
            } ${
              !isMine && !listened
                ? 'bg-[#25D366] text-[#111B21]'
                : 'bg-[#53BDEB] text-slate-950'
            }`}
          >
            <Mic className="h-2.5 w-2.5" />
          </span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void togglePlay();
          }}
          aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
          className="h-9 w-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10"
        >
          {isPlaying ? (
            <Pause className="h-5 w-5 fill-current" />
          ) : (
            <Play className="h-5 w-5 ml-0.5 fill-current" />
          )}
        </button>

        <div className="flex-1 min-w-0 space-y-1">
          {/* Interactive Pointer-Scrubbable Waveform with WhatsApp Scrubber Knob */}
          <div
            ref={waveformRef}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={handlePointerDownBar}
            onPointerMove={handlePointerMoveBar}
            onPointerUp={handlePointerUpBar}
            onPointerCancel={handlePointerUpBar}
            onKeyDown={handleSeekBarKeyDown}
            role="slider"
            aria-label="Seek voice note (drag waveform or use Left and Right arrow keys to seek 5 seconds)"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            tabIndex={0}
            className="relative flex items-center gap-[2.5px] h-7 cursor-pointer touch-none select-none focus:outline-none focus:ring-2 focus:ring-[#00A884] rounded"
          >
            <span
              aria-hidden="true"
              style={{ left: `calc(${(progressRatio * 100).toFixed(1)}% - 5px)` }}
              className={`pointer-events-none absolute top-1/2 -translate-y-1/2 h-3 w-3 rounded-full shadow-xs transition-colors ${
                !isMine && !listened
                  ? 'bg-[#25D366]'
                  : isMine
                  ? 'bg-[#53BDEB]'
                  : 'bg-[#00A884]'
              }`}
            />
            {activeWaveform.map((pct, idx) => {
              const barRatio = (idx + 1) / activeWaveform.length;
              const prevBarRatio = idx / activeWaveform.length;
              const active = barRatio <= progressRatio;
              const isHeadBar =
                isPlaying && progressRatio >= prevBarRatio && progressRatio <= barRatio;
              return (
                <span
                  key={idx}
                  style={{ height: `${isHeadBar ? Math.min(100, pct + 14) : pct}%` }}
                  className={`flex-1 rounded-full transition-[background-color,height] duration-100 ${
                    active
                      ? isMine
                        ? 'bg-[#027EB5] dark:bg-[#53BDEB]'
                        : !listened
                        ? 'bg-[#25D366]'
                        : 'bg-[#008069] dark:bg-[#00A884]'
                      : isMine
                      ? 'bg-black/20 dark:bg-white/30'
                      : 'bg-slate-300 dark:bg-slate-500/60'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums opacity-85">
            <div className="flex items-center gap-1.5">
              {!isMine && !listened && (
                <span
                  title="Unplayed voice message"
                  className="h-2 w-2 rounded-full bg-[#25D366] shrink-0"
                />
              )}
              <span>
                {isPlaying || currentTime > 0
                  ? formatAudioSeconds(currentTime)
                  : formatAudioSeconds(duration)}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCycleSpeed();
                }}
                aria-label={`Change playback speed (currently ${speed}x)`}
                className={`min-h-[22px] px-2 rounded-full text-[10px] font-bold cursor-pointer ${
                  isMine
                    ? 'bg-black/10 hover:bg-black/15 dark:bg-white/20 dark:hover:bg-white/30 text-[#111B21] dark:text-white'
                    : 'bg-[#E9EDEF] dark:bg-[#2A3942] hover:opacity-85 text-[#54656F] dark:text-[#E9EDEF]'
                }`}
              >
                {speed}x
              </button>
              <a
                href={src}
                download={mediaName || 'clearline-voice-note.webm'}
                onClick={(e) => e.stopPropagation()}
                aria-label="Download voice note"
                title="Download"
                className="min-h-[22px] min-w-[22px] inline-flex items-center justify-center rounded-full opacity-75 hover:opacity-100"
              >
                <Download className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* On-Demand Voice Transcription Row */}
      <div className="flex items-center justify-between gap-2 text-[11px] px-0.5">
        <button
          type="button"
          disabled={transcribing}
          onClick={(e) => {
            e.stopPropagation();
            void handleTranscribe();
          }}
          className={`inline-flex items-center gap-1 font-medium cursor-pointer disabled:opacity-60 ${
            isMine
              ? 'text-[#008069] dark:text-[#7CE7D3] hover:underline'
              : 'text-[#008069] dark:text-[#00A884] hover:underline'
          }`}
        >
          {transcribing ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <FileText className="h-3 w-3" />
          )}
          <span>{transcribing ? 'Transcribing...' : transcript ? 'Re-transcribe' : 'Transcribe'}</span>
        </button>
      </div>

      {audioError && (
        <p className="rounded-lg bg-amber-500/15 px-2.5 py-1 text-[11px] text-amber-800 dark:text-amber-300">
          {audioError}
        </p>
      )}

      {transcript && (
        <p
          dir="auto"
          className={`rounded-lg px-2.5 py-1.5 text-xs leading-relaxed ${
            isMine
              ? 'bg-black/[0.06] dark:bg-black/25 text-[#111B21] dark:text-[#E9EDEF] border border-black/10 dark:border-white/15'
              : 'bg-[#F0F2F5] dark:bg-[#111B21] text-[#111B21] dark:text-[#E9EDEF] border border-[#E9EDEF] dark:border-[#222E35]'
          }`}
        >
          {transcript}
        </p>
      )}

      {transcribeError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-lg bg-rose-500/15 px-2.5 py-1 text-[11px] text-rose-700 dark:text-rose-300"
        >
          <span className="truncate">{transcribeError}</span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setTranscribeError(null);
            }}
            aria-label="Dismiss transcription error"
            className="shrink-0 opacity-80 hover:opacity-100 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  );
});
