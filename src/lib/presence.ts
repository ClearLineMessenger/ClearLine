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

export function canViewerSeeLastSeen(
  entry:
    | Pick<
        UserDirectoryEntry,
        'uid' | 'presence' | 'onlineVisibility' | 'onlineVisibleUids' | 'onlineExceptUids'
      >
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
  if (vis === 'except') {
    if (!options?.isSavedContact) return false;
    return !(Array.isArray(entry.onlineExceptUids) && entry.onlineExceptUids.includes(viewerUid));
  }
  if (vis === 'specific') {
    return Array.isArray(entry.onlineVisibleUids) && entry.onlineVisibleUids.includes(viewerUid);
  }
  return true;
}

export function canViewerSeeOnlineStatus(
  entry:
    | Pick<
        UserDirectoryEntry,
        | 'uid'
        | 'presence'
        | 'onlineVisibility'
        | 'onlineVisibleUids'
        | 'onlineExceptUids'
        | 'onlineShareMode'
      >
    | null
    | undefined,
  viewerUid: string,
  options?: { isSavedContact?: boolean }
): boolean {
  if (!entry) return false;
  if (entry.uid === viewerUid) return true;
  if (entry.onlineShareMode === 'everyone') {
    return true;
  }
  return canViewerSeeLastSeen(entry, viewerUid, options);
}

export function formatPeerLastSeenLabel(
  entry:
    | (Pick<
        UserDirectoryEntry,
        | 'uid'
        | 'presence'
        | 'onlineVisibility'
        | 'onlineVisibleUids'
        | 'onlineExceptUids'
        | 'onlineShareMode'
      > & {
        updatedAt?: { toMillis?: () => number; seconds?: number } | number | null;
      })
    | null
    | undefined,
  viewerUid: string,
  locale = 'en-US',
  nowMs = Date.now(),
  options?: { isSavedContact?: boolean }
): string {
  if (!entry) return '';
  const effectivePresence = resolveEffectivePresence(entry, nowMs);
  if (effectivePresence === 'online' || effectivePresence === 'away') {
    if (!canViewerSeeOnlineStatus(entry, viewerUid, options)) {
      return '';
    }
    return effectivePresence;
  }
  if (!canViewerSeeLastSeen(entry, viewerUid, options)) {
    return '';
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

export type PresenceTransitionAlertKind = 'came_online' | 'went_offline';

export function detectPresenceTransitionAlert(input: {
  prevPresence: UserPresence | 'hidden' | undefined;
  nextEntry:
    | (Pick<
        UserDirectoryEntry,
        | 'uid'
        | 'presence'
        | 'onlineVisibility'
        | 'onlineVisibleUids'
        | 'onlineExceptUids'
        | 'onlineShareMode'
      > & {
        updatedAt?: { toMillis?: () => number; seconds?: number } | number | null;
      })
    | null
    | undefined;
  viewerUid: string;
  isSavedContact: boolean;
  isWatchedOrSubscribed: boolean;
  notifyOnOnline: boolean;
  notifyOnOffline: boolean;
  nowMs?: number;
}): { event: PresenceTransitionAlertKind | null; nextEffective: UserPresence | 'hidden' } {
  const {
    prevPresence,
    nextEntry,
    viewerUid,
    isSavedContact,
    isWatchedOrSubscribed,
    notifyOnOnline,
    notifyOnOffline,
    nowMs = Date.now(),
  } = input;

  if (!nextEntry || !viewerUid || nextEntry.uid === viewerUid) {
    return { event: null, nextEffective: 'hidden' };
  }

  const canSee = canViewerSeeOnlineStatus(nextEntry, viewerUid, { isSavedContact });
  if (!canSee) {
    return { event: null, nextEffective: 'hidden' };
  }

  const nextEffective = resolveEffectivePresence(nextEntry, nowMs);

  // Skip initial hydration or peers not watched/subscribed
  if (!prevPresence || prevPresence === 'hidden' || !isWatchedOrSubscribed) {
    return {
      event: null,
      nextEffective,
    };
  }

  if (prevPresence !== 'online' && nextEffective === 'online' && notifyOnOnline) {
    return { event: 'came_online', nextEffective };
  }

  if (prevPresence !== 'offline' && nextEffective === 'offline' && notifyOnOffline) {
    return { event: 'went_offline', nextEffective };
  }

  return {
    event: null,
    nextEffective,
  };
}

