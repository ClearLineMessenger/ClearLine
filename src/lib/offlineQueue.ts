import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type { OfflineOutboxItem } from '../types/chat';

const OUTBOX_DB = 'clearline_outbox_v1';
const OUTBOX_STORE = 'pending_messages';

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

export async function sendEncryptedMessageBatch(item: OfflineOutboxItem): Promise<void> {
  const batch = writeBatch(db);
  const messageRef = doc(db, 'chats', item.chatId, 'messages', item.clientMessageId);
  const chatRef = doc(db, 'chats', item.chatId);

  const payload: Record<string, unknown> = {
    senderId: item.senderId,
    senderName: (item.senderName || 'ClearLine User').trim().slice(0, 80) || 'ClearLine User',
    memberUids: item.memberUids,
    kind: item.kind,
    ciphertext: item.ciphertext,
    iv: item.iv,
    clientMessageId: item.clientMessageId,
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

  if (Array.isArray(item.encryptedChunks) && item.encryptedChunks.length > 0) {
    for (const chunk of item.encryptedChunks) {
      const chunkRef = doc(
        db,
        'chats',
        item.chatId,
        'messages',
        item.clientMessageId,
        'chunks',
        `chunk_${chunk.index}`
      );
      batch.set(chunkRef, {
        senderId: item.senderId,
        memberUids: item.memberUids,
        index: chunk.index,
        ciphertext: chunk.ciphertext,
        iv: chunk.iv,
      });
    }
  }

  batch.update(chatRef, {
    lastMessageCiphertext: item.previewCiphertext,
    lastMessageIv: item.previewIv,
    lastMessageSenderId: item.senderId,
    lastMessageAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${item.chatId}/messages/${item.clientMessageId}`);
  }
}

export async function flushOfflineOutbox(): Promise<number> {
  if (!navigator.onLine) return 0;
  const pending = await listOfflineMessages();
  let sentCount = 0;
  for (const item of pending) {
    try {
      await sendEncryptedMessageBatch(item);
      await removeOfflineMessage(item.id);
      sentCount++;
    } catch (err) {
      console.warn('Offline outbox flush deferred for', item.id, err);
      break;
    }
  }
  return sentCount;
}
