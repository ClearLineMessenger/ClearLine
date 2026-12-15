import type { CallLogEntry } from '../types/chat';

const LOG_KEY_PREFIX = 'clearline_call_log_v1_';
const FAV_KEY_PREFIX = 'clearline_call_favs_v1_';
const MAX_CALL_LOGS = 80;

export function loadCallHistory(uid: string | undefined): CallLogEntry[] {
  if (!uid || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${LOG_KEY_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CallLogEntry =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.chatId === 'string' &&
        typeof item.peerName === 'string' &&
        (item.callMode === 'voice' || item.callMode === 'video') &&
        (item.direction === 'outgoing' || item.direction === 'incoming' || item.direction === 'missed') &&
        typeof item.startedAtMs === 'number'
    );
  } catch {
    return [];
  }
}

export function recordCallLogEntry(uid: string | undefined, entry: CallLogEntry): CallLogEntry[] {
  if (!uid || typeof localStorage === 'undefined') return [];
  const current = loadCallHistory(uid);
  const filtered = current.filter((c) => c.id !== entry.id);
  const next = [entry, ...filtered].slice(0, MAX_CALL_LOGS);
  try {
    localStorage.setItem(`${LOG_KEY_PREFIX}${uid}`, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function clearCallHistory(uid: string | undefined): CallLogEntry[] {
  if (!uid || typeof localStorage === 'undefined') return [];
  try {
    localStorage.removeItem(`${LOG_KEY_PREFIX}${uid}`);
  } catch {
    // Ignore storage errors
  }
  return [];
}

export function loadFavoriteCallUids(uid: string | undefined): string[] {
  if (!uid || typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(`${FAV_KEY_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && x.length > 0)
      : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteCallUid(uid: string | undefined, peerUid: string): string[] {
  if (!uid || !peerUid || typeof localStorage === 'undefined') return [];
  const current = loadFavoriteCallUids(uid);
  const exists = current.includes(peerUid);
  const next = exists ? current.filter((id) => id !== peerUid) : [peerUid, ...current].slice(0, 60);
  try {
    localStorage.setItem(`${FAV_KEY_PREFIX}${uid}`, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}
