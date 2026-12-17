import type { ChatRoom, UserDirectoryEntry } from '../types/chat';

const MAX_REVERSE_TIMESTAMP_MS = 9_999_999_999_999;

/**
 * Generates a lexicographically descending-by-time client message ID so
 * Firestore `limit(...)` queries on `chats/{chatId}/messages` always return
 * the newest messages first without requiring extra composite indexes.
 * Note: Always shares the uniform `m_` prefix so forwarded/location/regular
 * messages interleave chronologically under Firestore's `__name__` order.
 */
export function createClientMessageId(prefix: 'm' | 'fwd' | 'loc' = 'm', nowMs = Date.now()): string {
  const safeTag = prefix === 'fwd' ? 'f' : prefix === 'loc' ? 'l' : '';
  const clampedNow = Math.max(0, Math.min(MAX_REVERSE_TIMESTAMP_MS, Math.floor(nowMs)));
  const reverseBase36 = (MAX_REVERSE_TIMESTAMP_MS - clampedNow).toString(36).padStart(9, '0');
  const randomSuffix = Math.random().toString(36).slice(2, 7).padEnd(5, '0');
  return safeTag
    ? `m_${reverseBase36}_${safeTag}_${randomSuffix}`
    : `m_${reverseBase36}_${randomSuffix}`;
}

export function parseTimestampFromClientMessageId(id?: string | null): number | null {
  if (!id || typeof id !== 'string') return null;
  const parts = id.split('_');
  if (parts.length < 3) return null;
  const reverseBase36 = parts[1];
  if (!reverseBase36 || !/^[0-9a-z]{6,12}$/i.test(reverseBase36)) return null;
  const parsed = Number.parseInt(reverseBase36, 36);
  if (!Number.isFinite(parsed)) return null;
  const decoded = MAX_REVERSE_TIMESTAMP_MS - parsed;
  if (!Number.isFinite(decoded) || decoded <= 0 || decoded > MAX_REVERSE_TIMESTAMP_MS) {
    return null;
  }
  return decoded;
}

export function getDirectChatPeerUid(chat: Pick<ChatRoom, 'type' | 'memberUids'>, currentUid?: string): string | undefined {
  if (chat.type !== 'direct' || !currentUid) return undefined;
  return chat.memberUids.find((uid) => uid !== currentUid);
}

export function resolvePeerDirectoryForChat(
  chat: Pick<ChatRoom, 'type' | 'memberUids'>,
  currentUid?: string,
  peerDirectories?: Record<string, UserDirectoryEntry>
): UserDirectoryEntry | undefined {
  const peerUid = getDirectChatPeerUid(chat, currentUid);
  if (!peerUid || !peerDirectories) return undefined;
  return peerDirectories[peerUid];
}

export function resolveChatDisplayTitle(
  chat: Pick<ChatRoom, 'id' | 'type' | 'title' | 'memberUids'>,
  currentUid?: string,
  options?: {
    peerDirectories?: Record<string, UserDirectoryEntry>;
    participantNames?: string[];
    savedContactName?: string;
    currentUserDisplayName?: string;
  }
): string {
  if (chat.type === 'self') {
    return 'Saved Notes (My Devices)';
  }
  if (chat.type === 'group') {
    return chat.title?.trim() || 'Encrypted Group';
  }

  const peerUid = getDirectChatPeerUid(chat, currentUid);
  const liveDirName = peerUid ? options?.peerDirectories?.[peerUid]?.displayName?.trim() : undefined;
  if (liveDirName) return liveDirName;

  const participantName = options?.participantNames?.find((n) => n && n.trim().length > 0)?.trim();
  if (participantName) return participantName;

  const savedName = options?.savedContactName?.trim();
  if (savedName) return savedName;

  const rawTitle = chat.title?.trim();
  const selfName = options?.currentUserDisplayName?.trim();
  if (rawTitle && (!selfName || rawTitle.toLowerCase() !== selfName.toLowerCase())) {
    return rawTitle;
  }

  return 'Direct Chat';
}

export function resolveSenderDisplayName(
  senderId: string,
  fallbackName: string | undefined,
  currentUid?: string,
  peerDirectories?: Record<string, UserDirectoryEntry>,
  currentUserDisplayName?: string
): string {
  if (currentUid && senderId === currentUid) {
    return currentUserDisplayName?.trim() || fallbackName?.trim() || 'You';
  }
  return peerDirectories?.[senderId]?.displayName?.trim() || fallbackName?.trim() || 'Member';
}
