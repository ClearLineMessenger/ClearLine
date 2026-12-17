import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart2,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  Crop,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Link2,
  Loader2,
  MapPin,
  PenLine,
  Plus,
  RefreshCw,
  Scissors,
  Send,
  Smile,
  Sparkles,
  Trash2,
  Type as TypeIcon,
  User as UserIcon,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getAuthenticatedHeaders } from '../lib/authHeaders';
import { compressImageToFit, readBlobAsDataUrl } from '../lib/crypto';
import { listMediaDrafts } from '../lib/mediaDrafts';
import {
  clampVideoTrimRange,
  extractVideoMetadataAndPoster,
  fitsEncryptedVideoBudget,
  isVideoFileLike,
  MAX_ENCRYPTED_VIDEO_RAW_BYTES,
  prepareVideoAttachmentFromFile,
  transcodeVideoToFit,
} from '../lib/videoUploadUtils';
import {
  encodeContactCardPayload,
  encodeEventPayload,
  encodePollPayload,
  extractMediaLinksDocs,
} from '../lib/whatsappChatUtils';
import type { DecryptedMessage, UserContact, UserDirectoryEntry } from '../types/chat';

export interface StagedMediaItem {
  id: string;
  kind: 'image' | 'video';
  sourceKind: 'camera' | 'gallery' | 'ai';
  dataUrl: string;
  mimeType: string;
  name: string;
  sizeBytes: number;
  caption: string;
  durationSec?: number;
  width?: number;
  height?: number;
  videoPosterDataUrl?: string;
  muted?: boolean;
  trimStartSec?: number;
  trimEndSec?: number;
  rotation: 0 | 90 | 180 | 270;
  aspect: 'original' | '1:1' | '4:5' | '16:9';
  overlayText: string;
  overlayColor: string;
  stickers: Array<{ id: string; emoji: string; xPct: number; yPct: number }>;
  strokes: Array<{ color: string; points: Array<{ xPct: number; yPct: number }> }>;
}

interface GalleryCandidate {
  id: string;
  kind: 'image' | 'video';
  sourceKind: 'camera' | 'gallery';
  dataUrl: string;
  mimeType: string;
  name: string;
  sizeBytes: number;
  durationSec?: number;
  width?: number;
  height?: number;
  videoPosterDataUrl?: string;
  createdAtMs: number;
}

const QUICK_STICKER_SET = ['❤️', '😂', '🔥', '👍', '✨', '🌙', '🕌', '🎉', '🙏', '💯', '😍', '🙌'];
const DRAW_COLORS = ['#FFFFFF', '#00A884', '#F43F5E', '#F59E0B', '#38BDF8', '#A855F7', '#111827'];
const DEFAULT_CONTACT_LIST_TAGS = ['Family', 'Friends', 'Business', 'Relatives', 'Neighborhood'];

function formatDurationBadge(sec?: number): string {
  if (!sec || !Number.isFinite(sec)) return '0:15';
  const mins = Math.floor(sec / 60);
  const rem = Math.max(0, Math.round(sec % 60));
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function createMediaId(prefix = 'media'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image.'));
    img.src = src;
  });
}

async function bakeEditedImageDataUrl(
  item: StagedMediaItem,
  hdEnabled: boolean
): Promise<string> {
  if (
    item.kind === 'image' &&
    item.rotation === 0 &&
    item.aspect === 'original' &&
    !item.overlayText.trim() &&
    item.stickers.length === 0 &&
    item.strokes.length === 0
  ) {
    if (!hdEnabled) return item.dataUrl;
  }

  const img = await loadImageElement(item.dataUrl);
  const maxDim = hdEnabled ? 1600 : 1080;

  const swapped = item.rotation === 90 || item.rotation === 270;
  const rawW = swapped ? img.naturalHeight || img.height : img.naturalWidth || img.width;
  const rawH = swapped ? img.naturalWidth || img.width : img.naturalHeight || img.height;

  let cropW = rawW;
  let cropH = rawH;
  if (item.aspect === '1:1') {
    const side = Math.min(rawW, rawH);
    cropW = side;
    cropH = side;
  } else if (item.aspect === '4:5') {
    const target = 4 / 5;
    if (rawW / rawH > target) {
      cropH = rawH;
      cropW = Math.round(rawH * target);
    } else {
      cropW = rawW;
      cropH = Math.round(rawW / target);
    }
  } else if (item.aspect === '16:9') {
    const target = 16 / 9;
    if (rawW / rawH > target) {
      cropH = rawH;
      cropW = Math.round(rawH * target);
    } else {
      cropW = rawW;
      cropH = Math.round(rawW / target);
    }
  }

  const scale = Math.min(1, maxDim / Math.max(cropW, cropH));
  const outW = Math.max(2, Math.round(cropW * scale));
  const outH = Math.max(2, Math.round(cropH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return item.dataUrl;

  // Draw rotated image into intermediate offscreen canvas if needed
  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = rawW;
  rotCanvas.height = rawH;
  const rctx = rotCanvas.getContext('2d');
  if (rctx) {
    rctx.translate(rawW / 2, rawH / 2);
    rctx.rotate((item.rotation * Math.PI) / 180);
    rctx.drawImage(
      img,
      -(img.naturalWidth || img.width) / 2,
      -(img.naturalHeight || img.height) / 2
    );
    const sx = Math.round((rawW - cropW) / 2);
    const sy = Math.round((rawH - cropH) / 2);
    ctx.drawImage(rotCanvas, sx, sy, cropW, cropH, 0, 0, outW, outH);
  }

  // Freehand strokes
  for (const stroke of item.strokes) {
    if (stroke.points.length < 2) continue;
    ctx.save();
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = Math.max(4, Math.round(Math.min(outW, outH) * 0.012));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    stroke.points.forEach((pt, idx) => {
      const x = (pt.xPct / 100) * outW;
      const y = (pt.yPct / 100) * outH;
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();
  }

  // Emoji stickers
  for (const sticker of item.stickers) {
    ctx.save();
    const fontPx = Math.max(28, Math.round(Math.min(outW, outH) * 0.11));
    ctx.font = `${fontPx}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      sticker.emoji,
      (sticker.xPct / 100) * outW,
      (sticker.yPct / 100) * outH
    );
    ctx.restore();
  }

  // Text overlay pill
  if (item.overlayText.trim()) {
    ctx.save();
    const fontSize = Math.max(18, Math.round(Math.min(outW, outH) * 0.055));
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    const text = item.overlayText.trim();
    const metrics = ctx.measureText(text);
    const padX = fontSize * 0.65;
    const padY = fontSize * 0.4;
    const boxW = Math.min(outW - 24, metrics.width + padX * 2);
    const boxH = fontSize + padY * 2;
    const boxX = (outW - boxW) / 2;
    const boxY = outH * 0.78 - boxH / 2;
    ctx.fillStyle = 'rgba(11, 20, 26, 0.72)';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 14);
    ctx.fill();
    ctx.fillStyle = item.overlayColor || '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, outW / 2, boxY + boxH / 2, boxW - padX);
    ctx.restore();
  }

  let dataUrl = canvas.toDataURL('image/jpeg', hdEnabled ? 0.88 : 0.78);
  const maxBytes = hdEnabled ? 420_000 : 280_000;
  let q = hdEnabled ? 0.84 : 0.74;
  while (dataUrl.length > maxBytes && q > 0.46) {
    q -= 0.08;
    dataUrl = canvas.toDataURL('image/jpeg', q);
  }
  return dataUrl;
}

/* -------------------------------------------------------------------------- */
/* 1. Paperclip Attachment Sheet + Expandable Multi-Select Gallery Sheet       */
/* -------------------------------------------------------------------------- */

interface WhatsAppAttachmentSheetProps {
  isOpen: boolean;
  initialMode: 'menu' | 'gallery';
  recipientName: string;
  messages: DecryptedMessage[];
  onClose: () => void;
  onOpenCamera: () => void;
  onSendLocation: () => void;
  onOpenContactShare: () => void;
  onPickDocuments: () => void;
  onOpenPollComposer: () => void;
  onOpenEventComposer: () => void;
  onOpenAiImageGenerator: () => void;
  onOpenMediaPreviewEditor: (items: StagedMediaItem[], hdEnabled: boolean) => void;
  onSendBatchDirect: (items: StagedMediaItem[], sharedCaption: string, hdEnabled: boolean) => Promise<void>;
}

export const WhatsAppAttachmentSheet: React.FC<WhatsAppAttachmentSheetProps> = ({
  isOpen,
  initialMode,
  recipientName,
  messages,
  onClose,
  onOpenCamera,
  onSendLocation,
  onOpenContactShare,
  onPickDocuments,
  onOpenPollComposer,
  onOpenEventComposer,
  onOpenAiImageGenerator,
  onOpenMediaPreviewEditor,
  onSendBatchDirect,
}) => {
  const [expandedGallery, setExpandedGallery] = useState(initialMode === 'gallery');
  const [albumFilter, setAlbumFilter] = useState<'recents' | 'camera' | 'videos'>('recents');
  const [albumMenuOpen, setAlbumMenuOpen] = useState(false);
  const [hdEnabled, setHdEnabled] = useState(false);
  const [uploadedItems, setUploadedItems] = useState<GalleryCandidate[]>([]);
  const [draftItems, setDraftItems] = useState<GalleryCandidate[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<string[]>([]);
  const [sharedCaption, setSharedCaption] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [uploadProgressPct, setUploadProgressPct] = useState<number | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const multiInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setExpandedGallery(initialMode === 'gallery');
    setAlbumMenuOpen(false);
    setSelectedOrder([]);
    setSharedCaption('');
    setFileError(null);
    setUploadProgressPct(null);
    let active = true;
    void listMediaDrafts().then((drafts) => {
      if (!active) return;
      const mapped: GalleryCandidate[] = drafts
        .filter((d) => Boolean(d.editedDataUrl || d.sourceDataUrl))
        .slice(0, 24)
        .map((d) => ({
          id: `draft_${d.id}`,
          kind: d.kind,
          sourceKind: 'camera',
          dataUrl: d.editedDataUrl || d.sourceDataUrl,
          mimeType: d.mediaMimeType || (d.kind === 'video' ? 'video/mp4' : 'image/jpeg'),
          name: d.title || `${d.kind}_${d.id}`,
          sizeBytes: d.mediaSize || (d.editedDataUrl || d.sourceDataUrl).length,
          durationSec: d.durationSec,
          createdAtMs: d.updatedAtMs || d.createdAtMs || Date.now(),
        }));
      setDraftItems(mapped);
    });
    return () => {
      active = false;
    };
  }, [isOpen, initialMode]);

  const chatHistoryMedia = useMemo<GalleryCandidate[]>(() => {
    return messages
      .filter(
        (m) =>
          !m.decryptionError &&
          Boolean(m.mediaDataUrl) &&
          (m.kind === 'image' ||
            (m.kind === 'file' &&
              Boolean(m.mediaMimeType?.startsWith('video/') || m.mediaDataUrl?.startsWith('data:video/'))))
      )
      .slice(-24)
      .reverse()
      .map((m) => ({
        id: `msg_${m.id}`,
        kind: m.kind === 'image' ? 'image' : 'video',
        sourceKind: 'gallery',
        dataUrl: m.mediaDataUrl || '',
        mimeType: m.mediaMimeType || 'image/jpeg',
        name: m.mediaName || (m.kind === 'image' ? 'photo.jpg' : 'video.mp4'),
        sizeBytes: m.mediaSize || (m.mediaDataUrl?.length || 0),
        durationSec: m.mediaDurationSec,
        width: m.mediaWidth,
        height: m.mediaHeight,
        videoPosterDataUrl: m.videoPosterDataUrl,
        createdAtMs: m.createdAtMs || Date.now(),
      }));
  }, [messages]);

  const allCandidates = useMemo(() => {
    const combined = [...uploadedItems, ...draftItems, ...chatHistoryMedia];
    const seen = new Set<string>();
    return combined.filter((c) => {
      if (!c.dataUrl || seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
  }, [uploadedItems, draftItems, chatHistoryMedia]);

  const counts = useMemo(() => {
    const recents = allCandidates.length;
    const camera = allCandidates.filter((c) => c.sourceKind === 'camera' || c.kind === 'image').length;
    const videos = allCandidates.filter((c) => c.kind === 'video').length;
    return { recents, camera, videos };
  }, [allCandidates]);

  const filteredCandidates = useMemo(() => {
    if (albumFilter === 'videos') return allCandidates.filter((c) => c.kind === 'video');
    if (albumFilter === 'camera') {
      return allCandidates.filter((c) => c.sourceKind === 'camera' || c.kind === 'image');
    }
    return allCandidates;
  }, [allCandidates, albumFilter]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setLoadingFiles(true);
    setFileError(null);
    setUploadProgressPct(null);
    const errors: string[] = [];
    try {
      const files = Array.from(fileList).slice(0, 12);
      const next: GalleryCandidate[] = [];
      for (const file of files) {
        if (file.type.startsWith('image/')) {
          try {
            const dataUrl = await compressImageToFit(file, {
              maxDim: hdEnabled ? 1600 : 1200,
              maxDataUrlLength: hdEnabled ? 420_000 : 320_000,
              initialQuality: hdEnabled ? 0.88 : 0.8,
            });
            next.push({
              id: createMediaId('upload'),
              kind: 'image',
              sourceKind: 'gallery',
              dataUrl,
              mimeType: 'image/jpeg',
              name: file.name,
              sizeBytes: dataUrl.length,
              createdAtMs: Date.now(),
            });
          } catch (err) {
            errors.push(err instanceof Error ? err.message : `Could not process "${file.name}".`);
          }
        } else if (isVideoFileLike(file)) {
          try {
            setUploadProgressPct(0);
            const prepared = await prepareVideoAttachmentFromFile(file, {
              hdEnabled,
              onProgress: (pct) => setUploadProgressPct(pct),
            });
            next.push({
              id: createMediaId('upload'),
              kind: 'video',
              sourceKind: 'gallery',
              dataUrl: prepared.dataUrl,
              mimeType: prepared.mimeType,
              name: file.name,
              sizeBytes: prepared.sizeBytes,
              durationSec: prepared.durationSec,
              width: prepared.width,
              height: prepared.height,
              videoPosterDataUrl: prepared.posterDataUrl,
              createdAtMs: Date.now(),
            });
          } catch (err) {
            errors.push(err instanceof Error ? err.message : `Could not prepare "${file.name}".`);
          }
        } else {
          errors.push(`"${file.name}" is not a supported photo or video.`);
        }
      }
      if (errors.length > 0) {
        setFileError(errors[0]);
      }
      if (next.length > 0) {
        setUploadedItems((prev) => [...next, ...prev]);
        setExpandedGallery(true);
        setSelectedOrder((prev) => [...prev, ...next.map((n) => n.id)]);
      }
    } finally {
      setLoadingFiles(false);
      setUploadProgressPct(null);
    }
  };

  if (!isOpen) return null;

  const selectedCandidates = selectedOrder
    .map((id) => allCandidates.find((c) => c.id === id))
    .filter((c): c is GalleryCandidate => Boolean(c));

  const toStagedItems = (items: GalleryCandidate[]): StagedMediaItem[] =>
    items.map((c) => ({
      id: c.id,
      kind: c.kind,
      sourceKind: c.sourceKind,
      dataUrl: c.dataUrl,
      mimeType: c.mimeType,
      name: c.name,
      sizeBytes: c.sizeBytes,
      caption: '',
      durationSec: c.durationSec,
      width: c.width,
      height: c.height,
      videoPosterDataUrl: c.videoPosterDataUrl,
      rotation: 0,
      aspect: 'original',
      overlayText: '',
      overlayColor: '#FFFFFF',
      stickers: [],
      strokes: [],
    }));

  const toggleSelect = (id: string) => {
    setSelectedOrder((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleOpenSelectedInEditor = () => {
    const items = selectedCandidates.length > 0 ? selectedCandidates : [];
    if (items.length === 0) return;
    onOpenMediaPreviewEditor(toStagedItems(items), hdEnabled);
  };

  const handleSendSelectedDirect = async () => {
    if (selectedCandidates.length === 0 || sending) return;
    setSending(true);
    try {
      await onSendBatchDirect(toStagedItems(selectedCandidates), sharedCaption, hdEnabled);
      onClose();
    } finally {
      setSending(false);
    }
  };

  const albumLabel =
    albumFilter === 'recents' ? 'Recents' : albumFilter === 'camera' ? 'Camera' : 'Videos';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex flex-col justify-end"
      onClick={onClose}
    >
      <input
        ref={multiInputRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleFilesSelected(e.target.files);
          e.target.value = '';
        }}
      />

      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-3xl mx-auto bg-white dark:bg-[#111B21] border-t border-slate-200 dark:border-[#222E35] shadow-2xl flex flex-col overflow-hidden transition-all duration-200 ${
          expandedGallery ? 'h-[92dvh] rounded-t-3xl' : 'max-h-[82dvh] rounded-t-3xl'
        }`}
      >
        {/* Drag handle */}
        <button
          type="button"
          aria-label={expandedGallery ? 'Show attachment options' : 'Expand gallery'}
          onClick={() => setExpandedGallery((prev) => !prev)}
          className="w-full pt-2.5 pb-1.5 flex items-center justify-center cursor-pointer shrink-0"
        >
          <span className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-600" />
        </button>

        {!expandedGallery ? (
          <div className="px-4 pb-5 pt-2 overflow-y-auto space-y-5">
            {/* 4x2 WhatsApp Attachment Grid */}
            <div className="grid grid-cols-4 gap-y-4 gap-x-2 max-w-md mx-auto">
              {[
                {
                  id: 'gallery',
                  label: 'Gallery',
                  icon: <ImageIcon className="h-6 w-6" />,
                  bg: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
                  onClick: () => setExpandedGallery(true),
                },
                {
                  id: 'camera',
                  label: 'Camera',
                  icon: <Camera className="h-6 w-6" />,
                  bg: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
                  onClick: () => {
                    onClose();
                    onOpenCamera();
                  },
                },
                {
                  id: 'location',
                  label: 'Location',
                  icon: <MapPin className="h-6 w-6" />,
                  bg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
                  onClick: () => {
                    onClose();
                    onSendLocation();
                  },
                },
                {
                  id: 'contact',
                  label: 'Contact',
                  icon: <UserIcon className="h-6 w-6" />,
                  bg: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
                  onClick: () => {
                    onClose();
                    onOpenContactShare();
                  },
                },
                {
                  id: 'document',
                  label: 'Document',
                  icon: <FileText className="h-6 w-6" />,
                  bg: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
                  onClick: () => {
                    onClose();
                    onPickDocuments();
                  },
                },
                {
                  id: 'poll',
                  label: 'Poll',
                  icon: <BarChart2 className="h-6 w-6" />,
                  bg: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
                  onClick: () => {
                    onClose();
                    onOpenPollComposer();
                  },
                },
                {
                  id: 'event',
                  label: 'Event',
                  icon: <Calendar className="h-6 w-6" />,
                  bg: 'bg-pink-500/15 text-pink-600 dark:text-pink-400',
                  onClick: () => {
                    onClose();
                    onOpenEventComposer();
                  },
                },
                {
                  id: 'ai_images',
                  label: 'AI images',
                  icon: <Sparkles className="h-6 w-6" />,
                  bg: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400',
                  onClick: () => {
                    onClose();
                    onOpenAiImageGenerator();
                  },
                },
              ].map((tile) => (
                <button
                  key={tile.id}
                  type="button"
                  onClick={tile.onClick}
                  className="flex flex-col items-center gap-1.5 group cursor-pointer"
                >
                  <span
                    className={`h-14 w-14 rounded-2xl border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-center transition-transform group-hover:scale-105 ${tile.bg}`}
                  >
                    {tile.icon}
                  </span>
                  <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    {tile.label}
                  </span>
                </button>
              ))}
            </div>

            {/* Compact Recents Strip (swipe/tap to expand) */}
            <div>
              <div className="flex items-center justify-between mb-2 px-1">
                <button
                  type="button"
                  onClick={() => setExpandedGallery(true)}
                  className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                >
                  Recents <ChevronDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => multiInputRef.current?.click()}
                  className="text-xs font-semibold text-[#00A884] hover:underline cursor-pointer"
                >
                  + Choose photos or videos
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => multiInputRef.current?.click()}
                  className="aspect-square rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center gap-1 text-slate-500 dark:text-slate-400 hover:border-[#00A884] hover:text-[#00A884] cursor-pointer"
                >
                  {loadingFiles ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Plus className="h-5 w-5" />
                  )}
                  <span className="text-[10px] font-semibold">Add Media</span>
                </button>
                {allCandidates.slice(0, 3).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      onOpenMediaPreviewEditor(toStagedItems([item]), hdEnabled)
                    }
                    className="relative aspect-square rounded-xl overflow-hidden bg-slate-200 dark:bg-[#202C33] cursor-pointer"
                  >
                    {item.kind === 'video' ? (
                      <video
                        src={item.dataUrl}
                        poster={item.videoPosterDataUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <img
                        src={item.dataUrl}
                        alt={item.name}
                        className="h-full w-full object-cover"
                      />
                    )}
                    {item.kind === 'video' && (
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/65 text-[10px] text-white font-mono flex items-center gap-0.5">
                        <Video className="h-2.5 w-2.5" />
                        {formatDurationBadge(item.durationSec)}
                      </span>
                    )}
                  </button>
                ))}
              </div>
              {uploadProgressPct !== null && (
                <div className="mt-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
                  <span className="font-medium">Compressing video for encrypted chat...</span>
                  <span className="font-mono font-semibold">{uploadProgressPct}%</span>
                </div>
              )}
              {fileError && (
                <div className="mt-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between gap-2">
                  <span>{fileError}</span>
                  <button
                    type="button"
                    onClick={() => setFileError(null)}
                    aria-label="Dismiss video error"
                    className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-rose-500/15 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Expanded WhatsApp Gallery Multi-Select View */
          <div className="flex-1 min-h-0 flex flex-col">
            {/* Top Toolbar: X, Recents dropdown, HD badge */}
            <div className="relative px-3 py-2 border-b border-slate-200 dark:border-[#222E35] flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close gallery"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#202C33] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAlbumMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-full hover:bg-slate-100 dark:hover:bg-[#202C33] text-sm font-bold text-slate-900 dark:text-white cursor-pointer"
                >
                  <span>{albumLabel}</span>
                  <ChevronDown className="h-4 w-4" />
                </button>

                {albumMenuOpen && (
                  <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1 w-56 rounded-2xl border border-slate-200 dark:border-[#2A3942] bg-white dark:bg-[#233138] shadow-2xl py-1.5 z-30">
                    {[
                      { id: 'recents' as const, label: 'Recents', count: counts.recents },
                      { id: 'camera' as const, label: 'Camera', count: counts.camera },
                      { id: 'videos' as const, label: 'Videos', count: counts.videos },
                    ].map((alb) => (
                      <button
                        key={alb.id}
                        type="button"
                        onClick={() => {
                          setAlbumFilter(alb.id);
                          setAlbumMenuOpen(false);
                        }}
                        className="w-full min-h-[46px] px-3.5 py-2 flex items-center justify-between text-left hover:bg-slate-100 dark:hover:bg-[#2A3942] cursor-pointer"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {alb.label}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {alb.count} items
                          </p>
                        </div>
                        {albumFilter === alb.id && (
                          <Check className="h-4 w-4 text-[#00A884]" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setHdEnabled((prev) => !prev)}
                aria-label="Toggle HD quality"
                title={hdEnabled ? 'HD quality enabled' : 'Standard quality (tap for HD)'}
                className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-extrabold tracking-tight cursor-pointer transition-colors ${
                  hdEnabled
                    ? 'border-[#00A884] bg-[#00A884]/15 text-[#00A884]'
                    : 'border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400'
                }`}
              >
                HD
              </button>
            </div>

            {/* 3-Column Photo/Video Grid */}
            <div className="flex-1 overflow-y-auto p-1.5 space-y-1.5">
              {uploadProgressPct !== null && (
                <div className="mx-1 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
                  <span className="font-medium">Compressing video to fit encrypted limit...</span>
                  <span className="font-mono font-semibold">{uploadProgressPct}%</span>
                </div>
              )}
              {fileError && (
                <div className="mx-1 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between gap-2">
                  <span>{fileError}</span>
                  <button
                    type="button"
                    onClick={() => setFileError(null)}
                    aria-label="Dismiss error"
                    className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg hover:bg-rose-500/15 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <div className="grid grid-cols-3 gap-1">
                {/* Pick photos/videos from device storage */}
                <button
                  type="button"
                  onClick={() => multiInputRef.current?.click()}
                  className="aspect-square bg-slate-100 dark:bg-[#202C33] hover:bg-slate-200/80 dark:hover:bg-[#2A3942] flex flex-col items-center justify-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  {loadingFiles ? (
                    <Loader2 className="h-6 w-6 animate-spin text-[#00A884]" />
                  ) : (
                    <Plus className="h-6 w-6 text-[#00A884]" />
                  )}
                  <span className="text-[11px] font-semibold text-center px-2">
                    Select Device Photos / Videos
                  </span>
                </button>

                {filteredCandidates.map((item) => {
                  const selIdx = selectedOrder.indexOf(item.id);
                  const isSelected = selIdx >= 0;
                  return (
                    <div
                      key={item.id}
                      className="relative aspect-square bg-slate-200 dark:bg-[#202C33] overflow-hidden group"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedOrder.length === 0) {
                            onOpenMediaPreviewEditor(toStagedItems([item]), hdEnabled);
                          } else {
                            toggleSelect(item.id);
                          }
                        }}
                        className="h-full w-full block cursor-pointer"
                      >
                        {item.kind === 'video' ? (
                          <video
                            src={item.dataUrl}
                            poster={item.videoPosterDataUrl}
                            muted
                            playsInline
                            preload="metadata"
                            className={`h-full w-full object-cover transition-transform ${
                              isSelected ? 'scale-[0.92]' : ''
                            }`}
                          />
                        ) : (
                          <img
                            src={item.dataUrl}
                            alt={item.name}
                            className={`h-full w-full object-cover transition-transform ${
                              isSelected ? 'scale-[0.92]' : ''
                            }`}
                          />
                        )}
                      </button>

                      {/* Top-right numbered multi-select badge */}
                      <button
                        type="button"
                        aria-label={isSelected ? `Deselect item ${selIdx + 1}` : 'Select item'}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelect(item.id);
                        }}
                        className={`absolute top-1.5 right-1.5 h-7 w-7 rounded-full border-2 flex items-center justify-center text-xs font-bold shadow cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#00A884] border-white text-white'
                            : 'bg-black/35 border-white/85 text-transparent hover:bg-black/55'
                        }`}
                      >
                        {isSelected ? selIdx + 1 : ''}
                      </button>

                      {item.kind === 'video' && (
                        <span className="pointer-events-none absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[10px] text-white font-mono flex items-center gap-1">
                          <Video className="h-3 w-3" />
                          {formatDurationBadge(item.durationSec)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {filteredCandidates.length === 0 && (
                <div className="py-12 text-center px-4">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    No items in {albumLabel} yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Tap &ldquo;Select Device Photos / Videos&rdquo; above to pick multiple photos or videos at once.
                  </p>
                </div>
              )}
            </div>

            {/* Bottom Multi-Select Caption & Send Bar */}
            {selectedCandidates.length > 0 && (
              <div className="px-3 py-2.5 border-t border-slate-200 dark:border-[#222E35] bg-slate-50 dark:bg-[#111B21] space-y-2 shrink-0">
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={sharedCaption}
                    onChange={(e) => setSharedCaption(e.target.value)}
                    placeholder="Add a caption..."
                    className="flex-1 min-h-[42px] px-3.5 rounded-full bg-white dark:bg-[#202C33] border border-slate-200 dark:border-[#2A3942] text-sm text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#00A884]"
                  />
                  <button
                    type="button"
                    onClick={handleOpenSelectedInEditor}
                    className="min-h-[42px] px-3.5 rounded-full border border-slate-300 dark:border-[#2A3942] bg-white dark:bg-[#202C33] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2A3942] cursor-pointer shrink-0"
                  >
                    Preview & Edit
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleSendSelectedDirect()}
                    aria-label={`Send ${selectedCandidates.length} items`}
                    className="relative min-h-[44px] min-w-[44px] rounded-full bg-[#00A884] hover:bg-[#029273] text-white flex items-center justify-center shadow-md cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {sending ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Send className="h-5 w-5" />
                    )}
                    <span className="absolute -top-1 -right-1 h-5 min-w-[20px] px-1 rounded-full bg-slate-900 text-white text-[10px] font-bold flex items-center justify-center border border-white">
                      {selectedCandidates.length}
                    </span>
                  </button>
                </div>
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    To: {recipientName} • {selectedCandidates.length} selected{hdEnabled ? ' • HD' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedOrder([])}
                    className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer"
                  >
                    Clear selection
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. Full-Screen Dark Multi-Media Preview & Editor (Video 1: 00:18 - 00:22)  */
/* -------------------------------------------------------------------------- */

interface WhatsAppMediaPreviewEditorProps {
  isOpen: boolean;
  initialItems: StagedMediaItem[];
  initialHd: boolean;
  recipientName: string;
  onClose: () => void;
  onSendAll: (items: StagedMediaItem[], hdEnabled: boolean) => Promise<void>;
}

export const WhatsAppMediaPreviewEditor: React.FC<WhatsAppMediaPreviewEditorProps> = ({
  isOpen,
  initialItems,
  initialHd,
  recipientName,
  onClose,
  onSendAll,
}) => {
  const [items, setItems] = useState<StagedMediaItem[]>(initialItems);
  const [activeIndex, setActiveIndex] = useState(0);
  const [hdEnabled, setHdEnabled] = useState(initialHd);
  const [activeTool, setActiveTool] = useState<'none' | 'sticker' | 'text' | 'draw' | 'ai' | 'trim'>('none');
  const [drawColor, setDrawColor] = useState('#00A884');
  const [isDrawing, setIsDrawing] = useState(false);
  const [textDraft, setTextDraft] = useState('');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [prepProgressPct, setPrepProgressPct] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const addMoreRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setItems(initialItems);
    setActiveIndex(0);
    setHdEnabled(initialHd);
    setActiveTool('none');
    setAiError(null);
    setUploadError(null);
    setPrepProgressPct(null);
    setAiPrompt('');
  }, [isOpen, initialItems, initialHd]);

  const currentItem = items[activeIndex] || null;

  useEffect(() => {
    if (currentItem) {
      setTextDraft(currentItem.overlayText || '');
    }
  }, [currentItem?.id]);

  if (!isOpen || !currentItem) return null;

  const updateCurrent = (updater: (prev: StagedMediaItem) => StagedMediaItem) => {
    setItems((prev) => prev.map((it, idx) => (idx === activeIndex ? updater(it) : it)));
  };

  const handleCycleRotateCrop = () => {
    if (currentItem.kind !== 'image') return;
    const aspects: StagedMediaItem['aspect'][] = ['original', '1:1', '4:5', '16:9'];
    const nextRot = ((currentItem.rotation + 90) % 360) as StagedMediaItem['rotation'];
    const nextAspect =
      nextRot === 0
        ? aspects[(aspects.indexOf(currentItem.aspect) + 1) % aspects.length]
        : currentItem.aspect;
    updateCurrent((it) => ({ ...it, rotation: nextRot, aspect: nextAspect }));
  };

  const handleDownloadCurrent = async () => {
    const url =
      currentItem.kind === 'image'
        ? await bakeEditedImageDataUrl(currentItem, hdEnabled)
        : currentItem.dataUrl;
    const a = document.createElement('a');
    a.href = url;
    a.download = currentItem.name || 'clearline-media.jpg';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 1800);
  };

  const handleDeleteCurrent = () => {
    if (items.length <= 1) {
      onClose();
      return;
    }
    const next = items.filter((_, idx) => idx !== activeIndex);
    setItems(next);
    setActiveIndex((prev) => Math.max(0, Math.min(prev, next.length - 1)));
  };

  const handlePointerPos = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return { xPct: 50, yPct: 50 };
    const xPct = Math.max(2, Math.min(98, ((clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(2, Math.min(98, ((clientY - rect.top) / rect.height) * 100));
    return { xPct, yPct };
  };

  const handleEditWithAi = async () => {
    const prompt = aiPrompt.trim();
    if (!prompt || aiBusy || currentItem.kind !== 'image') return;
    setAiBusy(true);
    setAiError(null);
    try {
      const baked = await bakeEditedImageDataUrl(currentItem, true);
      const commaIdx = baked.indexOf(',');
      const base64 = commaIdx >= 0 ? baked.slice(commaIdx + 1) : baked;
      const mimeMatch = /^data:([^;]+);/.exec(baked);
      const mimeType = mimeMatch?.[1] || 'image/jpeg';

      const headers = await getAuthenticatedHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/ai-image', {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt, imageBase64: base64, mimeType }),
      });
      const json = (await res.json()) as { imageDataUrl?: string; mimeType?: string; error?: string };
      if (!res.ok || !json.imageDataUrl) {
        throw new Error(json.error || 'AI edit failed.');
      }
      updateCurrent((it) => ({
        ...it,
        dataUrl: json.imageDataUrl!,
        mimeType: json.mimeType || 'image/png',
        rotation: 0,
        aspect: 'original',
        strokes: [],
        stickers: [],
        overlayText: '',
      }));
      setActiveTool('none');
      setAiPrompt('');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to edit image with AI.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleAddMoreFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    const added: StagedMediaItem[] = [];
    for (const file of Array.from(fileList).slice(0, 8)) {
      if (file.type.startsWith('image/')) {
        try {
          const dataUrl = await compressImageToFit(file, {
            maxDim: hdEnabled ? 1600 : 1200,
            maxDataUrlLength: hdEnabled ? 420_000 : 320_000,
          });
          added.push({
            id: createMediaId('more'),
            kind: 'image',
            sourceKind: 'gallery',
            dataUrl,
            mimeType: 'image/jpeg',
            name: file.name,
            sizeBytes: dataUrl.length,
            caption: '',
            rotation: 0,
            aspect: 'original',
            overlayText: '',
            overlayColor: '#FFFFFF',
            stickers: [],
            strokes: [],
          });
        } catch (err) {
          setUploadError(err instanceof Error ? err.message : `Failed to load "${file.name}".`);
        }
      } else if (isVideoFileLike(file)) {
        try {
          setPrepProgressPct(0);
          const prepared = await prepareVideoAttachmentFromFile(file, {
            hdEnabled,
            onProgress: (pct) => setPrepProgressPct(pct),
          });
          added.push({
            id: createMediaId('more'),
            kind: 'video',
            sourceKind: 'gallery',
            dataUrl: prepared.dataUrl,
            mimeType: prepared.mimeType,
            name: file.name,
            sizeBytes: prepared.sizeBytes,
            caption: '',
            durationSec: prepared.durationSec,
            width: prepared.width,
            height: prepared.height,
            videoPosterDataUrl: prepared.posterDataUrl,
            rotation: 0,
            aspect: 'original',
            overlayText: '',
            overlayColor: '#FFFFFF',
            stickers: [],
            strokes: [],
          });
        } catch (err) {
          setUploadError(err instanceof Error ? err.message : `Failed to prepare "${file.name}".`);
        } finally {
          setPrepProgressPct(null);
        }
      } else {
        setUploadError(`"${file.name}" is not a supported photo or video.`);
      }
    }
    if (added.length > 0) {
      setItems((prev) => [...prev, ...added]);
      setActiveIndex(items.length);
    }
  };

  const handleFinalSend = async () => {
    if (sending) return;
    setSending(true);
    setUploadError(null);
    try {
      const prepared: StagedMediaItem[] = [];
      for (const it of items) {
        if (it.kind === 'image') {
          const finalUrl = await bakeEditedImageDataUrl(it, hdEnabled);
          prepared.push({
            ...it,
            dataUrl: finalUrl,
            mimeType: 'image/jpeg',
            sizeBytes: finalUrl.length,
          });
        } else {
          const hasTrim =
            (typeof it.trimStartSec === 'number' && it.trimStartSec > 0) ||
            (typeof it.trimEndSec === 'number' &&
              typeof it.durationSec === 'number' &&
              it.trimEndSec < it.durationSec - 0.1);
          const needsTranscode =
            Boolean(it.muted) ||
            hasTrim ||
            !fitsEncryptedVideoBudget(it.sizeBytes, it.dataUrl.length);

          if (needsTranscode) {
            setPrepProgressPct(0);
            const encoded = await transcodeVideoToFit(it.dataUrl, {
              hdEnabled,
              trimStartSec: it.trimStartSec,
              trimEndSec: it.trimEndSec,
              muteAudio: Boolean(it.muted),
              onProgress: (pct) => setPrepProgressPct(pct),
            });
            prepared.push({
              ...it,
              dataUrl: encoded.dataUrl,
              mimeType: encoded.mimeType,
              sizeBytes: encoded.sizeBytes,
              durationSec: encoded.durationSec,
              width: encoded.width ?? it.width,
              height: encoded.height ?? it.height,
              videoPosterDataUrl: encoded.posterDataUrl ?? it.videoPosterDataUrl,
            });
          } else {
            let videoPosterDataUrl = it.videoPosterDataUrl;
            let width = it.width;
            let height = it.height;
            let durationSec = it.durationSec;
            if (!videoPosterDataUrl || !durationSec) {
              const meta = await extractVideoMetadataAndPoster(it.dataUrl);
              videoPosterDataUrl = videoPosterDataUrl ?? meta?.posterDataUrl;
              width = width ?? meta?.width;
              height = height ?? meta?.height;
              durationSec = durationSec ?? meta?.durationSec;
            }
            prepared.push({
              ...it,
              durationSec,
              width,
              height,
              videoPosterDataUrl,
            });
          }
        }
      }
      await onSendAll(prepared, hdEnabled);
      onClose();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to prepare media for sending.');
    } finally {
      setPrepProgressPct(null);
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[85] bg-black text-white flex flex-col h-[100dvh] w-full overflow-hidden">
      <input
        ref={addMoreRef}
        type="file"
        accept="image/*,video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          void handleAddMoreFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Top Toolbar */}
      <header className="px-3 sm:px-5 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0 z-20">
        <button
          type="button"
          onClick={onClose}
          aria-label="Discard preview"
          className="h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => void handleDownloadCurrent()}
            aria-label="Save to device"
            title={savedToast ? 'Saved!' : 'Save copy'}
            className="h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
          >
            {savedToast ? (
              <Check className="h-4 w-4 text-emerald-400" />
            ) : (
              <Download className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setHdEnabled((prev) => !prev)}
            aria-label="Toggle HD"
            className={`h-9 px-2.5 rounded-lg border text-xs font-extrabold cursor-pointer transition-colors ${
              hdEnabled
                ? 'border-[#00A884] bg-[#00A884]/25 text-[#25D366]'
                : 'border-white/40 bg-white/10 text-white/85'
            }`}
          >
            HD
          </button>

          {currentItem.kind === 'video' && (
            <>
              <button
                type="button"
                onClick={() => updateCurrent((it) => ({ ...it, muted: !it.muted }))}
                aria-label={currentItem.muted ? 'Unmute video audio' : 'Mute video audio'}
                title={currentItem.muted ? 'Muted clip (silent / GIF style)' : 'Mute video audio'}
                className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center cursor-pointer ${
                  currentItem.muted ? 'bg-amber-500 text-slate-950' : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                {currentItem.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => setActiveTool((t) => (t === 'trim' ? 'none' : 'trim'))}
                aria-label="Trim video"
                title="Trim video duration"
                className={`min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center cursor-pointer ${
                  activeTool === 'trim' ? 'bg-[#00A884] text-white' : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                <Scissors className="h-4 w-4" />
              </button>
            </>
          )}

          {currentItem.kind === 'image' && (
            <>
              <button
                type="button"
                onClick={handleCycleRotateCrop}
                aria-label="Crop and rotate"
                title={`Rotate ${currentItem.rotation}° / Aspect ${currentItem.aspect}`}
                className="h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <Crop className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTool((t) => (t === 'sticker' ? 'none' : 'sticker'))}
                aria-label="Stickers"
                className={`h-10 w-10 rounded-full flex items-center justify-center cursor-pointer ${
                  activeTool === 'sticker' ? 'bg-[#00A884] text-white' : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                <Smile className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTool((t) => (t === 'text' ? 'none' : 'text'))}
                aria-label="Add text overlay"
                className={`h-10 w-10 rounded-full flex items-center justify-center cursor-pointer ${
                  activeTool === 'text' ? 'bg-[#00A884] text-white' : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                <TypeIcon className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => setActiveTool((t) => (t === 'draw' ? 'none' : 'draw'))}
                aria-label="Draw"
                className={`h-10 w-10 rounded-full flex items-center justify-center cursor-pointer ${
                  activeTool === 'draw' ? 'bg-[#00A884] text-white' : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                <PenLine className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Preview Stage */}
      <div className="flex-1 min-h-0 relative flex items-center justify-center px-3 py-2 overflow-hidden">
        <div
          ref={stageRef}
          onPointerDown={(e) => {
            if (activeTool !== 'draw' || currentItem.kind !== 'image') return;
            setIsDrawing(true);
            const pt = handlePointerPos(e.clientX, e.clientY);
            updateCurrent((it) => ({
              ...it,
              strokes: [...it.strokes, { color: drawColor, points: [pt] }],
            }));
          }}
          onPointerMove={(e) => {
            if (!isDrawing || activeTool !== 'draw') return;
            const pt = handlePointerPos(e.clientX, e.clientY);
            updateCurrent((it) => {
              const lastIdx = it.strokes.length - 1;
              if (lastIdx < 0) return it;
              const nextStrokes = it.strokes.slice();
              nextStrokes[lastIdx] = {
                ...nextStrokes[lastIdx],
                points: [...nextStrokes[lastIdx].points, pt],
              };
              return { ...it, strokes: nextStrokes };
            });
          }}
          onPointerUp={() => setIsDrawing(false)}
          onPointerLeave={() => setIsDrawing(false)}
          className={`relative max-h-full max-w-full flex items-center justify-center overflow-hidden rounded-2xl ${
            activeTool === 'draw' ? 'cursor-crosshair touch-none' : ''
          }`}
        >
          {currentItem.kind === 'video' ? (
            <div className="relative flex items-center justify-center">
              <video
                src={currentItem.dataUrl}
                poster={currentItem.videoPosterDataUrl}
                muted={Boolean(currentItem.muted)}
                controls
                playsInline
                className="max-h-[58dvh] max-w-full rounded-2xl object-contain"
              />
              <div className="pointer-events-none absolute top-2.5 left-2.5 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-sm text-[11px] font-mono text-white">
                <span>{formatDurationBadge(currentItem.durationSec)}</span>
                <span>•</span>
                <span>{(currentItem.sizeBytes / (1024 * 1024)).toFixed(1)} MB</span>
                {currentItem.muted && <span>• Muted</span>}
              </div>
            </div>
          ) : (
            <div className="relative flex items-center justify-center">
              <img
                src={currentItem.dataUrl}
                alt={currentItem.name}
                style={{
                  transform: `rotate(${currentItem.rotation}deg)`,
                  aspectRatio:
                    currentItem.aspect === 'original'
                      ? undefined
                      : currentItem.aspect.replace(':', ' / '),
                }}
                className="max-h-[58dvh] max-w-full object-cover rounded-2xl select-none pointer-events-none"
              />

              {/* Live SVG stroke layer */}
              {currentItem.strokes.length > 0 && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 h-full w-full pointer-events-none"
                >
                  {currentItem.strokes.map((s, idx) => (
                    <polyline
                      key={idx}
                      fill="none"
                      stroke={s.color}
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={s.points.map((p) => `${p.xPct},${p.yPct}`).join(' ')}
                    />
                  ))}
                </svg>
              )}

              {/* Live Stickers */}
              {currentItem.stickers.map((st) => (
                <span
                  key={st.id}
                  style={{ left: `${st.xPct}%`, top: `${st.yPct}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 text-4xl select-none pointer-events-none drop-shadow"
                >
                  {st.emoji}
                </span>
              ))}

              {/* Live Text Overlay */}
              {currentItem.overlayText.trim() && (
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-xl bg-black/70 backdrop-blur-sm text-sm font-bold shadow-lg pointer-events-none max-w-[90%] truncate">
                  <span style={{ color: currentItem.overlayColor }}>
                    {currentItem.overlayText}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Floating "Edit with AI" & Delete pills over bottom of preview (Video 1 exact placement) */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 z-10">
          {currentItem.kind === 'image' && (
            <button
              type="button"
              onClick={() => setActiveTool((t) => (t === 'ai' ? 'none' : 'ai'))}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full bg-black/65 hover:bg-black/80 border border-white/20 backdrop-blur-md text-xs font-semibold text-white shadow-lg cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              <span>Edit with AI</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDeleteCurrent}
            aria-label="Remove item from batch"
            className="h-9 w-9 rounded-full bg-black/65 hover:bg-rose-600/80 border border-white/20 backdrop-blur-md flex items-center justify-center text-white shadow-lg cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Contextual Active Tool Bar */}
      {activeTool === 'sticker' && (
        <div className="px-4 py-2 bg-[#111B21]/95 border-t border-white/10 flex items-center gap-2 overflow-x-auto">
          {QUICK_STICKER_SET.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() =>
                updateCurrent((it) => ({
                  ...it,
                  stickers: [
                    ...it.stickers,
                    {
                      id: createMediaId('stk'),
                      emoji: em,
                      xPct: 30 + ((it.stickers.length * 17) % 45),
                      yPct: 28 + ((it.stickers.length * 13) % 45),
                    },
                  ],
                }))
              }
              className="h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 text-xl shrink-0 cursor-pointer"
            >
              {em}
            </button>
          ))}
        </div>
      )}

      {activeTool === 'text' && (
        <div className="px-4 py-2.5 bg-[#111B21]/95 border-t border-white/10 flex items-center gap-2">
          <input
            type="text"
            value={textDraft}
            onChange={(e) => {
              const val = e.target.value;
              setTextDraft(val);
              updateCurrent((it) => ({ ...it, overlayText: val }));
            }}
            placeholder="Type text onto photo..."
            className="flex-1 min-h-[38px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white outline-none"
          />
          {['#FFFFFF', '#25D366', '#FDE047', '#F43F5E'].map((col) => (
            <button
              key={col}
              type="button"
              aria-label={`Color ${col}`}
              onClick={() => updateCurrent((it) => ({ ...it, overlayColor: col }))}
              style={{ backgroundColor: col }}
              className={`h-7 w-7 rounded-full border-2 cursor-pointer shrink-0 ${
                currentItem.overlayColor === col ? 'border-[#00A884] scale-110' : 'border-white/50'
              }`}
            />
          ))}
        </div>
      )}

      {activeTool === 'draw' && (
        <div className="px-4 py-2 bg-[#111B21]/95 border-t border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 overflow-x-auto">
            {DRAW_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Brush ${c}`}
                onClick={() => setDrawColor(c)}
                style={{ backgroundColor: c }}
                className={`h-7 w-7 rounded-full border-2 cursor-pointer shrink-0 ${
                  drawColor === c ? 'border-white scale-110' : 'border-white/30'
                }`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() =>
              updateCurrent((it) => ({
                ...it,
                strokes: it.strokes.slice(0, -1),
              }))
            }
            className="text-xs font-semibold text-white/80 hover:text-white px-2.5 py-1 rounded-lg bg-white/10 cursor-pointer shrink-0"
          >
            Undo
          </button>
        </div>
      )}

      {activeTool === 'trim' && currentItem.kind === 'video' && (() => {
        const totalDur = Math.max(1, currentItem.durationSec || 15);
        const trimRange = clampVideoTrimRange(
          totalDur,
          currentItem.trimStartSec ?? 0,
          currentItem.trimEndSec ?? totalDur
        );
        return (
          <div className="px-4 py-2.5 bg-[#111B21]/95 border-t border-white/10 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">
                Trim clip: {trimRange.startSec}s – {trimRange.endSec}s ({trimRange.clipDurationSec}s)
              </span>
              <span className="text-[11px] text-white/65">
                Max encrypted size {(MAX_ENCRYPTED_VIDEO_RAW_BYTES / (1024 * 1024)).toFixed(1)} MB
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-[11px] text-white/80">
                <span>Start ({trimRange.startSec}s)</span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.5, totalDur - 0.5)}
                  step={0.5}
                  value={trimRange.startSec}
                  onChange={(e) => {
                    const nextStart = Number(e.target.value);
                    const clamped = clampVideoTrimRange(totalDur, nextStart, trimRange.endSec);
                    updateCurrent((it) => ({
                      ...it,
                      trimStartSec: clamped.startSec,
                      trimEndSec: clamped.endSec,
                    }));
                  }}
                  className="accent-[#00A884] cursor-pointer"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-white/80">
                <span>End ({trimRange.endSec}s)</span>
                <input
                  type="range"
                  min={0.5}
                  max={totalDur}
                  step={0.5}
                  value={trimRange.endSec}
                  onChange={(e) => {
                    const nextEnd = Number(e.target.value);
                    const clamped = clampVideoTrimRange(totalDur, trimRange.startSec, nextEnd);
                    updateCurrent((it) => ({
                      ...it,
                      trimStartSec: clamped.startSec,
                      trimEndSec: clamped.endSec,
                    }));
                  }}
                  className="accent-[#00A884] cursor-pointer"
                />
              </label>
            </div>
          </div>
        );
      })()}

      {prepProgressPct !== null && (
        <div className="px-4 py-2 bg-emerald-950/90 border-t border-emerald-500/30 flex items-center justify-between text-xs text-emerald-200">
          <span>Preparing encrypted video...</span>
          <span className="font-mono font-semibold">{prepProgressPct}%</span>
        </div>
      )}

      {uploadError && (
        <div className="px-4 py-2 bg-rose-950/90 border-t border-rose-500/30 flex items-center justify-between gap-2 text-xs text-rose-200">
          <span>{uploadError}</span>
          <button
            type="button"
            onClick={() => setUploadError(null)}
            className="text-white/80 hover:text-white underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {activeTool === 'ai' && (
        <div className="px-4 py-2.5 bg-[#111B21]/95 border-t border-white/10 space-y-1.5">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleEditWithAi();
                }
              }}
              placeholder="Describe how AI should edit this photo..."
              className="flex-1 min-h-[38px] px-3 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/50 outline-none"
            />
            <button
              type="button"
              disabled={!aiPrompt.trim() || aiBusy}
              onClick={() => void handleEditWithAi()}
              className="min-h-[38px] px-4 rounded-xl bg-[#00A884] hover:bg-[#029273] text-xs font-semibold text-white cursor-pointer disabled:opacity-50 shrink-0"
            >
              {aiBusy ? 'Editing...' : 'Apply AI'}
            </button>
          </div>
          {aiError && <p className="text-[11px] text-rose-400">{aiError}</p>}
        </div>
      )}

      {/* Horizontal Thumbnail Strip */}
      <div className="px-3 py-2 flex items-center justify-center gap-2 overflow-x-auto shrink-0">
        {items.map((it, idx) => (
          <button
            key={it.id}
            type="button"
            onClick={() => setActiveIndex(idx)}
            className={`relative h-12 w-12 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition-transform ${
              idx === activeIndex
                ? 'border-[#00A884] scale-105'
                : 'border-white/25 opacity-75 hover:opacity-100'
            }`}
          >
            {it.kind === 'video' ? (
              <video src={it.dataUrl} muted playsInline className="h-full w-full object-cover" />
            ) : (
              <img src={it.dataUrl} alt={it.name} className="h-full w-full object-cover" />
            )}
          </button>
        ))}
        <button
          type="button"
          onClick={() => addMoreRef.current?.click()}
          aria-label="Add another photo or video"
          className="h-12 w-12 rounded-lg border border-dashed border-white/35 bg-white/5 hover:bg-white/15 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <Plus className="h-5 w-5 text-white/80" />
        </button>
      </div>

      {/* Bottom Caption Input + Recipient Pill + Send */}
      <div className="px-3 sm:px-5 pb-4 pt-1 space-y-2.5 shrink-0">
        <div className="flex items-center gap-2 rounded-full bg-[#202C33] border border-white/10 px-3.5 py-1.5">
          <ImageIcon className="h-4 w-4 text-white/60 shrink-0" />
          <input
            type="text"
            value={currentItem.caption}
            onChange={(e) => {
              const val = e.target.value;
              updateCurrent((it) => ({ ...it, caption: val }));
            }}
            placeholder="Add a caption..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-white/55 outline-none py-1.5"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#202C33] text-xs font-medium text-white/90">
            <span className="truncate max-w-[180px]">{recipientName}</span>
            {items.length > 1 && (
              <span className="text-[11px] text-emerald-400 font-semibold">
                ({items.length} items{hdEnabled ? ' • HD' : ''})
              </span>
            )}
          </span>

          <button
            type="button"
            disabled={sending}
            onClick={() => void handleFinalSend()}
            aria-label="Send media"
            className="h-12 w-12 rounded-full bg-[#00A884] hover:bg-[#029273] text-white flex items-center justify-center shadow-lg cursor-pointer disabled:opacity-50"
          >
            {sending ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Send className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. Live Camera Capture Modal + AI Image Generator Modal                    */
/* -------------------------------------------------------------------------- */

interface WhatsAppCameraModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCaptured: (item: StagedMediaItem) => void;
}

export const WhatsAppCameraModal: React.FC<WhatsAppCameraModalProps> = ({
  isOpen,
  onClose,
  onCaptured,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const fallbackInputRef = useRef<HTMLInputElement | null>(null);
  const [captureMode, setCaptureMode] = useState<'photo' | 'video'>('photo');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setCameraError(null);
    setBusyMessage(null);
    setIsRecording(false);
    setRecordingSec(0);

    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;

    navigator.mediaDevices
      ?.getUserMedia({
        video: { facingMode },
        audio: captureMode === 'video',
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCameraError('Camera access unavailable here. You can still select or capture a photo or video below.');
        }
      });

    return () => {
      cancelled = true;
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore recorder stop on unmount
        }
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [isOpen, captureMode, facingMode]);

  if (!isOpen) return null;

  const handleSnap = () => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = vid.videoWidth;
    canvas.height = vid.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(vid, 0, 0);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    onCaptured({
      id: createMediaId('cam'),
      kind: 'image',
      sourceKind: 'camera',
      dataUrl,
      mimeType: 'image/jpeg',
      name: `photo_${Date.now()}.jpg`,
      sizeBytes: dataUrl.length,
      caption: '',
      rotation: 0,
      aspect: 'original',
      overlayText: '',
      overlayColor: '#FFFFFF',
      stickers: [],
      strokes: [],
    });
    onClose();
  };

  const stopVideoRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const startVideoRecording = () => {
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') {
      setCameraError('Live video recording unsupported in this browser. Use Device Camera below.');
      return;
    }
    const candidates = [
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9,opus',
      'video/webm',
      'video/mp4',
    ];
    const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    const chunks: Blob[] = [];
    let totalBytes = 0;

    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 950_000, audioBitsPerSecond: 64_000 })
      : new MediaRecorder(stream, { videoBitsPerSecond: 950_000 });
    recorderRef.current = recorder;

    const startedAt = Date.now();
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
        totalBytes += ev.data.size;
        if (totalBytes >= 3_100_000) {
          stopVideoRecording();
        }
      }
    };

    recorder.onstop = () => {
      setIsRecording(false);
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      const finalType = (recorder.mimeType || mimeType || 'video/webm').split(';')[0] || 'video/webm';
      const blob = new Blob(chunks, { type: finalType });
      if (blob.size <= 0) return;
      setBusyMessage('Processing recorded video...');
      const elapsedSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
      void (async () => {
        try {
          const dataUrl = await readBlobAsDataUrl(blob);
          const meta = await extractVideoMetadataAndPoster(dataUrl);
          onCaptured({
            id: createMediaId('camvid'),
            kind: 'video',
            sourceKind: 'camera',
            dataUrl,
            mimeType: finalType.slice(0, 100),
            name: `video_${Date.now()}.${finalType.includes('mp4') ? 'mp4' : 'webm'}`,
            sizeBytes: blob.size,
            caption: '',
            durationSec: meta?.durationSec || elapsedSec,
            width: meta?.width,
            height: meta?.height,
            videoPosterDataUrl: meta?.posterDataUrl,
            rotation: 0,
            aspect: 'original',
            overlayText: '',
            overlayColor: '#FFFFFF',
            stickers: [],
            strokes: [],
          });
          onClose();
        } catch (err) {
          setCameraError(err instanceof Error ? err.message : 'Failed to save recorded video.');
        } finally {
          setBusyMessage(null);
        }
      })();
    };

    setIsRecording(true);
    setRecordingSec(0);
    recorder.start(250);
    timerRef.current = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setRecordingSec(elapsed);
      if (elapsed >= 28) {
        stopVideoRecording();
      }
    }, 300);
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black text-white flex flex-col">
      <input
        ref={fallbackInputRef}
        type="file"
        accept="image/*,video/*"
        capture="environment"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setCameraError(null);
          try {
            if (isVideoFileLike(file)) {
              setBusyMessage('Preparing video...');
              const prepared = await prepareVideoAttachmentFromFile(file, {
                hdEnabled: false,
                onProgress: (pct) => setBusyMessage(`Compressing video... ${pct}%`),
              });
              onCaptured({
                id: createMediaId('camvid'),
                kind: 'video',
                sourceKind: 'camera',
                dataUrl: prepared.dataUrl,
                mimeType: prepared.mimeType,
                name: file.name,
                sizeBytes: prepared.sizeBytes,
                caption: '',
                durationSec: prepared.durationSec,
                width: prepared.width,
                height: prepared.height,
                videoPosterDataUrl: prepared.posterDataUrl,
                rotation: 0,
                aspect: 'original',
                overlayText: '',
                overlayColor: '#FFFFFF',
                stickers: [],
                strokes: [],
              });
              onClose();
            } else {
              const dataUrl = await compressImageToFit(file, { maxDim: 1200, maxDataUrlLength: 340_000 });
              onCaptured({
                id: createMediaId('cam'),
                kind: 'image',
                sourceKind: 'camera',
                dataUrl,
                mimeType: 'image/jpeg',
                name: file.name,
                sizeBytes: dataUrl.length,
                caption: '',
                rotation: 0,
                aspect: 'original',
                overlayText: '',
                overlayColor: '#FFFFFF',
                stickers: [],
                strokes: [],
              });
              onClose();
            }
          } catch (err) {
            setCameraError(err instanceof Error ? err.message : 'Unable to prepare media from camera.');
          } finally {
            setBusyMessage(null);
            e.target.value = '';
          }
        }}
      />
      <div className="p-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close camera"
          className="min-h-[44px] min-w-[44px] rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        {isRecording ? (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-rose-600/90 text-xs font-mono font-bold">
            <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
            <span>
              {formatDurationBadge(recordingSec)} / 0:28
            </span>
          </div>
        ) : (
          <span className="text-sm font-semibold">Camera</span>
        )}

        <div className="flex items-center gap-1.5">
          {!isRecording && !cameraError && (
            <button
              type="button"
              onClick={() => setFacingMode((f) => (f === 'environment' ? 'user' : 'environment'))}
              aria-label="Flip camera"
              className="min-h-[44px] min-w-[44px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => fallbackInputRef.current?.click()}
            className="min-h-[44px] text-xs font-semibold text-[#25D366] px-3 rounded-full bg-white/10 cursor-pointer"
          >
            Device Camera
          </button>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-4 relative">
        {busyMessage ? (
          <div className="text-center space-y-3">
            <Loader2 className="h-8 w-8 animate-spin text-[#25D366] mx-auto" />
            <p className="text-sm font-medium text-white">{busyMessage}</p>
          </div>
        ) : cameraError ? (
          <div className="text-center space-y-4 max-w-xs">
            <p className="text-sm text-white/80">{cameraError}</p>
            <button
              type="button"
              onClick={() => fallbackInputRef.current?.click()}
              className="min-h-[44px] px-5 rounded-full bg-[#00A884] text-sm font-semibold text-white cursor-pointer"
            >
              Capture Photo or Video
            </button>
          </div>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="max-h-full max-w-full rounded-2xl object-contain"
          />
        )}
      </div>

      {!cameraError && !busyMessage && (
        <div className="pb-7 pt-2 flex flex-col items-center gap-3">
          {!isRecording && (
            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-white/10">
              <button
                type="button"
                onClick={() => setCaptureMode('photo')}
                className={`min-h-[36px] px-4 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                  captureMode === 'photo' ? 'bg-white text-slate-950' : 'text-white/75 hover:text-white'
                }`}
              >
                Photo
              </button>
              <button
                type="button"
                onClick={() => setCaptureMode('video')}
                className={`min-h-[36px] px-4 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                  captureMode === 'video' ? 'bg-rose-500 text-white' : 'text-white/75 hover:text-white'
                }`}
              >
                Video
              </button>
            </div>
          )}

          {captureMode === 'photo' ? (
            <button
              type="button"
              onClick={handleSnap}
              aria-label="Take photo"
              className="h-16 w-16 rounded-full border-4 border-white bg-[#00A884] hover:scale-105 transition-transform cursor-pointer"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                if (isRecording) stopVideoRecording();
                else startVideoRecording();
              }}
              aria-label={isRecording ? 'Stop recording video' : 'Start recording video'}
              className="h-16 w-16 rounded-full border-4 border-white flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
            >
              <span
                className={
                  isRecording
                    ? 'h-7 w-7 rounded-md bg-rose-500'
                    : 'h-12 w-12 rounded-full bg-rose-500'
                }
              />
            </button>
          )}
        </div>
      )}
    </div>
  );
};

interface WhatsAppAiImageModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerated: (item: StagedMediaItem) => void;
}

export const WhatsAppAiImageModal: React.FC<WhatsAppAiImageModalProps> = ({
  isOpen,
  onClose,
  onGenerated,
}) => {
  const [prompt, setPrompt] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '3:4' | '4:3' | '16:9'>('1:1');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const headers = await getAuthenticatedHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/ai-image', {
        method: 'POST',
        headers,
        body: JSON.stringify({ prompt: prompt.trim(), aspectRatio }),
      });
      const json = (await res.json()) as { imageDataUrl?: string; mimeType?: string; error?: string };
      if (!res.ok || !json.imageDataUrl) {
        throw new Error(json.error || 'Could not generate AI image.');
      }
      onGenerated({
        id: createMediaId('ai'),
        kind: 'image',
        sourceKind: 'ai',
        dataUrl: json.imageDataUrl,
        mimeType: json.mimeType || 'image/png',
        name: `ai_image_${Date.now()}.png`,
        sizeBytes: json.imageDataUrl.length,
        caption: prompt.trim(),
        rotation: 0,
        aspect: 'original',
        overlayText: '',
        overlayColor: '#FFFFFF',
        stickers: [],
        strokes: [],
      });
      setPrompt('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create AI image.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleGenerate(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-[#222E35] shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-indigo-500" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Create AI image
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-9 w-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#202C33] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={3}
          placeholder="Describe the image you want to create..."
          className="w-full rounded-xl bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-[#2A3942] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-[#00A884] resize-none"
        />

        <div className="flex items-center gap-2">
          {(['1:1', '3:4', '4:3', '16:9'] as const).map((ratio) => (
            <button
              key={ratio}
              type="button"
              onClick={() => setAspectRatio(ratio)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                aspectRatio === ratio
                  ? 'bg-[#00A884] text-white'
                  : 'bg-slate-100 dark:bg-[#202C33] text-slate-600 dark:text-slate-300'
              }`}
            >
              {ratio}
            </button>
          ))}
        </div>

        {error && <p className="text-xs text-rose-500">{error}</p>}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#202C33] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!prompt.trim() || loading}
            className="min-h-[40px] px-5 rounded-xl bg-[#00A884] hover:bg-[#029273] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Generating...' : 'Generate'}
          </button>
        </div>
      </form>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. Poll Composer, Event Composer, Contact Share Picker                     */
/* -------------------------------------------------------------------------- */

export const PollComposerModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onSendPollPayload: (encodedText: string) => Promise<void>;
}> = ({ isOpen, onClose, onSendPollPayload }) => {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [allowMultiple, setAllowMultiple] = useState(true);
  const [sending, setSending] = useState(false);

  if (!isOpen) return null;

  const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
  const canSend = question.trim().length > 0 && cleanOptions.length >= 2 && !sending;

  const handleOptionChange = (idx: number, value: string) => {
    setOptions((prev) => {
      const next = prev.map((v, i) => (i === idx ? value : v));
      if (idx === next.length - 1 && value.trim() && next.length < 6) {
        next.push('');
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSend) return;
    setSending(true);
    try {
      const payload = encodePollPayload({
        id: createMediaId('poll'),
        question: question.trim(),
        options: cleanOptions,
        allowMultiple,
      });
      await onSendPollPayload(payload);
      setQuestion('');
      setOptions(['', '']);
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-[#222E35] shadow-2xl p-5 space-y-4 max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Create poll</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-9 w-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#202C33] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Question
          </label>
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask question"
            className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-[#2A3942] text-sm text-slate-900 dark:text-white outline-none focus:border-[#00A884]"
          />
        </div>

        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400">
            Options
          </label>
          {options.map((opt, idx) => (
            <input
              key={idx}
              type="text"
              value={opt}
              onChange={(e) => handleOptionChange(idx, e.target.value)}
              placeholder={`+ Add option ${idx + 1}`}
              className="w-full min-h-[40px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-[#2A3942] text-sm text-slate-900 dark:text-white outline-none focus:border-[#00A884]"
            />
          ))}
        </div>

        <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
          <span className="text-sm text-slate-700 dark:text-slate-200">
            Allow multiple answers
          </span>
          <input
            type="checkbox"
            checked={allowMultiple}
            onChange={(e) => setAllowMultiple(e.target.checked)}
            className="h-4 w-4 accent-[#00A884]"
          />
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#202C33] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSend}
            className="min-h-[40px] px-5 rounded-xl bg-[#00A884] hover:bg-[#029273] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            {sending ? 'Sending...' : 'Send Poll'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const EventComposerModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onSendEventPayload: (encodedText: string) => Promise<void>;
}> = ({ isOpen, onClose, onSendEventPayload }) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [title, setTitle] = useState('');
  const [dateIso, setDateIso] = useState(todayIso);
  const [timeText, setTimeText] = useState('18:00');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [callLink, setCallLink] = useState(false);
  const [sending, setSending] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || sending) return;
    setSending(true);
    try {
      const payload = encodeEventPayload({
        id: createMediaId('evt'),
        title: title.trim(),
        dateIso,
        timeText,
        location: location.trim(),
        description: description.trim(),
        callLink,
      });
      await onSendEventPayload(payload);
      setTitle('');
      setLocation('');
      setDescription('');
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-[#222E35] shadow-2xl p-5 space-y-3.5"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Create event</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-9 w-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#202C33] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Event name"
          className="w-full min-h-[42px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-[#2A3942] text-sm text-slate-900 dark:text-white outline-none focus:border-[#00A884]"
        />

        <div className="grid grid-cols-2 gap-2.5">
          <input
            type="date"
            value={dateIso}
            onChange={(e) => setDateIso(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-[#2A3942] text-sm text-slate-900 dark:text-white outline-none focus:border-[#00A884]"
          />
          <input
            type="time"
            value={timeText}
            onChange={(e) => setTimeText(e.target.value)}
            className="w-full min-h-[42px] px-3 rounded-xl bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-[#2A3942] text-sm text-slate-900 dark:text-white outline-none focus:border-[#00A884]"
          />
        </div>

        <input
          type="text"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Location (optional)"
          className="w-full min-h-[40px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-[#2A3942] text-sm text-slate-900 dark:text-white outline-none focus:border-[#00A884]"
        />

        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          placeholder="Description (optional)"
          className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-[#2A3942] text-sm text-slate-900 dark:text-white outline-none focus:border-[#00A884] resize-none"
        />

        <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
          <span className="text-sm text-slate-700 dark:text-slate-200">
            Include ClearLine call link
          </span>
          <input
            type="checkbox"
            checked={callLink}
            onChange={(e) => setCallLink(e.target.checked)}
            className="h-4 w-4 accent-[#00A884]"
          />
        </label>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#202C33] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!title.trim() || sending}
            className="min-h-[40px] px-5 rounded-xl bg-[#00A884] hover:bg-[#029273] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            {sending ? 'Sending...' : 'Send Event'}
          </button>
        </div>
      </form>
    </div>
  );
};

export const ContactSharePickerModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  savedContacts: UserContact[];
  peerDirectories: Record<string, UserDirectoryEntry>;
  currentUserId: string;
  onSendContactPayload: (encodedText: string) => Promise<void>;
}> = ({
  isOpen,
  onClose,
  savedContacts,
  peerDirectories,
  currentUserId,
  onSendContactPayload,
}) => {
  const [query, setQuery] = useState('');
  const [sendingUid, setSendingUid] = useState<string | null>(null);

  const combined = useMemo(() => {
    const map = new Map<
      string,
      { uid: string; displayName: string; username?: string; phoneNumber?: string; about?: string }
    >();
    for (const c of savedContacts) {
      if (c.contactUid === currentUserId) continue;
      map.set(c.contactUid, {
        uid: c.contactUid,
        displayName: c.displayName,
        phoneNumber: c.phoneNumber,
      });
    }
    for (const peer of Object.values(peerDirectories)) {
      if (peer.uid === currentUserId) continue;
      const existing = map.get(peer.uid);
      map.set(peer.uid, {
        uid: peer.uid,
        displayName: existing?.displayName || peer.displayName,
        username: peer.username,
        phoneNumber: existing?.phoneNumber,
        about: peer.statusMessage || peer.bio,
      });
    }
    const q = query.trim().toLowerCase();
    return Array.from(map.values()).filter(
      (entry) =>
        !q ||
        entry.displayName.toLowerCase().includes(q) ||
        (entry.username && entry.username.toLowerCase().includes(q)) ||
        (entry.phoneNumber && entry.phoneNumber.includes(q))
    );
  }, [savedContacts, peerDirectories, currentUserId, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-[#222E35] shadow-2xl p-4 space-y-3 max-h-[82dvh] flex flex-col"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">Share contact</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-9 w-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#202C33] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search contacts..."
          className="w-full min-h-[40px] px-3.5 rounded-xl bg-slate-50 dark:bg-[#202C33] border border-slate-200 dark:border-[#2A3942] text-sm text-slate-900 dark:text-white outline-none focus:border-[#00A884]"
        />

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#222E35]">
          {combined.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching contacts available to share.
            </p>
          ) : (
            combined.map((entry) => (
              <button
                key={entry.uid}
                type="button"
                disabled={sendingUid === entry.uid}
                onClick={async () => {
                  setSendingUid(entry.uid);
                  try {
                    await onSendContactPayload(encodeContactCardPayload(entry));
                    onClose();
                  } finally {
                    setSendingUid(null);
                  }
                }}
                className="w-full min-h-[52px] px-2 py-2 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-[#202C33] rounded-xl cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {entry.displayName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {entry.phoneNumber || (entry.username ? `@${entry.username}` : 'ClearLine Contact')}
                  </p>
                </div>
                <span className="min-h-[32px] px-3 rounded-full bg-[#00A884]/15 text-[#00A884] text-xs font-semibold flex items-center shrink-0">
                  {sendingUid === entry.uid ? 'Sending...' : 'Send'}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. Media, Links and Docs Modal + Add To List Modal                         */
/* -------------------------------------------------------------------------- */

export const MediaLinksDocsModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  chatTitle: string;
  messages: DecryptedMessage[];
  onJumpToMessage: (messageId: string) => void;
  onPreviewMedia: (msg: DecryptedMessage) => void;
}> = ({ isOpen, onClose, chatTitle, messages, onJumpToMessage, onPreviewMedia }) => {
  const [tab, setTab] = useState<'media' | 'links' | 'docs'>('media');
  const extracted = useMemo(() => extractMediaLinksDocs(messages), [messages]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-[100dvh] sm:h-[84dvh] sm:rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-[#222E35] shadow-2xl flex flex-col overflow-hidden"
      >
        <header className="px-3 sm:px-4 pt-3 pb-2 border-b border-slate-200 dark:border-[#222E35] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
              {chatTitle}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Media, links and docs
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#202C33] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="grid grid-cols-3 border-b border-slate-200 dark:border-[#222E35] shrink-0">
          {[
            { id: 'media' as const, label: `Media (${extracted.media.length})` },
            { id: 'docs' as const, label: `Docs (${extracted.docs.length})` },
            { id: 'links' as const, label: `Links (${extracted.links.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] text-xs font-bold uppercase tracking-wide border-b-2 cursor-pointer transition-colors ${
                tab === t.id
                  ? 'border-[#00A884] text-[#00A884]'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {tab === 'media' &&
            (extracted.media.length === 0 ? (
              <p className="py-14 text-center text-xs text-slate-500 dark:text-slate-400">
                No shared photos or videos in this chat yet.
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {extracted.media.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onPreviewMedia(m);
                    }}
                    className="relative aspect-square rounded-lg overflow-hidden bg-slate-200 dark:bg-[#202C33] cursor-pointer"
                  >
                    {m.kind === 'image' ? (
                      <img
                        src={m.mediaDataUrl}
                        alt={m.mediaName || 'Shared photo'}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <video
                        src={m.mediaDataUrl}
                        muted
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    )}
                  </button>
                ))}
              </div>
            ))}

          {tab === 'docs' &&
            (extracted.docs.length === 0 ? (
              <p className="py-14 text-center text-xs text-slate-500 dark:text-slate-400">
                No shared documents in this chat yet.
              </p>
            ) : (
              <div className="space-y-2">
                {extracted.docs.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-[#222E35] bg-slate-50 dark:bg-[#202C33]/50 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="h-5 w-5 text-violet-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {doc.mediaName || 'Document'}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {new Date(doc.createdAtMs).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onJumpToMessage(doc.id);
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-[#2A3942] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Show
                      </button>
                      {doc.mediaDataUrl && (
                        <a
                          href={doc.mediaDataUrl}
                          download={doc.mediaName || 'document'}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#00A884] text-white text-xs font-semibold flex items-center"
                        >
                          Save
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ))}

          {tab === 'links' &&
            (extracted.links.length === 0 ? (
              <p className="py-14 text-center text-xs text-slate-500 dark:text-slate-400">
                No links shared in this chat yet.
              </p>
            ) : (
              <div className="space-y-2">
                {extracted.links.map((lk) => (
                  <div
                    key={lk.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-[#222E35] bg-slate-50 dark:bg-[#202C33]/50 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Link2 className="h-4 w-4 text-[#00A884] shrink-0" />
                      <div className="min-w-0">
                        <a
                          href={lk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold text-[#00A884] hover:underline truncate block"
                        >
                          {lk.url}
                        </a>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {lk.contextText}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onJumpToMessage(lk.messageId);
                      }}
                      aria-label="Jump to message"
                      className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-[#2A3942] text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Jump
                    </button>
                  </div>
                ))}
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};

export const AddToListModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  peerName: string;
  availableLists: string[];
  selectedTags: string[];
  onSaveTags: (tags: string[]) => Promise<void>;
}> = ({ isOpen, onClose, peerName, availableLists, selectedTags, onSaveTags }) => {
  const [tags, setTags] = useState<string[]>(selectedTags);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTags(selectedTags);
    }
  }, [isOpen, selectedTags]);

  if (!isOpen) return null;

  const mergedOptions = Array.from(new Set([...DEFAULT_CONTACT_LIST_TAGS, ...availableLists, ...tags]));

  const toggleTag = (tag: string) => {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#111B21] border border-slate-200 dark:border-[#222E35] shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Add to list</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{peerName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-9 w-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-[#202C33] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-1.5 max-h-60 overflow-y-auto">
          {mergedOptions.map((tag) => {
            const checked = tags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl flex items-center justify-between text-left hover:bg-slate-100 dark:hover:bg-[#202C33] cursor-pointer"
              >
                <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
                  {tag}
                </span>
                <span
                  className={`h-5 w-5 rounded-md border flex items-center justify-center ${
                    checked
                      ? 'bg-[#00A884] border-[#00A884] text-white'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {checked && <Check className="h-3.5 w-3.5" />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#202C33] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={async () => {
              setSaving(true);
              try {
                await onSaveTags(tags);
                onClose();
              } finally {
                setSaving(false);
              }
            }}
            className="min-h-[40px] px-5 rounded-xl bg-[#00A884] hover:bg-[#029273] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
};
