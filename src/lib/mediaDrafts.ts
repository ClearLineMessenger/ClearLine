export type MediaAspectPreset = 'original' | '1:1' | '4:5' | '16:9' | '9:16';

export type MediaFilterPreset =
  | 'none'
  | 'vivid'
  | 'noir'
  | 'warm'
  | 'cool'
  | 'vintage'
  | 'dramatic'
  | 'cinema'
  | 'emerald'
  | 'golden'
  | 'mono-high';

export type MediaFrameStyle = 'none' | 'clean' | 'polaroid' | 'dark';

export type MediaOverlayPosition = 'top' | 'center' | 'bottom';

export type MediaOverlayFont = 'sans' | 'serif' | 'mono';

export interface MediaDrawStroke {
  color: string;
  width: number;
  points: { xPct: number; yPct: number }[];
}

export interface MediaStickerItem {
  id: string;
  emoji: string;
  xPct: number;
  yPct: number;
  sizePx: number;
}

export interface ImageEditSettings {
  brightness: number; // 50 - 150 (100 default)
  contrast: number; // 50 - 150 (100 default)
  saturate: number; // 0 - 200 (100 default)
  warmth: number; // 0 - 100 sepia/warm tint
  blur: number; // 0 - 8 px
  vignette: number; // 0 - 80 %
  fade?: number; // 0 - 40 % matte film fade
  zoom?: number; // 100 - 200 %
  panX?: number; // -50 - 50 %
  panY?: number; // -50 - 50 %
  roundedPx?: number; // 0 - 48 px
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  aspect: MediaAspectPreset;
  filterPreset: MediaFilterPreset;
  frameStyle: MediaFrameStyle;
  overlayText: string;
  overlayColor: string;
  overlayPos: MediaOverlayPosition;
  overlaySizePx: number;
  overlayBg?: boolean;
  overlayFont?: MediaOverlayFont;
  drawStrokes?: MediaDrawStroke[];
  stickers?: MediaStickerItem[];
  qualityPct: number; // 45 - 94
  maxDimPx: 640 | 960 | 1280 | 1920;
}

export interface VideoEditSettings {
  trimStartSec: number;
  trimEndSec: number;
  playbackRate: 0.5 | 1 | 1.25 | 1.5 | 2;
  mutedAudio: boolean;
  filterPreset: MediaFilterPreset;
  brightness: number;
  contrast: number;
  saturate: number;
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  overlayText: string;
  overlayColor: string;
  overlayPos: MediaOverlayPosition;
  overlayBg?: boolean;
  overlayFont?: MediaOverlayFont;
  stickers?: MediaStickerItem[];
  exportPreset: 'standard' | 'compact';
}

export type DraftTargetDestination = 'post' | 'status' | 'chat';

export interface MediaDraftItem {
  id: string;
  kind: 'image' | 'video';
  title: string;
  caption: string;
  category?: string;
  locationLabel?: string;
  sourceDataUrl: string;
  editedDataUrl?: string;
  posterDataUrl?: string;
  mediaMimeType: string;
  mediaSize?: number;
  durationSec?: number;
  imageEdits: ImageEditSettings;
  videoEdits: VideoEditSettings;
  targetDestination: DraftTargetDestination;
  targetChatId?: string;
  createdAtMs: number;
  updatedAtMs: number;
  lastPublishedAtMs?: number;
}

export const DEFAULT_IMAGE_EDITS: ImageEditSettings = {
  brightness: 100,
  contrast: 100,
  saturate: 100,
  warmth: 0,
  blur: 0,
  vignette: 0,
  fade: 0,
  zoom: 100,
  panX: 0,
  panY: 0,
  roundedPx: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
  aspect: 'original',
  filterPreset: 'none',
  frameStyle: 'none',
  overlayText: '',
  overlayColor: '#ffffff',
  overlayPos: 'bottom',
  overlaySizePx: 26,
  overlayBg: true,
  overlayFont: 'sans',
  drawStrokes: [],
  stickers: [],
  qualityPct: 86,
  maxDimPx: 1280,
};

export const DEFAULT_VIDEO_EDITS: VideoEditSettings = {
  trimStartSec: 0,
  trimEndSec: 30,
  playbackRate: 1,
  mutedAudio: false,
  filterPreset: 'none',
  brightness: 100,
  contrast: 100,
  saturate: 100,
  rotation: 0,
  flipH: false,
  overlayText: '',
  overlayColor: '#ffffff',
  overlayPos: 'bottom',
  overlayBg: true,
  overlayFont: 'sans',
  stickers: [],
  exportPreset: 'standard',
};

const DRAFTS_DB_NAME = 'clearline_media_drafts_v1';
const DRAFTS_STORE = 'drafts';

function openDraftsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable for media drafts.'));
      return;
    }
    const req = indexedDB.open(DRAFTS_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DRAFTS_STORE)) {
        db.createObjectStore(DRAFTS_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open media drafts store.'));
  });
}

export async function listMediaDrafts(): Promise<MediaDraftItem[]> {
  try {
    const db = await openDraftsDb();
    return await new Promise<MediaDraftItem[]>((resolve, reject) => {
      const tx = db.transaction(DRAFTS_STORE, 'readonly');
      const req = tx.objectStore(DRAFTS_STORE).getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? (req.result as MediaDraftItem[]) : [];
        items.sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveMediaDraft(draft: MediaDraftItem): Promise<void> {
  const db = await openDraftsDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(DRAFTS_STORE, 'readwrite');
    const req = tx.objectStore(DRAFTS_STORE).put(draft);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Failed to save draft.'));
  });
}

export async function deleteMediaDraft(id: string): Promise<void> {
  const db = await openDraftsDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(DRAFTS_STORE, 'readwrite');
    const req = tx.objectStore(DRAFTS_STORE).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Failed to delete draft.'));
  });
}

export async function clearAllMediaDrafts(): Promise<void> {
  const db = await openDraftsDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(DRAFTS_STORE, 'readwrite');
    const req = tx.objectStore(DRAFTS_STORE).clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error('Failed to clear drafts.'));
  });
}

export function buildFilterCssString(opts: {
  filterPreset: MediaFilterPreset;
  brightness: number;
  contrast: number;
  saturate: number;
  warmth?: number;
  blur?: number;
  fade?: number;
}): string {
  let presetFilter = '';
  switch (opts.filterPreset) {
    case 'vivid':
      presetFilter = 'saturate(1.38) contrast(1.12) brightness(1.04)';
      break;
    case 'noir':
      presetFilter = 'grayscale(1) contrast(1.26) brightness(0.98)';
      break;
    case 'warm':
      presetFilter = 'sepia(0.28) saturate(1.24) brightness(1.04)';
      break;
    case 'cool':
      presetFilter = 'hue-rotate(-10deg) saturate(1.1) contrast(1.08) brightness(1.02)';
      break;
    case 'vintage':
      presetFilter = 'sepia(0.42) contrast(0.92) brightness(1.05) saturate(0.86)';
      break;
    case 'dramatic':
      presetFilter = 'contrast(1.32) saturate(0.88) brightness(0.95)';
      break;
    case 'cinema':
      presetFilter = 'contrast(1.18) saturate(1.16) sepia(0.14)';
      break;
    case 'emerald':
      presetFilter = 'hue-rotate(10deg) saturate(1.22) contrast(1.1) brightness(1.02)';
      break;
    case 'golden':
      presetFilter = 'sepia(0.22) saturate(1.34) brightness(1.08) contrast(1.05)';
      break;
    case 'mono-high':
      presetFilter = 'grayscale(1) contrast(1.52) brightness(1.04)';
      break;
    default:
      presetFilter = '';
  }

  const fadeContrastPenalty = opts.fade ? Math.max(0, Math.min(40, opts.fade)) * 0.45 : 0;
  const fadeBrightBoost = opts.fade ? Math.max(0, Math.min(40, opts.fade)) * 0.28 : 0;

  const base = [
    `brightness(${Math.max(40, Math.min(180, opts.brightness + fadeBrightBoost)) / 100})`,
    `contrast(${Math.max(40, Math.min(180, opts.contrast - fadeContrastPenalty)) / 100})`,
    `saturate(${Math.max(0, Math.min(220, opts.saturate)) / 100})`,
    opts.warmth ? `sepia(${Math.max(0, Math.min(100, opts.warmth)) / 100})` : '',
    opts.blur ? `blur(${Math.max(0, Math.min(8, opts.blur))}px)` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return `${presetFilter} ${base}`.trim() || 'none';
}
