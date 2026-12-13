import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Crop,
  Download,
  Eye,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  Globe2,
  Image as ImageIcon,
  Layers,
  Loader2,
  MapPin,
  MessageSquare,
  Pause,
  PenTool,
  Play,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  Send,
  Sliders,
  Smile,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import type {
  ChatRoom,
  GlobalFeedAudience,
  GlobalFeedCategory,
  StatusDurationHours,
} from '../types/chat';
import {
  buildFilterCssString,
  DEFAULT_IMAGE_EDITS,
  DEFAULT_VIDEO_EDITS,
  deleteMediaDraft,
  listMediaDrafts,
  saveMediaDraft,
  type DraftTargetDestination,
  type ImageEditSettings,
  type MediaAspectPreset,
  type MediaDraftItem,
  type MediaDrawStroke,
  type MediaFilterPreset,
  type MediaFrameStyle,
  type MediaOverlayFont,
  type MediaOverlayPosition,
  type MediaStickerItem,
  type VideoEditSettings,
} from '../lib/mediaDrafts';
import { compressImageToFit, dataUrlToBlob, readBlobAsDataUrl } from '../lib/crypto';
import { recordAppIssue } from '../lib/autoDiagnostics';

export interface MediaEditorInitialMedia {
  kind: 'image' | 'video';
  dataUrl: string;
  mimeType: string;
  name?: string;
  durationSec?: number;
  caption?: string;
}

export interface MediaEditorApplyResult {
  kind: 'image' | 'video';
  dataUrl: string;
  mimeType: string;
  name: string;
  durationSec?: number;
  caption: string;
}

interface MediaEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDraftId?: string | null;
  initialMedia?: MediaEditorInitialMedia | null;
  initialDestination?: DraftTargetDestination;
  chats: ChatRoom[];
  activeChatId: string | null;
  savedContactsCount?: number;
  defaultStatusHours: StatusDurationHours;
  defaultImageQualityPreset: 'standard' | 'saver';
  onApplyToActiveComposer?: (result: MediaEditorApplyResult) => void;
  onPublishToGlobalFeed: (input: {
    text: string;
    imageDataUrl?: string;
    category?: string;
    locationLabel?: string;
    audienceType: GlobalFeedAudience;
  }) => Promise<void>;
  onPublishToStatus: (input: {
    kind: 'image' | 'video';
    text?: string;
    imageDataUrl?: string;
    videoDataUrl?: string;
    videoMimeType?: string;
    videoDurationSec?: number;
    locationLabel?: string;
  }) => Promise<void>;
  onSendToChat: (input: {
    chatId: string;
    kind: 'image' | 'file';
    text: string;
    mediaDataUrl: string;
    mediaMimeType: string;
    mediaName: string;
    mediaSize: number;
  }) => Promise<void>;
  onDraftsChanged?: (count: number) => void;
}

const FILTER_PRESETS: { id: MediaFilterPreset; label: string }[] = [
  { id: 'none', label: 'Original' },
  { id: 'vivid', label: 'Vivid' },
  { id: 'emerald', label: 'Emerald' },
  { id: 'golden', label: 'Golden' },
  { id: 'warm', label: 'Warm' },
  { id: 'cool', label: 'Cool' },
  { id: 'cinema', label: 'Cinema' },
  { id: 'vintage', label: 'Vintage' },
  { id: 'dramatic', label: 'Drama' },
  { id: 'noir', label: 'Noir' },
  { id: 'mono-high', label: 'B&W Hi' },
];

const ASPECT_PRESETS: { id: MediaAspectPreset; label: string }[] = [
  { id: 'original', label: 'Free' },
  { id: '1:1', label: '1:1' },
  { id: '4:5', label: '4:5' },
  { id: '16:9', label: '16:9' },
  { id: '9:16', label: '9:16' },
];

const FRAME_PRESETS: { id: MediaFrameStyle; label: string }[] = [
  { id: 'none', label: 'No Frame' },
  { id: 'clean', label: 'Clean White' },
  { id: 'polaroid', label: 'Polaroid' },
  { id: 'dark', label: 'Studio Dark' },
];

const FONT_FAMILIES: { id: MediaOverlayFont; label: string; cssFont: string }[] = [
  { id: 'sans', label: 'Modern', cssFont: 'Inter, system-ui, sans-serif' },
  { id: 'serif', label: 'Editorial', cssFont: 'Georgia, Cambria, serif' },
  { id: 'mono', label: 'Mono', cssFont: '"JetBrains Mono", ui-monospace, monospace' },
];

const DRAW_COLORS = [
  '#ffffff',
  '#10b981',
  '#fde047',
  '#38bdf8',
  '#fb7185',
  '#f97316',
  '#a78bfa',
  '#0f172a',
];

const STUDIO_STICKERS = [
  '❤️',
  '🔥',
  '✨',
  '😂',
  '🎉',
  '💯',
  '👍',
  '🌟',
  '📍',
  '🚀',
  '🎬',
  '📸',
  '💎',
  '🌈',
  '⚡',
  '🫶',
];

const FEED_CATEGORIES: GlobalFeedCategory[] = [
  'General',
  'Local Update',
  'Event',
  'Question',
  'Marketplace',
  'Safety Alert',
];

function computeAspectRatioNumber(aspect: MediaAspectPreset): number | null {
  switch (aspect) {
    case '1:1':
      return 1;
    case '4:5':
      return 4 / 5;
    case '16:9':
      return 16 / 9;
    case '9:16':
      return 9 / 16;
    default:
      return null;
  }
}

function formatSec(sec: number): string {
  const safe = Math.max(0, Math.round(sec * 10) / 10);
  const mins = Math.floor(safe / 60);
  const rem = (safe % 60).toFixed(1).padStart(4, '0');
  return mins > 0 ? `${mins}:${rem}` : `${safe.toFixed(1)}s`;
}

function createDraftId(): string {
  return `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function resolveFontCss(font?: MediaOverlayFont): string {
  return FONT_FAMILIES.find((f) => f.id === font)?.cssFont || 'Inter, system-ui, sans-serif';
}

function drawCanvasAnnotations(
  ctx: CanvasRenderingContext2D,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  opts: {
    strokes?: MediaDrawStroke[];
    stickers?: MediaStickerItem[];
    overlayText?: string;
    overlayColor?: string;
    overlayPos?: MediaOverlayPosition;
    overlaySizePx?: number;
    overlayBg?: boolean;
    overlayFont?: MediaOverlayFont;
  }
) {
  // 1. Freehand strokes
  if (opts.strokes && opts.strokes.length > 0) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const stroke of opts.strokes) {
      if (!stroke.points || stroke.points.length === 0) continue;
      ctx.strokeStyle = stroke.color || '#ffffff';
      ctx.lineWidth = Math.max(2, (stroke.width / 420) * Math.min(boxW, boxH));
      ctx.beginPath();
      stroke.points.forEach((pt, idx) => {
        const px = boxX + (pt.xPct / 100) * boxW;
        const py = boxY + (pt.yPct / 100) * boxH;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      if (stroke.points.length === 1) {
        const pt = stroke.points[0];
        ctx.arc(
          boxX + (pt.xPct / 100) * boxW,
          boxY + (pt.yPct / 100) * boxH,
          ctx.lineWidth / 2,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = stroke.color || '#ffffff';
        ctx.fill();
      } else {
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 2. Emoji Stickers
  if (opts.stickers && opts.stickers.length > 0) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const st of opts.stickers) {
      const px = boxX + (st.xPct / 100) * boxW;
      const py = boxY + (st.yPct / 100) * boxH;
      const scaledSize = Math.max(18, Math.round((st.sizePx / 420) * Math.min(boxW, boxH)));
      ctx.font = `${scaledSize}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
      ctx.fillText(st.emoji, px, py);
    }
    ctx.restore();
  }

  // 3. Text overlay / watermark
  if (opts.overlayText && opts.overlayText.trim()) {
    const cleanText = opts.overlayText.trim().slice(0, 80);
    const sizeBase = opts.overlaySizePx ?? 26;
    const fontSize = Math.max(15, Math.round((sizeBase / 680) * Math.min(boxW, boxH) * 1.4));
    ctx.save();
    ctx.font = `700 ${fontSize}px ${resolveFontCss(opts.overlayFont)}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const yPos =
      opts.overlayPos === 'top'
        ? boxY + fontSize * 1.35
        : opts.overlayPos === 'center'
        ? boxY + boxH / 2
        : boxY + boxH - fontSize * 1.35;

    if (opts.overlayBg !== false) {
      const metrics = ctx.measureText(cleanText);
      const pillW = Math.min(boxW - 24, metrics.width + 28);
      const pillH = fontSize * 1.58;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
      const rx = boxX + boxW / 2 - pillW / 2;
      const ry = yPos - pillH / 2;
      ctx.beginPath();
      ctx.roundRect(rx, ry, pillW, pillH, 10);
      ctx.fill();
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.75)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 2;
    }

    ctx.fillStyle = opts.overlayColor || '#ffffff';
    ctx.fillText(cleanText, boxX + boxW / 2, yPos, boxW - 36);
    ctx.restore();
  }
}

async function renderEditedImageToDataUrl(
  sourceDataUrl: string,
  edits: ImageEditSettings,
  maxBytesLimit?: number,
  options?: { includeAnnotations?: boolean }
): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image for editing.'));
    el.src = sourceDataUrl;
  });

  const rotatedQuarterTurn = edits.rotation === 90 || edits.rotation === 270;
  const orientedW = rotatedQuarterTurn ? img.naturalHeight : img.naturalWidth;
  const orientedH = rotatedQuarterTurn ? img.naturalWidth : img.naturalHeight;

  const targetAspect = computeAspectRatioNumber(edits.aspect);
  let cropW = orientedW;
  let cropH = orientedH;
  if (targetAspect) {
    const currentAspect = orientedW / orientedH;
    if (currentAspect > targetAspect) {
      cropW = Math.round(orientedH * targetAspect);
    } else {
      cropH = Math.round(orientedW / targetAspect);
    }
  }

  const maxSide = Math.max(cropW, cropH);
  const scale = maxSide > edits.maxDimPx ? edits.maxDimPx / maxSide : 1;
  const outContentW = Math.max(64, Math.round(cropW * scale));
  const outContentH = Math.max(64, Math.round(cropH * scale));

  const padSide =
    edits.frameStyle === 'none' ? 0 : Math.max(14, Math.round(Math.min(outContentW, outContentH) * 0.04));
  const padBottom = edits.frameStyle === 'polaroid' ? padSide * 3 : padSide;

  const canvas = document.createElement('canvas');
  canvas.width = outContentW + padSide * 2;
  canvas.height = outContentH + padSide + padBottom;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('HTML5 Canvas 2D unavailable.');

  if (edits.frameStyle === 'dark') {
    ctx.fillStyle = '#0f172a';
  } else {
    ctx.fillStyle = '#ffffff';
  }
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Content clip (with optional rounded corners)
  const radiusPx = Math.max(0, Math.min(48, edits.roundedPx ?? 0)) * (outContentW / 420);
  ctx.save();
  ctx.beginPath();
  if (radiusPx > 0) {
    ctx.roundRect(padSide, padSide, outContentW, outContentH, radiusPx);
  } else {
    ctx.rect(padSide, padSide, outContentW, outContentH);
  }
  ctx.clip();

  const zoomFactor = Math.max(100, Math.min(200, edits.zoom ?? 100)) / 100;
  const panOffsetX = ((edits.panX ?? 0) / 100) * outContentW * (zoomFactor - 1 + 0.35);
  const panOffsetY = ((edits.panY ?? 0) / 100) * outContentH * (zoomFactor - 1 + 0.35);

  ctx.translate(padSide + outContentW / 2 + panOffsetX, padSide + outContentH / 2 + panOffsetY);
  ctx.rotate((edits.rotation * Math.PI) / 180);
  ctx.scale((edits.flipH ? -1 : 1) * zoomFactor, (edits.flipV ? -1 : 1) * zoomFactor);

  ctx.filter = buildFilterCssString({
    filterPreset: edits.filterPreset,
    brightness: edits.brightness,
    contrast: edits.contrast,
    saturate: edits.saturate,
    warmth: edits.warmth,
    blur: edits.blur,
    fade: edits.fade,
  });

  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.filter = 'none';
  ctx.restore();

  // Vignette overlay inside content box
  if (edits.vignette > 0) {
    ctx.save();
    ctx.beginPath();
    if (radiusPx > 0) {
      ctx.roundRect(padSide, padSide, outContentW, outContentH, radiusPx);
    } else {
      ctx.rect(padSide, padSide, outContentW, outContentH);
    }
    ctx.clip();
    const cx = padSide + outContentW / 2;
    const cy = padSide + outContentH / 2;
    const outerR = Math.hypot(outContentW / 2, outContentH / 2);
    const grad = ctx.createRadialGradient(cx, cy, outerR * 0.35, cx, cy, outerR);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, edits.vignette / 100)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(padSide, padSide, outContentW, outContentH);
    ctx.restore();
  }

  if (options?.includeAnnotations !== false) {
    drawCanvasAnnotations(ctx, padSide, padSide, outContentW, outContentH, {
      strokes: edits.drawStrokes,
      stickers: edits.stickers,
      overlayText: edits.overlayText,
      overlayColor: edits.overlayColor,
      overlayPos: edits.overlayPos,
      overlaySizePx: edits.overlaySizePx,
      overlayBg: edits.overlayBg,
      overlayFont: edits.overlayFont,
    });
  }

  let dataUrl = canvas.toDataURL('image/jpeg', Math.max(0.45, Math.min(0.95, edits.qualityPct / 100)));

  if (maxBytesLimit && dataUrl.length > maxBytesLimit) {
    const blob = dataUrlToBlob(dataUrl, 'image/jpeg');
    const file = new File([blob], 'edited-photo.jpg', { type: 'image/jpeg' });
    dataUrl = await compressImageToFit(file, {
      maxDataUrlLength: maxBytesLimit,
      maxDim: edits.maxDimPx,
      minDim: 320,
      initialQuality: Math.max(0.48, edits.qualityPct / 100),
    });
  }

  return dataUrl;
}

export const MediaEditorModal: React.FC<MediaEditorModalProps> = ({
  isOpen,
  onClose,
  initialDraftId = null,
  initialMedia = null,
  initialDestination = 'post',
  chats,
  activeChatId,
  savedContactsCount = 0,
  defaultStatusHours,
  defaultImageQualityPreset,
  onApplyToActiveComposer,
  onPublishToGlobalFeed,
  onPublishToStatus,
  onSendToChat,
  onDraftsChanged,
}) => {
  const [drafts, setDrafts] = useState<MediaDraftItem[]>([]);
  const [activeDraft, setActiveDraft] = useState<MediaDraftItem | null>(null);
  const [showDraftsList, setShowDraftsList] = useState(false);

  const [activeToolTab, setActiveToolTab] = useState<'adjust' | 'crop' | 'draw' | 'text' | 'publish'>('adjust');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);

  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [feedAudience, setFeedAudience] = useState<GlobalFeedAudience>('public');

  // Undo / Redo snapshot stacks for active draft
  const [undoStack, setUndoStack] = useState<{ imageEdits: ImageEditSettings; videoEdits: VideoEditSettings }[]>([]);
  const [redoStack, setRedoStack] = useState<{ imageEdits: ImageEditSettings; videoEdits: VideoEditSettings }[]>([]);

  // Interactive Drawing & Sticker stage controls
  const [penModeActive, setPenModeActive] = useState(false);
  const [penColor, setPenColor] = useState('#10b981');
  const [penWidth, setPenWidth] = useState(6);
  const [liveStrokePoints, setLiveStrokePoints] = useState<{ xPct: number; yPct: number }[] | null>(null);
  const [selectedStickerId, setSelectedStickerId] = useState<string | null>(null);
  const draggingStickerRef = useRef<{ id: string } | null>(null);
  const stageOverlayRef = useRef<HTMLDivElement | null>(null);

  // Video studio playback & export states
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoDuration, setVideoDuration] = useState<number>(15);
  const [videoCurrentTime, setVideoCurrentTime] = useState<number>(0);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [renderingVideo, setRenderingVideo] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);

  const [publishing, setPublishing] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const initializedOpenRef = useRef(false);

  const refreshDraftsList = useCallback(async () => {
    const items = await listMediaDrafts();
    setDrafts(items);
    onDraftsChanged?.(items.length);
    return items;
  }, [onDraftsChanged]);

  // Initialize when modal opens
  useEffect(() => {
    if (!isOpen) {
      initializedOpenRef.current = false;
      setVideoPlaying(false);
      setFeedback(null);
      setCompareOriginal(false);
      setPenModeActive(false);
      setLiveStrokePoints(null);
      setSelectedStickerId(null);
      setUndoStack([]);
      setRedoStack([]);
      return;
    }
    if (initializedOpenRef.current) return;
    initializedOpenRef.current = true;

    void (async () => {
      const existing = await refreshDraftsList();
      if (initialMedia) {
        const now = Date.now();
        const defaultQuality = defaultImageQualityPreset === 'saver' ? 72 : 86;
        const defaultMaxDim = defaultImageQualityPreset === 'saver' ? 640 : 1280;
        const dur = initialMedia.durationSec || 30;
        const newDraft: MediaDraftItem = {
          id: createDraftId(),
          kind: initialMedia.kind,
          title: initialMedia.name || (initialMedia.kind === 'video' ? 'Edited Video Clip' : 'Edited Picture'),
          caption: initialMedia.caption || '',
          category: 'General',
          sourceDataUrl: initialMedia.dataUrl,
          mediaMimeType: initialMedia.mimeType || (initialMedia.kind === 'video' ? 'video/webm' : 'image/jpeg'),
          durationSec: initialMedia.durationSec,
          imageEdits: {
            ...DEFAULT_IMAGE_EDITS,
            qualityPct: defaultQuality,
            maxDimPx: defaultMaxDim,
          },
          videoEdits: {
            ...DEFAULT_VIDEO_EDITS,
            trimEndSec: Math.min(30, Math.max(2, dur)),
          },
          targetDestination: initialDestination,
          targetChatId: activeChatId || chats[0]?.id,
          createdAtMs: now,
          updatedAtMs: now,
        };
        await saveMediaDraft(newDraft);
        await refreshDraftsList();
        setActiveDraft(newDraft);
        setShowDraftsList(false);
        return;
      }

      if (initialDraftId) {
        const found = existing.find((d) => d.id === initialDraftId);
        if (found) {
          setActiveDraft(found);
          setShowDraftsList(false);
          return;
        }
      }

      if (existing.length > 0) {
        setActiveDraft(existing[0]);
      } else {
        setActiveDraft(null);
      }
    })();
  }, [
    isOpen,
    initialMedia,
    initialDraftId,
    initialDestination,
    activeChatId,
    chats,
    defaultImageQualityPreset,
    refreshDraftsList,
  ]);

  // Debounced auto-save to IndexedDB whenever activeDraft changes
  useEffect(() => {
    if (!isOpen || !activeDraft) return;
    setSaveStatus('saving');
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    const snapshotToSave: MediaDraftItem = {
      ...activeDraft,
      updatedAtMs: Date.now(),
    };
    saveTimerRef.current = window.setTimeout(() => {
      void (async () => {
        try {
          await saveMediaDraft(snapshotToSave);
          setSaveStatus('saved');
          setLastSavedAt(Date.now());
          const updatedList = await listMediaDrafts();
          setDrafts(updatedList);
          onDraftsChanged?.(updatedList.length);
        } catch (err) {
          setSaveStatus('idle');
          recordAppIssue({
            category: 'storage',
            severity: 'warning',
            title: 'Could not auto-save media draft',
            detail: err instanceof Error ? err.message : 'IndexedDB write failed.',
            fixActionId: 'clear_broken_drafts',
            fixLabel: 'Clear Old Drafts',
          });
        }
      })();
    }, 420);

    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [isOpen, activeDraft, onDraftsChanged]);

  // Live Canvas preview for image drafts (base raster without interactive annotations so drawing & stickers run at 60fps on stage)
  useEffect(() => {
    if (!isOpen || !activeDraft || activeDraft.kind !== 'image') {
      setPreviewDataUrl('');
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void renderEditedImageToDataUrl(activeDraft.sourceDataUrl, activeDraft.imageEdits, undefined, {
        includeAnnotations: false,
      })
        .then((url) => {
          if (!cancelled) setPreviewDataUrl(url);
        })
        .catch(() => {
          if (!cancelled) setPreviewDataUrl(activeDraft.sourceDataUrl);
        });
    }, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, activeDraft]);

  const pushHistorySnapshot = useCallback((draftSnapshot: MediaDraftItem) => {
    setUndoStack((prev) => [
      ...prev.slice(-24),
      {
        imageEdits: draftSnapshot.imageEdits,
        videoEdits: draftSnapshot.videoEdits,
      },
    ]);
    setRedoStack([]);
  }, []);

  const updateDraft = useCallback((patch: Partial<MediaDraftItem>) => {
    setActiveDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const updateImageEdits = useCallback(
    (patch: Partial<ImageEditSettings>, recordHistory = true) => {
      setActiveDraft((prev) => {
        if (!prev) return prev;
        if (recordHistory) {
          pushHistorySnapshot(prev);
        }
        return {
          ...prev,
          editedDataUrl: undefined,
          imageEdits: { ...prev.imageEdits, ...patch },
        };
      });
    },
    [pushHistorySnapshot]
  );

  const updateVideoEdits = useCallback(
    (patch: Partial<VideoEditSettings>, recordHistory = true) => {
      setActiveDraft((prev) => {
        if (!prev) return prev;
        if (recordHistory) {
          pushHistorySnapshot(prev);
        }
        return {
          ...prev,
          editedDataUrl: undefined,
          videoEdits: { ...prev.videoEdits, ...patch },
        };
      });
    },
    [pushHistorySnapshot]
  );

  const handleUndo = useCallback(() => {
    setActiveDraft((prev) => {
      if (!prev || undoStack.length === 0) return prev;
      const last = undoStack[undoStack.length - 1];
      setUndoStack((s) => s.slice(0, -1));
      setRedoStack((r) => [
        ...r.slice(-24),
        { imageEdits: prev.imageEdits, videoEdits: prev.videoEdits },
      ]);
      return {
        ...prev,
        editedDataUrl: undefined,
        imageEdits: last.imageEdits,
        videoEdits: last.videoEdits,
      };
    });
  }, [undoStack]);

  const handleRedo = useCallback(() => {
    setActiveDraft((prev) => {
      if (!prev || redoStack.length === 0) return prev;
      const next = redoStack[redoStack.length - 1];
      setRedoStack((r) => r.slice(0, -1));
      setUndoStack((s) => [
        ...s.slice(-24),
        { imageEdits: prev.imageEdits, videoEdits: prev.videoEdits },
      ]);
      return {
        ...prev,
        editedDataUrl: undefined,
        imageEdits: next.imageEdits,
        videoEdits: next.videoEdits,
      };
    });
  }, [redoStack]);

  // Keyboard shortcuts (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+Y, Escape)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      const isInput =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.tagName === 'SELECT';
      if (ev.key === 'Escape') {
        onClose();
        return;
      }
      if (isInput) return;
      if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'z') {
        ev.preventDefault();
        if (ev.shiftKey) handleRedo();
        else handleUndo();
      } else if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'y') {
        ev.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, handleUndo, handleRedo]);

  const handleAutoEnhance = () => {
    if (!activeDraft) return;
    if (activeDraft.kind === 'image') {
      updateImageEdits({
        brightness: 105,
        contrast: 112,
        saturate: 118,
        warmth: 6,
        vignette: 12,
        fade: 0,
        filterPreset: 'vivid',
      });
    } else {
      updateVideoEdits({
        brightness: 105,
        contrast: 112,
        saturate: 116,
        filterPreset: 'vivid',
      });
    }
    setFeedback({ kind: 'ok', text: 'Applied 1-tap studio auto enhancement!' });
  };

  const handlePickMediaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFeedback(null);

    try {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isVideo && !isImage) {
        setFeedback({ kind: 'err', text: 'Please select a valid picture or video file.' });
        return;
      }

      if (isVideo && file.size > 48 * 1024 * 1024) {
        setFeedback({ kind: 'err', text: 'Source video is over 48 MB. Please pick a shorter clip.' });
        return;
      }

      let dataUrl: string;
      let mimeType = file.type;
      if (isImage) {
        dataUrl = await compressImageToFit(file, {
          maxDataUrlLength: 1400000,
          maxDim: 1920,
          minDim: 480,
          initialQuality: 0.92,
        });
        mimeType = 'image/jpeg';
      } else {
        dataUrl = await readBlobAsDataUrl(file);
      }

      const now = Date.now();
      const draft: MediaDraftItem = {
        id: createDraftId(),
        kind: isVideo ? 'video' : 'image',
        title: file.name.replace(/\.[^.]+$/, '') || (isVideo ? 'Video Draft' : 'Picture Draft'),
        caption: '',
        category: 'General',
        sourceDataUrl: dataUrl,
        mediaMimeType: mimeType,
        mediaSize: file.size,
        imageEdits: {
          ...DEFAULT_IMAGE_EDITS,
          qualityPct: defaultImageQualityPreset === 'saver' ? 72 : 86,
          maxDimPx: defaultImageQualityPreset === 'saver' ? 640 : 1280,
        },
        videoEdits: { ...DEFAULT_VIDEO_EDITS },
        targetDestination: activeDraft?.targetDestination || initialDestination,
        targetChatId: activeDraft?.targetChatId || activeChatId || chats[0]?.id,
        createdAtMs: now,
        updatedAtMs: now,
      };
      await saveMediaDraft(draft);
      await refreshDraftsList();
      setActiveDraft(draft);
      setUndoStack([]);
      setRedoStack([]);
      setShowDraftsList(false);
      setFeedback({ kind: 'ok', text: 'Loaded into studio & auto-saving changes to Drafts.' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load media file.';
      setFeedback({ kind: 'err', text: msg });
      recordAppIssue({
        category: 'media',
        severity: 'warning',
        title: 'Media studio failed to open file',
        detail: msg,
      });
    }
  };

  const handleDeleteDraft = async (id: string) => {
    await deleteMediaDraft(id);
    const remaining = await refreshDraftsList();
    if (activeDraft?.id === id) {
      setActiveDraft(remaining[0] || null);
      setUndoStack([]);
      setRedoStack([]);
    }
  };

  // Interactive Stage Pointer Events (Drawing & Dragging Stickers)
  const getStagePercentCoords = (clientX: number, clientY: number) => {
    const el = stageOverlayRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const xPct = Math.max(2, Math.min(98, ((clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(2, Math.min(98, ((clientY - rect.top) / rect.height) * 100));
    return { xPct, yPct };
  };

  const handleStagePointerDown = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (!activeDraft || compareOriginal) return;
    if (activeDraft.kind === 'image' && penModeActive && activeToolTab === 'draw') {
      const pt = getStagePercentCoords(ev.clientX, ev.clientY);
      if (!pt) return;
      ev.currentTarget.setPointerCapture(ev.pointerId);
      setLiveStrokePoints([pt]);
    }
  };

  const handleStagePointerMove = (ev: React.PointerEvent<HTMLDivElement>) => {
    if (draggingStickerRef.current && activeDraft) {
      const pt = getStagePercentCoords(ev.clientX, ev.clientY);
      if (!pt) return;
      const targetId = draggingStickerRef.current.id;
      if (activeDraft.kind === 'image') {
        const list = activeDraft.imageEdits.stickers || [];
        updateImageEdits(
          {
            stickers: list.map((s) => (s.id === targetId ? { ...s, xPct: pt.xPct, yPct: pt.yPct } : s)),
          },
          false
        );
      } else {
        const list = activeDraft.videoEdits.stickers || [];
        updateVideoEdits(
          {
            stickers: list.map((s) => (s.id === targetId ? { ...s, xPct: pt.xPct, yPct: pt.yPct } : s)),
          },
          false
        );
      }
      return;
    }

    if (liveStrokePoints && penModeActive && activeDraft?.kind === 'image') {
      const pt = getStagePercentCoords(ev.clientX, ev.clientY);
      if (!pt) return;
      setLiveStrokePoints((prev) => (prev ? [...prev, pt] : [pt]));
    }
  };

  const handleStagePointerUp = () => {
    if (draggingStickerRef.current) {
      draggingStickerRef.current = null;
      return;
    }
    if (liveStrokePoints && activeDraft?.kind === 'image') {
      const existing = activeDraft.imageEdits.drawStrokes || [];
      updateImageEdits({
        drawStrokes: [
          ...existing,
          { color: penColor, width: penWidth, points: liveStrokePoints },
        ],
      });
      setLiveStrokePoints(null);
    }
  };

  const handleAddSticker = (emoji: string) => {
    if (!activeDraft) return;
    const count =
      (activeDraft.kind === 'image'
        ? activeDraft.imageEdits.stickers?.length
        : activeDraft.videoEdits.stickers?.length) || 0;
    const newSticker: MediaStickerItem = {
      id: `st_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      emoji,
      xPct: 35 + ((count * 11) % 35),
      yPct: 35 + ((count * 9) % 35),
      sizePx: 44,
    };
    if (activeDraft.kind === 'image') {
      updateImageEdits({ stickers: [...(activeDraft.imageEdits.stickers || []), newSticker] });
    } else {
      updateVideoEdits({ stickers: [...(activeDraft.videoEdits.stickers || []), newSticker] });
    }
    setSelectedStickerId(newSticker.id);
    setPenModeActive(false);
  };

  const activeStickers = useMemo(() => {
    if (!activeDraft) return [];
    return activeDraft.kind === 'image'
      ? activeDraft.imageEdits.stickers || []
      : activeDraft.videoEdits.stickers || [];
  }, [activeDraft]);

  const selectedSticker = useMemo(
    () => activeStickers.find((s) => s.id === selectedStickerId) || null,
    [activeStickers, selectedStickerId]
  );

  // Enforce trim playback boundaries & rate on live video element
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !activeDraft || activeDraft.kind !== 'video') return;
    vid.playbackRate = activeDraft.videoEdits.playbackRate;
    vid.muted = activeDraft.videoEdits.mutedAudio;
  }, [activeDraft?.videoEdits.playbackRate, activeDraft?.videoEdits.mutedAudio, activeDraft?.kind, activeDraft]);

  const handleVideoLoadedMetadata = () => {
    const vid = videoRef.current;
    if (!vid || !activeDraft || activeDraft.kind !== 'video') return;
    const rawDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 15;
    setVideoDuration(rawDur);
    if (
      activeDraft.durationSec !== Math.round(rawDur) ||
      activeDraft.videoEdits.trimEndSec > rawDur ||
      activeDraft.videoEdits.trimEndSec <= activeDraft.videoEdits.trimStartSec
    ) {
      updateDraft({
        durationSec: Math.max(1, Math.round(rawDur)),
        videoEdits: {
          ...activeDraft.videoEdits,
          trimStartSec: Math.min(activeDraft.videoEdits.trimStartSec, Math.max(0, rawDur - 1)),
          trimEndSec: Math.min(rawDur, Math.max(1, activeDraft.videoEdits.trimEndSec || Math.min(30, rawDur))),
        },
      });
    }
  };

  const handleVideoTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid || !activeDraft || activeDraft.kind !== 'video') return;
    setVideoCurrentTime(vid.currentTime);
    const { trimStartSec, trimEndSec } = activeDraft.videoEdits;
    if (vid.currentTime >= trimEndSec) {
      vid.currentTime = trimStartSec;
      if (!vid.paused) {
        void vid.play().catch(() => {});
      }
    }
  };

  const togglePlayVideo = () => {
    const vid = videoRef.current;
    if (!vid || !activeDraft) return;
    if (vid.paused) {
      if (
        vid.currentTime < activeDraft.videoEdits.trimStartSec ||
        vid.currentTime >= activeDraft.videoEdits.trimEndSec
      ) {
        vid.currentTime = activeDraft.videoEdits.trimStartSec;
      }
      void vid
        .play()
        .then(() => setVideoPlaying(true))
        .catch(() => setVideoPlaying(false));
    } else {
      vid.pause();
      setVideoPlaying(false);
    }
  };

  const handleScrubTimeline = (ev: React.MouseEvent<HTMLDivElement>) => {
    const vid = videoRef.current;
    if (!vid || !activeDraft || activeDraft.kind !== 'video') return;
    const rect = ev.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
    const targetSec = ratio * Math.max(0.5, videoDuration);
    vid.currentTime = targetSec;
    setVideoCurrentTime(targetSec);
  };

  const captureCurrentVideoFrameAsPhoto = async (): Promise<string | null> => {
    const vid = videoRef.current;
    if (!vid || !activeDraft) return null;
    const w = Math.min(960, vid.videoWidth || 640);
    const h = Math.round((w / Math.max(1, vid.videoWidth || 640)) * (vid.videoHeight || 360));
    const canvas = document.createElement('canvas');
    const quarter = activeDraft.videoEdits.rotation === 90 || activeDraft.videoEdits.rotation === 270;
    canvas.width = quarter ? h : w;
    canvas.height = quarter ? w : h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((activeDraft.videoEdits.rotation * Math.PI) / 180);
    ctx.scale(activeDraft.videoEdits.flipH ? -1 : 1, 1);
    ctx.filter = buildFilterCssString({
      filterPreset: activeDraft.videoEdits.filterPreset,
      brightness: activeDraft.videoEdits.brightness,
      contrast: activeDraft.videoEdits.contrast,
      saturate: activeDraft.videoEdits.saturate,
    });
    ctx.drawImage(vid, -w / 2, -h / 2, w, h);
    ctx.restore();

    drawCanvasAnnotations(ctx, 0, 0, canvas.width, canvas.height, {
      stickers: activeDraft.videoEdits.stickers,
      overlayText: activeDraft.videoEdits.overlayText,
      overlayColor: activeDraft.videoEdits.overlayColor,
      overlayPos: activeDraft.videoEdits.overlayPos,
      overlayBg: activeDraft.videoEdits.overlayBg,
      overlayFont: activeDraft.videoEdits.overlayFont,
    });

    const poster = canvas.toDataURL('image/jpeg', 0.86);
    updateDraft({ posterDataUrl: poster });
    return poster;
  };

  const renderEditedVideoClip = async (presetOverride?: 'standard' | 'compact'): Promise<{
    dataUrl: string;
    mimeType: string;
    durationSec: number;
    posterDataUrl: string;
  }> => {
    if (!activeDraft || activeDraft.kind !== 'video') {
      throw new Error('No video draft selected.');
    }
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('Video re-encoding is not supported in this browser.');
    }

    setRenderingVideo(true);
    setRenderProgress(5);
    const edits = activeDraft.videoEdits;
    const mode = presetOverride || edits.exportPreset;
    const sourceUrl = activeDraft.sourceDataUrl;

    try {
      const offVideo = document.createElement('video');
      offVideo.src = sourceUrl;
      offVideo.playsInline = true;
      offVideo.crossOrigin = 'anonymous';
      offVideo.muted = edits.mutedAudio;
      offVideo.playbackRate = edits.playbackRate;

      await new Promise<void>((resolve, reject) => {
        offVideo.onloadedmetadata = () => resolve();
        offVideo.onerror = () => reject(new Error('Could not decode source video.'));
      });

      const rawDur = Number.isFinite(offVideo.duration) ? offVideo.duration : 15;
      const startSec = Math.max(0, Math.min(edits.trimStartSec, rawDur - 0.5));
      const endSec = Math.max(startSec + 0.5, Math.min(edits.trimEndSec, rawDur));
      const clipDurationReal = (endSec - startSec) / edits.playbackRate;

      const maxWidth = mode === 'compact' ? 420 : 680;
      const srcW = offVideo.videoWidth || 640;
      const srcH = offVideo.videoHeight || 360;
      const scale = Math.min(1, maxWidth / Math.max(srcW, srcH));
      const drawW = Math.max(160, Math.round(srcW * scale));
      const drawH = Math.max(120, Math.round(srcH * scale));
      const quarter = edits.rotation === 90 || edits.rotation === 270;

      const canvas = document.createElement('canvas');
      canvas.width = quarter ? drawH : drawW;
      canvas.height = quarter ? drawW : drawH;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D unavailable for video render.');

      const stream = canvas.captureStream(mode === 'compact' ? 18 : 24);
      let audioCtx: AudioContext | null = null;
      if (!edits.mutedAudio) {
        try {
          const AudioCtx =
            window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          audioCtx = new AudioCtx();
          const sourceNode = audioCtx.createMediaElementSource(offVideo);
          const dest = audioCtx.createMediaStreamDestination();
          sourceNode.connect(dest);
          dest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
        } catch {
          // Proceed video-only if audio graph is restricted
        }
      }

      const preferredMimes = [
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp8',
        'video/webm',
      ];
      const mimeType = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: mode === 'compact' ? 160000 : 540000,
        audioBitsPerSecond: mode === 'compact' ? 32000 : 64000,
      });

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const filterStr = buildFilterCssString({
        filterPreset: edits.filterPreset,
        brightness: edits.brightness,
        contrast: edits.contrast,
        saturate: edits.saturate,
      });

      let rafId = 0;
      let posterCaptured = '';

      const drawFrame = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((edits.rotation * Math.PI) / 180);
        ctx.scale(edits.flipH ? -1 : 1, 1);
        ctx.filter = filterStr;
        ctx.drawImage(offVideo, -drawW / 2, -drawH / 2, drawW, drawH);
        ctx.restore();

        drawCanvasAnnotations(ctx, 0, 0, canvas.width, canvas.height, {
          stickers: edits.stickers,
          overlayText: edits.overlayText,
          overlayColor: edits.overlayColor,
          overlayPos: edits.overlayPos,
          overlaySizePx: mode === 'compact' ? 20 : 26,
          overlayBg: edits.overlayBg,
          overlayFont: edits.overlayFont,
        });

        if (!posterCaptured) {
          posterCaptured = canvas.toDataURL('image/jpeg', 0.84);
        }
      };

      const encodedBlob = await new Promise<Blob>((resolve, reject) => {
        let settled = false;
        recorder.onstop = () => {
          if (settled) return;
          settled = true;
          cancelAnimationFrame(rafId);
          stream.getTracks().forEach((t) => t.stop());
          if (audioCtx) {
            void audioCtx.close().catch(() => {});
          }
          resolve(new Blob(chunks, { type: mimeType }));
        };
        recorder.onerror = () => {
          if (settled) return;
          settled = true;
          cancelAnimationFrame(rafId);
          reject(new Error('Video render interrupted.'));
        };

        offVideo.currentTime = startSec;
        offVideo.onseeked = () => {
          offVideo.onseeked = null;
          recorder.start(250);
          void offVideo.play().catch((err) => {
            if (!settled) {
              settled = true;
              reject(err);
            }
          });

          const step = () => {
            drawFrame();
            const pct = Math.min(
              95,
              Math.max(8, Math.round(((offVideo.currentTime - startSec) / Math.max(0.5, endSec - startSec)) * 95))
            );
            setRenderProgress(pct);
            if (offVideo.currentTime >= endSec || offVideo.ended) {
              offVideo.pause();
              if (recorder.state === 'recording') {
                recorder.stop();
              }
              return;
            }
            rafId = requestAnimationFrame(step);
          };
          rafId = requestAnimationFrame(step);
        };
      });

      const renderedDataUrl = await readBlobAsDataUrl(encodedBlob);
      const finalDuration = Math.max(1, Math.round(clipDurationReal));
      const safePoster = posterCaptured || activeDraft.posterDataUrl || '';
      updateDraft({
        editedDataUrl: renderedDataUrl,
        posterDataUrl: safePoster || activeDraft.posterDataUrl,
        mediaMimeType: mimeType,
        mediaSize: encodedBlob.size,
        durationSec: finalDuration,
      });
      setRenderProgress(100);
      return {
        dataUrl: renderedDataUrl,
        mimeType,
        durationSec: finalDuration,
        posterDataUrl: safePoster,
      };
    } finally {
      setRenderingVideo(false);
    }
  };

  const handleSaveSnapshotAsPhotoFromVideo = async () => {
    const poster = await captureCurrentVideoFrameAsPhoto();
    if (!poster) {
      setFeedback({ kind: 'err', text: 'Load video preview first to capture a frame.' });
      return;
    }
    setFeedback({ kind: 'ok', text: 'Captured poster photo frame & saved to draft!' });
  };

  const handleRenderVideoPreviewClick = async () => {
    setFeedback(null);
    try {
      const res = await renderEditedVideoClip();
      setFeedback({
        kind: 'ok',
        text: `Rendered ${res.durationSec}s edited clip (${Math.round(res.dataUrl.length / 1024)} KB) and saved to Drafts!`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to render video.';
      setFeedback({ kind: 'err', text: msg });
      recordAppIssue({
        category: 'media',
        severity: 'warning',
        title: 'Video editor render failed',
        detail: msg,
      });
    }
  };

  const handleDownloadEdited = async () => {
    if (!activeDraft) return;
    try {
      let href = activeDraft.sourceDataUrl;
      const ext = activeDraft.kind === 'video' ? 'webm' : 'jpg';
      if (activeDraft.kind === 'image') {
        href = await renderEditedImageToDataUrl(activeDraft.sourceDataUrl, activeDraft.imageEdits);
      } else if (activeDraft.editedDataUrl) {
        href = activeDraft.editedDataUrl;
      }
      const a = document.createElement('a');
      a.href = href;
      a.download = `${(activeDraft.title || 'clearline-media').replace(/[^a-z0-9_-]+/gi, '_')}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Download failed.' });
    }
  };

  const handlePublish = async (destination: DraftTargetDestination) => {
    if (!activeDraft) return;
    setPublishing(true);
    setFeedback(null);
    try {
      if (destination === 'post') {
        let imageDataUrl: string | undefined;
        if (activeDraft.kind === 'image') {
          imageDataUrl = await renderEditedImageToDataUrl(
            activeDraft.sourceDataUrl,
            activeDraft.imageEdits,
            438000
          );
        } else {
          imageDataUrl =
            activeDraft.posterDataUrl || (await captureCurrentVideoFrameAsPhoto()) || undefined;
          if (imageDataUrl && imageDataUrl.length > 438000) {
            const blob = dataUrlToBlob(imageDataUrl, 'image/jpeg');
            imageDataUrl = await compressImageToFit(
              new File([blob], 'video-frame.jpg', { type: 'image/jpeg' }),
              { maxDataUrlLength: 438000, maxDim: 960 }
            );
          }
        }

        const captionText =
          activeDraft.caption.trim() ||
          activeDraft.title.trim() ||
          (activeDraft.kind === 'video' ? 'Shared a video highlight' : 'Shared a photo');

        await onPublishToGlobalFeed({
          text: captionText,
          imageDataUrl,
          category: activeDraft.category || 'General',
          locationLabel: activeDraft.locationLabel?.trim() || undefined,
          audienceType: feedAudience,
        });
        updateDraft({ lastPublishedAtMs: Date.now(), targetDestination: 'post' });
        setFeedback({ kind: 'ok', text: 'Published instantly to Global Feed!' });
      } else if (destination === 'status') {
        if (activeDraft.kind === 'image') {
          const imgUrl = await renderEditedImageToDataUrl(
            activeDraft.sourceDataUrl,
            activeDraft.imageEdits,
            465000
          );
          await onPublishToStatus({
            kind: 'image',
            text: activeDraft.caption.trim() || undefined,
            imageDataUrl: imgUrl,
            locationLabel: activeDraft.locationLabel?.trim() || undefined,
          });
        } else {
          let clipUrl = activeDraft.editedDataUrl;
          let mimeType = activeDraft.mediaMimeType || 'video/webm';
          let dur =
            activeDraft.durationSec ||
            Math.max(
              1,
              Math.round(
                (activeDraft.videoEdits.trimEndSec - activeDraft.videoEdits.trimStartSec) /
                  activeDraft.videoEdits.playbackRate
              )
            );
          const needsRender =
            !clipUrl ||
            clipUrl.length > 4800000 ||
            activeDraft.videoEdits.trimStartSec > 0 ||
            activeDraft.videoEdits.filterPreset !== 'none' ||
            activeDraft.videoEdits.rotation !== 0 ||
            activeDraft.videoEdits.flipH ||
            Boolean(activeDraft.videoEdits.overlayText.trim()) ||
            Boolean(activeDraft.videoEdits.stickers?.length) ||
            activeDraft.videoEdits.mutedAudio ||
            activeDraft.videoEdits.playbackRate !== 1;

          if (needsRender) {
            const rendered = await renderEditedVideoClip('standard');
            clipUrl = rendered.dataUrl;
            mimeType = rendered.mimeType;
            dur = rendered.durationSec;
          }

          if (!clipUrl || clipUrl.length > 15 * 420000) {
            const compact = await renderEditedVideoClip('compact');
            clipUrl = compact.dataUrl;
            mimeType = compact.mimeType;
            dur = compact.durationSec;
          }

          await onPublishToStatus({
            kind: 'video',
            text: activeDraft.caption.trim() || undefined,
            videoDataUrl: clipUrl,
            videoMimeType: mimeType,
            videoDurationSec: Math.min(60, Math.max(1, dur)),
            locationLabel: activeDraft.locationLabel?.trim() || undefined,
          });
        }
        updateDraft({ lastPublishedAtMs: Date.now(), targetDestination: 'status' });
        setFeedback({
          kind: 'ok',
          text: `Published instantly to ${defaultStatusHours}h Status Story!`,
        });
      } else {
        const targetChatId = activeDraft.targetChatId || activeChatId || chats[0]?.id;
        if (!targetChatId) {
          throw new Error('Select a chat first to send.');
        }

        if (activeDraft.kind === 'image') {
          const chatImg = await renderEditedImageToDataUrl(
            activeDraft.sourceDataUrl,
            activeDraft.imageEdits,
            320000
          );
          const blob = dataUrlToBlob(chatImg, 'image/jpeg');
          await onSendToChat({
            chatId: targetChatId,
            kind: 'image',
            text: activeDraft.caption.trim() || activeDraft.title || 'Photo',
            mediaDataUrl: chatImg,
            mediaMimeType: 'image/jpeg',
            mediaName: `${(activeDraft.title || 'photo').replace(/[^a-z0-9_-]+/gi, '_')}.jpg`,
            mediaSize: blob.size,
          });
        } else {
          let clipUrl = activeDraft.editedDataUrl;
          let mimeType = activeDraft.mediaMimeType || 'video/webm';
          if (!clipUrl || clipUrl.length > 315000) {
            const compact = await renderEditedVideoClip('compact');
            clipUrl = compact.dataUrl;
            mimeType = compact.mimeType;
          }
          if (clipUrl.length > 325000) {
            throw new Error(
              'Video exceeds 325 KB E2E encrypted chat limit. Trim shorter (≤10s) with Compact preset or publish to Video Status instead.'
            );
          }
          const blob = dataUrlToBlob(clipUrl, mimeType);
          await onSendToChat({
            chatId: targetChatId,
            kind: 'file',
            text: activeDraft.caption.trim() || activeDraft.title || 'Video clip',
            mediaDataUrl: clipUrl,
            mediaMimeType: mimeType,
            mediaName: `${(activeDraft.title || 'video_clip').replace(/[^a-z0-9_-]+/gi, '_')}.webm`,
            mediaSize: blob.size,
          });
        }
        updateDraft({ lastPublishedAtMs: Date.now(), targetDestination: 'chat' });
        setFeedback({ kind: 'ok', text: 'Sent encrypted media directly to Chat!' });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Publishing failed.';
      setFeedback({ kind: 'err', text: msg });
      recordAppIssue({
        category: 'media',
        severity: 'warning',
        title: 'Media publish failed',
        detail: msg,
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleApplyToComposerClick = async () => {
    if (!activeDraft || !onApplyToActiveComposer) return;
    setPublishing(true);
    setFeedback(null);
    try {
      if (activeDraft.kind === 'image') {
        const fitted = await renderEditedImageToDataUrl(
          activeDraft.sourceDataUrl,
          activeDraft.imageEdits,
          435000
        );
        onApplyToActiveComposer({
          kind: 'image',
          dataUrl: fitted,
          mimeType: 'image/jpeg',
          name: `${activeDraft.title || 'edited_photo'}.jpg`,
          caption: activeDraft.caption.trim(),
        });
      } else {
        const needsRender =
          !activeDraft.editedDataUrl ||
          activeDraft.videoEdits.trimStartSec > 0 ||
          activeDraft.videoEdits.filterPreset !== 'none' ||
          activeDraft.videoEdits.rotation !== 0 ||
          activeDraft.videoEdits.flipH ||
          Boolean(activeDraft.videoEdits.overlayText.trim()) ||
          Boolean(activeDraft.videoEdits.stickers?.length);
        const res = needsRender
          ? await renderEditedVideoClip(activeDraft.videoEdits.exportPreset)
          : {
              dataUrl: activeDraft.editedDataUrl!,
              mimeType: activeDraft.mediaMimeType,
              durationSec: activeDraft.durationSec || 15,
            };
        onApplyToActiveComposer({
          kind: 'video',
          dataUrl: res.dataUrl,
          mimeType: res.mimeType,
          name: `${activeDraft.title || 'edited_video'}.webm`,
          durationSec: res.durationSec,
          caption: activeDraft.caption.trim(),
        });
      }
      onClose();
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Could not apply edit.' });
    } finally {
      setPublishing(false);
    }
  };

  const videoCssFilter = useMemo(() => {
    if (!activeDraft || activeDraft.kind !== 'video') return 'none';
    if (compareOriginal) return 'none';
    return buildFilterCssString({
      filterPreset: activeDraft.videoEdits.filterPreset,
      brightness: activeDraft.videoEdits.brightness,
      contrast: activeDraft.videoEdits.contrast,
      saturate: activeDraft.videoEdits.saturate,
    });
  }, [activeDraft, compareOriginal]);

  if (!isOpen) return null;

  const isImage = activeDraft?.kind === 'image';
  const currentOverlayText = isImage
    ? activeDraft?.imageEdits.overlayText || ''
    : activeDraft?.videoEdits.overlayText || '';
  const currentOverlayPos = isImage
    ? activeDraft?.imageEdits.overlayPos || 'bottom'
    : activeDraft?.videoEdits.overlayPos || 'bottom';
  const currentOverlayColor = isImage
    ? activeDraft?.imageEdits.overlayColor || '#ffffff'
    : activeDraft?.videoEdits.overlayColor || '#ffffff';
  const currentOverlayBg = isImage
    ? activeDraft?.imageEdits.overlayBg !== false
    : activeDraft?.videoEdits.overlayBg !== false;
  const currentOverlayFont = isImage
    ? activeDraft?.imageEdits.overlayFont || 'sans'
    : activeDraft?.videoEdits.overlayFont || 'sans';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Photo and Video Studio"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-1.5 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-6xl bg-white dark:bg-[#0D131B] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[96dvh] my-auto">
        {/* Top Studio Bar */}
        <header className="px-3.5 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090E14] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                Photo &amp; Video Studio
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                {saveStatus === 'saving'
                  ? 'Saving draft...'
                  : saveStatus === 'saved' && lastSavedAt
                  ? `Saved ${new Date(lastSavedAt).toLocaleTimeString()}`
                  : 'Auto-saves locally · Export & publish anywhere'}
              </p>
            </div>
          </div>

          {/* Quick History & Studio Controls */}
          <div className="flex flex-wrap items-center gap-1.5">
            {activeDraft && (
              <>
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={undoStack.length === 0}
                  title="Undo (Ctrl+Z)"
                  aria-label="Undo last edit"
                  className="min-h-[36px] min-w-[36px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141C26] text-slate-700 dark:text-slate-200 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                >
                  <Undo2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleRedo}
                  disabled={redoStack.length === 0}
                  title="Redo (Ctrl+Shift+Z)"
                  aria-label="Redo edit"
                  className="min-h-[36px] min-w-[36px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141C26] text-slate-700 dark:text-slate-200 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                >
                  <Redo2 className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={handleAutoEnhance}
                  className="min-h-[36px] px-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Auto Enhance</span>
                  <span className="sm:hidden">Auto</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCompareOriginal((v) => !v)}
                  className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                    compareOriginal
                      ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141C26] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{compareOriginal ? 'Showing Original' : 'Compare'}</span>
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowDraftsList((v) => !v)}
              className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                showDraftsList
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141C26] text-slate-700 dark:text-slate-200'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span className="font-mono tabular-nums">Drafts ({drafts.length})</span>
            </button>

            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              title="Take Photo with Camera"
              aria-label="Take Photo with Camera"
              className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141C26] text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Camera</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[36px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Import</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Studio"
              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            onChange={(e) => void handlePickMediaFile(e)}
            className="hidden"
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => void handlePickMediaFile(e)}
            className="hidden"
          />
        </header>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`px-4 py-2 text-xs font-medium flex items-center justify-between gap-2 border-b ${
              feedback.kind === 'ok'
                ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-500/12 border-rose-500/25 text-rose-800 dark:text-rose-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="underline cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Drafts Selector Drawer */}
        {showDraftsList && (
          <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0B1017] px-4 py-3 max-h-56 overflow-y-auto">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Saved Media Drafts ({drafts.length})
              </p>
              <span className="text-[11px] text-slate-400">
                Stored offline on this device until published or deleted
              </span>
            </div>
            {drafts.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No saved drafts yet. Import a photo or video to start editing.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {drafts.map((d) => {
                  const selected = activeDraft?.id === d.id;
                  return (
                    <div
                      key={d.id}
                      onClick={() => {
                        setActiveDraft(d);
                        setUndoStack([]);
                        setRedoStack([]);
                        setShowDraftsList(false);
                      }}
                      className={`p-2 rounded-xl border flex items-center gap-2.5 cursor-pointer transition-colors ${
                        selected
                          ? 'border-emerald-500 bg-emerald-500/10'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141B24] hover:border-emerald-500/40'
                      }`}
                    >
                      <div className="h-11 w-11 rounded-lg bg-slate-200 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                        {d.kind === 'image' ? (
                          <img
                            src={d.posterDataUrl || d.sourceDataUrl}
                            alt={d.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Film className="h-5 w-5 text-emerald-500" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {d.title || 'Untitled Draft'}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate font-mono">
                          {d.kind.toUpperCase()} · {d.targetDestination} ·{' '}
                          {new Date(d.updatedAtMs).toLocaleTimeString()}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete draft ${d.title}`}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          void handleDeleteDraft(d.id);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Main Studio Body */}
        {!activeDraft ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 sm:p-10 text-center space-y-5">
            <div className="h-16 w-16 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Upload className="h-8 w-8" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
                Pro Photo &amp; Video Studio
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Crop, zoom, apply cinema color grades, draw freehand, drop stickers, add styled captions, trim &amp; speed up videos — then post straight to Feed, Status, or Chat.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <ImageIcon className="h-4 w-4" />
                <span>Browse Photo or Video</span>
              </button>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                <span>Take Camera Photo</span>
              </button>
              {drafts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveDraft(drafts[0])}
                  className="min-h-[44px] px-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-2 cursor-pointer"
                >
                  <FolderOpen className="h-4 w-4" />
                  <span>Resume Latest Draft</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            {/* Left Darkroom Stage */}
            <div className="flex-1 min-h-[260px] lg:min-h-0 bg-[#080C12] flex flex-col items-center justify-center p-3 sm:p-5 relative overflow-hidden">
              {compareOriginal && (
                <div className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-md bg-amber-500 text-slate-950 text-[11px] font-bold tracking-wide">
                  ORIGINAL
                </div>
              )}

              {activeDraft.kind === 'image' ? (
                <div className="relative flex items-center justify-center max-h-[48vh] lg:max-h-[68vh] w-full">
                  <div
                    ref={stageOverlayRef}
                    onPointerDown={handleStagePointerDown}
                    onPointerMove={handleStagePointerMove}
                    onPointerUp={handleStagePointerUp}
                    onPointerCancel={handleStagePointerUp}
                    className={`relative inline-flex items-center justify-center select-none ${
                      penModeActive && activeToolTab === 'draw' && !compareOriginal
                        ? 'cursor-crosshair touch-none'
                        : ''
                    }`}
                  >
                    <img
                      src={
                        compareOriginal
                          ? activeDraft.sourceDataUrl
                          : previewDataUrl || activeDraft.sourceDataUrl
                      }
                      alt={activeDraft.title}
                      draggable={false}
                      className="max-h-[46vh] lg:max-h-[64vh] max-w-full rounded-xl object-contain shadow-2xl"
                    />

                    {/* Rule-of-thirds overlay on Crop tab */}
                    {activeToolTab === 'crop' && !compareOriginal && (
                      <div className="pointer-events-none absolute inset-0 rounded-xl border border-white/30">
                        <div className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
                        <div className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
                        <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
                        <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
                      </div>
                    )}

                    {/* Interactive Freehand Drawing & Sticker Layer (hidden during Compare Original) */}
                    {!compareOriginal && (
                      <>
                        <svg
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          className="pointer-events-none absolute inset-0 h-full w-full rounded-xl"
                        >
                          {(activeDraft.imageEdits.drawStrokes || []).map((stroke, idx) => (
                            <polyline
                              key={idx}
                              fill="none"
                              stroke={stroke.color}
                              strokeWidth={Math.max(0.4, stroke.width * 0.2)}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              points={stroke.points.map((p) => `${p.xPct},${p.yPct}`).join(' ')}
                            />
                          ))}
                          {liveStrokePoints && (
                            <polyline
                              fill="none"
                              stroke={penColor}
                              strokeWidth={Math.max(0.4, penWidth * 0.2)}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              points={liveStrokePoints.map((p) => `${p.xPct},${p.yPct}`).join(' ')}
                            />
                          )}
                        </svg>

                        {activeStickers.map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onPointerDown={(ev) => {
                              ev.stopPropagation();
                              setSelectedStickerId(st.id);
                              draggingStickerRef.current = { id: st.id };
                            }}
                            style={{
                              left: `${st.xPct}%`,
                              top: `${st.yPct}%`,
                              fontSize: `${Math.max(20, Math.round(st.sizePx * 0.72))}px`,
                            }}
                            className={`absolute -translate-x-1/2 -translate-y-1/2 leading-none cursor-grab active:cursor-grabbing select-none touch-none ${
                              selectedStickerId === st.id
                                ? 'ring-2 ring-emerald-400 rounded-lg bg-black/25 px-1'
                                : ''
                            }`}
                          >
                            {st.emoji}
                          </button>
                        ))}

                        {currentOverlayText.trim() && (
                          <div
                            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg text-sm font-bold max-w-[90%] truncate ${
                              currentOverlayBg ? 'bg-slate-950/65 shadow-sm' : 'drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]'
                            } ${
                              currentOverlayPos === 'top'
                                ? 'top-3'
                                : currentOverlayPos === 'center'
                                ? 'top-1/2 -translate-y-1/2'
                                : 'bottom-3'
                            }`}
                            style={{
                              color: currentOverlayColor,
                              fontFamily: resolveFontCss(currentOverlayFont),
                            }}
                          >
                            {currentOverlayText}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="relative w-full max-w-2xl flex flex-col items-center gap-3">
                  <div
                    ref={stageOverlayRef}
                    onPointerMove={handleStagePointerMove}
                    onPointerUp={handleStagePointerUp}
                    onPointerCancel={handleStagePointerUp}
                    className="relative w-full rounded-xl overflow-hidden bg-black flex items-center justify-center max-h-[44vh]"
                  >
                    <video
                      ref={videoRef}
                      src={activeDraft.sourceDataUrl}
                      playsInline
                      onLoadedMetadata={handleVideoLoadedMetadata}
                      onTimeUpdate={handleVideoTimeUpdate}
                      onEnded={() => setVideoPlaying(false)}
                      style={{
                        filter: videoCssFilter,
                        transform: compareOriginal
                          ? 'none'
                          : `rotate(${activeDraft.videoEdits.rotation}deg) scaleX(${
                              activeDraft.videoEdits.flipH ? -1 : 1
                            })`,
                      }}
                      className="max-h-[42vh] w-full object-contain transition-transform"
                    />
                    {!compareOriginal &&
                      activeStickers.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onPointerDown={(ev) => {
                            ev.stopPropagation();
                            setSelectedStickerId(st.id);
                            draggingStickerRef.current = { id: st.id };
                          }}
                          style={{
                            left: `${st.xPct}%`,
                            top: `${st.yPct}%`,
                            fontSize: `${Math.max(20, Math.round(st.sizePx * 0.72))}px`,
                          }}
                          className={`absolute -translate-x-1/2 -translate-y-1/2 leading-none cursor-grab active:cursor-grabbing select-none touch-none ${
                            selectedStickerId === st.id
                              ? 'ring-2 ring-emerald-400 rounded-lg bg-black/25 px-1'
                              : ''
                          }`}
                        >
                          {st.emoji}
                        </button>
                      ))}
                    {!compareOriginal && currentOverlayText.trim() && (
                      <div
                        className={`pointer-events-none absolute left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg text-sm font-bold max-w-[90%] truncate ${
                          currentOverlayBg ? 'bg-slate-950/65 shadow-sm' : 'drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)]'
                        } ${
                          currentOverlayPos === 'top'
                            ? 'top-3'
                            : currentOverlayPos === 'center'
                            ? 'top-1/2 -translate-y-1/2'
                            : 'bottom-3'
                        }`}
                        style={{
                          color: currentOverlayColor,
                          fontFamily: resolveFontCss(currentOverlayFont),
                        }}
                      >
                        {currentOverlayText}
                      </div>
                    )}
                  </div>

                  {/* Visual Video Scrubber & Trim Range Bar */}
                  <div className="w-full space-y-2 bg-slate-900/95 border border-slate-800 rounded-xl px-3 py-2.5 text-white">
                    <div
                      onClick={handleScrubTimeline}
                      title="Click anywhere on timeline to seek"
                      className="relative h-5 rounded-lg bg-slate-800 cursor-pointer overflow-hidden flex items-center"
                    >
                      {/* Active trim range highlight */}
                      <div
                        style={{
                          left: `${(activeDraft.videoEdits.trimStartSec / Math.max(0.5, videoDuration)) * 100}%`,
                          width: `${Math.max(
                            2,
                            ((activeDraft.videoEdits.trimEndSec - activeDraft.videoEdits.trimStartSec) /
                              Math.max(0.5, videoDuration)) *
                              100
                          )}%`,
                        }}
                        className="absolute inset-y-0 bg-emerald-500/30 border-x-2 border-emerald-400"
                      />
                      {/* Playhead */}
                      <div
                        style={{
                          left: `${Math.min(99, (videoCurrentTime / Math.max(0.5, videoDuration)) * 100)}%`,
                        }}
                        className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_6px_rgba(255,255,255,0.9)]"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={togglePlayVideo}
                          className="h-9 w-9 rounded-lg bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center cursor-pointer"
                          aria-label={videoPlaying ? 'Pause video preview' : 'Play video preview'}
                        >
                          {videoPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                        </button>
                        <span className="text-[11px] font-mono tabular-nums text-slate-300">
                          {formatSec(videoCurrentTime)} / {formatSec(videoDuration)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateVideoEdits({ mutedAudio: !activeDraft.videoEdits.mutedAudio })
                          }
                          className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          {activeDraft.videoEdits.mutedAudio ? (
                            <VolumeX className="h-3.5 w-3.5 text-amber-400" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                          )}
                          <span>{activeDraft.videoEdits.mutedAudio ? 'Muted' : 'Audio'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleSaveSnapshotAsPhotoFromVideo()}
                          className="h-8 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Camera className="h-3.5 w-3.5 text-sky-400" />
                          <span>Grab Frame</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Bottom Stage Quick Metadata */}
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-400">
                <span className="font-mono tabular-nums">
                  {activeDraft.kind === 'image'
                    ? `${Math.round((previewDataUrl || activeDraft.sourceDataUrl).length / 1024)} KB JPEG`
                    : `${Math.round(
                        (activeDraft.editedDataUrl || activeDraft.sourceDataUrl).length / 1024
                      )} KB ${activeDraft.editedDataUrl ? 'Rendered' : 'Source'}`}
                </span>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => void handleDownloadEdited()}
                  className="inline-flex items-center gap-1 text-emerald-400 hover:underline cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                  Download Copy
                </button>
              </div>
            </div>

            {/* Right Controls & Instant Publish Rail */}
            <div className="w-full lg:w-[420px] border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 flex flex-col bg-white dark:bg-[#111822] max-h-[50vh] lg:max-h-none">
              {/* 5 Crisp Studio Tool Tabs */}
              <div className="grid grid-cols-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B1017] shrink-0">
                {[
                  { id: 'adjust', label: 'Look', icon: Sliders },
                  {
                    id: 'crop',
                    label: activeDraft.kind === 'video' ? 'Trim' : 'Crop',
                    icon: activeDraft.kind === 'video' ? Scissors : Crop,
                  },
                  { id: 'draw', label: 'Draw', icon: PenTool },
                  { id: 'text', label: 'Text', icon: Type },
                  { id: 'publish', label: 'Share', icon: Send },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = activeToolTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveToolTab(tab.id as typeof activeToolTab);
                        if (tab.id !== 'draw') setPenModeActive(false);
                      }}
                      className={`min-h-[44px] px-1 flex items-center justify-center gap-1 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400 bg-white dark:bg-[#111822]'
                          : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tool Body */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {activeToolTab === 'adjust' && (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                          Color Looks &amp; Filters
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            activeDraft.kind === 'image'
                              ? updateImageEdits({ ...DEFAULT_IMAGE_EDITS })
                              : updateVideoEdits({
                                  ...DEFAULT_VIDEO_EDITS,
                                  trimEndSec: Math.min(30, videoDuration),
                                })
                          }
                          className="text-[11px] text-slate-500 hover:text-emerald-500 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Reset All
                        </button>
                      </div>

                      {/* Visual Filter Swatches */}
                      <div className="grid grid-cols-4 gap-2">
                        {FILTER_PRESETS.map((preset) => {
                          const currentPreset =
                            activeDraft.kind === 'image'
                              ? activeDraft.imageEdits.filterPreset
                              : activeDraft.videoEdits.filterPreset;
                          const selected = currentPreset === preset.id;
                          const swatchFilter = buildFilterCssString({
                            filterPreset: preset.id,
                            brightness: 100,
                            contrast: 100,
                            saturate: 100,
                          });
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                activeDraft.kind === 'image'
                                  ? updateImageEdits({ filterPreset: preset.id })
                                  : updateVideoEdits({ filterPreset: preset.id })
                              }
                              className={`rounded-xl overflow-hidden border text-center transition-all cursor-pointer ${
                                selected
                                  ? 'border-emerald-500 ring-1 ring-emerald-500 bg-emerald-500/10'
                                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1017]'
                              }`}
                            >
                              <div className="h-10 w-full overflow-hidden bg-slate-800">
                                {activeDraft.kind === 'image' ? (
                                  <img
                                    src={activeDraft.sourceDataUrl}
                                    alt=""
                                    style={{ filter: swatchFilter }}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div
                                    style={{ filter: swatchFilter }}
                                    className="h-full w-full bg-gradient-to-br from-emerald-500 via-sky-500 to-amber-500"
                                  />
                                )}
                              </div>
                              <div
                                className={`py-1 text-[10px] truncate px-1 ${
                                  selected
                                    ? 'font-bold text-emerald-700 dark:text-emerald-300'
                                    : 'font-medium text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {preset.label}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Sliders */}
                    <div className="space-y-3">
                      {[
                        {
                          label: 'Brightness',
                          min: 50,
                          max: 150,
                          value:
                            activeDraft.kind === 'image'
                              ? activeDraft.imageEdits.brightness
                              : activeDraft.videoEdits.brightness,
                          onChange: (val: number) =>
                            activeDraft.kind === 'image'
                              ? updateImageEdits({ brightness: val }, false)
                              : updateVideoEdits({ brightness: val }, false),
                        },
                        {
                          label: 'Contrast',
                          min: 50,
                          max: 150,
                          value:
                            activeDraft.kind === 'image'
                              ? activeDraft.imageEdits.contrast
                              : activeDraft.videoEdits.contrast,
                          onChange: (val: number) =>
                            activeDraft.kind === 'image'
                              ? updateImageEdits({ contrast: val }, false)
                              : updateVideoEdits({ contrast: val }, false),
                        },
                        {
                          label: 'Saturation',
                          min: 0,
                          max: 200,
                          value:
                            activeDraft.kind === 'image'
                              ? activeDraft.imageEdits.saturate
                              : activeDraft.videoEdits.saturate,
                          onChange: (val: number) =>
                            activeDraft.kind === 'image'
                              ? updateImageEdits({ saturate: val }, false)
                              : updateVideoEdits({ saturate: val }, false),
                        },
                      ].map((slider) => (
                        <label key={slider.label} className="block space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="font-medium text-slate-600 dark:text-slate-300">
                              {slider.label}
                            </span>
                            <span className="font-mono tabular-nums text-slate-400">
                              {slider.value}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={slider.min}
                            max={slider.max}
                            value={slider.value}
                            onChange={(e) => slider.onChange(Number(e.target.value))}
                            className="w-full accent-emerald-600 cursor-pointer"
                          />
                        </label>
                      ))}

                      {activeDraft.kind === 'image' && (
                        <>
                          <label className="block space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="font-medium text-slate-600 dark:text-slate-300">
                                Warmth
                              </span>
                              <span className="font-mono tabular-nums text-slate-400">
                                {activeDraft.imageEdits.warmth}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={activeDraft.imageEdits.warmth}
                              onChange={(e) => updateImageEdits({ warmth: Number(e.target.value) }, false)}
                              className="w-full accent-emerald-600 cursor-pointer"
                            />
                          </label>

                          <label className="block space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="font-medium text-slate-600 dark:text-slate-300">
                                Matte Film Fade
                              </span>
                              <span className="font-mono tabular-nums text-slate-400">
                                {activeDraft.imageEdits.fade ?? 0}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={40}
                              value={activeDraft.imageEdits.fade ?? 0}
                              onChange={(e) => updateImageEdits({ fade: Number(e.target.value) }, false)}
                              className="w-full accent-emerald-600 cursor-pointer"
                            />
                          </label>

                          <label className="block space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="font-medium text-slate-600 dark:text-slate-300">
                                Vignette
                              </span>
                              <span className="font-mono tabular-nums text-slate-400">
                                {activeDraft.imageEdits.vignette}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={80}
                              value={activeDraft.imageEdits.vignette}
                              onChange={(e) => updateImageEdits({ vignette: Number(e.target.value) }, false)}
                              className="w-full accent-emerald-600 cursor-pointer"
                            />
                          </label>

                          <label className="block space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="font-medium text-slate-600 dark:text-slate-300">
                                Soft Blur
                              </span>
                              <span className="font-mono tabular-nums text-slate-400">
                                {activeDraft.imageEdits.blur}px
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={8}
                              value={activeDraft.imageEdits.blur}
                              onChange={(e) => updateImageEdits({ blur: Number(e.target.value) }, false)}
                              className="w-full accent-emerald-600 cursor-pointer"
                            />
                          </label>
                        </>
                      )}
                    </div>
                  </>
                )}

                {activeToolTab === 'crop' && (
                  <>
                    {/* Transform / Rotate / Flip */}
                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Rotate &amp; Flip
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (activeDraft.kind === 'image') {
                              const next = ((activeDraft.imageEdits.rotation + 90) % 360) as
                                | 0
                                | 90
                                | 180
                                | 270;
                              updateImageEdits({ rotation: next });
                            } else {
                              const next = ((activeDraft.videoEdits.rotation + 90) % 360) as
                                | 0
                                | 90
                                | 180
                                | 270;
                              updateVideoEdits({ rotation: next });
                            }
                          }}
                          className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <RotateCw className="h-3.5 w-3.5" />
                          Rotate 90°
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            activeDraft.kind === 'image'
                              ? updateImageEdits({ flipH: !activeDraft.imageEdits.flipH })
                              : updateVideoEdits({ flipH: !activeDraft.videoEdits.flipH })
                          }
                          className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <FlipHorizontal2 className="h-3.5 w-3.5" />
                          Flip H
                        </button>
                        {activeDraft.kind === 'image' ? (
                          <button
                            type="button"
                            onClick={() => updateImageEdits({ flipV: !activeDraft.imageEdits.flipV })}
                            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <FlipVertical2 className="h-3.5 w-3.5" />
                            Flip V
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              updateVideoEdits({ mutedAudio: !activeDraft.videoEdits.mutedAudio })
                            }
                            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            {activeDraft.videoEdits.mutedAudio ? (
                              <VolumeX className="h-3.5 w-3.5" />
                            ) : (
                              <Volume2 className="h-3.5 w-3.5" />
                            )}
                            {activeDraft.videoEdits.mutedAudio ? 'Muted' : 'Audio On'}
                          </button>
                        )}
                      </div>
                    </div>

                    {activeDraft.kind === 'image' ? (
                      <>
                        <div className="space-y-2">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Crop Aspect Ratio
                          </span>
                          <div className="grid grid-cols-5 gap-1.5">
                            {ASPECT_PRESETS.map((ap) => (
                              <button
                                key={ap.id}
                                type="button"
                                onClick={() => updateImageEdits({ aspect: ap.id })}
                                className={`min-h-[36px] rounded-lg border text-[11px] font-medium cursor-pointer ${
                                  activeDraft.imageEdits.aspect === ap.id
                                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {ap.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Zoom & Framing Controls */}
                        <div className="space-y-2.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              Zoom &amp; Framing
                            </span>
                            <button
                              type="button"
                              onClick={() => updateImageEdits({ zoom: 100, panX: 0, panY: 0, roundedPx: 0 })}
                              className="text-[11px] text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                            >
                              Reset Framing
                            </button>
                          </div>

                          <label className="block space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span>Zoom</span>
                              <span className="font-mono tabular-nums">{activeDraft.imageEdits.zoom ?? 100}%</span>
                            </div>
                            <input
                              type="range"
                              min={100}
                              max={200}
                              value={activeDraft.imageEdits.zoom ?? 100}
                              onChange={(e) => updateImageEdits({ zoom: Number(e.target.value) }, false)}
                              className="w-full accent-emerald-600 cursor-pointer"
                            />
                          </label>

                          <div className="grid grid-cols-2 gap-2.5">
                            <label className="block space-y-1">
                              <div className="flex justify-between text-[11px]">
                                <span>Pan Horizontal</span>
                                <span className="font-mono tabular-nums">{activeDraft.imageEdits.panX ?? 0}%</span>
                              </div>
                              <input
                                type="range"
                                min={-45}
                                max={45}
                                value={activeDraft.imageEdits.panX ?? 0}
                                onChange={(e) => updateImageEdits({ panX: Number(e.target.value) }, false)}
                                className="w-full accent-emerald-600 cursor-pointer"
                              />
                            </label>
                            <label className="block space-y-1">
                              <div className="flex justify-between text-[11px]">
                                <span>Pan Vertical</span>
                                <span className="font-mono tabular-nums">{activeDraft.imageEdits.panY ?? 0}%</span>
                              </div>
                              <input
                                type="range"
                                min={-45}
                                max={45}
                                value={activeDraft.imageEdits.panY ?? 0}
                                onChange={(e) => updateImageEdits({ panY: Number(e.target.value) }, false)}
                                className="w-full accent-emerald-600 cursor-pointer"
                              />
                            </label>
                          </div>

                          <label className="block space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span>Corner Rounding</span>
                              <span className="font-mono tabular-nums">{activeDraft.imageEdits.roundedPx ?? 0}px</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={48}
                              value={activeDraft.imageEdits.roundedPx ?? 0}
                              onChange={(e) => updateImageEdits({ roundedPx: Number(e.target.value) }, false)}
                              className="w-full accent-emerald-600 cursor-pointer"
                            />
                          </label>
                        </div>

                        <div className="space-y-2">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Photo Frame Style
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            {FRAME_PRESETS.map((fr) => (
                              <button
                                key={fr.id}
                                type="button"
                                onClick={() => updateImageEdits({ frameStyle: fr.id })}
                                className={`min-h-[34px] rounded-lg border text-[11px] font-medium cursor-pointer ${
                                  activeDraft.imageEdits.frameStyle === fr.id
                                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {fr.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                          <label className="block space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span className="font-medium text-slate-600 dark:text-slate-300">
                                Export Quality
                              </span>
                              <span className="font-mono tabular-nums text-slate-400">
                                {activeDraft.imageEdits.qualityPct}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={45}
                              max={94}
                              value={activeDraft.imageEdits.qualityPct}
                              onChange={(e) =>
                                updateImageEdits({ qualityPct: Number(e.target.value) }, false)
                              }
                              className="w-full accent-emerald-600 cursor-pointer"
                            />
                          </label>

                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-medium text-slate-600 dark:text-slate-300">
                              Resolution
                            </span>
                            <div className="flex gap-1">
                              {([640, 960, 1280, 1920] as const).map((dim) => (
                                <button
                                  key={dim}
                                  type="button"
                                  onClick={() => updateImageEdits({ maxDimPx: dim })}
                                  className={`px-2 py-1 rounded-md border text-[11px] font-mono cursor-pointer ${
                                    activeDraft.imageEdits.maxDimPx === dim
                                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-semibold'
                                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                                  }`}
                                >
                                  {dim}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Video Trim & Speed */}
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                              Clip Length ({formatSec(activeDraft.videoEdits.trimEndSec - activeDraft.videoEdits.trimStartSec)})
                            </span>
                            <div className="flex gap-1">
                              {[5, 15, 30, 60].map((secPreset) => (
                                <button
                                  key={secPreset}
                                  type="button"
                                  onClick={() =>
                                    updateVideoEdits({
                                      trimEndSec: Math.min(
                                        videoDuration,
                                        activeDraft.videoEdits.trimStartSec + secPreset
                                      ),
                                    })
                                  }
                                  className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 text-[10px] font-mono font-medium cursor-pointer hover:border-emerald-500"
                                >
                                  {secPreset}s
                                </button>
                              ))}
                            </div>
                          </div>

                          <label className="block space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span>Start Time</span>
                              <span className="font-mono tabular-nums">
                                {formatSec(activeDraft.videoEdits.trimStartSec)}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={Math.max(0.5, activeDraft.videoEdits.trimEndSec - 0.5)}
                              step={0.5}
                              value={activeDraft.videoEdits.trimStartSec}
                              onChange={(e) => {
                                const v = Number(e.target.value);
                                updateVideoEdits({ trimStartSec: v }, false);
                                if (videoRef.current) videoRef.current.currentTime = v;
                              }}
                              className="w-full accent-emerald-600 cursor-pointer"
                            />
                          </label>

                          <label className="block space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span>End Time</span>
                              <span className="font-mono tabular-nums">
                                {formatSec(activeDraft.videoEdits.trimEndSec)}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={Math.min(videoDuration, activeDraft.videoEdits.trimStartSec + 0.5)}
                              max={Math.max(1, videoDuration)}
                              step={0.5}
                              value={activeDraft.videoEdits.trimEndSec}
                              onChange={(e) =>
                                updateVideoEdits({ trimEndSec: Number(e.target.value) }, false)
                              }
                              className="w-full accent-emerald-600 cursor-pointer"
                            />
                          </label>
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Playback Speed
                          </span>
                          <div className="grid grid-cols-5 gap-1.5">
                            {([0.5, 1, 1.25, 1.5, 2] as const).map((rate) => (
                              <button
                                key={rate}
                                type="button"
                                onClick={() => updateVideoEdits({ playbackRate: rate })}
                                className={`min-h-[34px] rounded-lg border text-[11px] font-mono cursor-pointer ${
                                  activeDraft.videoEdits.playbackRate === rate
                                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-semibold'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {rate}x
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Export Quality Preset
                          </span>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateVideoEdits({ exportPreset: 'standard' })}
                              className={`min-h-[36px] rounded-lg border text-[11px] font-medium cursor-pointer ${
                                activeDraft.videoEdits.exportPreset === 'standard'
                                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              HD Status (Standard)
                            </button>
                            <button
                              type="button"
                              onClick={() => updateVideoEdits({ exportPreset: 'compact' })}
                              className={`min-h-[36px] rounded-lg border text-[11px] font-medium cursor-pointer ${
                                activeDraft.videoEdits.exportPreset === 'compact'
                                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              Compact (Chat Ready)
                            </button>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={renderingVideo}
                          onClick={() => void handleRenderVideoPreviewClick()}
                          className="w-full min-h-[40px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                        >
                          {renderingVideo ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>Rendering Clip ({renderProgress}%)...</span>
                            </>
                          ) : (
                            <>
                              <Film className="h-3.5 w-3.5" />
                              <span>Render &amp; Save Edited Clip</span>
                            </>
                          )}
                        </button>
                      </>
                    )}
                  </>
                )}

                {activeToolTab === 'draw' && (
                  <div className="space-y-4">
                    {/* Freehand Pen Tool (Images) */}
                    {activeDraft.kind === 'image' && (
                      <div className="space-y-2.5 pb-3 border-b border-slate-200 dark:border-slate-800">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            Freehand Draw on Photo
                          </span>
                          <button
                            type="button"
                            onClick={() => setPenModeActive((v) => !v)}
                            className={`min-h-[32px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                              penModeActive
                                ? 'bg-emerald-600 text-white'
                                : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <PenTool className="h-3.5 w-3.5" />
                            <span>{penModeActive ? 'Drawing Active' : 'Enable Pen'}</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {DRAW_COLORS.map((clr) => (
                            <button
                              key={clr}
                              type="button"
                              onClick={() => {
                                setPenColor(clr);
                                setPenModeActive(true);
                              }}
                              aria-label={`Pen color ${clr}`}
                              style={{ backgroundColor: clr }}
                              className={`h-7 w-7 rounded-full border-2 cursor-pointer ${
                                penColor === clr
                                  ? 'border-emerald-500 scale-110'
                                  : 'border-slate-300 dark:border-slate-700'
                              }`}
                            />
                          ))}
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            {[3, 6, 12].map((w) => (
                              <button
                                key={w}
                                type="button"
                                onClick={() => {
                                  setPenWidth(w);
                                  setPenModeActive(true);
                                }}
                                className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                                  penWidth === w
                                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {w === 3 ? 'Fine' : w === 6 ? 'Medium' : 'Bold'}
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={!(activeDraft.imageEdits.drawStrokes || []).length}
                              onClick={() =>
                                updateImageEdits({
                                  drawStrokes: (activeDraft.imageEdits.drawStrokes || []).slice(0, -1),
                                })
                              }
                              className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] disabled:opacity-40 cursor-pointer"
                            >
                              Undo Stroke
                            </button>
                            <button
                              type="button"
                              disabled={!(activeDraft.imageEdits.drawStrokes || []).length}
                              onClick={() => updateImageEdits({ drawStrokes: [] })}
                              className="min-h-[30px] px-2.5 rounded-lg border border-rose-500/30 text-rose-600 dark:text-rose-400 text-[11px] disabled:opacity-40 cursor-pointer"
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Emoji Stickers */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
                          <Smile className="h-3.5 w-3.5 text-emerald-500" />
                          Tap to Add Stickers (Drag on stage)
                        </span>
                        {activeStickers.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (activeDraft.kind === 'image') updateImageEdits({ stickers: [] });
                              else updateVideoEdits({ stickers: [] });
                              setSelectedStickerId(null);
                            }}
                            className="text-[11px] text-rose-500 hover:underline cursor-pointer"
                          >
                            Remove All
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-8 gap-1.5">
                        {STUDIO_STICKERS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => handleAddSticker(em)}
                            className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-emerald-500 hover:bg-emerald-500/10 text-lg flex items-center justify-center cursor-pointer"
                          >
                            {em}
                          </button>
                        ))}
                      </div>

                      {selectedSticker && (
                        <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0B1017] border border-slate-200 dark:border-slate-800 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              Selected Sticker: {selectedSticker.emoji}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                if (activeDraft.kind === 'image') {
                                  updateImageEdits({
                                    stickers: activeStickers.filter((s) => s.id !== selectedSticker.id),
                                  });
                                } else {
                                  updateVideoEdits({
                                    stickers: activeStickers.filter((s) => s.id !== selectedSticker.id),
                                  });
                                }
                                setSelectedStickerId(null);
                              }}
                              className="text-[11px] text-rose-500 hover:underline cursor-pointer"
                            >
                              Delete Sticker
                            </button>
                          </div>
                          <label className="block space-y-1">
                            <div className="flex justify-between text-[11px]">
                              <span>Sticker Size</span>
                              <span className="font-mono tabular-nums">{selectedSticker.sizePx}px</span>
                            </div>
                            <input
                              type="range"
                              min={24}
                              max={96}
                              value={selectedSticker.sizePx}
                              onChange={(e) => {
                                const sz = Number(e.target.value);
                                if (activeDraft.kind === 'image') {
                                  updateImageEdits(
                                    {
                                      stickers: activeStickers.map((s) =>
                                        s.id === selectedSticker.id ? { ...s, sizePx: sz } : s
                                      ),
                                    },
                                    false
                                  );
                                } else {
                                  updateVideoEdits(
                                    {
                                      stickers: activeStickers.map((s) =>
                                        s.id === selectedSticker.id ? { ...s, sizePx: sz } : s
                                      ),
                                    },
                                    false
                                  );
                                }
                              }}
                              className="w-full accent-emerald-600 cursor-pointer"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeToolTab === 'text' && (
                  <div className="space-y-3.5">
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Overlay Text / Watermark
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        placeholder="Add headline, date stamp, or watermark..."
                        value={currentOverlayText}
                        onChange={(e) =>
                          activeDraft.kind === 'image'
                            ? updateImageEdits({ overlayText: e.target.value }, false)
                            : updateVideoEdits({ overlayText: e.target.value }, false)
                        }
                        className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs text-slate-900 dark:text-white"
                      />
                    </label>

                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Font Style
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {FONT_FAMILIES.map((fn) => (
                          <button
                            key={fn.id}
                            type="button"
                            onClick={() =>
                              activeDraft.kind === 'image'
                                ? updateImageEdits({ overlayFont: fn.id })
                                : updateVideoEdits({ overlayFont: fn.id })
                            }
                            style={{ fontFamily: fn.cssFont }}
                            className={`min-h-[34px] rounded-lg border text-xs cursor-pointer ${
                              currentOverlayFont === fn.id
                                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {fn.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Position
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['top', 'center', 'bottom'] as MediaOverlayPosition[]).map((pos) => (
                          <button
                            key={pos}
                            type="button"
                            onClick={() =>
                              activeDraft.kind === 'image'
                                ? updateImageEdits({ overlayPos: pos })
                                : updateVideoEdits({ overlayPos: pos })
                            }
                            className={`min-h-[34px] rounded-lg border text-xs capitalize cursor-pointer ${
                              currentOverlayPos === pos
                                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {pos}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Background Box
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          activeDraft.kind === 'image'
                            ? updateImageEdits({ overlayBg: !currentOverlayBg })
                            : updateVideoEdits({ overlayBg: !currentOverlayBg })
                        }
                        className={`min-h-[32px] px-3 rounded-lg border text-xs font-medium cursor-pointer ${
                          currentOverlayBg
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {currentOverlayBg ? 'Backdrop On' : 'Clean Shadow'}
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Text Color
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {DRAW_COLORS.map((clr) => (
                          <button
                            key={clr}
                            type="button"
                            onClick={() =>
                              activeDraft.kind === 'image'
                                ? updateImageEdits({ overlayColor: clr })
                                : updateVideoEdits({ overlayColor: clr })
                            }
                            aria-label={`Text color ${clr}`}
                            style={{ backgroundColor: clr }}
                            className={`h-7 w-7 rounded-full border-2 cursor-pointer ${
                              currentOverlayColor === clr
                                ? 'border-emerald-500 scale-110'
                                : 'border-slate-300 dark:border-slate-700'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    {activeDraft.kind === 'image' && (
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="font-medium text-slate-600 dark:text-slate-300">
                            Text Size
                          </span>
                          <span className="font-mono tabular-nums text-slate-400">
                            {activeDraft.imageEdits.overlaySizePx}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={16}
                          max={48}
                          value={activeDraft.imageEdits.overlaySizePx}
                          onChange={(e) =>
                            updateImageEdits({ overlaySizePx: Number(e.target.value) }, false)
                          }
                          className="w-full accent-emerald-600 cursor-pointer"
                        />
                      </label>
                    )}
                  </div>
                )}

                {activeToolTab === 'publish' && (
                  <div className="space-y-3.5">
                    <div className="space-y-1">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Draft Title
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        value={activeDraft.title}
                        onChange={(e) => updateDraft({ title: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs text-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Post / Status / Chat Caption
                      </span>
                      <textarea
                        rows={3}
                        maxLength={1000}
                        placeholder="Write your caption or post text (auto-saved to draft)..."
                        value={activeDraft.caption}
                        onChange={(e) => updateDraft({ caption: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs text-slate-900 dark:text-white resize-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-emerald-500" />
                        Location Tag (optional)
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        placeholder="e.g. Downtown, Home Studio..."
                        value={activeDraft.locationLabel || ''}
                        onChange={(e) => updateDraft({ locationLabel: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs text-slate-900 dark:text-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Destination
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'post', label: 'Global Post', icon: Globe2 },
                          { id: 'status', label: 'Status Story', icon: Clock },
                          { id: 'chat', label: 'Send to Chat', icon: MessageSquare },
                        ].map((dest) => {
                          const Icon = dest.icon;
                          const selected = activeDraft.targetDestination === dest.id;
                          return (
                            <button
                              key={dest.id}
                              type="button"
                              onClick={() =>
                                updateDraft({
                                  targetDestination: dest.id as DraftTargetDestination,
                                })
                              }
                              className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
                                selected
                                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5 shrink-0" />
                              <span>{dest.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {activeDraft.targetDestination === 'post' && (
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1 text-[11px]">
                          <span className="font-medium text-slate-600 dark:text-slate-300">
                            Category
                          </span>
                          <select
                            value={activeDraft.category || 'General'}
                            onChange={(e) => updateDraft({ category: e.target.value })}
                            className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs"
                          >
                            {FEED_CATEGORIES.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="space-y-1 text-[11px]">
                          <span className="font-medium text-slate-600 dark:text-slate-300">
                            Audience
                          </span>
                          <select
                            value={feedAudience}
                            onChange={(e) =>
                              setFeedAudience(e.target.value as GlobalFeedAudience)
                            }
                            className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs"
                          >
                            <option value="public">Public Everyone</option>
                            <option value="followers">Followers</option>
                            <option value="friends">
                              Friends ({savedContactsCount})
                            </option>
                            <option value="family">Family</option>
                          </select>
                        </label>
                      </div>
                    )}

                    {activeDraft.targetDestination === 'post' && activeDraft.kind === 'video' && (
                      <p className="text-[11px] rounded-xl bg-sky-500/10 border border-sky-500/25 px-3 py-2 text-sky-700 dark:text-sky-200">
                        Global Feed posts feature photo highlights. Publishing a video here posts your edited video frame + caption — switch to <strong>Status Story</strong> to publish the full video!
                      </p>
                    )}

                    {activeDraft.targetDestination === 'chat' && (
                      <label className="block space-y-1 text-[11px]">
                        <span className="font-medium text-slate-600 dark:text-slate-300">
                          Recipient Encrypted Chat
                        </span>
                        <select
                          value={activeDraft.targetChatId || activeChatId || chats[0]?.id || ''}
                          onChange={(e) => updateDraft({ targetChatId: e.target.value })}
                          className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs"
                        >
                          {chats.length === 0 ? (
                            <option value="">No active chats available</option>
                          ) : (
                            chats.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.title || 'Encrypted Chat'}
                              </option>
                            ))
                          )}
                        </select>
                      </label>
                    )}

                    {activeDraft.lastPublishedAtMs && (
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                        <Check className="h-3.5 w-3.5" />
                        Last published at {new Date(activeDraft.lastPublishedAtMs).toLocaleTimeString()}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Sticky Footer Action Bar */}
              <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#090E14] space-y-2 shrink-0">
                {onApplyToActiveComposer && (
                  <button
                    type="button"
                    disabled={publishing || renderingVideo}
                    onClick={() => void handleApplyToComposerClick()}
                    className="w-full min-h-[38px] rounded-xl border border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>Apply Edits Back to Current Composer</span>
                  </button>
                )}

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={publishing || renderingVideo}
                    onClick={() => void handlePublish('post')}
                    className="min-h-[42px] px-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {publishing && activeDraft.targetDestination === 'post' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Globe2 className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>Post Now</span>
                  </button>

                  <button
                    type="button"
                    disabled={publishing || renderingVideo}
                    onClick={() => void handlePublish('status')}
                    className="min-h-[42px] px-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {publishing && activeDraft.targetDestination === 'status' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>Status</span>
                  </button>

                  <button
                    type="button"
                    disabled={publishing || renderingVideo || chats.length === 0}
                    onClick={() => void handlePublish('chat')}
                    className="min-h-[42px] px-2 rounded-xl bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {publishing && activeDraft.targetDestination === 'chat' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>Chat</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
