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
import {
  normalizeProfileMediaDataUrl,
  sanitizeSafeExternalUrl,
  sanitizeSafeImageSrc,
} from './urlSafety';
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
  parseTimestampFromClientMessageId,
  resolveChatDisplayTitle,
  resolveSenderDisplayName,
} from './chatDisplay';
import {
  buildExportChatTranscript,
  classifyPreviewMediaType,
  encodeContactCardPayload,
  encodeEventPayload,
  encodePollPayload,
  extractMediaLinksDocs,
  formatSidebarChatTimestamp,
  formatSixtyDigitSecurityCode,
  parseContactCardPayload,
  parseEventPayload,
  parsePollPayload,
} from './whatsappChatUtils';
import {
  STICKER_CATALOG,
  STICKER_PACKS,
  getEmojiAnimationClass,
  getStickerById,
  parseSoloEmojiMessage,
} from './stickers';
import { GIF_CATALOG, GIF_CATEGORIES, getGifById } from './animatedGifs';
import {
  calculateAdaptiveVideoBitrate,
  classifyCallSignalQuality,
  tuneOpusAndVideoSdp,
} from '../hooks/useVoiceCall';
import {
  MAX_ENCRYPTED_VIDEO_DATA_URL_LEN,
  MAX_ENCRYPTED_VIDEO_RAW_BYTES,
  calculateTargetVideoBitrate,
  clampVideoTrimRange,
  detectVideoMimeType,
  fitsEncryptedVideoBudget,
  isVideoFileLike,
} from './videoUploadUtils';
import {
  playMessageSentPop,
  playReactionPop,
  playVoiceRecordTone,
} from './notifications';
import {
  MAX_AVATAR_VIDEO_DURATION_SEC,
  clampAvatarPanOffset,
  clampAvatarVideoWindow,
  computeAvatarCropMetrics,
  detectProfileFileKind,
  normalizeQuarterRotation,
} from './avatarCrop';
import {
  applicationServerKeysEqual,
  validateAndDecodeVapidKey,
} from './notifications';
import {
  MAX_CUSTOM_FRAME_DAYS,
  MS_PER_DAY,
  PROFILE_FRAMES,
  clampFrameDurationDays,
  computeFrameExpiryMs,
  formatFrameRemainingLabel,
  isValidProfileFrameId,
  resolveActiveProfileFrame,
} from './profileFrames';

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

  // 13. Animated stickers catalog, solo emoji parser & animation class mapping
  assert.equal(STICKER_PACKS.length, 9, 'Expected 9 sticker packs (including couples, kids, adults)');
  assert.equal(STICKER_CATALOG.length, 56, 'Expected 56 stickers across 9 packs');
  const seenStickerIds = new Set<string>();
  const packIds = new Set(STICKER_PACKS.map((p) => p.id));
  for (const sticker of STICKER_CATALOG) {
    assert.ok(!seenStickerIds.has(sticker.id), `Duplicate sticker id: ${sticker.id}`);
    seenStickerIds.add(sticker.id);
    assert.ok(packIds.has(sticker.packId), `Sticker ${sticker.id} references unknown pack ${sticker.packId}`);
    assert.ok(sticker.label.trim().length > 0 && sticker.caption.trim().length > 0);
    assert.ok(Boolean(sticker.motionStyle), `Sticker ${sticker.id} missing motionStyle`);
    assert.equal(getStickerById(sticker.id)?.id, sticker.id);
  }
  assert.deepEqual(parseSoloEmojiMessage('❤️'), ['❤️']);
  assert.deepEqual(parseSoloEmojiMessage('😂🤣'), ['😂', '🤣']);
  assert.deepEqual(parseSoloEmojiMessage('  🔥  💯   🎉  '), ['🔥', '💯', '🎉']);
  assert.equal(parseSoloEmojiMessage(''), null);
  assert.equal(parseSoloEmojiMessage('   '), null);
  assert.equal(parseSoloEmojiMessage('hello ❤️'), null);
  assert.equal(parseSoloEmojiMessage('😀😁😂🤣'), null, '4 emojis should render as regular bubble text');
  assert.equal(parseSoloEmojiMessage('12345'), null);
  assert.equal(parseSoloEmojiMessage('https://clearline.app'), null);
  assert.equal(getEmojiAnimationClass('❤️'), 'clearline-emoji-heartbeat');
  assert.equal(getEmojiAnimationClass('😂'), 'clearline-emoji-laugh');
  assert.equal(getEmojiAnimationClass('🔥'), 'clearline-emoji-flame');
  assert.equal(getEmojiAnimationClass('🎉'), 'clearline-emoji-celebrate');
  assert.equal(getEmojiAnimationClass('👍'), 'clearline-emoji-bounce');
  assert.equal(getEmojiAnimationClass('💋'), 'clearline-emoji-heartbeat');
  assert.equal(getEmojiAnimationClass('🦄'), 'clearline-emoji-celebrate');
  console.log('✓ Animated stickers catalog & solo emoji animation checks passed');

  // 14. Unified clientMessageId ordering across media tags, GIFs catalog & Opus SDP tuning
  const locOlder = createClientMessageId('loc', baseNow - 10_000);
  const msgNewer = createClientMessageId('m', baseNow - 2_000);
  const fwdNewest = createClientMessageId('fwd', baseNow);
  assert.ok(locOlder.startsWith('m_'));
  assert.ok(msgNewer.startsWith('m_'));
  assert.ok(fwdNewest.startsWith('m_'));
  assert.ok(fwdNewest < msgNewer && msgNewer < locOlder);
  assert.equal(parseTimestampFromClientMessageId(locOlder), baseNow - 10_000);
  assert.equal(parseTimestampFromClientMessageId('legacy_random'), null);

  assert.equal(GIF_CATEGORIES.length, 6);
  assert.ok(GIF_CATALOG.length >= 18);
  const seenGifIds = new Set<string>();
  const gifCatIds = new Set(GIF_CATEGORIES.map((c) => c.id));
  for (const gif of GIF_CATALOG) {
    assert.ok(!seenGifIds.has(gif.id), `Duplicate GIF id: ${gif.id}`);
    seenGifIds.add(gif.id);
    assert.ok(gifCatIds.has(gif.category));
    assert.equal(getGifById(gif.id)?.id, gif.id);
  }

  const rawSdp = [
    'v=0',
    'a=rtpmap:111 opus/48000/2',
    'a=fmtp:111 minptime=10;useinbandfec=0',
  ].join('\r\n');
  const tunedSdp = tuneOpusAndVideoSdp(rawSdp, false);
  assert.ok(tunedSdp.includes('useinbandfec=1'), 'Opus SDP must enforce in-band FEC');
  assert.ok(tunedSdp.includes('usedtx=1'), 'Opus SDP must enable DTX');
  assert.ok(tunedSdp.includes('maxaveragebitrate=64000'), 'Standard Opus bitrate should be 64kbps');
  assert.ok(
    tuneOpusAndVideoSdp(rawSdp, true).includes('maxaveragebitrate=28000'),
    'Data saver Opus bitrate should be 28kbps'
  );
  console.log('✓ Unified clientMessageId, GIF catalog & Opus SDP tuning checks passed');

  // 15. WhatsApp UI utilities: 60-digit safety code symmetry, Poll/Event/Contact codecs, Media/Links/Docs & Export
  const blocksAB = formatSixtyDigitSecurityCode('FP-ALPHA-1234', 'FP-BETA-5678');
  const blocksBA = formatSixtyDigitSecurityCode('FP-BETA-5678', 'FP-ALPHA-1234');
  assert.equal(blocksAB.length, 12);
  assert.ok(blocksAB.every((b) => /^\d{5}$/.test(b)));
  assert.deepEqual(blocksAB, blocksBA, '60-digit security code must be order-independent');

  const pollEncoded = encodePollPayload({
    id: 'p1',
    question: 'Best meetup time?',
    options: ['6 PM', '8 PM', 'Weekend'],
    allowMultiple: true,
  });
  const pollParsed = parsePollPayload(pollEncoded);
  assert.ok(pollParsed);
  assert.equal(pollParsed?.question, 'Best meetup time?');
  assert.deepEqual(pollParsed?.options, ['6 PM', '8 PM', 'Weekend']);
  assert.equal(pollParsed?.allowMultiple, true);
  assert.equal(parsePollPayload('regular chat text'), null);

  const eventEncoded = encodeEventPayload({
    id: 'e1',
    title: 'Project Sync',
    dateIso: '2026-12-20',
    timeText: '18:00',
    location: 'Main Hall',
  });
  const eventParsed = parseEventPayload(eventEncoded);
  assert.equal(eventParsed?.title, 'Project Sync');
  assert.equal(eventParsed?.location, 'Main Hall');

  const cardEncoded = encodeContactCardPayload({
    uid: 'u_peer_1',
    displayName: 'Campfriend',
    phoneNumber: '+15550199',
  });
  const cardParsed = parseContactCardPayload(cardEncoded);
  assert.equal(cardParsed?.displayName, 'Campfriend');
  assert.equal(cardParsed?.phoneNumber, '+15550199');

  const sampleMsgs = [
    {
      id: 'm1',
      clientMessageId: 'cm1',
      chatId: 'c1',
      senderId: 'u1',
      senderName: 'Me',
      kind: 'image' as const,
      text: 'photo.jpg',
      mediaDataUrl: 'data:image/jpeg;base64,AA==',
      mediaName: 'photo.jpg',
      createdAtMs: baseNow - 3000,
      status: 'sent' as const,
    },
    {
      id: 'm2',
      clientMessageId: 'cm2',
      chatId: 'c1',
      senderId: 'u2',
      senderName: 'Campfriend',
      kind: 'text' as const,
      text: 'Check https://example.com/guide right now',
      createdAtMs: baseNow - 2000,
      status: 'sent' as const,
    },
    {
      id: 'm3',
      clientMessageId: 'cm3',
      chatId: 'c1',
      senderId: 'u1',
      senderName: 'Me',
      kind: 'file' as const,
      text: 'spec.pdf',
      mediaDataUrl: 'data:application/pdf;base64,JVBERg==',
      mediaMimeType: 'application/pdf',
      mediaName: 'spec.pdf',
      createdAtMs: baseNow - 1000,
      status: 'sent' as const,
    },
    {
      id: 'm4',
      clientMessageId: 'cm4',
      chatId: 'c1',
      senderId: 'u1',
      senderName: 'Me',
      kind: 'text' as const,
      text: pollEncoded,
      createdAtMs: baseNow,
      status: 'sent' as const,
    },
  ];
  const mld = extractMediaLinksDocs(sampleMsgs);
  assert.equal(mld.media.length, 1);
  assert.equal(mld.links.length, 1);
  assert.equal(mld.links[0].url, 'https://example.com/guide');
  assert.equal(mld.docs.length, 1);

  const exportedTxt = buildExportChatTranscript({
    chatTitle: 'Campfriend',
    messages: sampleMsgs,
    currentUserId: 'u1',
    currentUserName: 'Me',
    peerDirectories: {
      u2: {
        uid: 'u2',
        displayName: 'Campfriend',
        publicKeyJwk: {} as JsonWebKey,
        safetyFingerprint: 'FP-B',
        presence: 'online',
        updatedAt: Timestamp.now(),
      },
    },
  });
  assert.ok(exportedTxt.includes('Campfriend'));
  assert.ok(exportedTxt.includes('[Photo]'));
  assert.ok(exportedTxt.includes('[Document: spec.pdf]'));
  assert.ok(exportedTxt.includes('[Poll: "Best meetup time?"'));
  console.log('✓ WhatsApp 60-digit verification, Polls/Events/Contacts, Media/Links/Docs & Export checks passed');

  // 16. Profile media data URL normalization (strips codec params for Firestore rule matching)
  assert.equal(
    normalizeProfileMediaDataUrl('data:video/webm;codecs=vp8,opus;base64,GkXfo59ChoEBQveBAULygQ=='),
    'data:video/webm;base64,GkXfo59ChoEBQveBAULygQ=='
  );
  assert.equal(
    normalizeProfileMediaDataUrl('data:video/mp4;codecs="avc1.42E01E";base64,AAAA'),
    'data:video/mp4;base64,AAAA'
  );
  assert.equal(
    normalizeProfileMediaDataUrl('preset:emerald'),
    'preset:emerald'
  );
  console.log('✓ Profile media data URL codec normalization checks passed');

  // 17. WhatsApp-style video upload validation, MIME detection, trim clamping & bitrate budget
  assert.equal(isVideoFileLike({ type: 'video/mp4', name: 'clip.mp4' }), true);
  assert.equal(isVideoFileLike({ type: '', name: 'WhatsApp Video 2026.MOV' }), true);
  assert.equal(isVideoFileLike({ type: '', name: 'clip.webm' }), true);
  assert.equal(isVideoFileLike({ type: 'image/jpeg', name: 'photo.jpg' }), false);

  assert.equal(detectVideoMimeType({ type: '', name: 'clip.MOV' }), 'video/quicktime');
  assert.equal(detectVideoMimeType({ type: '', name: 'clip.webm' }), 'video/webm');
  assert.equal(detectVideoMimeType({ type: 'video/mp4', name: 'clip.mp4' }), 'video/mp4');

  assert.equal(fitsEncryptedVideoBudget(MAX_ENCRYPTED_VIDEO_RAW_BYTES), true);
  assert.equal(fitsEncryptedVideoBudget(MAX_ENCRYPTED_VIDEO_RAW_BYTES + 1), false);
  assert.equal(
    fitsEncryptedVideoBudget(2_000_000, MAX_ENCRYPTED_VIDEO_DATA_URL_LEN + 1),
    false
  );

  const clampedTrim = clampVideoTrimRange(60, 5, 55, 45);
  assert.equal(clampedTrim.startSec, 5);
  assert.equal(clampedTrim.endSec, 50);
  assert.equal(clampedTrim.clipDurationSec, 45);

  const shortTrim = clampVideoTrimRange(12, 8, 8.1, 45);
  assert.ok(shortTrim.clipDurationSec >= 0.5);

  const bpsSd = calculateTargetVideoBitrate(15, false);
  const bpsHd = calculateTargetVideoBitrate(15, true);
  assert.ok(bpsHd >= bpsSd);
  assert.ok(bpsSd >= 220_000 && bpsHd <= 1_800_000);
  console.log('✓ Video upload validation, MIME detection, trim & bitrate checks passed');

  // 18. WebRTC call signal classification & adaptive video bitrate profiles
  assert.equal(
    classifyCallSignalQuality({ connectionState: 'connected', rttMs: 42, packetLossPct: 0.2 }),
    'excellent'
  );
  assert.equal(
    classifyCallSignalQuality({ connectionState: 'connected', rttMs: 130, packetLossPct: 0.5 }),
    'good'
  );
  assert.equal(
    classifyCallSignalQuality({ connectionState: 'reconnecting', rttMs: 90, packetLossPct: 0 }),
    'fair'
  );
  assert.equal(
    classifyCallSignalQuality({ connectionState: 'disconnected', rttMs: 80, packetLossPct: 0 }),
    'poor'
  );
  assert.equal(
    classifyCallSignalQuality({ connectionState: 'connected', rttMs: 410, packetLossPct: 0 }),
    'poor'
  );

  const hdProfile = calculateAdaptiveVideoBitrate(false, false);
  const saverProfile = calculateAdaptiveVideoBitrate(true, false);
  const screenProfile = calculateAdaptiveVideoBitrate(false, true);
  assert.equal(hdProfile.maxBitrate, 1_800_000);
  assert.equal(hdProfile.maxFramerate, 30);
  assert.equal(saverProfile.maxBitrate, 420_000);
  assert.equal(screenProfile.maxBitrate, 2_200_000);
  assert.equal(screenProfile.maxFramerate, 15);
  console.log('✓ WebRTC call signal classification & adaptive video bitrate checks passed');

  // 19. WhatsApp sidebar preview classification & Yesterday/today timestamp helpers
  assert.equal(classifyPreviewMediaType('📷 Sunset').kind, 'photo');
  assert.equal(classifyPreviewMediaType('📷 Sunset').label, 'Sunset');
  assert.equal(classifyPreviewMediaType('🎥 Clip').kind, 'video');
  assert.equal(classifyPreviewMediaType('🎤 Voice message (12s)').kind, 'voice');
  assert.equal(classifyPreviewMediaType(pollEncoded).kind, 'poll');
  assert.equal(classifyPreviewMediaType(pollEncoded).label, 'Poll: Best meetup time?');
  assert.equal(classifyPreviewMediaType('Hello world').kind, null);
  assert.equal(
    formatSidebarChatTimestamp(baseNow - 86_400_000, 'en-US', baseNow),
    'Yesterday'
  );
  assert.ok(formatSidebarChatTimestamp(baseNow, 'en-US', baseNow).length > 0);
  console.log('✓ WhatsApp sidebar preview & timestamp checks passed');

  // 20. WhatsApp circular avatar crop metrics, rotation & pan clamping
  assert.equal(normalizeQuarterRotation(450), 90);
  assert.equal(normalizeQuarterRotation(-90), 270);
  const landscapeMetrics = computeAvatarCropMetrics({
    naturalWidth: 1600,
    naturalHeight: 800,
    rotationDeg: 0,
    zoom: 1,
    viewportSize: 280,
  });
  assert.equal(landscapeMetrics.dispHeight, 280);
  assert.equal(landscapeMetrics.dispWidth, 560);
  assert.equal(landscapeMetrics.maxOffsetX, 140);
  assert.equal(landscapeMetrics.maxOffsetY, 0);

  const rotatedMetrics = computeAvatarCropMetrics({
    naturalWidth: 1600,
    naturalHeight: 800,
    rotationDeg: 90,
    zoom: 2,
    viewportSize: 280,
  });
  assert.equal(rotatedMetrics.effWidth, 800);
  assert.equal(rotatedMetrics.effHeight, 1600);
  assert.equal(rotatedMetrics.dispWidth, 560);
  assert.equal(rotatedMetrics.dispHeight, 1120);
  const clampedPan = clampAvatarPanOffset({ x: 999, y: -999 }, rotatedMetrics);
  assert.equal(clampedPan.x, rotatedMetrics.maxOffsetX);
  assert.equal(clampedPan.y, -rotatedMetrics.maxOffsetY);
  console.log('✓ Circular avatar crop geometry & pan clamp checks passed');

  // 21. Web Push VAPID public key validation & rotation comparison
  const syntheticVapidBytes = new Uint8Array(65);
  syntheticVapidBytes[0] = 0x04;
  for (let i = 1; i < 65; i += 1) syntheticVapidBytes[i] = i;
  const syntheticVapidB64Url = Buffer.from(syntheticVapidBytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const decodedVapid = validateAndDecodeVapidKey(syntheticVapidB64Url);
  assert.ok(decodedVapid && decodedVapid.length === 65 && decodedVapid[0] === 0x04);
  assert.equal(validateAndDecodeVapidKey('short_bad_key'), null);
  assert.equal(applicationServerKeysEqual(decodedVapid.buffer, decodedVapid), true);
  const rotatedKeyBytes = new Uint8Array(decodedVapid);
  rotatedKeyBytes[10] ^= 0xff;
  assert.equal(applicationServerKeysEqual(decodedVapid.buffer, rotatedKeyBytes), false);
  console.log('✓ Web Push VAPID public key decoding & comparison checks passed');

  // 22. Tactile chat audio cues (SSR-safe), solo/animated emoji parsing, and sticker/GIF catalog integrity
  playMessageSentPop();
  playReactionPop();
  playVoiceRecordTone('start');
  playVoiceRecordTone('lock');
  playVoiceRecordTone('cancel');

  assert.deepEqual(parseSoloEmojiMessage('🔥'), ['🔥']);
  assert.deepEqual(parseSoloEmojiMessage('❤️🥰'), ['❤️', '🥰']);
  assert.equal(parseSoloEmojiMessage('🔥 hello'), null);
  assert.ok(getEmojiAnimationClass('❤️').length > 0);
  assert.ok(getEmojiAnimationClass('🎉').length > 0);

  const uniqueStickerIds = new Set(STICKER_CATALOG.map((s) => s.id));
  assert.equal(uniqueStickerIds.size, STICKER_CATALOG.length);
  assert.ok(STICKER_PACKS.length >= 6);
  assert.ok(getStickerById(STICKER_CATALOG[0].id));

  const uniqueGifIds = new Set(GIF_CATALOG.map((g) => g.id));
  assert.equal(uniqueGifIds.size, GIF_CATALOG.length);
  assert.ok(GIF_CATEGORIES.length >= 4);
  assert.ok(getGifById(GIF_CATALOG[0].id));
  console.log('✓ Tactile audio cues, animated emoji parsing & sticker/GIF catalog checks passed');

  // 23. Seasons & Moods profile frames, custom day expiry & 10s video/GIF avatar detection
  const seasonFrames = PROFILE_FRAMES.filter((f) => f.category === 'season');
  const moodFrames = PROFILE_FRAMES.filter((f) => f.category === 'mood');
  assert.equal(seasonFrames.length, 6);
  assert.equal(moodFrames.length, 14);
  assert.equal(isValidProfileFrameId('season:spring'), true);
  assert.equal(isValidProfileFrameId('mood:gaming'), true);
  assert.equal(isValidProfileFrameId('invalid:frame'), false);

  assert.equal(clampFrameDurationDays(0), 1);
  assert.equal(clampFrameDurationDays(99999), MAX_CUSTOM_FRAME_DAYS);
  const nowFrame = 1_700_000_000_000;
  for (let d = 1; d <= 7; d += 1) {
    const exp = computeFrameExpiryMs(d, nowFrame);
    assert.equal(exp, nowFrame + d * MS_PER_DAY);
    const active = resolveActiveProfileFrame('season:winter', exp, nowFrame + 1000);
    assert.equal(active?.id, 'season:winter');
    const expired = resolveActiveProfileFrame('season:winter', exp, exp + 1);
    assert.equal(expired, null);
  }
  const custom45Exp = computeFrameExpiryMs(45, nowFrame);
  assert.equal(custom45Exp, nowFrame + 45 * MS_PER_DAY);
  assert.equal(formatFrameRemainingLabel(custom45Exp, nowFrame), '45d left');
  assert.equal(formatFrameRemainingLabel(null, nowFrame), 'Always active');
  assert.equal(resolveActiveProfileFrame('mood:love', null, nowFrame)?.id, 'mood:love');

  assert.equal(MAX_AVATAR_VIDEO_DURATION_SEC, 10);
  const trimmedVid = clampAvatarVideoWindow({
    totalDurationSec: 25,
    startSec: 12,
    desiredLengthSec: 10,
  });
  assert.deepEqual(trimmedVid, { startSec: 12, endSec: 22, durationSec: 10 });
  const endClampedVid = clampAvatarVideoWindow({
    totalDurationSec: 15,
    startSec: 12,
    desiredLengthSec: 8,
  });
  assert.deepEqual(endClampedVid, { startSec: 7, endSec: 15, durationSec: 8 });
  const shortVid = clampAvatarVideoWindow({
    totalDurationSec: 4.5,
    startSec: 1,
    desiredLengthSec: 10,
  });
  assert.deepEqual(shortVid, { startSec: 0, endSec: 4.5, durationSec: 4.5 });

  assert.equal(detectProfileFileKind({ type: 'video/mp4', name: 'clip.mp4' }), 'video');
  assert.equal(detectProfileFileKind({ type: '', name: 'loop.webm' }), 'video');
  assert.equal(detectProfileFileKind({ type: 'image/gif', name: 'wave.gif' }), 'gif');
  assert.equal(detectProfileFileKind({ type: 'image/png', name: 'avatar.png' }), 'image');
  assert.equal(detectProfileFileKind({ type: 'image/svg+xml', name: 'bad.svg' }), 'svg');
  console.log('✓ Seasons/Moods photo frames, day expiry & 10s avatar video checks passed');

  console.log('All ClearLine smoke tests passed cleanly.');
}

void runTests().catch((err) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});
