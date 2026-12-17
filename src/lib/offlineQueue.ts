import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, isFirestoreUnavailableError, OperationType } from './firebase';
import type { OfflineOutboxItem } from '../types/chat';

const OUTBOX_DB = 'clearline_outbox_v1';
const OUTBOX_STORE = 'pending_messages';
const CHUNK_BATCH_SIZE = 3;

function openOutboxDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(OUTBOX_DB, 1);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(OUTBOX_STORE)) {
        idb.createObjectStore(OUTBOX_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineMessage(item: OfflineOutboxItem): Promise<void> {
  const idb = await openOutboxDb();
  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(OUTBOX_STORE, 'readwrite');
    const req = tx.objectStore(OUTBOX_STORE).put(item);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function listOfflineMessages(chatId?: string): Promise<OfflineOutboxItem[]> {
  const idb = await openOutboxDb();
  const items = await new Promise<OfflineOutboxItem[]>((resolve, reject) => {
    const tx = idb.transaction(OUTBOX_STORE, 'readonly');
    const req = tx.objectStore(OUTBOX_STORE).getAll();
    req.onsuccess = () => resolve((req.result as OfflineOutboxItem[]) || []);
    req.onerror = () => reject(req.error);
  });
  return items
    .filter((item) => (!chatId ? true : item.chatId === chatId))
    .sort((a, b) => a.createdAtMs - b.createdAtMs);
}

export async function removeOfflineMessage(id: string): Promise<void> {
  const idb = await openOutboxDb();
  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(OUTBOX_STORE, 'readwrite');
    const req = tx.objectStore(OUTBOX_STORE).delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function clearOfflineMessagesForChat(chatId: string): Promise<number> {
  const items = await listOfflineMessages(chatId);
  for (const item of items) {
    await removeOfflineMessage(item.id);
  }
  return items.length;
}

export async function clearAllOfflineOutbox(): Promise<void> {
  const idb = await openOutboxDb();
  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(OUTBOX_STORE, 'readwrite');
    const req = tx.objectStore(OUTBOX_STORE).clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function sendEncryptedMessageBatch(
  item: OfflineOutboxItem,
  onChunkProgress?: (completed: number, total: number) => void
): Promise<void> {
  const messageRef = doc(db, 'chats', item.chatId, 'messages', item.clientMessageId);
  const chatRef = doc(db, 'chats', item.chatId);

  try {
    // Sync memberUids against live chat doc so rule `incoming().memberUids == chat.memberUids` never fails on stale client state
    let effectiveMemberUids = item.memberUids;
    try {
      const chatSnap = await getDoc(chatRef);
      if (chatSnap.exists()) {
        const liveMembers = chatSnap.data()?.memberUids;
        if (Array.isArray(liveMembers) && liveMembers.length > 0 && liveMembers.includes(item.senderId)) {
          effectiveMemberUids = liveMembers;
        }
      }
    } catch {
      // Offline or cached fallback uses queued memberUids
    }

    // Upload large media chunks first in small safe batches so we never hit Firestore's 10MB batch cap
    if (Array.isArray(item.encryptedChunks) && item.encryptedChunks.length > 0) {
      const chunks = item.encryptedChunks;
      for (let start = 0; start < chunks.length; start += CHUNK_BATCH_SIZE) {
        const slice = chunks.slice(start, start + CHUNK_BATCH_SIZE);
        const chunkBatch = writeBatch(db);
        for (const chunk of slice) {
          const chunkRef = doc(
            db,
            'chats',
            item.chatId,
            'messages',
            item.clientMessageId,
            'chunks',
            `chunk_${chunk.index}`
          );
          chunkBatch.set(chunkRef, {
            senderId: item.senderId,
            memberUids: effectiveMemberUids,
            index: chunk.index,
            ciphertext: chunk.ciphertext,
            iv: chunk.iv,
          });
        }
        await chunkBatch.commit();
        onChunkProgress?.(Math.min(chunks.length, start + slice.length), chunks.length);
      }
    }

    const batch = writeBatch(db);
    const payload: Record<string, unknown> = {
      senderId: item.senderId,
      senderName: (item.senderName || 'ClearLine User').trim().slice(0, 80) || 'ClearLine User',
      memberUids: effectiveMemberUids,
      kind: item.kind,
      ciphertext: item.ciphertext,
      iv: item.iv,
      clientMessageId: item.clientMessageId,
      deliveredTo: [],
      readBy: [],
      createdAt: serverTimestamp(),
    };

    if (item.mediaMimeType) payload.mediaMimeType = item.mediaMimeType.slice(0, 100);
    if (item.mediaName) payload.mediaName = item.mediaName.slice(0, 128);
    if (typeof item.mediaSize === 'number' && Number.isFinite(item.mediaSize)) {
      payload.mediaSize = Math.max(0, Math.min(7000000, Math.round(item.mediaSize)));
    }
    if (typeof item.chunkCount === 'number' && item.chunkCount >= 1 && item.chunkCount <= 16) {
      payload.chunkCount = Math.round(item.chunkCount);
    }
    if (item.replyToId) payload.replyToId = item.replyToId;
    if (typeof item.expiresAtMs === 'number' && Number.isFinite(item.expiresAtMs) && item.expiresAtMs > 0) {
      payload.expiresAtMs = Math.round(item.expiresAtMs);
    }

    batch.set(messageRef, payload);
    batch.update(chatRef, {
      lastMessageCiphertext: item.previewCiphertext,
      lastMessageIv: item.previewIv,
      lastMessageSenderId: item.senderId,
      lastMessageDeliveredTo: [],
      lastMessageReadBy: [],
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${item.chatId}/messages/${item.clientMessageId}`);
  }
}

export async function flushOfflineOutbox(
  onItemFailed?: (item: OfflineOutboxItem, reason: string) => void
): Promise<number> {
  if (!navigator.onLine) return 0;
  const pending = await listOfflineMessages();
  let sentCount = 0;
  for (const item of pending) {
    try {
      await sendEncryptedMessageBatch(item);
      await removeOfflineMessage(item.id);
      sentCount++;
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      console.warn('Offline outbox flush error for', item.id, err);
      if (isFirestoreUnavailableError(err) || !navigator.onLine) {
        break;
      }
      onItemFailed?.(item, reason);
      continue;
    }
  }
  return sentCount;
}
