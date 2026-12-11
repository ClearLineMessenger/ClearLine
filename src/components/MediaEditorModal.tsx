import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Crop,
  Download,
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
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Scissors,
  Send,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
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
  type MediaFilterPreset,
  type MediaFrameStyle,
  type MediaOverlayPosition,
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
  { id: 'warm', label: 'Warm' },
  { id: 'cool', label: 'Cool' },
  { id: 'noir', label: 'Noir' },
  { id: 'vintage', label: 'Vintage' },
  { id: 'dramatic', label: 'Dramatic' },
  { id: 'cinema', label: 'Cinema' },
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

async function renderEditedImageToDataUrl(
  sourceDataUrl: string,
  edits: ImageEditSettings,
  maxBytesLimit?: number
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

  // Frame background
  if (edits.frameStyle === 'dark') {
    ctx.fillStyle = '#0f172a';
  } else {
    ctx.fillStyle = '#ffffff';
  }
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Content clip
  ctx.save();
  ctx.beginPath();
  ctx.rect(padSide, padSide, outContentW, outContentH);
  ctx.clip();

  // Transform center for rotation & flip
  ctx.translate(padSide + outContentW / 2, padSide + outContentH / 2);
  ctx.rotate((edits.rotation * Math.PI) / 180);
  ctx.scale(edits.flipH ? -1 : 1, edits.flipV ? -1 : 1);

  const filterStr = buildFilterCssString({
    filterPreset: edits.filterPreset,
    brightness: edits.brightness,
    contrast: edits.contrast,
    saturate: edits.saturate,
    warmth: edits.warmth,
    blur: edits.blur,
  });
  ctx.filter = filterStr;

  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.filter = 'none';
  ctx.restore();

  // Vignette overlay inside content box
  if (edits.vignette > 0) {
    ctx.save();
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

  // Text overlay / watermark
  if (edits.overlayText.trim()) {
    const cleanText = edits.overlayText.trim().slice(0, 80);
    const fontSize = Math.max(16, Math.round((edits.overlaySizePx / 720) * Math.min(outContentW, outContentH) * 1.4));
    ctx.save();
    ctx.font = `700 ${fontSize}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const yPos =
      edits.overlayPos === 'top'
        ? padSide + fontSize * 1.3
        : edits.overlayPos === 'center'
        ? padSide + outContentH / 2
        : padSide + outContentH - fontSize * 1.35;

    const metrics = ctx.measureText(cleanText);
    const boxW = Math.min(outContentW - 24, metrics.width + 26);
    const boxH = fontSize * 1.55;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
    const rx = padSide + outContentW / 2 - boxW / 2;
    const ry = yPos - boxH / 2;
    ctx.beginPath();
    ctx.roundRect(rx, ry, boxW, boxH, 10);
    ctx.fill();

    ctx.fillStyle = edits.overlayColor || '#ffffff';
    ctx.fillText(cleanText, padSide + outContentW / 2, yPos, outContentW - 36);
    ctx.restore();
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

  const [activeToolTab, setActiveToolTab] = useState<'adjust' | 'crop' | 'text' | 'publish'>('adjust');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);

  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [feedAudience, setFeedAudience] = useState<GlobalFeedAudience>('public');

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
      return;
    }
    if (initializedOpenRef.current) return;
    initializedOpenRef.current = true;

    void (async () => {
      const existing = await refreshDraftsList();
      if (initialMedia) {
        const now = Date.now();
        const defaultQuality = defaultImageQualityPreset === 'saver' ? 70 : 84;
        const defaultMaxDim = defaultImageQualityPreset === 'saver' ? 640 : 960;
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

  // Live Canvas preview for image drafts
  useEffect(() => {
    if (!isOpen || !activeDraft || activeDraft.kind !== 'image') {
      setPreviewDataUrl('');
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void renderEditedImageToDataUrl(activeDraft.sourceDataUrl, activeDraft.imageEdits)
        .then((url) => {
          if (!cancelled) setPreviewDataUrl(url);
        })
        .catch(() => {
          if (!cancelled) setPreviewDataUrl(activeDraft.sourceDataUrl);
        });
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, activeDraft]);

  const updateDraft = useCallback((patch: Partial<MediaDraftItem>) => {
    setActiveDraft((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const updateImageEdits = useCallback((patch: Partial<ImageEditSettings>) => {
    setActiveDraft((prev) =>
      prev
        ? {
            ...prev,
            editedDataUrl: undefined,
            imageEdits: { ...prev.imageEdits, ...patch },
          }
        : prev
    );
  }, []);

  const updateVideoEdits = useCallback((patch: Partial<VideoEditSettings>) => {
    setActiveDraft((prev) =>
      prev
        ? {
            ...prev,
            editedDataUrl: undefined,
            videoEdits: { ...prev.videoEdits, ...patch },
          }
        : prev
    );
  }, []);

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
          maxDim: 1600,
          minDim: 480,
          initialQuality: 0.9,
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
          qualityPct: defaultImageQualityPreset === 'saver' ? 72 : 84,
          maxDimPx: defaultImageQualityPreset === 'saver' ? 640 : 960,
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
    }
  };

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

    if (activeDraft.videoEdits.overlayText.trim()) {
      const txt = activeDraft.videoEdits.overlayText.trim().slice(0, 80);
      ctx.save();
      ctx.font = '700 22px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const y =
        activeDraft.videoEdits.overlayPos === 'top'
          ? 34
          : activeDraft.videoEdits.overlayPos === 'center'
          ? canvas.height / 2
          : canvas.height - 34;
      const tw = ctx.measureText(txt).width + 24;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
      ctx.beginPath();
      ctx.roundRect(canvas.width / 2 - tw / 2, y - 18, tw, 36, 8);
      ctx.fill();
      ctx.fillStyle = activeDraft.videoEdits.overlayColor || '#ffffff';
      ctx.fillText(txt, canvas.width / 2, y);
      ctx.restore();
    }

    const poster = canvas.toDataURL('image/jpeg', 0.84);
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

      const maxWidth = mode === 'compact' ? 420 : 640;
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
        videoBitsPerSecond: mode === 'compact' ? 160000 : 520000,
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

        if (edits.overlayText.trim()) {
          const txt = edits.overlayText.trim().slice(0, 80);
          ctx.save();
          ctx.font = `700 ${mode === 'compact' ? 16 : 22}px Inter, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const y =
            edits.overlayPos === 'top'
              ? 28
              : edits.overlayPos === 'center'
              ? canvas.height / 2
              : canvas.height - 28;
          const tw = ctx.measureText(txt).width + 20;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
          ctx.beginPath();
          ctx.roundRect(canvas.width / 2 - tw / 2, y - 15, tw, 30, 8);
          ctx.fill();
          ctx.fillStyle = edits.overlayColor || '#ffffff';
          ctx.fillText(txt, canvas.width / 2, y);
          ctx.restore();
        }

        if (!posterCaptured) {
          posterCaptured = canvas.toDataURL('image/jpeg', 0.82);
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
      setFeedback({ kind: 'err', text: 'Play or load video preview first to capture frame.' });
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
        text: `Rendered ${res.durationSec}s edited clip (${Math.round(res.dataUrl.length / 1024)} KB) and auto-saved to Drafts!`,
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
      let ext = activeDraft.kind === 'video' ? 'webm' : 'jpg';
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
          Boolean(activeDraft.videoEdits.overlayText.trim());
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
    return buildFilterCssString({
      filterPreset: activeDraft.videoEdits.filterPreset,
      brightness: activeDraft.videoEdits.brightness,
      contrast: activeDraft.videoEdits.contrast,
      saturate: activeDraft.videoEdits.saturate,
    });
  }, [activeDraft]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Picture and Video Editor Studio"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-5xl bg-white dark:bg-[#0F151D] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[95dvh] my-auto">
        {/* Top Studio Bar */}
        <header className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1017] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                Photo &amp; Video Editor Studio
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {saveStatus === 'saving'
                  ? 'Auto-saving changes to Drafts...'
                  : saveStatus === 'saved' && lastSavedAt
                  ? `All edits auto-saved at ${new Date(lastSavedAt).toLocaleTimeString()}`
                  : 'Edit before uploading · Every change auto-saves to Drafts'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDraftsList((v) => !v)}
              className={`min-h-[36px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                showDraftsList
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161E29] text-slate-700 dark:text-slate-200'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>Drafts ({drafts.length})</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[36px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Photo / Video</span>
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
          <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0C1118] px-4 py-3 max-h-56 overflow-y-auto">
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Saved Media Drafts ({drafts.length})
              </p>
              <span className="text-[11px] text-slate-400">
                Stored offline on your device until published or removed
              </span>
            </div>
            {drafts.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No saved drafts yet. Upload a picture or video to start editing.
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
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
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
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
            <div className="h-16 w-16 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Upload className="h-8 w-8" />
            </div>
            <div className="max-w-md space-y-1.5">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Edit Pictures &amp; Videos Before Uploading
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Crop, rotate, apply color filters, add text overlays &amp; frames, trim videos, adjust speed, and auto-save every tweak into Drafts. Publish instantly to Global Posts, Status Stories, or Encrypted Chat.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <ImageIcon className="h-4 w-4" />
                <span>Select Picture or Video</span>
              </button>
              {drafts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveDraft(drafts[0])}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 cursor-pointer"
                >
                  <FolderOpen className="h-4 w-4" />
                  <span>Resume Latest Draft</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
            {/* Left Canvas / Video Preview Stage */}
            <div className="flex-1 min-h-[260px] lg:min-h-0 bg-slate-950 flex flex-col items-center justify-center p-3 sm:p-5 relative overflow-hidden">
              {activeDraft.kind === 'image' ? (
                <div className="relative flex items-center justify-center max-h-[54vh] lg:max-h-[68vh] w-full">
                  <img
                    src={previewDataUrl || activeDraft.sourceDataUrl}
                    alt={activeDraft.title}
                    className="max-h-[52vh] lg:max-h-[64vh] max-w-full rounded-xl object-contain shadow-2xl"
                  />
                </div>
              ) : (
                <div className="relative w-full max-w-xl flex flex-col items-center gap-3">
                  <div className="relative w-full rounded-xl overflow-hidden bg-black flex items-center justify-center max-h-[46vh]">
                    <video
                      ref={videoRef}
                      src={activeDraft.sourceDataUrl}
                      playsInline
                      onLoadedMetadata={handleVideoLoadedMetadata}
                      onTimeUpdate={handleVideoTimeUpdate}
                      onEnded={() => setVideoPlaying(false)}
                      style={{
                        filter: videoCssFilter,
                        transform: `rotate(${activeDraft.videoEdits.rotation}deg) scaleX(${
                          activeDraft.videoEdits.flipH ? -1 : 1
                        })`,
                      }}
                      className="max-h-[44vh] w-full object-contain transition-transform"
                    />
                    {activeDraft.videoEdits.overlayText.trim() && (
                      <div
                        className={`pointer-events-none absolute left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-slate-950/60 text-sm font-bold shadow-sm ${
                          activeDraft.videoEdits.overlayPos === 'top'
                            ? 'top-3'
                            : activeDraft.videoEdits.overlayPos === 'center'
                            ? 'top-1/2 -translate-y-1/2'
                            : 'bottom-3'
                        }`}
                        style={{ color: activeDraft.videoEdits.overlayColor || '#ffffff' }}
                      >
                        {activeDraft.videoEdits.overlayText}
                      </div>
                    )}
                  </div>

                  {/* Video Playback Bar */}
                  <div className="w-full flex flex-wrap items-center justify-between gap-2 bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-2 text-white">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={togglePlayVideo}
                        className="h-8 w-8 rounded-lg bg-emerald-600 hover:bg-emerald-500 flex items-center justify-center cursor-pointer"
                        aria-label={videoPlaying ? 'Pause video preview' : 'Play video preview'}
                      >
                        {videoPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      </button>
                      <span className="text-[11px] font-mono tabular-nums text-slate-300">
                        {formatSec(videoCurrentTime)} / {formatSec(videoDuration)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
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
              )}

              {/* Bottom Stage Quick Metadata */}
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-400">
                <span className="font-mono">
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
            <div className="w-full lg:w-[400px] border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 flex flex-col bg-white dark:bg-[#121923] max-h-[50vh] lg:max-h-none">
              {/* Tool Tabs */}
              <div className="grid grid-cols-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D131B] shrink-0">
                {[
                  { id: 'adjust', label: 'Filters', icon: Sliders },
                  {
                    id: 'crop',
                    label: activeDraft.kind === 'video' ? 'Trim' : 'Crop',
                    icon: activeDraft.kind === 'video' ? Scissors : Crop,
                  },
                  { id: 'text', label: 'Text', icon: Type },
                  { id: 'publish', label: 'Publish', icon: Send },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = activeToolTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveToolTab(tab.id as typeof activeToolTab)}
                      className={`min-h-[42px] flex items-center justify-center gap-1.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                        active
                          ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400 bg-white dark:bg-[#121923]'
                          : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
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
                          Color Filter Preset
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            activeDraft.kind === 'image'
                              ? updateImageEdits({ ...DEFAULT_IMAGE_EDITS })
                              : updateVideoEdits({ ...DEFAULT_VIDEO_EDITS, trimEndSec: Math.min(30, videoDuration) })
                          }
                          className="text-[11px] text-slate-500 hover:text-emerald-500 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Reset All
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {FILTER_PRESETS.map((preset) => {
                          const currentPreset =
                            activeDraft.kind === 'image'
                              ? activeDraft.imageEdits.filterPreset
                              : activeDraft.videoEdits.filterPreset;
                          const selected = currentPreset === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() =>
                                activeDraft.kind === 'image'
                                  ? updateImageEdits({ filterPreset: preset.id })
                                  : updateVideoEdits({ filterPreset: preset.id })
                              }
                              className={`min-h-[34px] px-2 rounded-lg border text-[11px] font-medium cursor-pointer ${
                                selected
                                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {preset.label}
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
                              ? updateImageEdits({ brightness: val })
                              : updateVideoEdits({ brightness: val }),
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
                              ? updateImageEdits({ contrast: val })
                              : updateVideoEdits({ contrast: val }),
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
                              ? updateImageEdits({ saturate: val })
                              : updateVideoEdits({ saturate: val }),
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
                              onChange={(e) => updateImageEdits({ warmth: Number(e.target.value) })}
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
                              onChange={(e) => updateImageEdits({ vignette: Number(e.target.value) })}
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
                              onChange={(e) => updateImageEdits({ blur: Number(e.target.value) })}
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
                          className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
                          className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <FlipHorizontal2 className="h-3.5 w-3.5" />
                          Flip H
                        </button>
                        {activeDraft.kind === 'image' ? (
                          <button
                            type="button"
                            onClick={() => updateImageEdits({ flipV: !activeDraft.imageEdits.flipV })}
                            className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <FlipVertical2 className="h-3.5 w-3.5" />
                            Flip V
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => updateVideoEdits({ mutedAudio: !activeDraft.videoEdits.mutedAudio })}
                            className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
                                className={`min-h-[34px] rounded-lg border text-[11px] font-medium cursor-pointer ${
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
                                updateImageEdits({ qualityPct: Number(e.target.value) })
                              }
                              className="w-full accent-emerald-600 cursor-pointer"
                            />
                          </label>

                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-medium text-slate-600 dark:text-slate-300">
                              Resolution
                            </span>
                            <div className="flex gap-1">
                              {([640, 960, 1280] as const).map((dim) => (
                                <button
                                  key={dim}
                                  type="button"
                                  onClick={() => updateImageEdits({ maxDimPx: dim })}
                                  className={`px-2 py-1 rounded-md border text-[11px] cursor-pointer ${
                                    activeDraft.imageEdits.maxDimPx === dim
                                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 font-semibold'
                                      : 'border-slate-200 dark:border-slate-700 text-slate-500'
                                  }`}
                                >
                                  {dim}px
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
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              Trim Clip ({formatSec(activeDraft.videoEdits.trimEndSec - activeDraft.videoEdits.trimStartSec)})
                            </span>
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updateVideoEdits({
                                    trimEndSec: Math.min(videoDuration, activeDraft.videoEdits.trimStartSec + 30),
                                  })
                                }
                                className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 text-[10px] font-medium cursor-pointer"
                              >
                                ≤ 30s
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateVideoEdits({
                                    trimEndSec: Math.min(videoDuration, activeDraft.videoEdits.trimStartSec + 60),
                                  })
                                }
                                className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 text-[10px] font-medium cursor-pointer"
                              >
                                ≤ 60s
                              </button>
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
                                updateVideoEdits({ trimStartSec: v });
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
                                updateVideoEdits({ trimEndSec: Number(e.target.value) })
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
                                className={`min-h-[32px] rounded-lg border text-[11px] font-mono cursor-pointer ${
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
                              className={`min-h-[34px] rounded-lg border text-[11px] font-medium cursor-pointer ${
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
                              className={`min-h-[34px] rounded-lg border text-[11px] font-medium cursor-pointer ${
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
                          className="w-full min-h-[38px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                        >
                          {renderingVideo ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>Rendering Video ({renderProgress}%)...</span>
                            </>
                          ) : (
                            <>
                              <Film className="h-3.5 w-3.5" />
                              <span>Render &amp; Save Edited Clip to Draft</span>
                            </>
                          )}
                        </button>
                      </>
                    )}
                  </>
                )}

                {activeToolTab === 'text' && (
                  <div className="space-y-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Overlay Text / Watermark
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        placeholder="Add sticker title or watermark..."
                        value={
                          activeDraft.kind === 'image'
                            ? activeDraft.imageEdits.overlayText
                            : activeDraft.videoEdits.overlayText
                        }
                        onChange={(e) =>
                          activeDraft.kind === 'image'
                            ? updateImageEdits({ overlayText: e.target.value })
                            : updateVideoEdits({ overlayText: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs text-slate-900 dark:text-white"
                      />
                    </label>

                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Position
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['top', 'center', 'bottom'] as MediaOverlayPosition[]).map((pos) => {
                          const currentPos =
                            activeDraft.kind === 'image'
                              ? activeDraft.imageEdits.overlayPos
                              : activeDraft.videoEdits.overlayPos;
                          return (
                            <button
                              key={pos}
                              type="button"
                              onClick={() =>
                                activeDraft.kind === 'image'
                                  ? updateImageEdits({ overlayPos: pos })
                                  : updateVideoEdits({ overlayPos: pos })
                              }
                              className={`min-h-[34px] rounded-lg border text-xs capitalize cursor-pointer ${
                                currentPos === pos
                                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {pos}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Text Color
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {['#ffffff', '#fde047', '#34d399', '#38bdf8', '#fb7185', '#0f172a'].map(
                          (clr) => {
                            const currentClr =
                              activeDraft.kind === 'image'
                                ? activeDraft.imageEdits.overlayColor
                                : activeDraft.videoEdits.overlayColor;
                            return (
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
                                  currentClr === clr
                                    ? 'border-emerald-500 scale-110'
                                    : 'border-slate-300 dark:border-slate-700'
                                }`}
                              />
                            );
                          }
                        )}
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
                            updateImageEdits({ overlaySizePx: Number(e.target.value) })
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
                              className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer ${
                                selected
                                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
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
              <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1017] space-y-2 shrink-0">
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
                    className="min-h-[40px] px-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {publishing && activeDraft.targetDestination === 'post' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Globe2 className="h-3.5 w-3.5" />
                    )}
                    <span>Post Now</span>
                  </button>

                  <button
                    type="button"
                    disabled={publishing || renderingVideo}
                    onClick={() => void handlePublish('status')}
                    className="min-h-[40px] px-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {publishing && activeDraft.targetDestination === 'status' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Clock className="h-3.5 w-3.5" />
                    )}
                    <span>Status</span>
                  </button>

                  <button
                    type="button"
                    disabled={publishing || renderingVideo || chats.length === 0}
                    onClick={() => void handlePublish('chat')}
                    className="min-h-[40px] px-2 rounded-xl bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {publishing && activeDraft.targetDestination === 'chat' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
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
