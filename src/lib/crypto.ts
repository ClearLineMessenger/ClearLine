import type { DecryptedPayload, EncryptedMediaChunk } from '../types/chat';

const KEYSTORE_DB = 'clearline_keystore_v1';
const KEYSTORE_STORE = 'identity_keys';

interface StoredKeyRecord {
  uid: string;
  privateKey: CryptoKey;
  publicKey: CryptoKey;
  publicKeyJwk: JsonWebKey;
  safetyFingerprint: string;
}

function openKeystore(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(KEYSTORE_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KEYSTORE_STORE)) {
        db.createObjectStore(KEYSTORE_STORE, { keyPath: 'uid' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function computeSafetyFingerprint(jwk: JsonWebKey): Promise<string> {
  const canonical = JSON.stringify({
    crv: jwk.crv ?? 'P-256',
    kty: jwk.kty ?? 'EC',
    x: jwk.x ?? '',
    y: jwk.y ?? '',
  });
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  const bytes = new Uint8Array(digest);
  const digits: string[] = [];
  for (let i = 0; i < 30; i += 5) {
    const chunk =
      ((bytes[i % bytes.length] << 16) |
        (bytes[(i + 1) % bytes.length] << 8) |
        bytes[(i + 2) % bytes.length]) %
      100000;
    digits.push(String(chunk).padStart(5, '0'));
  }
  return digits.join(' ');
}

export async function hashEmailForLookup(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function normalizePhoneNumber(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return '';
  return hasPlus ? `+${digits}` : digits;
}

export async function hashPhoneForLookup(phone: string): Promise<string> {
  const digits = phone.replace(/\D/g, '');
  const normalized = `phone:${digits}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function getOrCreateIdentityKeyPair(uid: string): Promise<StoredKeyRecord> {
  const db = await openKeystore();
  const existing = await new Promise<StoredKeyRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(KEYSTORE_STORE, 'readonly');
    const req = tx.objectStore(KEYSTORE_STORE).get(uid);
    req.onsuccess = () => resolve(req.result as StoredKeyRecord | undefined);
    req.onerror = () => reject(req.error);
  });

  if (existing && existing.privateKey && existing.publicKeyJwk) {
    return existing;
  }

  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey', 'deriveBits']
  );

  const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const sanitizedJwk: JsonWebKey = {
    kty: publicKeyJwk.kty,
    crv: publicKeyJwk.crv,
    x: publicKeyJwk.x,
    y: publicKeyJwk.y,
    ext: true,
  };
  const safetyFingerprint = await computeSafetyFingerprint(sanitizedJwk);

  const record: StoredKeyRecord = {
    uid,
    privateKey: keyPair.privateKey,
    publicKey: keyPair.publicKey,
    publicKeyJwk: sanitizedJwk,
    safetyFingerprint,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(KEYSTORE_STORE, 'readwrite');
    const req = tx.objectStore(KEYSTORE_STORE).put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });

  return record;
}

export async function isIdentityKeyExtractable(uid: string): Promise<boolean> {
  const db = await openKeystore();
  const existing = await new Promise<StoredKeyRecord | undefined>((resolve, reject) => {
    const tx = db.transaction(KEYSTORE_STORE, 'readonly');
    const req = tx.objectStore(KEYSTORE_STORE).get(uid);
    req.onsuccess = () => resolve(req.result as StoredKeyRecord | undefined);
    req.onerror = () => reject(req.error);
  });
  return Boolean(existing?.privateKey?.extractable);
}

export async function exportIdentityPrivateKeyJwk(uid: string): Promise<{
  privateKeyJwk: JsonWebKey;
  publicKeyJwk: JsonWebKey;
  safetyFingerprint: string;
}> {
  const record = await getOrCreateIdentityKeyPair(uid);
  if (!record.privateKey.extractable) {
    throw new Error(
      'This device key was created before cloud backup support and cannot be exported directly. Upgrade your key first.'
    );
  }
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', record.privateKey);
  return {
    privateKeyJwk,
    publicKeyJwk: record.publicKeyJwk,
    safetyFingerprint: record.safetyFingerprint,
  };
}

export async function rotateToExtractableIdentityKeyPair(uid: string): Promise<StoredKeyRecord> {
  const db = await openKeystore();
  const keyPair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey', 'deriveBits']
  );
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const sanitizedJwk: JsonWebKey = {
    kty: publicKeyJwk.kty,
    crv: publicKeyJwk.crv,
    x: publicKeyJwk.x,
    y: publicKeyJwk.y,
    ext: true,
  };
  const safetyFingerprint = await computeSafetyFingerprint(sanitizedJwk);
  const record: StoredKeyRecord = {
    uid,
    privateKey: keyPair.privateKey,
    publicKey: keyPair.publicKey,
    publicKeyJwk: sanitizedJwk,
    safetyFingerprint,
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(KEYSTORE_STORE, 'readwrite');
    const req = tx.objectStore(KEYSTORE_STORE).put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
  return record;
}

export async function importIdentityKeyPair(
  uid: string,
  privateKeyJwk: JsonWebKey
): Promise<StoredKeyRecord> {
  const normalizedPrivateJwk: JsonWebKey = {
    kty: privateKeyJwk.kty || 'EC',
    crv: privateKeyJwk.crv || 'P-256',
    x: privateKeyJwk.x,
    y: privateKeyJwk.y,
    d: privateKeyJwk.d,
    ext: true,
  };
  const normalizedPublicJwk: JsonWebKey = {
    kty: normalizedPrivateJwk.kty,
    crv: normalizedPrivateJwk.crv,
    x: normalizedPrivateJwk.x,
    y: normalizedPrivateJwk.y,
    ext: true,
  };

  const privateKey = await crypto.subtle.importKey(
    'jwk',
    normalizedPrivateJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey', 'deriveBits']
  );
  const publicKey = await crypto.subtle.importKey(
    'jwk',
    normalizedPublicJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    []
  );
  const safetyFingerprint = await computeSafetyFingerprint(normalizedPublicJwk);
  const record: StoredKeyRecord = {
    uid,
    privateKey,
    publicKey,
    publicKeyJwk: normalizedPublicJwk,
    safetyFingerprint,
  };
  const db = await openKeystore();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(KEYSTORE_STORE, 'readwrite');
    const req = tx.objectStore(KEYSTORE_STORE).put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
  return record;
}

export const KEY_BACKUP_ITERATIONS = 250000;

async function deriveKeyFromPassphrase(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations = KEY_BACKUP_ITERATIONS
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export interface EncryptedKeyBackupPayload {
  version: number;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  wrappedKeyCiphertext: string;
  publicKeyJwk: JsonWebKey;
  safetyFingerprint: string;
  hint?: string;
}

export async function encryptIdentityKeyWithPassphrase(
  privateKeyJwk: JsonWebKey,
  publicKeyJwk: JsonWebKey,
  safetyFingerprint: string,
  passphrase: string,
  hint?: string
): Promise<EncryptedKeyBackupPayload> {
  if (passphrase.trim().length < 6) {
    throw new Error('Use at least 6 characters for your key backup passphrase.');
  }
  const salt = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(16)));
  const iv = crypto.getRandomValues(new Uint8Array(new ArrayBuffer(12)));
  const aesKey = await deriveKeyFromPassphrase(passphrase, salt, KEY_BACKUP_ITERATIONS);
  const plaintext = new TextEncoder().encode(JSON.stringify(privateKeyJwk));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, plaintext);
  return {
    version: 1,
    kdf: 'PBKDF2-SHA256',
    iterations: KEY_BACKUP_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    wrappedKeyCiphertext: bytesToBase64(new Uint8Array(encrypted)),
    publicKeyJwk,
    safetyFingerprint,
    ...(hint?.trim() ? { hint: hint.trim().slice(0, 120) } : {}),
  };
}

export async function decryptIdentityKeyWithPassphrase(
  backup: Pick<EncryptedKeyBackupPayload, 'iterations' | 'salt' | 'iv' | 'wrappedKeyCiphertext'>,
  passphrase: string
): Promise<JsonWebKey> {
  if (!passphrase) {
    throw new Error('Enter your backup passphrase to decrypt your identity key.');
  }
  const salt = base64ToBytes(backup.salt);
  const iv = base64ToBytes(backup.iv);
  const ciphertext = base64ToBytes(backup.wrappedKeyCiphertext);
  const iterations =
    typeof backup.iterations === 'number' && backup.iterations >= 100000
      ? backup.iterations
      : KEY_BACKUP_ITERATIONS;
  const aesKey = await deriveKeyFromPassphrase(passphrase, salt, iterations);
  try {
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, ciphertext);
    const parsed = JSON.parse(new TextDecoder().decode(decrypted)) as JsonWebKey;
    if (!parsed || !parsed.d || !parsed.x || !parsed.y) {
      throw new Error('Decrypted backup payload is incomplete.');
    }
    return parsed;
  } catch {
    throw new Error('Incorrect backup passphrase or corrupted backup payload.');
  }
}

export async function createDeviceTransferCode(
  privateKeyJwk: JsonWebKey,
  publicKeyJwk: JsonWebKey,
  safetyFingerprint: string,
  pin6: string
): Promise<string> {
  const cleanedPin = pin6.trim();
  if (!/^\d{6}$/.test(cleanedPin)) {
    throw new Error('Enter a 6-digit numeric PIN for device transfer.');
  }
  const wrapped = await encryptIdentityKeyWithPassphrase(
    privateKeyJwk,
    publicKeyJwk,
    safetyFingerprint,
    `CLPIN:${cleanedPin}`
  );
  const jsonBytes = new TextEncoder().encode(JSON.stringify(wrapped));
  return `CLKEY1:${bytesToBase64(jsonBytes)}`;
}

export async function redeemDeviceTransferCode(
  code: string,
  pin6: string
): Promise<{
  privateKeyJwk: JsonWebKey;
  publicKeyJwk: JsonWebKey;
  safetyFingerprint: string;
}> {
  const trimmed = code.trim();
  const cleanedPin = pin6.trim();
  if (!trimmed.startsWith('CLKEY1:')) {
    throw new Error('Invalid transfer code format. Expected a code starting with CLKEY1:.');
  }
  if (!/^\d{6}$/.test(cleanedPin)) {
    throw new Error('Enter the 6-digit PIN paired with this transfer code.');
  }
  const rawJson = new TextDecoder().decode(base64ToBytes(trimmed.slice('CLKEY1:'.length)));
  const parsed = JSON.parse(rawJson) as EncryptedKeyBackupPayload;
  const privateKeyJwk = await decryptIdentityKeyWithPassphrase(parsed, `CLPIN:${cleanedPin}`);
  return {
    privateKeyJwk,
    publicKeyJwk: parsed.publicKeyJwk,
    safetyFingerprint: parsed.safetyFingerprint,
  };
}

export function splitStringIntoChunks(input: string, maxChunkLen = 300000): string[] {
  if (!input) return [];
  const chunks: string[] = [];
  for (let i = 0; i < input.length; i += maxChunkLen) {
    chunks.push(input.slice(i, i + maxChunkLen));
  }
  return chunks;
}

export async function encryptMediaChunks(
  roomKey: CryptoKey,
  mediaDataUrl: string,
  maxChunkLen = 300000
): Promise<EncryptedMediaChunk[]> {
  const parts = splitStringIntoChunks(mediaDataUrl, maxChunkLen);
  if (parts.length > 16) {
    throw new Error('Attachment exceeds maximum 4.8 MB encrypted chunk limit.');
  }
  const result: EncryptedMediaChunk[] = [];
  for (let i = 0; i < parts.length; i += 1) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(parts[i]);
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, roomKey, encoded);
    result.push({
      index: i,
      ciphertext: bytesToBase64(new Uint8Array(encrypted)),
      iv: bytesToBase64(iv),
    });
  }
  return result;
}

export async function decryptMediaChunks(
  roomKey: CryptoKey,
  chunks: EncryptedMediaChunk[]
): Promise<string> {
  const ordered = [...chunks].sort((a, b) => a.index - b.index);
  let assembled = '';
  for (const chunk of ordered) {
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(chunk.iv) },
      roomKey,
      base64ToBytes(chunk.ciphertext)
    );
    assembled += new TextDecoder().decode(decrypted);
  }
  return assembled;
}

export async function generateRoomKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

async function derivePairwiseWrappingKey(
  myPrivateKey: CryptoKey,
  otherPublicKeyJwk: JsonWebKey
): Promise<CryptoKey> {
  const importedPublic = await crypto.subtle.importKey(
    'jwk',
    otherPublicKeyJwk,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    []
  );
  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: importedPublic },
    myPrivateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function wrapRoomKeyForMember(
  roomKey: CryptoKey,
  myPrivateKey: CryptoKey,
  memberPublicKeyJwk: JsonWebKey
): Promise<{ ciphertext: string; iv: string }> {
  const wrappingKey = await derivePairwiseWrappingKey(myPrivateKey, memberPublicKeyJwk);
  const rawRoomKey = await crypto.subtle.exportKey('raw', roomKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, wrappingKey, rawRoomKey);
  return {
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
    iv: bytesToBase64(iv),
  };
}

export async function unwrapRoomKey(
  wrappedCiphertext: string,
  wrappedIv: string,
  senderPublicKeyJwk: JsonWebKey,
  myPrivateKey: CryptoKey
): Promise<CryptoKey> {
  const wrappingKey = await derivePairwiseWrappingKey(myPrivateKey, senderPublicKeyJwk);
  const rawRoomKey = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(wrappedIv) },
    wrappingKey,
    base64ToBytes(wrappedCiphertext)
  );
  return crypto.subtle.importKey('raw', rawRoomKey, { name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptPayload(
  roomKey: CryptoKey,
  payload: DecryptedPayload
): Promise<{ ciphertext: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, roomKey, encoded);
  return {
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
    iv: bytesToBase64(iv),
  };
}

export async function decryptPayload(
  roomKey: CryptoKey,
  ciphertextBase64: string,
  ivBase64: string
): Promise<DecryptedPayload> {
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(ivBase64) },
    roomKey,
    base64ToBytes(ciphertextBase64)
  );
  const parsed = JSON.parse(new TextDecoder().decode(decrypted)) as DecryptedPayload;
  return parsed;
}

interface DecodedImageSource {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  cleanup: () => void;
}

async function decodeImageFile(file: File): Promise<DecodedImageSource> {
  const mimeLower = (file.type || '').toLowerCase();
  if (mimeLower === 'image/svg+xml' || /\.svg$/i.test(file.name || '')) {
    throw new Error('SVG images are blocked for security. Please choose a JPG, PNG, WebP, or GIF image.');
  }
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall back to HTMLImageElement for mobile WebP/JPEG variants or Safari quirks
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      const timer = window.setTimeout(() => {
        reject(new Error('Timed out while reading selected image.'));
      }, 10000);
      el.onload = () => {
        window.clearTimeout(timer);
        resolve(el);
      };
      el.onerror = () => {
        window.clearTimeout(timer);
        reject(new Error('Unsupported or unreadable image format. Try JPG, PNG, or WebP.'));
      };
      el.src = objectUrl;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) {
      throw new Error('Selected image has invalid dimensions.');
    }
    return {
      width: w,
      height: h,
      draw: (ctx, width, height) => ctx.drawImage(img, 0, 0, width, height),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function renderDecodedToJpegDataUrl(
  decoded: DecodedImageSource,
  maxDim: number,
  quality: number
): string {
  const scale = Math.min(1, maxDim / Math.max(decoded.width, decoded.height));
  const width = Math.max(1, Math.round(decoded.width * scale));
  const height = Math.max(1, Math.round(decoded.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  decoded.draw(ctx, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function compressImageToDataUrl(file: File, maxDim = 960, quality = 0.72): Promise<string> {
  const decoded = await decodeImageFile(file);
  try {
    return renderDecodedToJpegDataUrl(decoded, maxDim, quality);
  } finally {
    decoded.cleanup();
  }
}

export async function compressImageToFit(
  file: File,
  options: {
    maxDataUrlLength: number;
    maxDim?: number;
    minDim?: number;
    initialQuality?: number;
    minQuality?: number;
  }
): Promise<string> {
  const {
    maxDataUrlLength,
    maxDim = 1200,
    minDim = 320,
    initialQuality = 0.82,
    minQuality = 0.42,
  } = options;

  const decoded = await decodeImageFile(file);
  try {
    const dimSteps = [
      maxDim,
      Math.max(minDim, Math.round(maxDim * 0.78)),
      Math.max(minDim, Math.round(maxDim * 0.58)),
      minDim,
    ];
    const qualitySteps = [
      initialQuality,
      Math.max(minQuality, Number((initialQuality - 0.14).toFixed(2))),
      Math.max(minQuality, Number((initialQuality - 0.28).toFixed(2))),
      minQuality,
    ];

    let bestAttempt = '';
    for (const dim of Array.from(new Set(dimSteps))) {
      for (const q of Array.from(new Set(qualitySteps))) {
        const candidate = renderDecodedToJpegDataUrl(decoded, dim, q);
        bestAttempt = candidate;
        if (candidate.length <= maxDataUrlLength) {
          return candidate;
        }
      }
    }

    // Final ultra-compact pass if image has extreme high-frequency detail
    const fallbackDim = Math.max(200, Math.round(minDim * 0.75));
    const finalCandidate = renderDecodedToJpegDataUrl(decoded, fallbackDim, 0.36);
    if (finalCandidate.length <= maxDataUrlLength) {
      return finalCandidate;
    }

    if (bestAttempt.length <= maxDataUrlLength) {
      return bestAttempt;
    }
    throw new Error(
      `Image remains too large after compression (${Math.round(finalCandidate.length / 1024)} KB). Please pick a smaller image.`
    );
  } finally {
    decoded.cleanup();
  }
}

export function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error || new Error('Failed to read media file.'));
    reader.readAsDataURL(blob);
  });
}

export function dataUrlToBlob(dataUrl: string, fallbackMime = 'application/octet-stream'): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    return new Blob([], { type: fallbackMime });
  }
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = /^data:([^;,]+)/i.exec(header);
  const mimeType = (mimeMatch?.[1] || fallbackMime).trim() || fallbackMime;
  if (header.includes(';base64')) {
    const bytes = base64ToBytes(body);
    return new Blob([bytes], { type: mimeType });
  }
  return new Blob([decodeURIComponent(body)], { type: mimeType });
}

