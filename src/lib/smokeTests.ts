import assert from 'node:assert/strict';
import { Timestamp } from 'firebase/firestore';
import {
  computeSafetyFingerprint,
  createDeviceTransferCode,
  decryptIdentityKeyWithPassphrase,
  decryptMediaChunks,
  decryptPayload,
  encryptIdentityKeyWithPassphrase,
  encryptMediaChunks,
  encryptPayload,
  generateRoomKey,
  redeemDeviceTransferCode,
  splitStringIntoChunks,
  unwrapRoomKey,
  wrapRoomKeyForMember,
} from './crypto';
import { sanitizeSafeExternalUrl, sanitizeSafeImageSrc } from './urlSafety';
import { translateUiKey } from './i18n';
import {
  PRESENCE_STALE_MS,
  resolveEffectivePresence,
  canViewerSeeLastSeen,
  canViewerSeeOnlineStatus,
  detectPresenceTransitionAlert,
  formatPeerLastSeenLabel,
} from './presence';
import { buildOsmDirectionsUrl, buildOsmEmbedUrl } from './geolocation';
import {
  ANNOUNCEMENT_TEMPLATES,
  buildCsvDocument,
  escapeCsvCell,
  TICKET_CANNED_REPLIES,
  WORKSPACE_POLICY_PRESETS,
} from './adminUtils';
import {
  createClientMessageId,
  resolveChatDisplayTitle,
  resolveSenderDisplayName,
} from './chatDisplay';

async function generateTestEcdhPair() {
  const pair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveKey', 'deriveBits']
  );
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const privateKeyJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  return { pair, publicKeyJwk, privateKeyJwk };
}

async function runTests() {
  console.log('Running ClearLine E2EE & Key Backup smoke tests...');

  // 1. Safety fingerprint determinism & grouping (6 groups of 5 digits)
  const alice = await generateTestEcdhPair();
  const bob = await generateTestEcdhPair();
  const fp1 = await computeSafetyFingerprint(alice.publicKeyJwk);
  const fp2 = await computeSafetyFingerprint(alice.publicKeyJwk);
  const fpBob = await computeSafetyFingerprint(bob.publicKeyJwk);
  assert.equal(fp1, fp2, 'Safety fingerprint must be deterministic');
  assert.notEqual(fp1, fpBob, 'Distinct keys must produce distinct fingerprints');
  assert.match(fp1, /^(\d{5} ){5}\d{5}$/, 'Safety fingerprint must format as 6x5 digits');
  console.log('✓ Safety fingerprint generation passed');

  // 2. PBKDF2-SHA256 cloud key backup & passphrase recovery
  const passphrase = 'ClearLine-Strong-Passphrase!2026';
  const backup = await encryptIdentityKeyWithPassphrase(
    alice.privateKeyJwk,
    alice.publicKeyJwk,
    fp1,
    passphrase,
    'Office passphrase'
  );
  assert.equal(backup.kdf, 'PBKDF2-SHA256');
  assert.ok(backup.iterations >= 250000);
  const recoveredPrivJwk = await decryptIdentityKeyWithPassphrase(backup, passphrase);
  assert.equal(recoveredPrivJwk.d, alice.privateKeyJwk.d, 'Recovered private key must match');
  await assert.rejects(
    () => decryptIdentityKeyWithPassphrase(backup, 'wrong-passphrase-123'),
    /Incorrect backup passphrase/
  );
  console.log('✓ Cloud key backup PBKDF2 passphrase round-trip passed');

  // 3. 6-digit PIN device transfer code (CLKEY1:...)
  const transferCode = await createDeviceTransferCode(
    alice.privateKeyJwk,
    alice.publicKeyJwk,
    fp1,
    '482910'
  );
  assert.ok(transferCode.startsWith('CLKEY1:'));
  const redeemed = await redeemDeviceTransferCode(transferCode, '482910');
  assert.equal(redeemed.safetyFingerprint, fp1);
  assert.equal(redeemed.privateKeyJwk.d, alice.privateKeyJwk.d);
  await assert.rejects(
    () => redeemDeviceTransferCode(transferCode, '000000'),
    /Incorrect backup passphrase/
  );
  console.log('✓ 6-digit PIN device transfer round-trip passed');

  // 4. Pairwise ECDH room key wrap/unwrap + AES-GCM message round-trip
  const roomKey = await generateRoomKey();
  const wrappedForBob = await wrapRoomKeyForMember(roomKey, alice.pair.privateKey, bob.publicKeyJwk);
  const unwrappedByBob = await unwrapRoomKey(
    wrappedForBob.ciphertext,
    wrappedForBob.iv,
    alice.publicKeyJwk,
    bob.pair.privateKey
  );
  const samplePayload = {
    text: 'Encrypted E2EE verification test 🔒✨',
    forwarded: false,
  };
  const encryptedMsg = await encryptPayload(roomKey, samplePayload);
  const decryptedMsg = await decryptPayload(unwrappedByBob, encryptedMsg.ciphertext, encryptedMsg.iv);
  assert.equal(decryptedMsg.text, samplePayload.text);
  console.log('✓ Pairwise ECDH room key exchange & AES-GCM payload round-trip passed');

  // 5. Large chunked encrypted media round-trip (multiple 300k chunks <= 450k Firestore rule limit)
  const syntheticMedia = `data:image/jpeg;base64,${'A'.repeat(720000)}`;
  const rawParts = splitStringIntoChunks(syntheticMedia, 300000);
  assert.equal(rawParts.length, 3, '720 KB payload should split into 3 chunks of <= 300k chars');
  const encryptedChunks = await encryptMediaChunks(roomKey, syntheticMedia, 300000);
  assert.equal(encryptedChunks.length, 3);
  for (const chunk of encryptedChunks) {
    assert.ok(
      chunk.ciphertext.length <= 450000,
      `Chunk ${chunk.index} ciphertext length (${chunk.ciphertext.length}) exceeds 450k rule ceiling`
    );
  }
  const assembledMedia = await decryptMediaChunks(unwrappedByBob, [...encryptedChunks].reverse());
  assert.equal(assembledMedia, syntheticMedia, 'Reassembled chunked media must match byte-for-byte');
  console.log('✓ Multi-chunk encrypted media split/decrypt passed');

  // 6. E2EE Sticker payload round-trip
  const stickerPayload = {
    text: 'Sticker: Wave Hi',
    sticker: { id: 'wave_hi', packId: 'greetings', label: 'Wave Hi' },
  };
  const encryptedSticker = await encryptPayload(roomKey, stickerPayload);
  const decryptedSticker = await decryptPayload(
    unwrappedByBob,
    encryptedSticker.ciphertext,
    encryptedSticker.iv
  );
  assert.deepEqual(decryptedSticker.sticker, stickerPayload.sticker);
  console.log('✓ Encrypted sticker payload round-trip passed');

  // 7. URL & image XSS sanitization checks
  assert.equal(sanitizeSafeExternalUrl('https://clearline.app/docs?a=1'), 'https://clearline.app/docs?a=1');
  assert.equal(sanitizeSafeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeSafeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(
    sanitizeSafeImageSrc('data:image/jpeg;base64,/9j/4AAQSkZJRg=='),
    'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
  );
  assert.equal(
    sanitizeSafeImageSrc('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+'),
    null
  );
  assert.equal(translateUiKey('en-US', 'unreadFilter'), 'Unread');
  assert.equal(translateUiKey('es-ES', 'unreadFilter'), 'No leídos');
  assert.equal(translateUiKey('xx-ZZ', 'unreadFilter'), 'Unread');
  console.log('✓ External URL, raster image sanitization & UI translation checks passed');

  // 8. Presence staleness, online visibility & last-seen label formatting
  const baseNow = new Date(2026, 11, 13, 15, 30, 0).getTime();
  assert.equal(
    resolveEffectivePresence({ presence: 'online', updatedAt: baseNow - 15_000 }, baseNow),
    'online'
  );
  assert.equal(
    resolveEffectivePresence(
      { presence: 'online', updatedAt: baseNow - PRESENCE_STALE_MS - 1_000 },
      baseNow
    ),
    'offline',
    'Stale online heartbeat must resolve to offline'
  );
  assert.equal(
    resolveEffectivePresence(
      { presence: 'away', updatedAt: baseNow - PRESENCE_STALE_MS - 5_000 },
      baseNow
    ),
    'offline',
    'Stale away heartbeat must resolve to offline'
  );
  assert.equal(
    resolveEffectivePresence({ presence: 'offline', updatedAt: baseNow }, baseNow),
    'offline'
  );

  assert.equal(
    canViewerSeeOnlineStatus(
      { uid: 'peer1', presence: 'online', onlineVisibility: 'contacts' },
      'viewer1',
      { isSavedContact: true }
    ),
    true
  );
  assert.equal(
    canViewerSeeOnlineStatus(
      { uid: 'peer1', presence: 'online', onlineVisibility: 'contacts' },
      'viewer1',
      { isSavedContact: false }
    ),
    false
  );
  assert.equal(
    canViewerSeeOnlineStatus(
      {
        uid: 'peer1',
        presence: 'online',
        onlineVisibility: 'specific',
        onlineVisibleUids: ['viewer2'],
      },
      'viewer1'
    ),
    false
  );
  assert.equal(
    canViewerSeeOnlineStatus(
      { uid: 'peer1', presence: 'online', onlineVisibility: 'nobody' },
      'viewer1',
      { isSavedContact: true }
    ),
    false
  );

  const staleLabel = formatPeerLastSeenLabel(
    {
      uid: 'peer1',
      presence: 'online',
      onlineVisibility: 'contacts',
      updatedAt: baseNow - PRESENCE_STALE_MS - 60_000,
    },
    'viewer1',
    'en-US',
    baseNow,
    { isSavedContact: true }
  );
  assert.ok(staleLabel.startsWith('last seen today at '), `Unexpected label: ${staleLabel}`);

  const hiddenLabel = formatPeerLastSeenLabel(
    {
      uid: 'peer1',
      presence: 'online',
      onlineVisibility: 'contacts',
      updatedAt: baseNow,
    },
    'viewer1',
    'en-US',
    baseNow,
    { isSavedContact: false }
  );
  assert.equal(hiddenLabel, '');

  // 'except' contact exclusion + onlineShareMode: 'everyone' vs 'same_as_last_seen'
  assert.equal(
    canViewerSeeLastSeen(
      {
        uid: 'peer1',
        presence: 'online',
        onlineVisibility: 'except',
        onlineExceptUids: ['viewer2'],
      },
      'viewer1',
      { isSavedContact: true }
    ),
    true
  );
  assert.equal(
    canViewerSeeLastSeen(
      {
        uid: 'peer1',
        presence: 'online',
        onlineVisibility: 'except',
        onlineExceptUids: ['viewer2'],
      },
      'viewer2',
      { isSavedContact: true }
    ),
    false
  );
  assert.equal(
    canViewerSeeOnlineStatus(
      {
        uid: 'peer1',
        presence: 'online',
        onlineVisibility: 'nobody',
        onlineShareMode: 'everyone',
      },
      'viewer1'
    ),
    true,
    'onlineShareMode everyone should expose live online badge even when last seen is hidden'
  );
  assert.equal(
    formatPeerLastSeenLabel(
      {
        uid: 'peer1',
        presence: 'offline',
        onlineVisibility: 'nobody',
        onlineShareMode: 'everyone',
        updatedAt: baseNow,
      },
      'viewer1',
      'en-US',
      baseNow
    ),
    '',
    'Hidden last seen must still hide offline timestamp even when onlineShareMode is everyone'
  );
  console.log('✓ Presence staleness, contact visibility & last-seen formatting checks passed');

  // 9. Location map embed & directions URL generation
  const embedUrl = buildOsmEmbedUrl(37.7749, -122.4194, 0.01);
  assert.ok(embedUrl.includes('openstreetmap.org/export/embed.html'));
  assert.ok(embedUrl.includes('marker=37.77490%2C-122.41940'));
  const dirsUrl = buildOsmDirectionsUrl(37.7749, -122.4194);
  assert.equal(dirsUrl, 'https://www.openstreetmap.org/directions?to=37.7749%2C-122.4194');
  console.log('✓ Location embed & directions URL checks passed');

  // 10. Admin utility CSV escaping (formula injection prevention) & presets
  assert.equal(escapeCsvCell('normal text'), '"normal text"');
  assert.equal(escapeCsvCell('quoted "hello", world'), '"quoted ""hello"", world"');
  assert.equal(escapeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(escapeCsvCell('+1234'), `"'${'+1234'}"`);
  assert.equal(escapeCsvCell('-admin'), `"'${'-admin'}"`);
  assert.equal(escapeCsvCell('@user'), `"'${'@user'}"`);
  const csvDoc = buildCsvDocument(['Name', 'Note'], [['Alice', '=1+1']]);
  assert.equal(csvDoc, `"Name","Note"\n"Alice","'=1+1"`);
  assert.ok(WORKSPACE_POLICY_PRESETS.length >= 3);
  assert.ok(WORKSPACE_POLICY_PRESETS.every((p) => p.apply('2.5.0').latestVersion === '2.5.0'));
  assert.ok(TICKET_CANNED_REPLIES.length >= 3);
  assert.ok(ANNOUNCEMENT_TEMPLATES.length >= 3);
  console.log('✓ Admin CSV sanitization, policy presets & template checks passed');

  // 11. Reverse-timestamp client message ID ordering & DM display name resolution
  const olderId = createClientMessageId('m', baseNow - 5_000);
  const newerId = createClientMessageId('m', baseNow);
  assert.ok(
    newerId < olderId,
    'Newer message IDs must sort lexicographically before older message IDs for limit() queries'
  );
  const asymmetricDm = {
    id: 'dm_alice_bob',
    type: 'direct' as const,
    title: 'Alice',
    memberUids: ['uid_alice', 'uid_bob'],
  };
  assert.equal(
    resolveChatDisplayTitle(asymmetricDm, 'uid_alice', {
      currentUserDisplayName: 'Alice',
      peerDirectories: {
        uid_bob: {
          uid: 'uid_bob',
          displayName: 'Bob Builder',
          publicKeyJwk: {} as JsonWebKey,
          safetyFingerprint: '00000',
          presence: 'online',
          verifiedBadge: true,
          updatedAt: Timestamp.fromMillis(baseNow),
        },
      },
    }),
    'Bob Builder',
    'Direct chat must resolve live peer directory name instead of stale self-matching chat.title'
  );
  assert.equal(
    resolveChatDisplayTitle(asymmetricDm, 'uid_alice', {
      currentUserDisplayName: 'Alice',
    }),
    'Direct Chat',
    'Direct chat must fall back safely instead of displaying the viewer own name'
  );
  assert.equal(
    resolveSenderDisplayName('uid_bob', 'Old Name', 'uid_alice', {
      uid_bob: {
        uid: 'uid_bob',
        displayName: 'Bob Builder',
        publicKeyJwk: {} as JsonWebKey,
        safetyFingerprint: '00000',
        presence: 'online',
        updatedAt: Timestamp.fromMillis(baseNow),
      },
    }),
    'Bob Builder'
  );
  console.log('✓ Reverse-timestamp IDs & peer display title resolution checks passed');

  // 12. Presence online/offline transition alert detection & privacy checks
  const peerOnlineEntry = {
    uid: 'peer_watch_1',
    displayName: 'Sarah Connor',
    publicKeyJwk: {} as JsonWebKey,
    safetyFingerprint: '00000',
    presence: 'online' as const,
    onlineVisibility: 'everyone' as const,
    updatedAt: baseNow,
  };
  const peerOfflineEntry = {
    ...peerOnlineEntry,
    presence: 'offline' as const,
  };

  assert.equal(
    detectPresenceTransitionAlert({
      prevPresence: undefined,
      nextEntry: peerOnlineEntry,
      viewerUid: 'viewer_1',
      isSavedContact: true,
      isWatchedOrSubscribed: true,
      notifyOnOnline: true,
      notifyOnOffline: true,
      nowMs: baseNow,
    }).event,
    null,
    'Initial hydration without prevPresence must not emit an alert'
  );
  assert.equal(
    detectPresenceTransitionAlert({
      prevPresence: 'offline',
      nextEntry: peerOnlineEntry,
      viewerUid: 'viewer_1',
      isSavedContact: true,
      isWatchedOrSubscribed: true,
      notifyOnOnline: true,
      notifyOnOffline: true,
      nowMs: baseNow,
    }).event,
    'came_online',
    'Transition offline -> online for watched peer must emit came_online'
  );
  assert.equal(
    detectPresenceTransitionAlert({
      prevPresence: 'online',
      nextEntry: peerOfflineEntry,
      viewerUid: 'viewer_1',
      isSavedContact: true,
      isWatchedOrSubscribed: true,
      notifyOnOnline: true,
      notifyOnOffline: true,
      nowMs: baseNow,
    }).event,
    'went_offline',
    'Transition online -> offline for watched peer must emit went_offline'
  );
  assert.equal(
    detectPresenceTransitionAlert({
      prevPresence: 'online',
      nextEntry: { ...peerOnlineEntry, updatedAt: baseNow - PRESENCE_STALE_MS - 2000 },
      viewerUid: 'viewer_1',
      isSavedContact: true,
      isWatchedOrSubscribed: true,
      notifyOnOnline: true,
      notifyOnOffline: true,
      nowMs: baseNow,
    }).event,
    'went_offline',
    'Stale heartbeat resolving from online -> offline must emit went_offline'
  );
  assert.equal(
    detectPresenceTransitionAlert({
      prevPresence: 'offline',
      nextEntry: peerOnlineEntry,
      viewerUid: 'viewer_1',
      isSavedContact: true,
      isWatchedOrSubscribed: false,
      notifyOnOnline: true,
      notifyOnOffline: true,
      nowMs: baseNow,
    }).event,
    null,
    'Non-watched peer must not emit transition alerts'
  );
  assert.equal(
    detectPresenceTransitionAlert({
      prevPresence: 'offline',
      nextEntry: { ...peerOnlineEntry, onlineVisibility: 'nobody' },
      viewerUid: 'viewer_1',
      isSavedContact: true,
      isWatchedOrSubscribed: true,
      notifyOnOnline: true,
      notifyOnOffline: true,
      nowMs: baseNow,
    }).event,
    null,
    'Peer with hidden presence privacy must not emit came_online alerts'
  );
  assert.equal(
    detectPresenceTransitionAlert({
      prevPresence: 'offline',
      nextEntry: peerOnlineEntry,
      viewerUid: 'viewer_1',
      isSavedContact: true,
      isWatchedOrSubscribed: true,
      notifyOnOnline: false,
      notifyOnOffline: true,
      nowMs: baseNow,
    }).event,
    null,
    'Respects disabled notifyOnOnline preference'
  );
  console.log('✓ Online/offline presence transition alert checks passed');

  console.log('All ClearLine smoke tests passed cleanly.');
}

void runTests().catch((err) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});
