import type { UserDirectoryEntry, UserPresence } from '../types/chat';

export const PRESENCE_STALE_MS = 110_000;

export function extractTimestampMillis(
  value: { toMillis?: () => number; seconds?: number } | number | null | undefined
): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (value && typeof value.toMillis === 'function') return value.toMillis();
  if (value && typeof value.seconds === 'number') return value.seconds * 1000;
  return 0;
}

export function resolveEffectivePresence(
  entry:
    | (Pick<UserDirectoryEntry, 'presence'> & {
        updatedAt?: { toMillis?: () => number; seconds?: number } | number | null;
      })
    | null
    | undefined,
  nowMs = Date.now()
): UserPresence {
  if (!entry || !entry.presence || entry.presence === 'offline') {
    return 'offline';
  }
  const seenMs = extractTimestampMillis(entry.updatedAt);
  if (seenMs > 0 && nowMs - seenMs > PRESENCE_STALE_MS) {
    return 'offline';
  }
  return entry.presence;
}

export function canViewerSeeOnlineStatus(
  entry:
    | Pick<UserDirectoryEntry, 'uid' | 'presence' | 'onlineVisibility' | 'onlineVisibleUids'>
    | null
    | undefined,
  viewerUid: string,
  options?: { isSavedContact?: boolean }
): boolean {
  if (!entry) return false;
  if (entry.uid === viewerUid) return true;
  const vis = entry.onlineVisibility || 'everyone';
  if (vis === 'nobody') return false;
  if (vis === 'contacts') {
    return Boolean(options?.isSavedContact);
  }
  if (vis === 'specific') {
    return Array.isArray(entry.onlineVisibleUids) && entry.onlineVisibleUids.includes(viewerUid);
  }
  return true;
}

export function formatPeerLastSeenLabel(
  entry:
    | (Pick<UserDirectoryEntry, 'uid' | 'presence' | 'onlineVisibility' | 'onlineVisibleUids'> & {
        updatedAt?: { toMillis?: () => number; seconds?: number } | number | null;
      })
    | null
    | undefined,
  viewerUid: string,
  locale = 'en-US',
  nowMs = Date.now(),
  options?: { isSavedContact?: boolean }
): string {
  if (!entry || !canViewerSeeOnlineStatus(entry, viewerUid, options)) {
    return '';
  }
  const effectivePresence = resolveEffectivePresence(entry, nowMs);
  if (effectivePresence === 'online') {
    return 'online';
  }
  if (effectivePresence === 'away') {
    return 'away';
  }
  const seenMs = extractTimestampMillis(entry.updatedAt);
  if (!seenMs || seenMs <= 0) {
    return 'offline';
  }
  const seenDate = new Date(seenMs);
  const nowDate = new Date(nowMs);
  const timeStr = seenDate.toLocaleTimeString(locale || 'en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  const startOfToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  const startOfSeenDay = new Date(
    seenDate.getFullYear(),
    seenDate.getMonth(),
    seenDate.getDate()
  ).getTime();
  const dayDiff = Math.round((startOfToday - startOfSeenDay) / 86400000);
  if (dayDiff === 0) {
    return `last seen today at ${timeStr}`;
  }
  if (dayDiff === 1) {
    return `last seen yesterday at ${timeStr}`;
  }
  const dateStr = seenDate.toLocaleDateString(locale || 'en-US', {
    month: 'short',
    day: 'numeric',
  });
  return `last seen ${dateStr} at ${timeStr}`;
}
