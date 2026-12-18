export interface AvatarCropMetrics {
  effWidth: number;
  effHeight: number;
  baseScale: number;
  scale: number;
  dispWidth: number;
  dispHeight: number;
  maxOffsetX: number;
  maxOffsetY: number;
}

export function normalizeQuarterRotation(deg: number): 0 | 90 | 180 | 270 {
  const normalized = ((Math.round(deg / 90) * 90) % 360 + 360) % 360;
  if (normalized === 90 || normalized === 180 || normalized === 270) return normalized;
  return 0;
}

export function computeAvatarCropMetrics(input: {
  naturalWidth: number;
  naturalHeight: number;
  rotationDeg: number;
  zoom: number;
  viewportSize: number;
}): AvatarCropMetrics {
  const w = Math.max(1, input.naturalWidth);
  const h = Math.max(1, input.naturalHeight);
  const rot = normalizeQuarterRotation(input.rotationDeg);
  const effWidth = rot === 90 || rot === 270 ? h : w;
  const effHeight = rot === 90 || rot === 270 ? w : h;
  const viewport = Math.max(1, input.viewportSize);
  const zoom = Math.max(1, Math.min(4, Number.isFinite(input.zoom) ? input.zoom : 1));

  // Cover-fit so the circle is completely filled even at zoom = 1
  const baseScale = viewport / Math.min(effWidth, effHeight);
  const scale = baseScale * zoom;
  const dispWidth = effWidth * scale;
  const dispHeight = effHeight * scale;

  return {
    effWidth,
    effHeight,
    baseScale,
    scale,
    dispWidth,
    dispHeight,
    maxOffsetX: Math.max(0, (dispWidth - viewport) / 2),
    maxOffsetY: Math.max(0, (dispHeight - viewport) / 2),
  };
}

export function clampAvatarPanOffset(
  offset: { x: number; y: number },
  metrics: Pick<AvatarCropMetrics, 'maxOffsetX' | 'maxOffsetY'>
): { x: number; y: number } {
  const x = Math.max(-metrics.maxOffsetX, Math.min(metrics.maxOffsetX, offset.x || 0));
  const y = Math.max(-metrics.maxOffsetY, Math.min(metrics.maxOffsetY, offset.y || 0));
  return {
    x: Number.isFinite(x) ? x : 0,
    y: Number.isFinite(y) ? y : 0,
  };
}

export function exportCroppedSquareAvatarDataUrl(input: {
  image: HTMLImageElement;
  naturalWidth: number;
  naturalHeight: number;
  rotationDeg: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
  viewportSize: number;
  maxDataUrlLength?: number;
}): string {
  const maxLen = input.maxDataUrlLength ?? 215000;
  const rot = normalizeQuarterRotation(input.rotationDeg);
  const metrics = computeAvatarCropMetrics({
    naturalWidth: input.naturalWidth,
    naturalHeight: input.naturalHeight,
    rotationDeg: rot,
    zoom: input.zoom,
    viewportSize: input.viewportSize,
  });
  const clamped = clampAvatarPanOffset(
    { x: input.offsetX, y: input.offsetY },
    metrics
  );

  const dimSteps = [400, 320, 256];
  const qualitySteps = [0.88, 0.8, 0.7, 0.58, 0.45];

  let lastCandidate = '';
  for (const outDim of dimSteps) {
    const canvas = document.createElement('canvas');
    canvas.width = outDim;
    canvas.height = outDim;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable');

    const ratio = outDim / Math.max(1, input.viewportSize);
    const drawScale = metrics.scale * ratio;
    const drawW = input.naturalWidth * drawScale;
    const drawH = input.naturalHeight * drawScale;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, outDim, outDim);

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(outDim / 2 + clamped.x * ratio, outDim / 2 + clamped.y * ratio);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(input.image, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    for (const q of qualitySteps) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      lastCandidate = candidate;
      if (candidate.length <= maxLen) {
        return candidate;
      }
    }
  }

  if (lastCandidate && lastCandidate.length <= maxLen) {
    return lastCandidate;
  }
  throw new Error('Cropped profile picture is too large. Please try another photo.');
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not encode video clip.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read encoded video clip.'));
    reader.readAsDataURL(blob);
  });
}

function normalizeRecordedVideoDataUrl(raw: string): string {
  const trimmed = raw.trim();
  const idx = trimmed.toLowerCase().indexOf(';base64,');
  if (!trimmed.toLowerCase().startsWith('data:') || idx === -1) return trimmed;
  const mimePart = trimmed.slice(5, idx).split(';')[0].trim().toLowerCase();
  const payload = trimmed.slice(idx + 8).replace(/\s+/g, '');
  const safeMime = ['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg'].includes(mimePart)
    ? mimePart
    : 'video/webm';
  return `data:${safeMime};base64,${payload}`;
}

async function runSingleVideoTranscodePass(opts: {
  sourceUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  rotationDeg: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
  viewportSize: number;
  startSec: number;
  endSec: number;
  outDim: number;
  fps: number;
  videoBitsPerSecond: number;
  mimeType: string;
  onProgress?: (pct: number) => void;
}): Promise<string> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.preload = 'auto';
  video.src = opts.sourceUrl;

  await new Promise<void>((resolve, reject) => {
    const onLoaded = () => {
      cleanup();
      resolve();
    };
    const onErr = () => {
      cleanup();
      reject(new Error('Unable to load video clip for profile avatar.'));
    };
    const cleanup = () => {
      video.removeEventListener('loadeddata', onLoaded);
      video.removeEventListener('error', onErr);
    };
    video.addEventListener('loadeddata', onLoaded);
    video.addEventListener('error', onErr);
  });

  const targetStart = Math.max(0, opts.startSec);
  if (Math.abs(video.currentTime - targetStart) > 0.05) {
    await new Promise<void>((resolve) => {
      const doneSeek = () => {
        video.removeEventListener('seeked', doneSeek);
        resolve();
      };
      video.addEventListener('seeked', doneSeek, { once: true });
      video.currentTime = targetStart;
      window.setTimeout(doneSeek, 800);
    });
  }

  const canvas = document.createElement('canvas');
  canvas.width = opts.outDim;
  canvas.height = opts.outDim;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable.');

  const rot = normalizeQuarterRotation(opts.rotationDeg);
  const metrics = computeAvatarCropMetrics({
    naturalWidth: opts.naturalWidth,
    naturalHeight: opts.naturalHeight,
    rotationDeg: rot,
    zoom: opts.zoom,
    viewportSize: opts.viewportSize,
  });
  const clamped = clampAvatarPanOffset({ x: opts.offsetX, y: opts.offsetY }, metrics);
  const ratio = opts.outDim / Math.max(1, opts.viewportSize);
  const drawScale = metrics.scale * ratio;
  const drawW = opts.naturalWidth * drawScale;
  const drawH = opts.naturalHeight * drawScale;

  const drawFrame = () => {
    ctx.fillStyle = '#0B141A';
    ctx.fillRect(0, 0, opts.outDim, opts.outDim);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(opts.outDim / 2 + clamped.x * ratio, opts.outDim / 2 + clamped.y * ratio);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(video, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  };

  drawFrame();
  const stream = canvas.captureStream(opts.fps);
  const recorder = new MediaRecorder(stream, {
    mimeType: opts.mimeType,
    videoBitsPerSecond: opts.videoBitsPerSecond,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const duration = Math.max(0.5, Math.min(10, opts.endSec - targetStart));

  const finishedBlob = await new Promise<Blob>((resolve, reject) => {
    let rafId = 0;
    let stopped = false;
    let startWallMs = 0;

    const finish = () => {
      if (stopped) return;
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      try {
        video.pause();
      } catch {
        // Ignore
      }
      if (recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // Ignore
        }
      }
    };

    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      resolve(new Blob(chunks, { type: opts.mimeType.split(';')[0] }));
    };
    recorder.onerror = () => {
      stream.getTracks().forEach((t) => t.stop());
      reject(new Error('Failed to encode short profile video.'));
    };

    const tick = () => {
      if (stopped) return;
      drawFrame();
      const elapsedSec = (performance.now() - startWallMs) / 1000;
      const vidProgress = video.currentTime - targetStart;
      const bestProgress = Math.max(elapsedSec, vidProgress);
      opts.onProgress?.(Math.min(99, Math.round((bestProgress / duration) * 100)));
      if (video.ended || video.currentTime >= opts.endSec - 0.03 || elapsedSec >= duration + 0.15) {
        finish();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    recorder.start(150);
    startWallMs = performance.now();
    void video
      .play()
      .then(() => {
        rafId = requestAnimationFrame(tick);
      })
      .catch((err) => {
        finish();
        reject(err instanceof Error ? err : new Error('Video playback blocked.'));
      });
  });

  const rawDataUrl = await blobToDataUrl(finishedBlob);
  return normalizeRecordedVideoDataUrl(rawDataUrl);
}

export async function exportTrimmedVideoAvatarDataUrl(input: {
  sourceUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  rotationDeg: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
  viewportSize: number;
  startSec: number;
  endSec: number;
  maxDataUrlLength?: number;
  onProgress?: (pct: number) => void;
}): Promise<string> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Your browser does not support video avatar encoding.');
  }
  const mimeCandidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ].filter((m) => MediaRecorder.isTypeSupported(m));
  if (mimeCandidates.length === 0) {
    throw new Error('No supported video encoder found on this device.');
  }

  const maxLen = input.maxDataUrlLength ?? 432000;
  const duration = Math.max(0.5, Math.min(10, input.endSec - input.startSec));
  // Aim for <= 285 KB binary (~380k base64 chars) so Firestore document stays well under 1 MiB
  const targetBps = Math.max(85_000, Math.min(420_000, Math.floor((285_000 * 8) / duration)));
  const primaryDim = duration <= 4 ? 240 : duration <= 7 ? 200 : 176;
  const primaryFps = duration <= 4 ? 22 : duration <= 7 ? 18 : 15;

  const firstAttempt = await runSingleVideoTranscodePass({
    ...input,
    outDim: primaryDim,
    fps: primaryFps,
    videoBitsPerSecond: targetBps,
    mimeType: mimeCandidates[0],
  });
  if (firstAttempt.length <= maxLen) {
    input.onProgress?.(100);
    return firstAttempt;
  }

  // Fallback tighter pass when noisy frames overshoot
  const fallbackBps = Math.max(64_000, Math.floor(targetBps * 0.65));
  const secondAttempt = await runSingleVideoTranscodePass({
    ...input,
    outDim: 144,
    fps: 12,
    videoBitsPerSecond: fallbackBps,
    mimeType: mimeCandidates[0],
  });
  if (secondAttempt.length <= maxLen) {
    input.onProgress?.(100);
    return secondAttempt;
  }

  throw new Error('Trimmed video exceeded 320 KB even after optimization. Try a slightly shorter clip (e.g. 4–8s).');
}

export const MAX_AVATAR_VIDEO_DURATION_SEC = 10;

export type ProfileMediaFileKind = 'svg' | 'gif' | 'video' | 'image';

export function clampAvatarVideoWindow(input: {
  totalDurationSec: number;
  startSec: number;
  desiredLengthSec?: number;
}): { startSec: number; endSec: number; durationSec: number } {
  const total =
    Number.isFinite(input.totalDurationSec) && input.totalDurationSec > 0
      ? input.totalDurationSec
      : MAX_AVATAR_VIDEO_DURATION_SEC;
  const maxClip = Math.min(total, MAX_AVATAR_VIDEO_DURATION_SEC);
  const length = Math.max(
    0.5,
    Math.min(maxClip, Number.isFinite(input.desiredLengthSec) ? input.desiredLengthSec! : maxClip)
  );
  const maxStart = Math.max(0, total - length);
  const startSec = Math.max(0, Math.min(maxStart, Number.isFinite(input.startSec) ? input.startSec : 0));
  const endSec = Math.min(total, startSec + length);
  return {
    startSec: Number(startSec.toFixed(2)),
    endSec: Number(endSec.toFixed(2)),
    durationSec: Number(Math.max(0.5, endSec - startSec).toFixed(2)),
  };
}

export function detectProfileFileKind(file: {
  type?: string;
  name?: string;
}): ProfileMediaFileKind {
  const rawMime = (file.type || '').toLowerCase().split(';')[0].trim();
  const name = (file.name || '').toLowerCase().trim();
  if (rawMime === 'image/svg+xml' || name.endsWith('.svg')) {
    return 'svg';
  }
  if (rawMime === 'image/gif' || name.endsWith('.gif')) {
    return 'gif';
  }
  if (
    rawMime.startsWith('video/') ||
    /\.(mp4|webm|mov|m4v|ogv|ogg|3gp|mkv)$/i.test(name)
  ) {
    return 'video';
  }
  return 'image';
}
