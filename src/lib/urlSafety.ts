const SAFE_RASTER_DATA_URL_RE =
  /^data:image\/(jpeg|jpg|png|webp|gif)(?:;[a-zA-Z0-9=._-]+)*;base64,[A-Za-z0-9+/=_-]+$/i;

const SAFE_VIDEO_DATA_URL_RE =
  /^data:video\/(mp4|webm|quicktime|ogg)(?:;[a-zA-Z0-9=._-]+)*;base64,[A-Za-z0-9+/=_-]+$/i;

const SAFE_LOCAL_ASSET_PATH_RE =
  /^\/(?:src\/)?assets\/[A-Za-z0-9_./-]+$/;

let clipboardClearTimer: number | null = null;

/**
 * Validates and normalizes an external URL so only http: and https: schemes
 * can ever reach <a href> or window navigation sinks.
 */
export function sanitizeSafeExternalUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export function normalizeProfileMediaDataUrl(value: string): string {
  const trimmed = value.trim();
  const base64Marker = ';base64,';
  const idx = trimmed.toLowerCase().indexOf(base64Marker);
  if (!trimmed.toLowerCase().startsWith('data:') || idx === -1) {
    return trimmed;
  }
  const mimePart = trimmed.slice(5, idx).split(';')[0].trim().toLowerCase();
  const payload = trimmed.slice(idx + base64Marker.length).replace(/\s+/g, '');
  if (!mimePart) return trimmed;
  return `data:${mimePart};base64,${payload}`;
}

export function sanitizeSafeVideoDataUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (SAFE_VIDEO_DATA_URL_RE.test(trimmed)) {
    return trimmed;
  }
  return null;
}

/**
 * Validates an <img src> candidate: allows raster/GIF data URLs, bundled local
 * asset URLs, and http(s) URLs, explicitly rejecting SVG data URLs and scripts.
 */
export function sanitizeSafeImageSrc(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (SAFE_RASTER_DATA_URL_RE.test(trimmed)) {
    return trimmed;
  }
  if (SAFE_LOCAL_ASSET_PATH_RE.test(trimmed) && !trimmed.includes('..')) {
    return trimmed;
  }
  return sanitizeSafeExternalUrl(trimmed);
}

/**
 * Validates any playable avatar or wall-cover media source (raster image, GIF, or short video loop).
 */
export function sanitizeSafeMediaSrc(
  raw?: string | null,
): { kind: 'image' | 'video'; src: string } | null {
  const video = sanitizeSafeVideoDataUrl(raw);
  if (video) return { kind: 'video', src: video };
  const image = sanitizeSafeImageSrc(raw);
  if (image) return { kind: 'image', src: image };
  return null;
}

/**
 * Copies sensitive material (e.g., safety fingerprint, key backup token) and
 * schedules a best-effort clipboard wipe after delayMs when the window stays focused.
 */
export async function copySensitiveTextWithAutoClear(
  text: string,
  delayMs = 45_000,
): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    throw new Error('Clipboard API unavailable');
  }
  await navigator.clipboard.writeText(text);
  if (typeof window === 'undefined') return;
  if (clipboardClearTimer !== null) {
    window.clearTimeout(clipboardClearTimer);
    clipboardClearTimer = null;
  }
  clipboardClearTimer = window.setTimeout(() => {
    clipboardClearTimer = null;
    if (typeof document !== 'undefined' && document.hasFocus()) {
      navigator.clipboard?.writeText('').catch(() => {
        // Ignore clipboard permission errors on background auto-clear
      });
    }
  }, delayMs);
}

/**
 * Scrubs transient ClearLine caches (and optionally wipes device E2EE keys + IndexedDB stores).
 */
export async function scrubLocalDeviceData(opts?: {
  wipeKeys?: boolean;
  onClearCaches?: () => void;
}): Promise<void> {
  opts?.onClearCaches?.();
  if (typeof window === 'undefined') return;

  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k) continue;
      if (opts?.wipeKeys) {
        if (k.startsWith('clearline_') || k.startsWith('clearline-')) {
          keysToRemove.push(k);
        }
      } else if (
        k.startsWith('clearline_last_read_') ||
        k.startsWith('clearline_last_chat_') ||
        k.startsWith('clearline_recent_searches_') ||
        k.startsWith('clearline_pinned_msg_') ||
        k.startsWith('clearline_i18n_pack_')
      ) {
        keysToRemove.push(k);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors
  }

  if (opts?.wipeKeys && typeof indexedDB !== 'undefined') {
    const dbNames = [
      'clearline_keystore_v1',
      'clearline_outbox_v1',
      'clearline_media_drafts_v1',
    ];
    await Promise.all(
      dbNames.map(
        (name) =>
          new Promise<void>((resolve) => {
            try {
              const req = indexedDB.deleteDatabase(name);
              req.onsuccess = () => resolve();
              req.onerror = () => resolve();
              req.onblocked = () => resolve();
            } catch {
              resolve();
            }
          }),
      ),
    );
  }
}
