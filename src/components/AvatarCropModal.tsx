import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Film, Pause, Play, RotateCw, Scissors, Undo2, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  clampAvatarPanOffset,
  computeAvatarCropMetrics,
  exportCroppedSquareAvatarDataUrl,
  exportTrimmedVideoAvatarDataUrl,
  normalizeQuarterRotation,
} from '../lib/avatarCrop';
import { clampAvatarVideoWindow, MAX_AVATAR_VIDEO_DURATION_SEC } from '../lib/profileVisuals';

interface AvatarCropModalProps {
  sourceSrc: string | null;
  mediaKind?: 'image' | 'video';
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void;
}

const DEFAULT_VIEWPORT_SIZE = 280;

export const AvatarCropModal: React.FC<AvatarCropModalProps> = ({
  sourceSrc,
  mediaKind = 'image',
  onCancel,
  onConfirm,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    baseOffsetX: number;
    baseOffsetY: number;
  } | null>(null);

  const [viewportSize, setViewportSize] = useState(DEFAULT_VIEWPORT_SIZE);
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotationDeg, setRotationDeg] = useState<0 | 90 | 180 | 270>(0);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [applying, setApplying] = useState(false);
  const [encodeProgress, setEncodeProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Video 10-second trimmer state
  const [videoDurationSec, setVideoDurationSec] = useState(0);
  const [clipStartSec, setClipStartSec] = useState(0);
  const [clipLengthSec, setClipLengthSec] = useState(MAX_AVATAR_VIDEO_DURATION_SEC);
  const [videoPlaying, setVideoPlaying] = useState(true);

  const isVideo = mediaKind === 'video';

  useEffect(() => {
    setNaturalSize(null);
    setZoom(1);
    setRotationDeg(0);
    setOffset({ x: 0, y: 0 });
    setError(null);
    setEncodeProgress(0);
    setVideoDurationSec(0);
    setClipStartSec(0);
    setClipLengthSec(MAX_AVATAR_VIDEO_DURATION_SEC);
    setVideoPlaying(true);
  }, [sourceSrc, mediaKind]);

  useEffect(() => {
    if (!sourceSrc) return;
    const measure = () => {
      const stageWidth = stageRef.current?.clientWidth || 320;
      const stageHeight = stageRef.current?.clientHeight || 340;
      const next = Math.max(196, Math.min(300, Math.floor(Math.min(stageWidth, stageHeight) - 24)));
      setViewportSize(next);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [sourceSrc]);

  useEffect(() => {
    if (!sourceSrc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !applying) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sourceSrc, applying, onCancel]);

  const trimWindow = useMemo(
    () =>
      clampAvatarVideoWindow({
        totalDurationSec: videoDurationSec || MAX_AVATAR_VIDEO_DURATION_SEC,
        startSec: clipStartSec,
        desiredLengthSec: clipLengthSec,
      }),
    [videoDurationSec, clipStartSec, clipLengthSec]
  );

  // Loop preview strictly inside trimmed <= 10s window
  useEffect(() => {
    if (!isVideo || !sourceSrc || !videoRef.current || applying) return;
    const vid = videoRef.current;
    const onTimeUpdate = () => {
      if (vid.currentTime < trimWindow.startSec - 0.05 || vid.currentTime >= trimWindow.endSec) {
        vid.currentTime = trimWindow.startSec;
      }
    };
    vid.addEventListener('timeupdate', onTimeUpdate);
    return () => vid.removeEventListener('timeupdate', onTimeUpdate);
  }, [isVideo, sourceSrc, trimWindow, applying]);

  const metrics = useMemo(() => {
    if (!naturalSize) return null;
    return computeAvatarCropMetrics({
      naturalWidth: naturalSize.width,
      naturalHeight: naturalSize.height,
      rotationDeg,
      zoom,
      viewportSize,
    });
  }, [naturalSize, rotationDeg, zoom, viewportSize]);

  const clampedOffset = useMemo(() => {
    if (!metrics) return { x: 0, y: 0 };
    return clampAvatarPanOffset(offset, metrics);
  }, [offset, metrics]);

  useEffect(() => {
    if (!metrics) return;
    setOffset((prev) => {
      const clamped = clampAvatarPanOffset(prev, metrics);
      if (clamped.x === prev.x && clamped.y === prev.y) return prev;
      return clamped;
    });
  }, [metrics]);

  if (!sourceSrc) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!metrics) return;
    e.preventDefault();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseOffsetX: clampedOffset.x,
      baseOffsetY: clampedOffset.y,
    };
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = dragRef.current;
    if (!active || active.pointerId !== e.pointerId || !metrics) return;
    const dx = e.clientX - active.startX;
    const dy = e.clientY - active.startY;
    setOffset(
      clampAvatarPanOffset(
        {
          x: active.baseOffsetX + dx,
          y: active.baseOffsetY + dy,
        },
        metrics
      )
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const active = dragRef.current;
    if (!active || active.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    setZoom((prev) => Math.max(1, Math.min(3, Number((prev + delta).toFixed(2)))));
  };

  const handleApply = async () => {
    if (!naturalSize || applying) return;
    if (!isVideo && !imgRef.current) return;
    setApplying(true);
    setError(null);
    setEncodeProgress(0);
    try {
      if (isVideo) {
        try {
          videoRef.current?.pause();
        } catch {
          // Ignore
        }
        const dataUrl = await exportTrimmedVideoAvatarDataUrl({
          sourceUrl: sourceSrc,
          naturalWidth: naturalSize.width,
          naturalHeight: naturalSize.height,
          rotationDeg,
          zoom,
          offsetX: clampedOffset.x,
          offsetY: clampedOffset.y,
          viewportSize,
          startSec: trimWindow.startSec,
          endSec: trimWindow.endSec,
          onProgress: (pct) => setEncodeProgress(pct),
        });
        onConfirm(dataUrl);
      } else {
        const dataUrl = exportCroppedSquareAvatarDataUrl({
          image: imgRef.current!,
          naturalWidth: naturalSize.width,
          naturalHeight: naturalSize.height,
          rotationDeg,
          zoom,
          offsetX: clampedOffset.x,
          offsetY: clampedOffset.y,
          viewportSize,
        });
        onConfirm(dataUrl);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isVideo
          ? 'Unable to save animated video avatar.'
          : 'Unable to adjust profile picture.'
      );
    } finally {
      setApplying(false);
    }
  };

  const renderMediaWidth = naturalSize && metrics ? naturalSize.width * metrics.scale : 0;
  const renderMediaHeight = naturalSize && metrics ? naturalSize.height * metrics.scale : 0;
  const maxSelectableStart = Math.max(
    0,
    (videoDurationSec || MAX_AVATAR_VIDEO_DURATION_SEC) - trimWindow.durationSec
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isVideo ? 'Trim and frame video profile picture' : 'Adjust profile picture'}
      className="fixed inset-0 z-[75] bg-[#0B141A] text-white flex flex-col w-full h-[100dvh] overflow-hidden select-none"
    >
      {/* Top WhatsApp-style Header */}
      <header className="px-3 sm:px-6 min-h-[58px] py-2 bg-[#111B21]/95 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onCancel}
            disabled={applying}
            aria-label="Cancel crop"
            className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[#AEBAC1] hover:text-white hover:bg-white/10 cursor-pointer disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-[#E9EDEF] truncate inline-flex items-center gap-1.5">
              {isVideo && <Film className="h-4 w-4 text-[#25D366] shrink-0" />}
              <span>{isVideo ? 'Short Video Avatar (Up to 10s)' : 'Move and scale'}</span>
            </h3>
            <p className="text-[11px] text-[#8696A0] truncate">
              {isVideo
                ? 'Trim up to 10 seconds & center inside the circle'
                : 'Drag to center your face inside the circle'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isVideo && (
            <button
              type="button"
              disabled={applying}
              onClick={() => {
                const v = videoRef.current;
                if (!v) return;
                if (v.paused) {
                  void v.play();
                  setVideoPlaying(true);
                } else {
                  v.pause();
                  setVideoPlaying(false);
                }
              }}
              aria-label={videoPlaying ? 'Pause video preview' : 'Play video preview'}
              className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[#E9EDEF] hover:bg-white/10 cursor-pointer disabled:opacity-50"
            >
              {videoPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
          )}
          <button
            type="button"
            disabled={applying}
            onClick={() => {
              setRotationDeg((prev) => normalizeQuarterRotation(prev + 90));
              setOffset({ x: 0, y: 0 });
            }}
            aria-label="Rotate 90 degrees"
            title="Rotate 90°"
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[#E9EDEF] hover:bg-white/10 cursor-pointer disabled:opacity-50"
          >
            <RotateCw className="h-4.5 w-4.5" />
          </button>
          <button
            type="button"
            disabled={applying}
            onClick={() => {
              setZoom(1);
              setRotationDeg(0);
              setOffset({ x: 0, y: 0 });
            }}
            aria-label="Reset zoom and position"
            title="Reset position"
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[#AEBAC1] hover:text-white hover:bg-white/10 cursor-pointer disabled:opacity-50"
          >
            <Undo2 className="h-4.5 w-4.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleApply()}
            disabled={!naturalSize || applying}
            className="min-h-[40px] px-4 rounded-full bg-[#00A884] hover:bg-[#06CF9C] text-[#111B21] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
            <span>
              {applying
                ? isVideo
                  ? `Saving ${encodeProgress}%`
                  : 'Saving...'
                : 'Done'}
            </span>
          </button>
        </div>
      </header>

      {/* Interactive Circular Crop Canvas */}
      <div
        ref={stageRef}
        onWheel={handleWheelZoom}
        className="relative flex-1 flex items-center justify-center overflow-hidden px-4 py-4"
      >
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ width: viewportSize, height: viewportSize }}
          className={`relative touch-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {isVideo ? (
            <video
              ref={videoRef}
              src={sourceSrc}
              autoPlay
              loop
              muted
              playsInline
              onLoadedMetadata={(e) => {
                const el = e.currentTarget;
                const w = el.videoWidth || 320;
                const h = el.videoHeight || 320;
                const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 10;
                setNaturalSize({ width: w, height: h });
                setVideoDurationSec(dur);
                setClipLengthSec(Math.min(MAX_AVATAR_VIDEO_DURATION_SEC, Math.max(0.5, dur)));
                setClipStartSec(0);
              }}
              onError={() => setError('Selected video could not be decoded.')}
              style={
                naturalSize && metrics
                  ? {
                      position: 'absolute',
                      left: '50%',
                      top: '50%',
                      width: `${renderMediaWidth}px`,
                      height: `${renderMediaHeight}px`,
                      maxWidth: 'none',
                      maxHeight: 'none',
                      transform: `translate(-50%, -50%) translate(${clampedOffset.x}px, ${clampedOffset.y}px) rotate(${rotationDeg}deg)`,
                      transformOrigin: 'center center',
                    }
                  : { opacity: 0 }
              }
              className="pointer-events-none select-none"
            />
          ) : (
            <img
              ref={imgRef}
              src={sourceSrc}
              alt="Adjust profile photo"
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget;
                const w = el.naturalWidth || el.width;
                const h = el.naturalHeight || el.height;
                if (w > 0 && h > 0) {
                  setNaturalSize({ width: w, height: h });
                } else {
                  setError('Selected image could not be loaded.');
                }
              }}
              onError={() => setError('Selected image could not be decoded.')}
              style={
                naturalSize && metrics
                  ? {
                      position: 'absolute',
                      left: '50%',
                      top: '50%',
                      width: `${renderMediaWidth}px`,
                      height: `${renderMediaHeight}px`,
                      maxWidth: 'none',
                      maxHeight: 'none',
                      transform: `translate(-50%, -50%) translate(${clampedOffset.x}px, ${clampedOffset.y}px) rotate(${rotationDeg}deg)`,
                      transformOrigin: 'center center',
                    }
                  : { opacity: 0 }
              }
              className="pointer-events-none select-none"
            />
          )}

          {/* Circular Dim Mask Outside Viewport */}
          <div
            aria-hidden="true"
            style={{
              boxShadow: '0 0 0 9999px rgba(11, 20, 26, 0.72)',
            }}
            className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/90"
          />

          {/* Subtle Rule-of-Thirds Grid Inside Circle while Dragging */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 rounded-full overflow-hidden transition-opacity duration-150 ${
              isDragging ? 'opacity-75' : 'opacity-25'
            }`}
          >
            <div className="absolute inset-x-0 top-1/3 h-px bg-white/40" />
            <div className="absolute inset-x-0 top-2/3 h-px bg-white/40" />
            <div className="absolute inset-y-0 left-1/3 w-px bg-white/40" />
            <div className="absolute inset-y-0 left-2/3 w-px bg-white/40" />
          </div>
        </div>
      </div>

      {/* Bottom Zoom + 10-Second Video Trimmer Controls */}
      <footer className="px-4 sm:px-8 py-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] bg-[#111B21]/95 border-t border-white/10 shrink-0 space-y-3">
        {error && (
          <p className="text-center text-xs font-medium text-rose-400">{error}</p>
        )}

        {isVideo && (
          <div className="max-w-md mx-auto rounded-2xl border border-white/10 bg-[#0B141A]/80 px-3.5 py-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#25D366]">
                <Scissors className="h-3.5 w-3.5" />
                <span>
                  Loop Window: {trimWindow.startSec.toFixed(1)}s – {trimWindow.endSec.toFixed(1)}s (
                  {trimWindow.durationSec.toFixed(1)}s max 10s)
                </span>
              </span>
              <span className="font-mono text-[#AEBAC1]">
                Total {videoDurationSec > 0 ? `${videoDurationSec.toFixed(1)}s` : '...'}
              </span>
            </div>

            {maxSelectableStart > 0.05 && (
              <div className="flex items-center gap-2.5">
                <span className="text-[10px] font-medium text-[#8696A0] w-14 shrink-0">
                  Start At
                </span>
                <input
                  type="range"
                  min={0}
                  max={maxSelectableStart}
                  step={0.1}
                  disabled={applying}
                  value={trimWindow.startSec}
                  onChange={(e) => {
                    const nextStart = Number(e.target.value);
                    setClipStartSec(nextStart);
                    if (videoRef.current) videoRef.current.currentTime = nextStart;
                  }}
                  aria-label="Video clip start time"
                  className="flex-1 accent-[#25D366] cursor-pointer"
                />
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <span className="text-[10px] font-medium text-[#8696A0] w-14 shrink-0">
                Length
              </span>
              <input
                type="range"
                min={1}
                max={Math.min(
                  MAX_AVATAR_VIDEO_DURATION_SEC,
                  Math.max(1, videoDurationSec || MAX_AVATAR_VIDEO_DURATION_SEC)
                )}
                step={0.5}
                disabled={applying}
                value={trimWindow.durationSec}
                onChange={(e) => setClipLengthSec(Number(e.target.value))}
                aria-label="Video clip duration up to 10 seconds"
                className="flex-1 accent-[#00A884] cursor-pointer"
              />
              <span className="text-[10px] font-mono text-[#E9EDEF] w-10 text-right shrink-0">
                {trimWindow.durationSec.toFixed(1)}s
              </span>
            </div>
          </div>
        )}

        <div className="max-w-sm mx-auto flex items-center gap-3">
          <button
            type="button"
            disabled={applying}
            onClick={() => setZoom((z) => Math.max(1, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out"
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[#AEBAC1] hover:text-white hover:bg-white/10 cursor-pointer disabled:opacity-50"
          >
            <ZoomOut className="h-4.5 w-4.5" />
          </button>
          <input
            type="range"
            min={1}
            max={3}
            step={0.02}
            disabled={applying}
            value={zoom}
            aria-label="Zoom profile picture"
            onChange={(e) => setZoom(Number(e.target.value))}
            className="flex-1 accent-[#00A884] cursor-pointer"
          />
          <button
            type="button"
            disabled={applying}
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in"
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-[#AEBAC1] hover:text-white hover:bg-white/10 cursor-pointer disabled:opacity-50"
          >
            <ZoomIn className="h-4.5 w-4.5" />
          </button>
          <span className="min-w-[42px] text-right text-xs font-mono tabular-nums text-[#AEBAC1]">
            {zoom.toFixed(1)}x
          </span>
        </div>
      </footer>
    </div>
  );
};
