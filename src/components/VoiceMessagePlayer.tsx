import React, { useEffect, useRef, useState } from 'react';
import { Download, FileText, Loader2, Pause, Play, X } from 'lucide-react';
import { requestAudioTranscription } from '../lib/demoAiCall';

interface VoiceMessagePlayerProps {
  src: string;
  isMine: boolean;
  mediaName?: string;
  languageName?: string;
}

const VOICE_SPEED_STORAGE_KEY = 'clearline_voice_speed';
const VOICE_PLAY_EVENT = 'clearline:voice-play';

function readInitialVoiceSpeed(): number {
  if (typeof localStorage === 'undefined') return 1;
  const raw = Number(localStorage.getItem(VOICE_SPEED_STORAGE_KEY) || 1);
  return raw === 1.5 || raw === 2 ? raw : 1;
}

function formatAudioSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

const WAVEFORM_BARS = [35, 65, 90, 50, 75, 100, 60, 85, 45, 70, 95, 55, 80, 40, 68, 50];

export const VoiceMessagePlayer: React.FC<VoiceMessagePlayerProps> = ({
  src,
  isMine,
  mediaName,
  languageName,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playerIdRef = useRef(`vmp_${Math.random().toString(36).slice(2, 10)}`);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [speed, setSpeed] = useState<number>(() => readInitialVoiceSpeed());
  const [transcribing, setTranscribing] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);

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
    setDuration(0);
  }, [src]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }
    try {
      window.dispatchEvent(new CustomEvent<string>(VOICE_PLAY_EVENT, { detail: playerIdRef.current }));
      const latestSavedSpeed = readInitialVoiceSpeed();
      if (latestSavedSpeed !== speed) {
        setSpeed(latestSavedSpeed);
      }
      audio.playbackRate = latestSavedSpeed;
      await audio.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
    }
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

  const handleSeekBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    if (!audio || !duration || !Number.isFinite(duration)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    audio.currentTime = ratio * duration;
    setCurrentTime(audio.currentTime);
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

  return (
    <div className="mb-1.5 min-w-[232px] max-w-full space-y-2">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime || 0)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        className="hidden"
      />

      <div
        className={`flex items-center gap-2.5 rounded-2xl px-2 py-1.5 ${
          isMine
            ? 'bg-black/[0.06] dark:bg-black/25 text-[#111B21] dark:text-[#E9EDEF]'
            : 'bg-[#F0F2F5] dark:bg-[#111B21] text-[#111B21] dark:text-[#E9EDEF]'
        }`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            void togglePlay();
          }}
          aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
          className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-transform active:scale-95 ${
            isMine
              ? 'bg-[#008069] dark:bg-[#00A884] text-white hover:opacity-90'
              : 'bg-[#008069] dark:bg-[#00A884] text-white hover:opacity-90'
          }`}
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
        </button>

        <div className="flex-1 min-w-0 space-y-1">
          {/* Interactive Waveform Scrub Bar */}
          <div
            onClick={(e) => {
              e.stopPropagation();
              handleSeekBarClick(e);
            }}
            onKeyDown={handleSeekBarKeyDown}
            role="slider"
            aria-label="Seek voice note (use Left and Right arrow keys to seek 5 seconds)"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            tabIndex={0}
            className="flex items-center gap-[3px] h-6 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#00A884] rounded"
          >
            {WAVEFORM_BARS.map((pct, idx) => {
              const barRatio = (idx + 1) / WAVEFORM_BARS.length;
              const active = barRatio <= progressRatio;
              return (
                <span
                  key={idx}
                  style={{ height: `${pct}%` }}
                  className={`flex-1 rounded-full transition-colors ${
                    active
                      ? isMine
                        ? 'bg-[#008069] dark:bg-[#53BDEB]'
                        : 'bg-[#008069] dark:bg-[#00A884]'
                      : isMine
                      ? 'bg-black/20 dark:bg-white/30'
                      : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums opacity-90">
            <span>
              {isPlaying || currentTime > 0
                ? formatAudioSeconds(currentTime)
                : formatAudioSeconds(duration)}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCycleSpeed();
                }}
                aria-label={`Change playback speed (currently ${speed}x)`}
                className={`min-h-[24px] px-2 rounded-full text-[10px] font-bold cursor-pointer ${
                  isMine
                    ? 'bg-black/10 hover:bg-black/15 dark:bg-white/20 dark:hover:bg-white/30 text-[#111B21] dark:text-white'
                    : 'bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700'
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
                className="min-h-[24px] min-w-[24px] inline-flex items-center justify-center rounded-full opacity-80 hover:opacity-100"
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
};
