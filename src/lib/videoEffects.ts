export type VideoFilterId =
  | 'none'
  | 'studio'
  | 'warm'
  | 'cool'
  | 'noir'
  | 'vivid'
  | 'vintage'
  | 'soft_glow'
  | 'golden_hour'
  | 'rose_tint'
  | 'emerald_cinema'
  | 'dreamy';

export type VideoBackgroundId =
  | 'none'
  | 'blur_soft'
  | 'blur_strong'
  | 'cozy_living'
  | 'studio_dark'
  | 'aurora_emerald'
  | 'ocean_deep'
  | 'sunset_amber'
  | 'executive_grid'
  | 'confetti_party';

export interface VideoEffectsOptions {
  filterId: VideoFilterId;
  backgroundId: VideoBackgroundId;
  lowLightBoost: boolean;
  touchUp: boolean;
  mirror: boolean;
  zoom?: 1 | 1.25 | 1.5;
  hdMode?: boolean;
}

export const DEFAULT_VIDEO_EFFECTS: VideoEffectsOptions = {
  filterId: 'none',
  backgroundId: 'none',
  lowLightBoost: false,
  touchUp: false,
  mirror: true,
  zoom: 1,
};

export interface VideoFilterPreset {
  id: VideoFilterId;
  label: string;
  cssFilter: string;
  swatchClass: string;
}

export const VIDEO_FILTERS: VideoFilterPreset[] = [
  {
    id: 'none',
    label: 'Original',
    cssFilter: '',
    swatchClass: 'bg-gradient-to-br from-slate-500 to-slate-700',
  },
  {
    id: 'studio',
    label: 'Crisp HD',
    cssFilter: 'contrast(1.1) saturate(1.12) brightness(1.05)',
    swatchClass: 'bg-gradient-to-br from-emerald-400 to-teal-600',
  },
  {
    id: 'warm',
    label: 'Warm Glow',
    cssFilter: 'sepia(0.22) saturate(1.22) brightness(1.04)',
    swatchClass: 'bg-gradient-to-br from-amber-400 to-orange-600',
  },
  {
    id: 'golden_hour',
    label: 'Golden Hour',
    cssFilter: 'sepia(0.28) saturate(1.32) brightness(1.08) contrast(1.04)',
    swatchClass: 'bg-gradient-to-br from-yellow-300 via-amber-500 to-rose-500',
  },
  {
    id: 'cool',
    label: 'Arctic Cool',
    cssFilter: 'hue-rotate(12deg) saturate(1.1) contrast(1.06)',
    swatchClass: 'bg-gradient-to-br from-sky-400 to-blue-600',
  },
  {
    id: 'soft_glow',
    label: 'Soft Portrait',
    cssFilter: 'brightness(1.09) contrast(0.96) saturate(1.08)',
    swatchClass: 'bg-gradient-to-br from-rose-300 to-pink-500',
  },
  {
    id: 'rose_tint',
    label: 'Rosy Mood',
    cssFilter: 'hue-rotate(-14deg) saturate(1.24) brightness(1.06)',
    swatchClass: 'bg-gradient-to-br from-pink-400 to-rose-600',
  },
  {
    id: 'vivid',
    label: 'Vivid Pop',
    cssFilter: 'saturate(1.42) contrast(1.12)',
    swatchClass: 'bg-gradient-to-br from-fuchsia-400 via-purple-500 to-indigo-600',
  },
  {
    id: 'dreamy',
    label: 'Dreamy Soft',
    cssFilter: 'brightness(1.12) contrast(0.9) saturate(1.18)',
    swatchClass: 'bg-gradient-to-br from-violet-300 via-indigo-400 to-sky-500',
  },
  {
    id: 'emerald_cinema',
    label: 'Cine Teal',
    cssFilter: 'hue-rotate(18deg) contrast(1.16) saturate(1.15) brightness(0.98)',
    swatchClass: 'bg-gradient-to-br from-teal-400 via-emerald-600 to-slate-900',
  },
  {
    id: 'vintage',
    label: 'Film 1984',
    cssFilter: 'sepia(0.38) contrast(1.08) brightness(0.97)',
    swatchClass: 'bg-gradient-to-br from-amber-700 to-stone-800',
  },
  {
    id: 'noir',
    label: 'Noir B&W',
    cssFilter: 'grayscale(1) contrast(1.25) brightness(1.02)',
    swatchClass: 'bg-gradient-to-br from-zinc-200 via-zinc-600 to-zinc-950',
  },
];

export interface VideoBackgroundPreset {
  id: VideoBackgroundId;
  label: string;
  kind: 'none' | 'blur' | 'studio';
  blurPx?: number;
  colors?: [string, string, string];
  swatchClass: string;
}

export const VIDEO_BACKGROUNDS: VideoBackgroundPreset[] = [
  {
    id: 'none',
    label: 'Off',
    kind: 'none',
    swatchClass: 'bg-slate-800',
  },
  {
    id: 'blur_soft',
    label: 'Soft Blur',
    kind: 'blur',
    blurPx: 10,
    swatchClass: 'bg-gradient-to-br from-slate-400/80 to-slate-600/80 backdrop-blur-sm',
  },
  {
    id: 'blur_strong',
    label: 'Privacy Blur',
    kind: 'blur',
    blurPx: 22,
    swatchClass: 'bg-gradient-to-br from-slate-300/80 to-slate-500/90 backdrop-blur-md',
  },
  {
    id: 'cozy_living',
    label: 'Cozy Room',
    kind: 'studio',
    colors: ['#2C1F1A', '#523A2D', '#191210'],
    swatchClass: 'bg-gradient-to-br from-amber-800 via-stone-700 to-stone-900',
  },
  {
    id: 'aurora_emerald',
    label: 'Aurora Loft',
    kind: 'studio',
    colors: ['#052E2B', '#0F5132', '#091522'],
    swatchClass: 'bg-gradient-to-br from-emerald-700 via-teal-700 to-slate-900',
  },
  {
    id: 'ocean_deep',
    label: 'Deep Ocean',
    kind: 'studio',
    colors: ['#0A2540', '#0369A1', '#081226'],
    swatchClass: 'bg-gradient-to-br from-sky-700 via-blue-800 to-slate-950',
  },
  {
    id: 'sunset_amber',
    label: 'Warm Lounge',
    kind: 'studio',
    colors: ['#3B1822', '#9A3412', '#1C1118'],
    swatchClass: 'bg-gradient-to-br from-amber-600 via-rose-800 to-slate-950',
  },
  {
    id: 'studio_dark',
    label: 'Dark Studio',
    kind: 'studio',
    colors: ['#0B111A', '#132030', '#06090F'],
    swatchClass: 'bg-gradient-to-br from-slate-800 via-slate-900 to-black',
  },
  {
    id: 'executive_grid',
    label: 'Tech Grid',
    kind: 'studio',
    colors: ['#0A161F', '#122C34', '#070E14'],
    swatchClass: 'bg-gradient-to-br from-emerald-950 via-cyan-900 to-slate-950',
  },
  {
    id: 'confetti_party',
    label: 'Celebration',
    kind: 'studio',
    colors: ['#2B1055', '#753A88', '#150B2E'],
    swatchClass: 'bg-gradient-to-br from-fuchsia-600 via-violet-700 to-indigo-950',
  },
];

export function composeFilterString(options: VideoEffectsOptions): string {
  const preset = VIDEO_FILTERS.find((f) => f.id === options.filterId);
  const parts: string[] = [];
  if (preset?.cssFilter) parts.push(preset.cssFilter);
  if (options.touchUp) {
    parts.push('brightness(1.06) contrast(0.98) saturate(1.06)');
  }
  if (options.lowLightBoost) {
    parts.push('brightness(1.26) contrast(1.08)');
  }
  return parts.length > 0 ? parts.join(' ') : 'none';
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  mirror: boolean,
  zoom = 1
) {
  const srcAspect = srcW / Math.max(1, srcH);
  const dstAspect = dw / Math.max(1, dh);
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;
  if (srcAspect > dstAspect) {
    sw = srcH * dstAspect;
    sx = (srcW - sw) / 2;
  } else {
    sh = srcW / dstAspect;
    sy = (srcH - sh) / 2;
  }
  const clampedZoom = Math.max(1, Math.min(2, zoom || 1));
  if (clampedZoom > 1) {
    const zoomedW = sw / clampedZoom;
    const zoomedH = sh / clampedZoom;
    sx += (sw - zoomedW) / 2;
    sy += (sh - zoomedH) / 2;
    sw = zoomedW;
    sh = zoomedH;
  }
  ctx.save();
  if (mirror) {
    ctx.translate(dx + dw, dy);
    ctx.scale(-1, 1);
    ctx.drawImage(source, sx, sy, sw, sh, 0, 0, dw, dh);
  } else {
    ctx.drawImage(source, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  ctx.restore();
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function applyTouchUpFill(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  x: number,
  y: number,
  w: number,
  h: number
) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const touchGlow = ctx.createRadialGradient(cx, cy, radius * 0.08, cx, cy, radius);
  touchGlow.addColorStop(0, 'rgba(255, 240, 228, 0.16)');
  touchGlow.addColorStop(0.55, 'rgba(255, 228, 212, 0.08)');
  touchGlow.addColorStop(1, 'rgba(255, 220, 200, 0)');
  ctx.fillStyle = touchGlow;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

export function renderEffectFrame(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  width: number,
  height: number,
  options: VideoEffectsOptions
) {
  const bgPreset = VIDEO_BACKGROUNDS.find((b) => b.id === options.backgroundId);
  const activeFilter = composeFilterString(options);

  ctx.clearRect(0, 0, width, height);

  const zoom = options.zoom ?? 1;

  if (!bgPreset || bgPreset.kind === 'none') {
    ctx.save();
    ctx.filter = activeFilter;
    drawCoverImage(ctx, source, srcW, srcH, 0, 0, width, height, options.mirror, zoom);
    ctx.restore();
    if (options.touchUp) {
      applyTouchUpFill(ctx, width / 2, height * 0.44, Math.max(width, height) * 0.52, 0, 0, width, height);
    }
    return;
  }

  if (bgPreset.kind === 'blur') {
    // Draw softly blurred ambient background copy across entire frame
    ctx.save();
    ctx.filter = `blur(${bgPreset.blurPx || 14}px) brightness(0.72)`;
    drawCoverImage(ctx, source, srcW, srcH, -18, -18, width + 36, height + 36, options.mirror, zoom);
    ctx.restore();

    // Subtle privacy vignette
    const grad = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.2,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, 'rgba(6,10,16,0.52)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Crisp central portrait subject window
    const padX = width * 0.11;
    const padY = height * 0.08;
    const boxW = width - padX * 2;
    const boxH = height - padY * 2;

    ctx.save();
    drawRoundedRectPath(ctx, padX, padY, boxW, boxH, 26);
    ctx.clip();
    ctx.filter = activeFilter;
    drawCoverImage(ctx, source, srcW, srcH, padX, padY, boxW, boxH, options.mirror, zoom);
    if (options.touchUp) {
      applyTouchUpFill(ctx, width / 2, height * 0.44, Math.max(boxW, boxH) * 0.5, padX, padY, boxW, boxH);
    }
    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    drawRoundedRectPath(ctx, padX, padY, boxW, boxH, 26);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Studio virtual backgrounds
  const [c1, c2, c3] = bgPreset.colors || ['#0B111A', '#132030', '#06090F'];
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, c1);
  bgGrad.addColorStop(0.55, c2);
  bgGrad.addColorStop(1, c3);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural / studio lighting accents
  const glow = ctx.createRadialGradient(
    width * 0.25,
    height * 0.22,
    10,
    width * 0.25,
    height * 0.22,
    width * 0.65
  );
  if (bgPreset.id === 'cozy_living') {
    glow.addColorStop(0, 'rgba(251, 191, 36, 0.24)');
    glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
  } else if (bgPreset.id === 'confetti_party') {
    glow.addColorStop(0, 'rgba(244, 114, 182, 0.28)');
    glow.addColorStop(1, 'rgba(244, 114, 182, 0)');
  } else {
    glow.addColorStop(0, 'rgba(16, 185, 129, 0.22)');
    glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
  }
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  if (bgPreset.id === 'confetti_party') {
    const bokehSpots = [
      { x: 0.08, y: 0.14, r: 24, color: 'rgba(244, 114, 182, 0.34)' },
      { x: 0.91, y: 0.18, r: 28, color: 'rgba(250, 204, 21, 0.28)' },
      { x: 0.12, y: 0.82, r: 30, color: 'rgba(56, 189, 248, 0.28)' },
      { x: 0.88, y: 0.78, r: 22, color: 'rgba(167, 139, 250, 0.34)' },
      { x: 0.5, y: 0.06, r: 16, color: 'rgba(52, 211, 153, 0.30)' },
    ];
    ctx.save();
    for (const spot of bokehSpots) {
      ctx.beginPath();
      ctx.arc(width * spot.x, height * spot.y, spot.r, 0, Math.PI * 2);
      ctx.fillStyle = spot.color;
      ctx.fill();
    }
    ctx.restore();
  }

  if (bgPreset.id === 'executive_grid') {
    ctx.save();
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.12)';
    ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Framed presenter cutout card with soft glow border
  const padX = width * 0.1;
  const padY = height * 0.08;
  const boxW = width - padX * 2;
  const boxH = height - padY * 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 24;
  drawRoundedRectPath(ctx, padX, padY, boxW, boxH, 24);
  ctx.fillStyle = '#070B10';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, padX, padY, boxW, boxH, 24);
  ctx.clip();
  ctx.filter = activeFilter;
  drawCoverImage(ctx, source, srcW, srcH, padX, padY, boxW, boxH, options.mirror, zoom);
  if (options.touchUp) {
    applyTouchUpFill(ctx, width / 2, height * 0.44, Math.max(boxW, boxH) * 0.5, padX, padY, boxW, boxH);
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  drawRoundedRectPath(ctx, padX, padY, boxW, boxH, 24);
  ctx.stroke();
  ctx.restore();
}

export interface ProcessedVideoController {
  stream: MediaStream;
  videoTrack: MediaStreamTrack | null;
  updateOptions: (next: VideoEffectsOptions) => void;
  captureSnapshot: () => string | null;
  stop: () => void;
}

export function createProcessedVideoStream(
  sourceStream: MediaStream,
  initialOptions: VideoEffectsOptions
): ProcessedVideoController {
  let currentOptions: VideoEffectsOptions = { ...initialOptions };
  const isHd = currentOptions.hdMode !== false;
  const targetFps = isHd ? 30 : 20;
  const canvas = document.createElement('canvas');
  canvas.width = isHd ? 1280 : 640;
  canvas.height = isHd ? 720 : 360;
  const ctx = canvas.getContext('2d');

  const sourceVideo = document.createElement('video');
  sourceVideo.muted = true;
  sourceVideo.playsInline = true;
  sourceVideo.autoplay = true;
  sourceVideo.srcObject = sourceStream;
  void sourceVideo.play().catch(() => {});

  let stopped = false;
  let timerId: number | null = null;

  const drawTick = () => {
    if (stopped || !ctx) return;
    if (sourceVideo.readyState >= 2 && sourceVideo.videoWidth > 0) {
      const vw = sourceVideo.videoWidth;
      const vh = sourceVideo.videoHeight;
      const maxWidthCap = currentOptions.hdMode !== false ? 1280 : 640;
      const targetW = Math.min(maxWidthCap, vw);
      const targetH = Math.max(240, Math.round((targetW / vw) * vh));
      if (targetW !== canvas.width || targetH !== canvas.height) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      renderEffectFrame(ctx, sourceVideo, vw, vh, canvas.width, canvas.height, currentOptions);
    }
  };

  drawTick();
  timerId = window.setInterval(drawTick, Math.round(1000 / targetFps));

  const captured =
    typeof canvas.captureStream === 'function' ? canvas.captureStream(targetFps) : new MediaStream();
  const processedTrack = captured.getVideoTracks()[0] || null;
  const combined = new MediaStream();
  if (processedTrack) combined.addTrack(processedTrack);
  sourceStream.getAudioTracks().forEach((t) => combined.addTrack(t));

  return {
    stream: combined,
    videoTrack: processedTrack,
    updateOptions: (next) => {
      currentOptions = { ...next };
      drawTick();
    },
    captureSnapshot: () => {
      try {
        drawTick();
        return canvas.toDataURL('image/jpeg', 0.88);
      } catch {
        return null;
      }
    },
    stop: () => {
      stopped = true;
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
      if (processedTrack) {
        processedTrack.stop();
      }
      sourceVideo.pause();
      sourceVideo.srcObject = null;
    },
  };
}

export function createVirtualTestCameraStream(callerName: string): {
  stream: MediaStream;
  stop: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  let stopped = false;
  let frame = 0;

  const draw = () => {
    if (stopped || !ctx) return;
    frame += 1;
    const t = frame / 24;
    const w = canvas.width;
    const h = canvas.height;

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#0B1622');
    grad.addColorStop(0.5, '#102A2E');
    grad.addColorStop(1, '#090F17');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Animated ambient glow
    const gx = w * (0.5 + 0.16 * Math.sin(t * 0.9));
    const gy = h * (0.42 + 0.08 * Math.cos(t * 0.7));
    const radial = ctx.createRadialGradient(gx, gy, 15, gx, gy, 240);
    radial.addColorStop(0, 'rgba(16, 185, 129, 0.32)');
    radial.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, w, h);

    // Animated radar rings around virtual caller silhouette
    const cx = w / 2;
    const cy = h * 0.44;
    for (let i = 0; i < 3; i++) {
      const r = 64 + ((frame * 1.4 + i * 36) % 105);
      const alpha = Math.max(0, 0.35 * (1 - (r - 64) / 105));
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(52, 211, 153, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Center portrait circle
    ctx.beginPath();
    ctx.arc(cx, cy, 58, 0, Math.PI * 2);
    ctx.fillStyle = '#0F2529';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#34D399';
    ctx.stroke();

    // Stylized silhouette head + shoulders
    ctx.fillStyle = '#A7F3D0';
    ctx.beginPath();
    ctx.arc(cx, cy - 12, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx, cy + 28, 30, 18, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Caller HUD text
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(callerName || 'ClearLine Caller', cx, h * 0.73);

    ctx.fillStyle = '#6EE7B7';
    ctx.font = '14px monospace';
    ctx.fillText(
      `VIRTUAL STUDIO CAMERA · 640x480 · ${new Date().toLocaleTimeString()}`,
      cx,
      h * 0.81
    );

    // Subtle SMPTE color test bars bottom strip
    const palette = ['#10B981', '#0EA5E9', '#8B5CF6', '#F59E0B', '#EC4899', '#E2E8F0'];
    const barW = 28;
    const startX = cx - (palette.length * barW) / 2;
    palette.forEach((col, idx) => {
      ctx.fillStyle = col;
      ctx.fillRect(startX + idx * barW, h * 0.88, barW - 3, 6);
    });
  };

  draw();
  const timerId = window.setInterval(draw, Math.round(1000 / 24));
  const stream =
    typeof canvas.captureStream === 'function' ? canvas.captureStream(24) : new MediaStream();

  return {
    stream,
    stop: () => {
      stopped = true;
      window.clearInterval(timerId);
      stream.getTracks().forEach((t) => t.stop());
    },
  };
}

export function captureVideoSnapshotDataUrl(
  videoEl: HTMLVideoElement,
  options: VideoEffectsOptions
): string | null {
  const vw = videoEl.videoWidth || 640;
  const vh = videoEl.videoHeight || 480;
  const targetW = Math.min(720, vw);
  const targetH = Math.max(240, Math.round((targetW / vw) * vh));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  renderEffectFrame(ctx, videoEl, vw, vh, targetW, targetH, options);
  try {
    return canvas.toDataURL('image/jpeg', 0.86);
  } catch {
    return null;
  }
}
