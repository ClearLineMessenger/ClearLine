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
