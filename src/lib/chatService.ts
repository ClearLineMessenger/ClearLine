import type { User } from 'firebase/auth';
import {
  arrayUnion,
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromCache,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  computeSafetyFingerprint,
  encryptPayload,
  generateRoomKey,
  getOrCreateIdentityKeyPair,
  hashEmailForLookup,
  hashPhoneForLookup,
  normalizePhoneNumber,
  unwrapRoomKey,
  wrapRoomKeyForMember,
} from './crypto';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreUnavailableError,
  OperationType,
} from './firebase';
import { clearOfflineMessagesForChat, sendEncryptedMessageBatch } from './offlineQueue';
import { isValidProfileFrameId } from './profileFrames';
import {
  countWords,
  MAX_PROFILE_AVATAR_DATA_LENGTH,
  MAX_PROFILE_BIO_CHARS,
  MAX_PROFILE_BIO_WORDS,
  MAX_PROFILE_COVER_DATA_LENGTH,
  normalizeProfileMediaDataUrl,
  SOCIAL_PLATFORMS,
} from './profileVisuals';
import type {
  AccountModerationStatus,
  AdminRole,
  AnnouncementCategory,
  BlockedUser,
  CallPermission,
  ChatBubbleStyle,
  ChatMember,
  ChatRoom,
  ChatWallpaperPatternId,
  CommunityComment,
  CommunityGroup,
  CommunityGroupMember,
  CommunityGroupMessage,
  CommunityItemKind,
  CommunityPage,
  ContentReport,
  DecryptedMessage,
  EditHistoryEntry,
  FollowEdge,
  GlobalFeedAudience,
  GlobalFeedCategory,
  GlobalFeedPost,
  GroupInvitePermission,
  GroupJoinPolicy,
  GroupVisibility,
  HiddenContentItem,
  HiddenContentTargetType,
  HideDurationMode,
  LiveLocationPrecisionMode,
  LiveLocationShare,
  LiveLocationStatus,
  LiveLocationTransportMode,
  MessageKind,
  MessagePermission,
  OfflineOutboxItem,
  OnlineShareMode,
  OnlineVisibility,
  PageFollower,
  PagePost,
  PageVisibility,
  PhoneContact,
  ProfileViewRecord,
  ProfileVisibility,
  RegistrationDraft,
  ReportReason,
  ReportStatus,
  ReportTargetType,
  ScheduledMessage,
  SocialProfileLink,
  StatusAudienceType,
  StatusDurationHours,
  StatusFontStyle,
  StatusPost,
  StatusPostKind,
  StatusVideoChunk,
  StatusVisibility,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
  SupportTicketType,
  ThemePreference,
  UserContact,
  UserDirectoryEntry,
  UserKeyBackup,
  UserPresence,
  UserPrivateProfile,
  WorkspaceSettings,
} from '../types/chat';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'clearlinemessenger@gmail.com';

export const DEFAULT_WORKSPACE_SETTINGS: Omit<WorkspaceSettings, 'updatedBy' | 'updatedAt'> = {
  allowVoiceCalls: true,
  allowVideoCalls: true,
  allowMediaSharing: true,
  allowStatuses: true,
  allowVoiceNotes: true,
  allowStickersAndReactions: true,
  allowLocationSharing: true,
  allowTypingIndicators: true,
  requireBiometricPolicy: false,
  maintenanceMode: false,
  maintenanceNotice: '',
  maxGroupMembers: 25,
  latestVersion: '2.4.0',
};

function cleanDisplayName(user: User | null | undefined): string {
  const raw = user?.displayName?.trim() || user?.email?.split('@')[0] || 'ClearLine User';
  return raw.slice(0, 80);
}

function cleanPhotoUrl(url: string | null | undefined): string | undefined {
  if (!url || url.length > 512) return undefined;
  return url;
}

const publishCooldownMap = new Map<string, number>();

export function assertPublishCooldown(scopeKey: string, cooldownMs = 2500): void {
  const now = Date.now();
  const last = publishCooldownMap.get(scopeKey) ?? 0;
  const remaining = cooldownMs - (now - last);
  if (remaining > 0) {
    throw new Error(`Please wait ${Math.max(1, Math.ceil(remaining / 1000))}s before posting again.`);
  }
  publishCooldownMap.set(scopeKey, now);
}

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24);
}

export function isValidUsernameFormat(raw: string): boolean {
  const cleaned = normalizeUsername(raw);
  return cleaned.length >= 3 && cleaned.length <= 24 && /^[a-z0-9_]+$/.test(cleaned);
}

export async function checkUsernameAvailability(
  rawUsername: string,
  currentUid?: string
): Promise<{ available: boolean; normalized: string; reason?: string }> {
  const normalized = normalizeUsername(rawUsername);
  if (!normalized || normalized.length < 3) {
    return {
      available: false,
      normalized,
      reason: 'Use 3–24 lowercase letters, numbers, or underscores.',
    };
  }
  try {
    const snap = await getDoc(doc(db, 'usernameLookups', normalized));
    if (!snap.exists()) {
      return { available: true, normalized };
    }
    const data = snap.data() as { uid?: string };
    if (currentUid && data.uid === currentUid) {
      return { available: true, normalized };
    }
    return {
      available: false,
      normalized,
      reason: `@${normalized} is already taken.`,
    };
  } catch {
    return { available: false, normalized, reason: 'Unable to check availability right now.' };
  }
}

export async function initializeUserIdentityAndProfile(
  user: User,
  defaultTheme: ThemePreference = 'dark',
  registrationDraft?: RegistrationDraft
): Promise<{
  profile: UserPrivateProfile;
  directoryEntry: UserDirectoryEntry;
  privateKey: CryptoKey;
  publicKeyJwk: JsonWebKey;
  safetyFingerprint: string;
  isNewAccount: boolean;
}> {
  const keyRecord = await getOrCreateIdentityKeyPair(user.uid);
  const draftName = registrationDraft?.displayName?.trim().slice(0, 80);
  const defaultName = draftName || cleanDisplayName(user);
  const draftPhone = registrationDraft?.phoneNumber
    ? normalizePhoneNumber(registrationDraft.phoneNumber)
    : '';
  const draftUsernameRaw = registrationDraft?.username
    ? normalizeUsername(registrationDraft.username)
    : '';
  const draftVisibility: OnlineVisibility =
    registrationDraft?.onlineVisibility || 'everyone';
  const draftProfileVisibility: ProfileVisibility =
    registrationDraft?.profileVisibility || 'public';
  const draftSearchUsername = registrationDraft?.allowSearchByUsername ?? true;
  const draftSearchEmail = registrationDraft?.allowSearchByEmail ?? true;
  const draftSearchPhone = registrationDraft?.allowSearchByPhone ?? true;
  const draftMessagePermission: MessagePermission =
    registrationDraft?.messagePermission || 'everyone';
  const draftCallPermission: CallPermission = registrationDraft?.callPermission || 'everyone';
  const draftGroupInvitePermission: GroupInvitePermission =
    registrationDraft?.groupInvitePermission || 'everyone';
  const draftStatusVisibility: StatusVisibility =
    registrationDraft?.statusVisibility || 'everyone';
  const draftShowSafetyNumberPublicly = registrationDraft?.showSafetyNumberPublicly ?? true;
  const photoURL = cleanPhotoUrl(user.photoURL);
  const email = (user.email || '').trim().toLowerCase();
  const browserLocale = (
    typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en-US'
  ).slice(0, 20);

  const userRef = doc(db, 'users', user.uid);
  let existingProfile: UserPrivateProfile | null = null;
  let loadedFromCache = false;
  if (!registrationDraft) {
    try {
      const cachedSnap = await getDocFromCache(userRef);
      if (cachedSnap.exists()) {
        existingProfile = cachedSnap.data() as UserPrivateProfile;
        loadedFromCache = true;
      }
    } catch {
      // Cache miss; fall through to network fetch
    }
  }
  if (!existingProfile) {
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        existingProfile = snap.data() as UserPrivateProfile;
      }
    } catch (error) {
      if (isFirestoreUnavailableError(error)) {
        throw new Error(
          'Cloud Firestore is temporarily unreachable. Please check your network connection and retry.'
        );
      }
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
    }
  }

  // Reserve username on registration if provided and unclaimed
  let claimedDraftUsername: string | undefined;
  if (
    draftUsernameRaw &&
    isValidUsernameFormat(draftUsernameRaw) &&
    !existingProfile?.username
  ) {
    try {
      const unameRef = doc(db, 'usernameLookups', draftUsernameRaw);
      const unameSnap = await getDoc(unameRef);
      if (!unameSnap.exists()) {
        await setDoc(unameRef, {
          uid: user.uid,
          username: draftUsernameRaw,
          displayName: existingProfile?.displayName || defaultName,
          safetyFingerprint: keyRecord.safetyFingerprint,
          searchable: draftSearchUsername,
          updatedAt: serverTimestamp(),
        });
        claimedDraftUsername = draftUsernameRaw;
      } else if ((unameSnap.data() as { uid?: string }).uid === user.uid) {
        claimedDraftUsername = draftUsernameRaw;
      }
    } catch {
      // Non-fatal during sign-in; user can update username inside Profile modal
    }
  }

  const isNewAccount = !existingProfile;

  if (!existingProfile) {
    const createPayload: Record<string, unknown> = {
      uid: user.uid,
      email,
      displayName: defaultName,
      usernameChangeCount: 0,
      profileCreatedAtMs: Date.now(),
      bio: '',
      socialLinks: [],
      statusMessage: 'Available on ClearLine',
      locale: browserLocale,
      biometricEnabled: false,
      pushEnabled: typeof Notification !== 'undefined' && Notification.permission === 'granted',
      typingIndicatorsEnabled: true,
      readReceiptsEnabled: true,
      onlineVisibility: draftVisibility,
      onlineVisibleUids: [],
      onlineExceptUids: [],
      onlineShareMode: 'same_as_last_seen',
      profileVisibility: draftProfileVisibility,
      profileVisibleUids: [],
      allowSearchByUsername: draftSearchUsername,
      allowSearchByEmail: draftSearchEmail,
      allowSearchByPhone: draftSearchPhone,
      messagePermission: draftMessagePermission,
      callPermission: draftCallPermission,
      groupInvitePermission: draftGroupInvitePermission,
      statusVisibility: draftStatusVisibility,
      statusVisibleUids: [],
      showSafetyNumberPublicly: draftShowSafetyNumberPublicly,
      archivedChatIds: [],
      customContactLists: [],
      themePreference: defaultTheme,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (photoURL) createPayload.photoURL = photoURL;
    if (draftPhone) createPayload.phoneNumber = draftPhone;
    if (claimedDraftUsername) createPayload.username = claimedDraftUsername;

    try {
      await setDoc(userRef, createPayload);
      const snap = await getDoc(userRef);
      existingProfile = snap.data() as UserPrivateProfile;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}`);
    }
  } else {
    // If profile was read from offline cache, verify against the live server copy
    // when backfilling or when required schema fields might be missing/stale.
    const needsServerCheck =
      loadedFromCache &&
      (Boolean(draftPhone && !existingProfile.phoneNumber) ||
        Boolean(claimedDraftUsername && !existingProfile.username) ||
        typeof existingProfile.profileCreatedAtMs !== 'number' ||
        typeof existingProfile.usernameChangeCount !== 'number' ||
        typeof existingProfile.biometricEnabled !== 'boolean' ||
        typeof existingProfile.pushEnabled !== 'boolean' ||
        (existingProfile.themePreference !== 'dark' &&
          existingProfile.themePreference !== 'light') ||
        existingProfile.username === '');

    let canSafelyPatch = !loadedFromCache;
    let missingOnServer = false;
    if (needsServerCheck) {
      try {
        const freshSnap = await getDocFromServer(userRef);
        if (freshSnap.exists()) {
          existingProfile = freshSnap.data() as UserPrivateProfile;
          canSafelyPatch = true;
        } else {
          missingOnServer = true;
        }
      } catch {
        // Offline / server unreachable: keep cached profile and skip speculative backfill
        canSafelyPatch = false;
      }
    }

    if (missingOnServer) {
      const recreatePayload: Record<string, unknown> = {
        uid: user.uid,
        email: email || existingProfile.email || `${user.uid}@clearline.local`,
        displayName: existingProfile.displayName || defaultName,
        usernameChangeCount: existingProfile.usernameChangeCount ?? 0,
        profileCreatedAtMs: existingProfile.profileCreatedAtMs || Date.now(),
        bio: existingProfile.bio || '',
        socialLinks: Array.isArray(existingProfile.socialLinks) ? existingProfile.socialLinks : [],
        statusMessage: existingProfile.statusMessage || 'Available on ClearLine',
        locale: existingProfile.locale || browserLocale,
        biometricEnabled: Boolean(existingProfile.biometricEnabled),
        pushEnabled:
          typeof existingProfile.pushEnabled === 'boolean'
            ? existingProfile.pushEnabled
            : typeof Notification !== 'undefined' && Notification.permission === 'granted',
        typingIndicatorsEnabled: existingProfile.typingIndicatorsEnabled ?? true,
        readReceiptsEnabled: existingProfile.readReceiptsEnabled ?? true,
        onlineVisibility: existingProfile.onlineVisibility || draftVisibility,
        onlineVisibleUids: Array.isArray(existingProfile.onlineVisibleUids)
          ? existingProfile.onlineVisibleUids
          : [],
        onlineExceptUids: Array.isArray(existingProfile.onlineExceptUids)
          ? existingProfile.onlineExceptUids
          : [],
        onlineShareMode:
          existingProfile.onlineShareMode === 'everyone' ? 'everyone' : 'same_as_last_seen',
        profileVisibility: existingProfile.profileVisibility || draftProfileVisibility,
        profileVisibleUids: Array.isArray(existingProfile.profileVisibleUids)
          ? existingProfile.profileVisibleUids
          : [],
        allowSearchByUsername: existingProfile.allowSearchByUsername ?? draftSearchUsername,
        allowSearchByEmail: existingProfile.allowSearchByEmail ?? draftSearchEmail,
        allowSearchByPhone: existingProfile.allowSearchByPhone ?? draftSearchPhone,
        messagePermission: existingProfile.messagePermission || draftMessagePermission,
        callPermission: existingProfile.callPermission || draftCallPermission,
        groupInvitePermission: existingProfile.groupInvitePermission || draftGroupInvitePermission,
        statusVisibility: existingProfile.statusVisibility || draftStatusVisibility,
        statusVisibleUids: Array.isArray(existingProfile.statusVisibleUids)
          ? existingProfile.statusVisibleUids
          : [],
        showSafetyNumberPublicly:
          existingProfile.showSafetyNumberPublicly ?? draftShowSafetyNumberPublicly,
        archivedChatIds: Array.isArray(existingProfile.archivedChatIds)
          ? existingProfile.archivedChatIds
          : [],
        customContactLists: Array.isArray(existingProfile.customContactLists)
          ? existingProfile.customContactLists
          : [],
        themePreference:
          existingProfile.themePreference === 'light' || existingProfile.themePreference === 'dark'
            ? existingProfile.themePreference
            : defaultTheme,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) recreatePayload.photoURL = photoURL;
      if (draftPhone || existingProfile.phoneNumber) {
        recreatePayload.phoneNumber = existingProfile.phoneNumber || draftPhone;
      }
      if (claimedDraftUsername || (existingProfile.username && isValidUsernameFormat(existingProfile.username))) {
        recreatePayload.username = claimedDraftUsername || normalizeUsername(existingProfile.username || '');
      }
      try {
        await setDoc(userRef, recreatePayload);
        const createdSnap = await getDoc(userRef);
        if (createdSnap.exists()) {
          existingProfile = createdSnap.data() as UserPrivateProfile;
        }
      } catch (error) {
        if (!isFirestoreUnavailableError(error)) {
          handleFirestoreError(error, OperationType.CREATE, `users/${user.uid}`);
        }
      }
    } else if (canSafelyPatch) {
      const patch: Record<string, unknown> = {};
      if (draftPhone && !existingProfile.phoneNumber) {
        patch.phoneNumber = draftPhone;
      }
      if (claimedDraftUsername && !existingProfile.username) {
        patch.username = claimedDraftUsername;
      } else if (existingProfile.username === '') {
        patch.username = deleteField();
      }
      if (typeof existingProfile.profileCreatedAtMs !== 'number' || existingProfile.profileCreatedAtMs <= 0) {
        const createdMs =
          typeof existingProfile.createdAt?.toMillis === 'function'
            ? existingProfile.createdAt.toMillis()
            : Date.now();
        patch.profileCreatedAtMs = Math.max(1, createdMs);
      }
      if (typeof existingProfile.usernameChangeCount !== 'number') {
        patch.usernameChangeCount = 0;
      }
      if (typeof existingProfile.biometricEnabled !== 'boolean') {
        patch.biometricEnabled = false;
      }
      if (typeof existingProfile.pushEnabled !== 'boolean') {
        patch.pushEnabled =
          typeof Notification !== 'undefined' && Notification.permission === 'granted';
      }
      if (
        existingProfile.themePreference !== 'dark' &&
        existingProfile.themePreference !== 'light'
      ) {
        patch.themePreference = defaultTheme;
      }
      if (Object.keys(patch).length > 0) {
        try {
          await updateDoc(userRef, {
            ...patch,
            updatedAt: serverTimestamp(),
          });
          existingProfile = { ...existingProfile, ...patch };
          if (existingProfile.username === undefined) {
            delete existingProfile.username;
          }
        } catch (error) {
          if (!isFirestoreUnavailableError(error)) {
            handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
          }
        }
      }
    }
  }

  const effectiveName = existingProfile?.displayName || defaultName;
  const effectiveUsername = existingProfile?.username || claimedDraftUsername;
  const effectiveUsernameChangeCount =
    typeof existingProfile?.usernameChangeCount === 'number'
      ? existingProfile.usernameChangeCount
      : 0;
  const effectiveProfileCreatedAtMs =
    typeof existingProfile?.profileCreatedAtMs === 'number'
      ? existingProfile.profileCreatedAtMs
      : existingProfile?.createdAt?.toMillis?.() ?? Date.now();
  const effectiveBio = existingProfile?.bio || '';
  const effectiveSocialLinks: SocialProfileLink[] = Array.isArray(existingProfile?.socialLinks)
    ? existingProfile.socialLinks.slice(0, 15)
    : [];
  const effectiveStatus = existingProfile?.statusMessage || 'Available on ClearLine';
  const effectiveAvatar = existingProfile?.avatarDataUrl;
  const effectiveCover = existingProfile?.coverDataUrl;
  const effectivePhotoFrameId = isValidProfileFrameId(existingProfile?.photoFrameId)
    ? existingProfile.photoFrameId
    : undefined;
  const effectivePhotoFrameExpiresAtMs =
    effectivePhotoFrameId &&
    typeof existingProfile?.photoFrameExpiresAtMs === 'number' &&
    Number.isFinite(existingProfile.photoFrameExpiresAtMs) &&
    existingProfile.photoFrameExpiresAtMs > 0
      ? Math.floor(existingProfile.photoFrameExpiresAtMs)
      : undefined;
  const effectiveVisibility: OnlineVisibility =
    existingProfile?.onlineVisibility || draftVisibility;
  const effectiveVisibleUids: string[] = Array.isArray(existingProfile?.onlineVisibleUids)
    ? existingProfile.onlineVisibleUids
    : [];
  const effectiveExceptUids: string[] = Array.isArray(existingProfile?.onlineExceptUids)
    ? existingProfile.onlineExceptUids
    : [];
  const effectiveOnlineShareMode: OnlineShareMode =
    existingProfile?.onlineShareMode === 'everyone' ? 'everyone' : 'same_as_last_seen';
  const effectiveProfileVisibility: ProfileVisibility =
    existingProfile?.profileVisibility || draftProfileVisibility;
  const effectiveProfileVisibleUids: string[] = Array.isArray(existingProfile?.profileVisibleUids)
    ? existingProfile.profileVisibleUids
    : [];
  const effectiveSearchUsername = existingProfile?.allowSearchByUsername ?? draftSearchUsername;
  const effectiveSearchEmail = existingProfile?.allowSearchByEmail ?? draftSearchEmail;
  const effectiveSearchPhone = existingProfile?.allowSearchByPhone ?? draftSearchPhone;
  const effectiveMessagePermission: MessagePermission =
    existingProfile?.messagePermission || draftMessagePermission;
  const effectiveCallPermission: CallPermission =
    existingProfile?.callPermission || draftCallPermission;
  const effectiveGroupInvitePermission: GroupInvitePermission =
    existingProfile?.groupInvitePermission || draftGroupInvitePermission;
  const effectiveStatusVisibility: StatusVisibility =
    existingProfile?.statusVisibility || draftStatusVisibility;
  const effectiveStatusVisibleUids: string[] = Array.isArray(existingProfile?.statusVisibleUids)
    ? existingProfile.statusVisibleUids
    : [];
  const effectiveShowSafetyPublicly =
    existingProfile?.showSafetyNumberPublicly ?? draftShowSafetyNumberPublicly;
  const effectivePhone = existingProfile?.phoneNumber || draftPhone || '';

  const cleanSocialLinks = effectiveSocialLinks
    .filter((item) => item && item.id && item.value && item.value.trim().length > 0)
    .slice(0, 15);
  const cleanVisibleUids = effectiveVisibleUids
    .filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 128)
    .slice(0, 100);
  const cleanExceptUids = effectiveExceptUids
    .filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 128)
    .slice(0, 100);
  const cleanProfileVisibleUids = effectiveProfileVisibleUids
    .filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 128)
    .slice(0, 100);
  const cleanStatusVisibleUids = effectiveStatusVisibleUids
    .filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 128)
    .slice(0, 100);

  // Publish public ECDH key directory entry (zero PII)
  const dirRef = doc(db, 'userDirectory', user.uid);
  const dirPayload: Record<string, unknown> = {
    uid: user.uid,
    displayName: effectiveName,
    usernameChangeCount: effectiveUsernameChangeCount,
    profileCreatedAtMs: effectiveProfileCreatedAtMs,
    bio: effectiveBio.slice(0, MAX_PROFILE_BIO_CHARS),
    socialLinks: cleanSocialLinks,
    statusMessage: effectiveStatus,
    publicKeyJwk: keyRecord.publicKeyJwk,
    safetyFingerprint: keyRecord.safetyFingerprint,
    presence: 'online',
    onlineVisibility: effectiveVisibility,
    onlineVisibleUids: cleanVisibleUids,
    onlineExceptUids: cleanExceptUids,
    onlineShareMode: effectiveOnlineShareMode,
    profileVisibility: effectiveProfileVisibility,
    profileVisibleUids: cleanProfileVisibleUids,
    allowSearchByUsername: effectiveSearchUsername,
    allowSearchByEmail: effectiveSearchEmail,
    allowSearchByPhone: effectiveSearchPhone,
    messagePermission: effectiveMessagePermission,
    callPermission: effectiveCallPermission,
    groupInvitePermission: effectiveGroupInvitePermission,
    statusVisibility: effectiveStatusVisibility,
    statusVisibleUids: cleanStatusVisibleUids,
    showSafetyNumberPublicly: effectiveShowSafetyPublicly,
    profileViewsEnabled: existingProfile?.profileViewsEnabled ?? true,
    updatedAt: serverTimestamp(),
  };
  if (photoURL) dirPayload.photoURL = photoURL;
  if (effectiveUsername) dirPayload.username = effectiveUsername;
  if (effectiveAvatar) dirPayload.avatarDataUrl = normalizeProfileMediaDataUrl(effectiveAvatar);
  if (effectiveCover) dirPayload.coverDataUrl = normalizeProfileMediaDataUrl(effectiveCover);
  if (effectivePhotoFrameId) dirPayload.photoFrameId = effectivePhotoFrameId;
  if (effectivePhotoFrameExpiresAtMs) {
    dirPayload.photoFrameExpiresAtMs = effectivePhotoFrameExpiresAtMs;
  }

  const syncDirectoryAndLookups = async () => {
    const tasks: Promise<unknown>[] = [
      (async () => {
        const existingDirSnap = await getDocFromServer(dirRef)
          .catch(() => getDoc(dirRef))
          .catch(() => null);
        if (existingDirSnap?.exists()) {
          const d = existingDirSnap.data() as Partial<UserDirectoryEntry>;
          if (typeof d.profileCreatedAtMs === 'number' && d.profileCreatedAtMs > 0) {
            dirPayload.profileCreatedAtMs = d.profileCreatedAtMs;
          }
          if (typeof d.usernameChangeCount === 'number' && d.usernameChangeCount >= 0) {
            dirPayload.usernameChangeCount = Math.max(
              effectiveUsernameChangeCount,
              Math.floor(d.usernameChangeCount)
            );
          }
          const dirUpdatePayload = { ...dirPayload };
          delete dirUpdatePayload.uid;
          await updateDirectoryDocWithRepair(user.uid, dirUpdatePayload, dirPayload);
        } else {
          try {
            await setDoc(dirRef, dirPayload);
          } catch {
            const dirUpdatePayload = { ...dirPayload };
            delete dirUpdatePayload.uid;
            await updateDirectoryDocWithRepair(user.uid, dirUpdatePayload, dirPayload);
          }
        }
      })().catch((error) => {
        if (!isFirestoreUnavailableError(error)) {
          console.warn('Background userDirectory sync deferred:', error);
        }
      }),
    ];

    if (email) {
      tasks.push(
        (async () => {
          const emailHash = await hashEmailForLookup(email);
          const lookupRef = doc(db, 'emailLookups', emailHash);
          if (effectiveSearchEmail) {
            await setDoc(lookupRef, {
              uid: user.uid,
              displayName: effectiveName,
              safetyFingerprint: keyRecord.safetyFingerprint,
              updatedAt: serverTimestamp(),
            });
          } else {
            const snap = await getDoc(lookupRef);
            if (snap.exists() && (snap.data() as { uid?: string }).uid === user.uid) {
              await deleteDoc(lookupRef);
            }
          }
        })().catch(() => undefined)
      );
    }

    if (effectivePhone) {
      tasks.push(
        (async () => {
          const phoneHash = await hashPhoneForLookup(effectivePhone);
          const phoneLookupRef = doc(db, 'phoneLookups', phoneHash);
          if (effectiveSearchPhone) {
            await setDoc(phoneLookupRef, {
              uid: user.uid,
              displayName: effectiveName,
              safetyFingerprint: keyRecord.safetyFingerprint,
              updatedAt: serverTimestamp(),
            });
          } else {
            const snap = await getDoc(phoneLookupRef);
            if (snap.exists() && (snap.data() as { uid?: string }).uid === user.uid) {
              await deleteDoc(phoneLookupRef);
            }
          }
        })().catch(() => undefined)
      );
    }

    if (effectiveUsername && isValidUsernameFormat(effectiveUsername)) {
      tasks.push(
        (async () => {
          const unameRef = doc(db, 'usernameLookups', effectiveUsername);
          const unameSnap = await getDoc(unameRef);
          if (!unameSnap.exists() || (unameSnap.data() as { uid?: string }).uid === user.uid) {
            await setDoc(unameRef, {
              uid: user.uid,
              username: effectiveUsername,
              displayName: effectiveName,
              safetyFingerprint: keyRecord.safetyFingerprint,
              searchable: effectiveSearchUsername,
              updatedAt: serverTimestamp(),
            });
          }
        })().catch(() => undefined)
      );
    }

    await Promise.all(tasks);
  };

  void syncDirectoryAndLookups();

  const directoryEntry: UserDirectoryEntry = {
    uid: user.uid,
    displayName: effectiveName,
    ...(effectiveUsername ? { username: effectiveUsername } : {}),
    usernameChangeCount: effectiveUsernameChangeCount,
    profileCreatedAtMs: effectiveProfileCreatedAtMs,
    bio: effectiveBio,
    socialLinks: effectiveSocialLinks,
    statusMessage: effectiveStatus,
    ...(photoURL ? { photoURL } : {}),
    ...(effectiveAvatar ? { avatarDataUrl: effectiveAvatar } : {}),
    ...(effectiveCover ? { coverDataUrl: effectiveCover } : {}),
    ...(effectivePhotoFrameId ? { photoFrameId: effectivePhotoFrameId } : {}),
    ...(effectivePhotoFrameExpiresAtMs
      ? { photoFrameExpiresAtMs: effectivePhotoFrameExpiresAtMs }
      : {}),
    publicKeyJwk: keyRecord.publicKeyJwk,
    safetyFingerprint: keyRecord.safetyFingerprint,
    presence: 'online',
    onlineVisibility: effectiveVisibility,
    onlineVisibleUids: effectiveVisibleUids.slice(0, 100),
    onlineExceptUids: cleanExceptUids,
    onlineShareMode: effectiveOnlineShareMode,
    profileVisibility: effectiveProfileVisibility,
    profileVisibleUids: effectiveProfileVisibleUids.slice(0, 100),
    allowSearchByUsername: effectiveSearchUsername,
    allowSearchByEmail: effectiveSearchEmail,
    allowSearchByPhone: effectiveSearchPhone,
    messagePermission: effectiveMessagePermission,
    callPermission: effectiveCallPermission,
    groupInvitePermission: effectiveGroupInvitePermission,
    statusVisibility: effectiveStatusVisibility,
    statusVisibleUids: effectiveStatusVisibleUids.slice(0, 100),
    showSafetyNumberPublicly: effectiveShowSafetyPublicly,
    profileViewsEnabled: existingProfile?.profileViewsEnabled ?? true,
    updatedAt: Timestamp.now(),
  };

  return {
    profile: existingProfile!,
    directoryEntry,
    privateKey: keyRecord.privateKey,
    publicKeyJwk: keyRecord.publicKeyJwk,
    safetyFingerprint: keyRecord.safetyFingerprint,
    isNewAccount,
  };
}

const VALID_SOCIAL_PLATFORM_SET = new Set<string>([
  'whatsapp',
  ...SOCIAL_PLATFORMS.map((p) => p.id),
]);

const ALLOWED_USER_PROFILE_KEYS = new Set<string>([
  'uid',
  'email',
  'displayName',
  'username',
  'usernameChangeCount',
  'profileCreatedAtMs',
  'bio',
  'socialLinks',
  'statusMessage',
  'locale',
  'photoURL',
  'avatarDataUrl',
  'coverDataUrl',
  'photoFrameId',
  'photoFrameExpiresAtMs',
  'biometricEnabled',
  'biometricCredentialId',
  'pushEnabled',
  'typingIndicatorsEnabled',
  'readReceiptsEnabled',
  'phoneNumber',
  'onlineVisibility',
  'onlineVisibleUids',
  'onlineExceptUids',
  'onlineShareMode',
  'profileVisibility',
  'profileVisibleUids',
  'allowSearchByUsername',
  'allowSearchByEmail',
  'allowSearchByPhone',
  'messagePermission',
  'callPermission',
  'groupInvitePermission',
  'statusVisibility',
  'statusVisibleUids',
  'showSafetyNumberPublicly',
  'profileViewsEnabled',
  'notifyOnFollow',
  'notifyOnOnline',
  'notifyOnOffline',
  'notifySubscribedContent',
  'notifyOnProfileView',
  'watchedPresenceUids',
  'archivedChatIds',
  'customContactLists',
  'themePreference',
  'createdAt',
  'updatedAt',
]);

const ALLOWED_USER_DIRECTORY_KEYS = new Set<string>([
  'uid',
  'displayName',
  'username',
  'usernameChangeCount',
  'profileCreatedAtMs',
  'bio',
  'socialLinks',
  'statusMessage',
  'photoURL',
  'avatarDataUrl',
  'coverDataUrl',
  'photoFrameId',
  'photoFrameExpiresAtMs',
  'publicKeyJwk',
  'safetyFingerprint',
  'presence',
  'onlineVisibility',
  'onlineVisibleUids',
  'onlineExceptUids',
  'onlineShareMode',
  'profileVisibility',
  'profileVisibleUids',
  'allowSearchByUsername',
  'allowSearchByEmail',
  'allowSearchByPhone',
  'messagePermission',
  'callPermission',
  'groupInvitePermission',
  'statusVisibility',
  'statusVisibleUids',
  'showSafetyNumberPublicly',
  'profileViewsEnabled',
  'verifiedBadge',
  'accountStatus',
  'moderationNote',
  'updatedAt',
]);

function isSafeHttpUrlRule(url: unknown): url is string {
  return (
    typeof url === 'string' &&
    url.length <= 512 &&
    (url === '' || /^https?:\/\/[^\s]+$/i.test(url))
  );
}

function isSafeProfileMediaRule(url: unknown, maxLen: number): url is string {
  if (typeof url !== 'string' || url.length > maxLen) return false;
  if (url === '') return true;
  if (/^(preset|icon|emoji|anim|asset):[a-zA-Z0-9_-]{1,48}$/.test(url)) return true;
  if (/^https?:\/\/[^\s]+$/i.test(url)) return true;
  if (/^data:image\/(jpeg|jpg|png|webp|gif)(;[a-zA-Z0-9=._-]+)*;base64,[A-Za-z0-9+/=_-]+$/.test(url)) {
    return true;
  }
  if (/^data:video\/(mp4|webm|quicktime|ogg)(;[a-zA-Z0-9=._-]+)*;base64,[A-Za-z0-9+/=_-]+$/.test(url)) {
    return true;
  }
  return false;
}

function sanitizeSocialLinksForFirestore(raw: unknown): SocialProfileLink[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (item): item is SocialProfileLink =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as { value?: unknown }).value === 'string' &&
        (item as { value: string }).value.trim().length > 0
    )
    .slice(0, 15)
    .map((item, idx) => {
      const rawId = typeof item.id === 'string' ? item.id.trim() : '';
      const rawLabel = typeof item.label === 'string' ? item.label.trim().slice(0, 60) : '';
      return {
        id: (rawId || `link_${idx + 1}`).slice(0, 64),
        platform: VALID_SOCIAL_PLATFORM_SET.has(item.platform) ? item.platform : 'website',
        value: item.value.trim().slice(0, 300),
        ...(rawLabel ? { label: rawLabel } : {}),
      };
    });
}

function sanitizeUidList(raw: unknown, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw
        .filter((item): item is string => typeof item === 'string')
        .map((id) => id.trim())
        .filter((id) => id.length >= 1 && id.length <= 128)
    )
  ).slice(0, maxLen);
}

function buildUserDocRepairPatch(
  uid: string,
  existingData: Record<string, unknown>,
  incomingPayload: Record<string, unknown>
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};
  const willSet = (key: string) => Object.prototype.hasOwnProperty.call(incomingPayload, key);

  for (const key of Object.keys(existingData)) {
    if (!ALLOWED_USER_PROFILE_KEYS.has(key)) {
      patch[key] = deleteField();
      continue;
    }
    if (existingData[key] === null && !willSet(key)) {
      patch[key] = deleteField();
    }
  }

  const currentUser = auth.currentUser;
  if (typeof existingData.uid !== 'string' || existingData.uid !== uid) {
    patch.uid = uid;
  }
  if (typeof existingData.email !== 'string' || existingData.email.length < 3 || existingData.email.length > 254) {
    patch.email = (currentUser?.email || `${uid}@clearline.local`).trim().toLowerCase().slice(0, 254);
  }
  if (
    !willSet('displayName') &&
    (typeof existingData.displayName !== 'string' ||
      existingData.displayName.trim().length < 1 ||
      existingData.displayName.length > 80)
  ) {
    patch.displayName = cleanDisplayName(currentUser);
  }
  if (!willSet('biometricEnabled') && typeof existingData.biometricEnabled !== 'boolean') {
    patch.biometricEnabled = false;
  }
  if (!willSet('pushEnabled') && typeof existingData.pushEnabled !== 'boolean') {
    patch.pushEnabled = false;
  }
  if (
    !willSet('themePreference') &&
    existingData.themePreference !== 'dark' &&
    existingData.themePreference !== 'light'
  ) {
    patch.themePreference = 'dark';
  }
  if (!existingData.createdAt || typeof (existingData.createdAt as { toMillis?: unknown }).toMillis !== 'function') {
    patch.createdAt = serverTimestamp();
  }

  if (!willSet('username') && 'username' in existingData && existingData.username !== undefined) {
    if (typeof existingData.username !== 'string' || !isValidUsernameFormat(existingData.username)) {
      const normalized = typeof existingData.username === 'string' ? normalizeUsername(existingData.username) : '';
      patch.username = isValidUsernameFormat(normalized) ? normalized : deleteField();
    }
  }
  if (!willSet('usernameChangeCount') && 'usernameChangeCount' in existingData) {
    if (
      typeof existingData.usernameChangeCount !== 'number' ||
      existingData.usernameChangeCount < 0 ||
      existingData.usernameChangeCount > 10000
    ) {
      patch.usernameChangeCount = 0;
    }
  }
  if (!willSet('profileCreatedAtMs') && 'profileCreatedAtMs' in existingData) {
    if (typeof existingData.profileCreatedAtMs !== 'number' || existingData.profileCreatedAtMs <= 0) {
      patch.profileCreatedAtMs = Date.now();
    }
  }
  if (!willSet('locale') && 'locale' in existingData) {
    const loc = typeof existingData.locale === 'string' ? existingData.locale.trim().slice(0, 20) : '';
    if (loc.length < 2) patch.locale = 'en-US';
  }
  if (!willSet('bio') && 'bio' in existingData) {
    if (typeof existingData.bio !== 'string' || existingData.bio.length > MAX_PROFILE_BIO_CHARS) {
      patch.bio = typeof existingData.bio === 'string' ? existingData.bio.slice(0, MAX_PROFILE_BIO_CHARS) : '';
    }
  }
  if (!willSet('statusMessage') && 'statusMessage' in existingData) {
    if (typeof existingData.statusMessage !== 'string' || existingData.statusMessage.length > 120) {
      patch.statusMessage =
        typeof existingData.statusMessage === 'string'
          ? existingData.statusMessage.slice(0, 120)
          : 'Available on ClearLine';
    }
  }
  if (!willSet('socialLinks') && 'socialLinks' in existingData && existingData.socialLinks !== undefined) {
    if (!Array.isArray(existingData.socialLinks) || existingData.socialLinks.length > 15) {
      patch.socialLinks = sanitizeSocialLinksForFirestore(existingData.socialLinks);
    }
  }
  if (!willSet('photoURL') && 'photoURL' in existingData && !isSafeHttpUrlRule(existingData.photoURL)) {
    patch.photoURL = deleteField();
  }
  if (
    !willSet('avatarDataUrl') &&
    'avatarDataUrl' in existingData &&
    !isSafeProfileMediaRule(existingData.avatarDataUrl, 450000)
  ) {
    patch.avatarDataUrl = deleteField();
  }
  if (
    !willSet('coverDataUrl') &&
    'coverDataUrl' in existingData &&
    !isSafeProfileMediaRule(existingData.coverDataUrl, 450000)
  ) {
    patch.coverDataUrl = deleteField();
  }
  if (
    !willSet('photoFrameId') &&
    'photoFrameId' in existingData &&
    (typeof existingData.photoFrameId !== 'string' || !isValidProfileFrameId(existingData.photoFrameId))
  ) {
    patch.photoFrameId = deleteField();
    if (!willSet('photoFrameExpiresAtMs') && 'photoFrameExpiresAtMs' in existingData) {
      patch.photoFrameExpiresAtMs = deleteField();
    }
  }
  if (
    !willSet('photoFrameExpiresAtMs') &&
    'photoFrameExpiresAtMs' in existingData &&
    (typeof existingData.photoFrameExpiresAtMs !== 'number' ||
      !Number.isFinite(existingData.photoFrameExpiresAtMs) ||
      existingData.photoFrameExpiresAtMs <= 0)
  ) {
    patch.photoFrameExpiresAtMs = deleteField();
  }
  if (
    !willSet('biometricCredentialId') &&
    'biometricCredentialId' in existingData &&
    (typeof existingData.biometricCredentialId !== 'string' || existingData.biometricCredentialId.length > 512)
  ) {
    patch.biometricCredentialId = deleteField();
  }
  if (
    !willSet('phoneNumber') &&
    'phoneNumber' in existingData &&
    (typeof existingData.phoneNumber !== 'string' || existingData.phoneNumber.length > 32)
  ) {
    patch.phoneNumber = typeof existingData.phoneNumber === 'string' ? existingData.phoneNumber.slice(0, 32) : '';
  }

  const stringListLimits: Array<[string, number]> = [
    ['onlineVisibleUids', 100],
    ['onlineExceptUids', 100],
    ['profileVisibleUids', 100],
    ['statusVisibleUids', 100],
    ['watchedPresenceUids', 100],
    ['archivedChatIds', 200],
    ['customContactLists', 30],
  ];
  for (const [key, maxLen] of stringListLimits) {
    if (!willSet(key) && key in existingData && existingData[key] !== undefined) {
      const val = existingData[key];
      const firstInvalid =
        Array.isArray(val) &&
        val.length > 0 &&
        (typeof val[0] !== 'string' || val[0].length < 1 || val[0].length > 128);
      if (!Array.isArray(val) || val.length > maxLen || firstInvalid) {
        patch[key] = sanitizeUidList(val, maxLen);
      }
    }
  }

  const boolKeys = [
    'typingIndicatorsEnabled',
    'readReceiptsEnabled',
    'allowSearchByUsername',
    'allowSearchByEmail',
    'allowSearchByPhone',
    'showSafetyNumberPublicly',
    'profileViewsEnabled',
    'notifyOnFollow',
    'notifyOnOnline',
    'notifyOnOffline',
    'notifySubscribedContent',
    'notifyOnProfileView',
  ];
  for (const bKey of boolKeys) {
    if (!willSet(bKey) && bKey in existingData && typeof existingData[bKey] !== 'boolean') {
      patch[bKey] = Boolean(existingData[bKey]);
    }
  }

  const enumDefaults: Array<[string, string[], string]> = [
    ['onlineVisibility', ['everyone', 'contacts', 'except', 'nobody', 'specific'], 'everyone'],
    ['onlineShareMode', ['everyone', 'same_as_last_seen'], 'same_as_last_seen'],
    ['profileVisibility', ['public', 'private', 'specific'], 'public'],
    ['messagePermission', ['everyone', 'contacts', 'followers'], 'everyone'],
    ['callPermission', ['everyone', 'contacts', 'nobody'], 'everyone'],
    ['groupInvitePermission', ['everyone', 'contacts', 'nobody'], 'everyone'],
    ['statusVisibility', ['everyone', 'contacts', 'specific', 'nobody'], 'everyone'],
  ];
  for (const [key, allowed, fallback] of enumDefaults) {
    if (!willSet(key) && key in existingData && !allowed.includes(String(existingData[key]))) {
      patch[key] = fallback;
    }
  }

  return patch;
}

async function buildDirectoryDocRepairPatch(
  uid: string,
  existingData: Record<string, unknown>,
  incomingPayload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const patch: Record<string, unknown> = {};
  const willSet = (key: string) => Object.prototype.hasOwnProperty.call(incomingPayload, key);

  for (const key of Object.keys(existingData)) {
    if (!ALLOWED_USER_DIRECTORY_KEYS.has(key)) {
      patch[key] = deleteField();
      continue;
    }
    if (
      existingData[key] === null &&
      !willSet(key) &&
      key !== 'verifiedBadge' &&
      key !== 'accountStatus' &&
      key !== 'moderationNote'
    ) {
      patch[key] = deleteField();
    }
  }

  if (typeof existingData.uid !== 'string' || existingData.uid !== uid) {
    patch.uid = uid;
  }
  if (
    !willSet('displayName') &&
    (typeof existingData.displayName !== 'string' ||
      existingData.displayName.trim().length < 1 ||
      existingData.displayName.length > 80)
  ) {
    patch.displayName = cleanDisplayName(auth.currentUser);
  }
  if (
    !willSet('publicKeyJwk') &&
    (!existingData.publicKeyJwk ||
      typeof existingData.publicKeyJwk !== 'object' ||
      Object.keys(existingData.publicKeyJwk as object).length > 12)
  ) {
    const keyRecord = await getOrCreateIdentityKeyPair(uid);
    patch.publicKeyJwk = keyRecord.publicKeyJwk;
    if (!willSet('safetyFingerprint')) patch.safetyFingerprint = keyRecord.safetyFingerprint;
  }
  if (
    !willSet('safetyFingerprint') &&
    (typeof existingData.safetyFingerprint !== 'string' ||
      existingData.safetyFingerprint.length < 8 ||
      existingData.safetyFingerprint.length > 128)
  ) {
    const keyRecord = await getOrCreateIdentityKeyPair(uid);
    patch.safetyFingerprint = keyRecord.safetyFingerprint;
  }
  if (
    !willSet('presence') &&
    existingData.presence !== 'online' &&
    existingData.presence !== 'away' &&
    existingData.presence !== 'offline'
  ) {
    patch.presence = 'online';
  }
  if (!willSet('username') && 'username' in existingData && existingData.username !== undefined) {
    if (typeof existingData.username !== 'string' || !isValidUsernameFormat(existingData.username)) {
      const normalized = typeof existingData.username === 'string' ? normalizeUsername(existingData.username) : '';
      patch.username = isValidUsernameFormat(normalized) ? normalized : deleteField();
    }
  }
  if (!willSet('usernameChangeCount') && 'usernameChangeCount' in existingData) {
    if (
      typeof existingData.usernameChangeCount !== 'number' ||
      existingData.usernameChangeCount < 0 ||
      existingData.usernameChangeCount > 10000
    ) {
      patch.usernameChangeCount = 0;
    }
  }
  if (!willSet('profileCreatedAtMs') && 'profileCreatedAtMs' in existingData) {
    if (typeof existingData.profileCreatedAtMs !== 'number' || existingData.profileCreatedAtMs <= 0) {
      patch.profileCreatedAtMs = Date.now();
    }
  }
  if (!willSet('bio') && 'bio' in existingData) {
    if (typeof existingData.bio !== 'string' || existingData.bio.length > MAX_PROFILE_BIO_CHARS) {
      patch.bio = typeof existingData.bio === 'string' ? existingData.bio.slice(0, MAX_PROFILE_BIO_CHARS) : '';
    }
  }
  if (!willSet('statusMessage') && 'statusMessage' in existingData) {
    if (typeof existingData.statusMessage !== 'string' || existingData.statusMessage.length > 120) {
      patch.statusMessage =
        typeof existingData.statusMessage === 'string'
          ? existingData.statusMessage.slice(0, 120)
          : 'Available on ClearLine';
    }
  }
  if (!willSet('socialLinks') && 'socialLinks' in existingData && existingData.socialLinks !== undefined) {
    if (!Array.isArray(existingData.socialLinks) || existingData.socialLinks.length > 15) {
      patch.socialLinks = sanitizeSocialLinksForFirestore(existingData.socialLinks);
    }
  }
  if (!willSet('photoURL') && 'photoURL' in existingData && !isSafeHttpUrlRule(existingData.photoURL)) {
    patch.photoURL = deleteField();
  }
  if (
    !willSet('avatarDataUrl') &&
    'avatarDataUrl' in existingData &&
    !isSafeProfileMediaRule(existingData.avatarDataUrl, 450000)
  ) {
    patch.avatarDataUrl = deleteField();
  }
  if (
    !willSet('coverDataUrl') &&
    'coverDataUrl' in existingData &&
    !isSafeProfileMediaRule(existingData.coverDataUrl, 450000)
  ) {
    patch.coverDataUrl = deleteField();
  }
  if (
    !willSet('photoFrameId') &&
    'photoFrameId' in existingData &&
    (typeof existingData.photoFrameId !== 'string' || !isValidProfileFrameId(existingData.photoFrameId))
  ) {
    patch.photoFrameId = deleteField();
    if (!willSet('photoFrameExpiresAtMs') && 'photoFrameExpiresAtMs' in existingData) {
      patch.photoFrameExpiresAtMs = deleteField();
    }
  }
  if (
    !willSet('photoFrameExpiresAtMs') &&
    'photoFrameExpiresAtMs' in existingData &&
    (typeof existingData.photoFrameExpiresAtMs !== 'number' ||
      !Number.isFinite(existingData.photoFrameExpiresAtMs) ||
      existingData.photoFrameExpiresAtMs <= 0)
  ) {
    patch.photoFrameExpiresAtMs = deleteField();
  }

  for (const [key, maxLen] of [
    ['onlineVisibleUids', 100],
    ['onlineExceptUids', 100],
    ['profileVisibleUids', 100],
    ['statusVisibleUids', 100],
  ] as Array<[string, number]>) {
    if (!willSet(key) && key in existingData && existingData[key] !== undefined) {
      const val = existingData[key];
      const firstInvalid =
        Array.isArray(val) &&
        val.length > 0 &&
        (typeof val[0] !== 'string' || val[0].length < 1 || val[0].length > 128);
      if (!Array.isArray(val) || val.length > maxLen || firstInvalid) {
        patch[key] = sanitizeUidList(val, maxLen);
      }
    }
  }

  for (const bKey of [
    'allowSearchByUsername',
    'allowSearchByEmail',
    'allowSearchByPhone',
    'showSafetyNumberPublicly',
    'profileViewsEnabled',
  ]) {
    if (!willSet(bKey) && bKey in existingData && typeof existingData[bKey] !== 'boolean') {
      patch[bKey] = Boolean(existingData[bKey]);
    }
  }

  for (const [key, allowed, fallback] of [
    ['onlineVisibility', ['everyone', 'contacts', 'except', 'nobody', 'specific'], 'everyone'],
    ['onlineShareMode', ['everyone', 'same_as_last_seen'], 'same_as_last_seen'],
    ['profileVisibility', ['public', 'private', 'specific'], 'public'],
    ['messagePermission', ['everyone', 'contacts', 'followers'], 'everyone'],
    ['callPermission', ['everyone', 'contacts', 'nobody'], 'everyone'],
    ['groupInvitePermission', ['everyone', 'contacts', 'nobody'], 'everyone'],
    ['statusVisibility', ['everyone', 'contacts', 'specific', 'nobody'], 'everyone'],
  ] as Array<[string, string[], string]>) {
    if (!willSet(key) && key in existingData && !allowed.includes(String(existingData[key]))) {
      patch[key] = fallback;
    }
  }

  return patch;
}

async function updateDirectoryDocWithRepair(
  uid: string,
  payload: Record<string, unknown>,
  createFallback?: Record<string, unknown>
): Promise<void> {
  const dirRef = doc(db, 'userDirectory', uid);
  try {
    await updateDoc(dirRef, payload);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
    const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    const shouldCheckServer =
      code === 'not-found' ||
      code === 'permission-denied' ||
      msg.includes('not found') ||
      msg.includes('permission');
    if (!shouldCheckServer) {
      throw err;
    }

    const serverSnap = await getDocFromServer(dirRef)
      .catch(() => getDocFromCache(dirRef))
      .catch(() => null);
    if (serverSnap && !serverSnap.exists() && createFallback) {
      await setDoc(dirRef, createFallback);
      return;
    }
    if (serverSnap?.exists()) {
      const existingData = serverSnap.data() as Record<string, unknown>;
      const repairPatch = await buildDirectoryDocRepairPatch(uid, existingData, payload);
      if (typeof existingData.profileCreatedAtMs === 'number' && existingData.profileCreatedAtMs > 0) {
        delete repairPatch.profileCreatedAtMs;
      }
      if (typeof existingData.usernameChangeCount === 'number' && typeof payload.usernameChangeCount === 'number') {
        payload.usernameChangeCount = Math.max(
          Math.floor(existingData.usernameChangeCount),
          Math.floor(payload.usernameChangeCount)
        );
      }
      if (Object.keys(repairPatch).length > 0) {
        await updateDoc(dirRef, {
          ...repairPatch,
          ...payload,
          updatedAt: serverTimestamp(),
        });
        return;
      }
    }
    throw err;
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: Partial<{
    displayName: string;
    statusMessage: string;
    locale: string;
    biometricEnabled: boolean;
    biometricCredentialId: string;
    pushEnabled: boolean;
    typingIndicatorsEnabled: boolean;
    readReceiptsEnabled: boolean;
    phoneNumber: string;
    onlineVisibility: OnlineVisibility;
    onlineVisibleUids: string[];
    onlineExceptUids: string[];
    onlineShareMode: OnlineShareMode;
    archivedChatIds: string[];
    customContactLists: string[];
    themePreference: ThemePreference;
    profileViewsEnabled: boolean;
    notifyOnFollow: boolean;
    notifyOnOnline: boolean;
    notifyOnOffline: boolean;
    notifySubscribedContent: boolean;
    notifyOnProfileView: boolean;
    watchedPresenceUids: string[];
  }>
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  const sanitized: Record<string, unknown> = {};
  if (updates.displayName !== undefined) {
    sanitized.displayName = updates.displayName.trim().slice(0, 80) || 'ClearLine User';
  }
  if (updates.statusMessage !== undefined) {
    sanitized.statusMessage = updates.statusMessage.trim().slice(0, 120);
  }
  if (updates.locale !== undefined) {
    const loc = updates.locale.trim().slice(0, 20);
    sanitized.locale = loc.length >= 2 ? loc : 'en-US';
  }
  if (updates.biometricEnabled !== undefined) {
    sanitized.biometricEnabled = Boolean(updates.biometricEnabled);
  }
  if (updates.biometricCredentialId !== undefined) {
    sanitized.biometricCredentialId = updates.biometricCredentialId.slice(0, 512);
  }
  if (updates.pushEnabled !== undefined) {
    sanitized.pushEnabled = Boolean(updates.pushEnabled);
  }
  if (updates.typingIndicatorsEnabled !== undefined) {
    sanitized.typingIndicatorsEnabled = Boolean(updates.typingIndicatorsEnabled);
  }
  if (updates.readReceiptsEnabled !== undefined) {
    sanitized.readReceiptsEnabled = Boolean(updates.readReceiptsEnabled);
  }
  if (updates.phoneNumber !== undefined) {
    sanitized.phoneNumber = updates.phoneNumber.trim().slice(0, 32);
  }
  if (updates.onlineVisibility !== undefined) {
    sanitized.onlineVisibility = updates.onlineVisibility;
  }
  if (updates.onlineVisibleUids !== undefined) {
    sanitized.onlineVisibleUids = Array.from(
      new Set(updates.onlineVisibleUids.filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 128))
    ).slice(0, 100);
  }
  if (updates.onlineExceptUids !== undefined) {
    sanitized.onlineExceptUids = Array.from(
      new Set(updates.onlineExceptUids.filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 128))
    ).slice(0, 100);
  }
  if (updates.onlineShareMode !== undefined) {
    sanitized.onlineShareMode =
      updates.onlineShareMode === 'everyone' ? 'everyone' : 'same_as_last_seen';
  }
  if (updates.archivedChatIds !== undefined) {
    sanitized.archivedChatIds = Array.from(
      new Set(updates.archivedChatIds.filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 128))
    ).slice(0, 200);
  }
  if (updates.customContactLists !== undefined) {
    sanitized.customContactLists = Array.from(
      new Set(updates.customContactLists.map((l) => l.trim().slice(0, 40)).filter(Boolean))
    ).slice(0, 30);
  }
  if (updates.themePreference !== undefined) {
    sanitized.themePreference = updates.themePreference;
  }
  if (updates.profileViewsEnabled !== undefined) {
    sanitized.profileViewsEnabled = Boolean(updates.profileViewsEnabled);
  }
  if (updates.notifyOnFollow !== undefined) {
    sanitized.notifyOnFollow = Boolean(updates.notifyOnFollow);
  }
  if (updates.notifyOnOnline !== undefined) {
    sanitized.notifyOnOnline = Boolean(updates.notifyOnOnline);
  }
  if (updates.notifyOnOffline !== undefined) {
    sanitized.notifyOnOffline = Boolean(updates.notifyOnOffline);
  }
  if (updates.notifySubscribedContent !== undefined) {
    sanitized.notifySubscribedContent = Boolean(updates.notifySubscribedContent);
  }
  if (updates.notifyOnProfileView !== undefined) {
    sanitized.notifyOnProfileView = Boolean(updates.notifyOnProfileView);
  }
  if (updates.watchedPresenceUids !== undefined) {
    sanitized.watchedPresenceUids = Array.from(
      new Set(
        updates.watchedPresenceUids.filter(
          (id) => typeof id === 'string' && id.trim().length > 0 && id !== uid && id.length <= 128
        )
      )
    ).slice(0, 100);
  }

  try {
    await updateUserDocWithRepair(uid, {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
    if (updates.profileViewsEnabled !== undefined) {
      await updateDirectoryDocWithRepair(uid, {
        profileViewsEnabled: Boolean(updates.profileViewsEnabled),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

async function updateUserDocWithRepair(
  uid: string,
  payload: Record<string, unknown>
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  try {
    await updateDoc(userRef, payload);
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
    const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    const shouldCheckServer =
      code === 'not-found' ||
      code === 'permission-denied' ||
      msg.includes('not found') ||
      msg.includes('permission');
    if (!shouldCheckServer) {
      throw err;
    }

    const serverSnap = await getDocFromServer(userRef)
      .catch(() => getDocFromCache(userRef))
      .catch(() => null);
    if (serverSnap && !serverSnap.exists()) {
      const currentUser = auth.currentUser;
      if (currentUser && currentUser.uid === uid) {
        const safePayload: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(payload)) {
          if (k === 'updatedAt' || k === 'createdAt') continue;
          if (v !== undefined) safePayload[k] = v;
        }
        await setDoc(userRef, {
          uid,
          email: (currentUser.email || `${uid}@clearline.local`).trim().toLowerCase(),
          displayName: cleanDisplayName(currentUser),
          biometricEnabled: false,
          pushEnabled: typeof Notification !== 'undefined' && Notification.permission === 'granted',
          themePreference: 'dark',
          ...safePayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return;
      }
      throw err;
    }

    if (serverSnap?.exists()) {
      const existingData = serverSnap.data() as Record<string, unknown>;
      const repairPatch = buildUserDocRepairPatch(uid, existingData, payload);
      if (Object.keys(repairPatch).length > 0) {
        await updateDoc(userRef, {
          ...repairPatch,
          ...payload,
          updatedAt: serverTimestamp(),
        });
        return;
      }
    }

    throw err;
  }
}

export async function updateUserPresence(uid: string, presence: UserPresence): Promise<void> {
  if (!uid) return;
  const dirRef = doc(db, 'userDirectory', uid);
  try {
    await updateDoc(dirRef, {
      presence,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal background presence sync (e.g. offline, tab closing, or doc bootstrapping)
  }
}

export async function updateUserProfileAndDirectory(
  uid: string,
  email: string,
  safetyFingerprint: string,
  updates: {
    displayName: string;
    username?: string;
    previousUsername?: string;
    previousUsernameChangeCount?: number;
    bio?: string;
    socialLinks?: SocialProfileLink[];
    statusMessage: string;
    locale: string;
    presence: UserPresence;
    onlineVisibility: OnlineVisibility;
    onlineVisibleUids: string[];
    onlineExceptUids?: string[];
    onlineShareMode?: OnlineShareMode;
    profileVisibility?: ProfileVisibility;
    profileVisibleUids?: string[];
    allowSearchByUsername?: boolean;
    allowSearchByEmail?: boolean;
    allowSearchByPhone?: boolean;
    messagePermission?: MessagePermission;
    callPermission?: CallPermission;
    groupInvitePermission?: GroupInvitePermission;
    statusVisibility?: StatusVisibility;
    statusVisibleUids?: string[];
    showSafetyNumberPublicly?: boolean;
    profileViewsEnabled?: boolean;
    notifyOnFollow?: boolean;
    notifyOnOnline?: boolean;
    notifyOnOffline?: boolean;
    notifySubscribedContent?: boolean;
    notifyOnProfileView?: boolean;
    watchedPresenceUids?: string[];
    avatarDataUrl?: string | null;
    coverDataUrl?: string | null;
    photoFrameId?: string | null;
    photoFrameExpiresAtMs?: number | null;
    phoneNumber?: string;
    previousPhoneNumber?: string;
    typingIndicatorsEnabled: boolean;
    readReceiptsEnabled: boolean;
  }
): Promise<{ normalizedUsername?: string; usernameChangeCount: number }> {
  const safeName = updates.displayName.trim().slice(0, 80) || 'ClearLine User';
  const safeStatus = updates.statusMessage.trim().slice(0, 120);
  const rawBio = updates.bio !== undefined ? updates.bio.trim() : undefined;
  if (rawBio !== undefined && countWords(rawBio) > MAX_PROFILE_BIO_WORDS) {
    throw new Error(`About / Bio cannot exceed ${MAX_PROFILE_BIO_WORDS.toLocaleString()} words.`);
  }
  const safeBio = rawBio !== undefined ? rawBio.slice(0, MAX_PROFILE_BIO_CHARS) : undefined;
  const safeSocialLinks: SocialProfileLink[] | undefined = updates.socialLinks
    ? updates.socialLinks
        .filter((item) => item && item.value && item.value.trim().length > 0)
        .slice(0, 15)
        .map((item, idx) => ({
          id: (item.id || `link_${idx + 1}`).slice(0, 64),
          platform: VALID_SOCIAL_PLATFORM_SET.has(item.platform) ? item.platform : 'website',
          value: item.value.trim().slice(0, 300),
          ...(item.label?.trim() ? { label: item.label.trim().slice(0, 60) } : {}),
        }))
    : undefined;
  const trimmedLocale = updates.locale.trim().slice(0, 20);
  const safeLocale = trimmedLocale.length >= 2 ? trimmedLocale : 'en-US';
  const rawPhone = updates.phoneNumber ? updates.phoneNumber.trim() : '';
  const safePhone = rawPhone ? normalizePhoneNumber(rawPhone) : '';
  if (rawPhone && !safePhone) {
    throw new Error('Enter a valid mobile number (7–15 digits) or leave blank.');
  }
  const prevPhone = updates.previousPhoneNumber
    ? normalizePhoneNumber(updates.previousPhoneNumber)
    : '';
  const safeVisibleUids = Array.from(
    new Set(updates.onlineVisibleUids.filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 128))
  ).slice(0, 100);
  const safeExceptUids = updates.onlineExceptUids
    ? Array.from(
        new Set(updates.onlineExceptUids.filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 128))
      ).slice(0, 100)
    : undefined;
  const safeProfileVisibleUids = updates.profileVisibleUids
    ? Array.from(
        new Set(updates.profileVisibleUids.filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 128))
      ).slice(0, 100)
    : undefined;
  const safeStatusVisibleUids = updates.statusVisibleUids
    ? Array.from(
        new Set(updates.statusVisibleUids.filter((id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 128))
      ).slice(0, 100)
    : undefined;

  const hasUsernameArg = updates.username !== undefined;
  const normalizedUsername = hasUsernameArg ? normalizeUsername(updates.username || '') : undefined;

  if (hasUsernameArg && normalizedUsername && !isValidUsernameFormat(normalizedUsername)) {
    throw new Error('Username must be 3–24 lowercase letters, numbers, or underscores.');
  }

  const normalizedAvatarUrl =
    typeof updates.avatarDataUrl === 'string' && updates.avatarDataUrl.trim()
      ? normalizeProfileMediaDataUrl(updates.avatarDataUrl)
      : updates.avatarDataUrl === null
      ? null
      : undefined;
  const normalizedCoverUrl =
    typeof updates.coverDataUrl === 'string' && updates.coverDataUrl.trim()
      ? normalizeProfileMediaDataUrl(updates.coverDataUrl)
      : updates.coverDataUrl === null
      ? null
      : undefined;

  if (normalizedAvatarUrl && normalizedAvatarUrl.length > MAX_PROFILE_AVATAR_DATA_LENGTH) {
    throw new Error('Profile media exceeds ~320 KB limit. Try a smaller photo, GIF, or shorter clip.');
  }
  if (normalizedCoverUrl && normalizedCoverUrl.length > MAX_PROFILE_COVER_DATA_LENGTH) {
    throw new Error('Wall cover media exceeds ~320 KB limit. Try a smaller photo, GIF, or shorter clip.');
  }

  const userRef = doc(db, 'users', uid);
  const dirRef = doc(db, 'userDirectory', uid);
  let serverProfile: Partial<UserPrivateProfile> | undefined;
  let serverDir: Partial<UserDirectoryEntry> | undefined;
  let dirExists = false;

  try {
    const [uSnap, dSnap] = await Promise.all([
      getDocFromServer(userRef).catch(() => getDoc(userRef)),
      getDocFromServer(dirRef).catch(() => getDoc(dirRef)),
    ]);
    if (uSnap.exists()) {
      serverProfile = uSnap.data() as UserPrivateProfile;
    }
    if (dSnap.exists()) {
      serverDir = dSnap.data() as UserDirectoryEntry;
      dirExists = true;
    }
  } catch {
    // Proceed with local state fallback if reads are unavailable
  }

  const prevUsernameFromArg = updates.previousUsername
    ? normalizeUsername(updates.previousUsername)
    : undefined;
  const prevUsernameFromServer = serverProfile?.username
    ? normalizeUsername(serverProfile.username)
    : undefined;
  const prevUsername = prevUsernameFromServer || prevUsernameFromArg;

  if (hasUsernameArg && normalizedUsername && normalizedUsername !== prevUsername) {
    const check = await checkUsernameAvailability(normalizedUsername, uid);
    if (!check.available) {
      throw new Error(check.reason || `@${normalizedUsername} is already taken.`);
    }
  }

  const prevChangeCountArg =
    typeof updates.previousUsernameChangeCount === 'number' &&
    updates.previousUsernameChangeCount >= 0
      ? Math.floor(updates.previousUsernameChangeCount)
      : 0;
  const serverUserChangeCount =
    typeof serverProfile?.usernameChangeCount === 'number' && serverProfile.usernameChangeCount >= 0
      ? Math.floor(serverProfile.usernameChangeCount)
      : 0;
  const serverDirChangeCount =
    typeof serverDir?.usernameChangeCount === 'number' && serverDir.usernameChangeCount >= 0
      ? Math.floor(serverDir.usernameChangeCount)
      : 0;
  const baseChangeCount = Math.max(prevChangeCountArg, serverUserChangeCount, serverDirChangeCount);

  const usernameActuallyChanged =
    hasUsernameArg &&
    Boolean(prevUsername) &&
    (normalizedUsername || '') !== prevUsername;
  const nextUsernameChangeCount = usernameActuallyChanged
    ? baseChangeCount + 1
    : baseChangeCount;

  const allowUsernameSearch = updates.allowSearchByUsername !== false;
  const allowEmailSearch = updates.allowSearchByEmail !== false;
  const allowPhoneSearch = updates.allowSearchByPhone !== false;

  const userUpdate: Record<string, unknown> = {
    displayName: safeName,
    statusMessage: safeStatus,
    locale: safeLocale,
    phoneNumber: safePhone,
    onlineVisibility: updates.onlineVisibility,
    onlineVisibleUids: safeVisibleUids,
    typingIndicatorsEnabled: updates.typingIndicatorsEnabled,
    readReceiptsEnabled: updates.readReceiptsEnabled,
    updatedAt: serverTimestamp(),
  };

  const dirUpdate: Record<string, unknown> = {
    displayName: safeName,
    statusMessage: safeStatus,
    presence: updates.presence,
    onlineVisibility: updates.onlineVisibility,
    onlineVisibleUids: safeVisibleUids,
    updatedAt: serverTimestamp(),
  };

  if (safeExceptUids !== undefined) {
    userUpdate.onlineExceptUids = safeExceptUids;
    dirUpdate.onlineExceptUids = safeExceptUids;
  }
  if (updates.onlineShareMode !== undefined) {
    const shareMode = updates.onlineShareMode === 'everyone' ? 'everyone' : 'same_as_last_seen';
    userUpdate.onlineShareMode = shareMode;
    dirUpdate.onlineShareMode = shareMode;
  }
  if (updates.allowSearchByUsername !== undefined) {
    userUpdate.allowSearchByUsername = allowUsernameSearch;
    dirUpdate.allowSearchByUsername = allowUsernameSearch;
  }
  if (updates.allowSearchByEmail !== undefined) {
    userUpdate.allowSearchByEmail = allowEmailSearch;
    dirUpdate.allowSearchByEmail = allowEmailSearch;
  }
  if (updates.allowSearchByPhone !== undefined) {
    userUpdate.allowSearchByPhone = allowPhoneSearch;
    dirUpdate.allowSearchByPhone = allowPhoneSearch;
  }
  if (updates.messagePermission !== undefined) {
    userUpdate.messagePermission = updates.messagePermission;
    dirUpdate.messagePermission = updates.messagePermission;
  }
  if (updates.callPermission !== undefined) {
    userUpdate.callPermission = updates.callPermission;
    dirUpdate.callPermission = updates.callPermission;
  }
  if (updates.groupInvitePermission !== undefined) {
    userUpdate.groupInvitePermission = updates.groupInvitePermission;
    dirUpdate.groupInvitePermission = updates.groupInvitePermission;
  }
  if (updates.statusVisibility !== undefined) {
    userUpdate.statusVisibility = updates.statusVisibility;
    dirUpdate.statusVisibility = updates.statusVisibility;
  }
  if (safeStatusVisibleUids !== undefined) {
    userUpdate.statusVisibleUids = safeStatusVisibleUids;
    dirUpdate.statusVisibleUids = safeStatusVisibleUids;
  }
  if (updates.showSafetyNumberPublicly !== undefined) {
    userUpdate.showSafetyNumberPublicly = updates.showSafetyNumberPublicly;
    dirUpdate.showSafetyNumberPublicly = updates.showSafetyNumberPublicly;
  }
  if (updates.profileViewsEnabled !== undefined) {
    const pv = Boolean(updates.profileViewsEnabled);
    userUpdate.profileViewsEnabled = pv;
    dirUpdate.profileViewsEnabled = pv;
  }
  if (updates.notifyOnFollow !== undefined) {
    userUpdate.notifyOnFollow = Boolean(updates.notifyOnFollow);
  }
  if (updates.notifyOnOnline !== undefined) {
    userUpdate.notifyOnOnline = Boolean(updates.notifyOnOnline);
  }
  if (updates.notifyOnOffline !== undefined) {
    userUpdate.notifyOnOffline = Boolean(updates.notifyOnOffline);
  }
  if (updates.notifySubscribedContent !== undefined) {
    userUpdate.notifySubscribedContent = Boolean(updates.notifySubscribedContent);
  }
  if (updates.notifyOnProfileView !== undefined) {
    userUpdate.notifyOnProfileView = Boolean(updates.notifyOnProfileView);
  }
  if (updates.watchedPresenceUids !== undefined) {
    userUpdate.watchedPresenceUids = Array.from(
      new Set(
        updates.watchedPresenceUids.filter(
          (id) => typeof id === 'string' && id.trim().length > 0 && id !== uid && id.length <= 128
        )
      )
    ).slice(0, 100);
  }
  if (safeBio !== undefined) {
    userUpdate.bio = safeBio;
    dirUpdate.bio = safeBio;
  }
  if (safeSocialLinks !== undefined) {
    userUpdate.socialLinks = safeSocialLinks;
    dirUpdate.socialLinks = safeSocialLinks;
  }
  if (updates.profileVisibility !== undefined) {
    userUpdate.profileVisibility = updates.profileVisibility;
    dirUpdate.profileVisibility = updates.profileVisibility;
  }
  if (safeProfileVisibleUids !== undefined) {
    userUpdate.profileVisibleUids = safeProfileVisibleUids;
    dirUpdate.profileVisibleUids = safeProfileVisibleUids;
  }
  if (updates.avatarDataUrl !== undefined) {
    if (normalizedAvatarUrl) {
      userUpdate.avatarDataUrl = normalizedAvatarUrl;
      dirUpdate.avatarDataUrl = normalizedAvatarUrl;
    } else {
      userUpdate.avatarDataUrl = deleteField();
      dirUpdate.avatarDataUrl = deleteField();
    }
  }
  if (updates.coverDataUrl !== undefined) {
    if (normalizedCoverUrl) {
      userUpdate.coverDataUrl = normalizedCoverUrl;
      dirUpdate.coverDataUrl = normalizedCoverUrl;
    } else {
      userUpdate.coverDataUrl = deleteField();
      dirUpdate.coverDataUrl = deleteField();
    }
  }
  if (updates.photoFrameId !== undefined) {
    if (isValidProfileFrameId(updates.photoFrameId)) {
      userUpdate.photoFrameId = updates.photoFrameId;
      dirUpdate.photoFrameId = updates.photoFrameId;
      if (
        typeof updates.photoFrameExpiresAtMs === 'number' &&
        Number.isFinite(updates.photoFrameExpiresAtMs) &&
        updates.photoFrameExpiresAtMs > 0
      ) {
        const expMs = Math.floor(updates.photoFrameExpiresAtMs);
        userUpdate.photoFrameExpiresAtMs = expMs;
        dirUpdate.photoFrameExpiresAtMs = expMs;
      } else {
        userUpdate.photoFrameExpiresAtMs = deleteField();
        dirUpdate.photoFrameExpiresAtMs = deleteField();
      }
    } else {
      userUpdate.photoFrameId = deleteField();
      dirUpdate.photoFrameId = deleteField();
      userUpdate.photoFrameExpiresAtMs = deleteField();
      dirUpdate.photoFrameExpiresAtMs = deleteField();
    }
  }
  if (hasUsernameArg) {
    if (normalizedUsername) {
      userUpdate.username = normalizedUsername;
      dirUpdate.username = normalizedUsername;
    } else {
      userUpdate.username = deleteField();
      dirUpdate.username = deleteField();
    }
    if (
      usernameActuallyChanged ||
      typeof serverProfile?.usernameChangeCount !== 'number'
    ) {
      userUpdate.usernameChangeCount = nextUsernameChangeCount;
    }
    if (
      usernameActuallyChanged ||
      typeof serverDir?.usernameChangeCount !== 'number'
    ) {
      dirUpdate.usernameChangeCount = nextUsernameChangeCount;
    }
  }

  // Update private profile document first with exact error attribution
  try {
    await updateUserDocWithRepair(uid, userUpdate);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }

  const buildCreateDirPayload = async (): Promise<Record<string, unknown>> => {
    const keyRecord = await getOrCreateIdentityKeyPair(uid);
    const createdMs =
      typeof serverProfile?.profileCreatedAtMs === 'number' && serverProfile.profileCreatedAtMs > 0
        ? serverProfile.profileCreatedAtMs
        : typeof serverProfile?.createdAt?.toMillis === 'function'
          ? serverProfile.createdAt.toMillis()
          : Date.now();
    const createDirPayload: Record<string, unknown> = {
      uid,
      displayName: safeName,
      usernameChangeCount: nextUsernameChangeCount,
      profileCreatedAtMs: Math.max(1, createdMs),
      bio: safeBio ?? serverProfile?.bio ?? '',
      socialLinks: safeSocialLinks ?? sanitizeSocialLinksForFirestore(serverProfile?.socialLinks),
      statusMessage: safeStatus,
      publicKeyJwk: keyRecord.publicKeyJwk,
      safetyFingerprint: safetyFingerprint || keyRecord.safetyFingerprint,
      presence: updates.presence,
      onlineVisibility: updates.onlineVisibility,
      onlineVisibleUids: safeVisibleUids,
      onlineExceptUids: safeExceptUids ?? sanitizeUidList(serverProfile?.onlineExceptUids, 100),
      onlineShareMode:
        updates.onlineShareMode ??
        (serverProfile?.onlineShareMode === 'everyone' ? 'everyone' : 'same_as_last_seen'),
      profileVisibility: updates.profileVisibility ?? serverProfile?.profileVisibility ?? 'public',
      profileVisibleUids: safeProfileVisibleUids ?? sanitizeUidList(serverProfile?.profileVisibleUids, 100),
      allowSearchByUsername: allowUsernameSearch,
      allowSearchByEmail: allowEmailSearch,
      allowSearchByPhone: allowPhoneSearch,
      messagePermission: updates.messagePermission ?? serverProfile?.messagePermission ?? 'everyone',
      callPermission: updates.callPermission ?? serverProfile?.callPermission ?? 'everyone',
      groupInvitePermission:
        updates.groupInvitePermission ?? serverProfile?.groupInvitePermission ?? 'everyone',
      statusVisibility: updates.statusVisibility ?? serverProfile?.statusVisibility ?? 'everyone',
      statusVisibleUids: safeStatusVisibleUids ?? sanitizeUidList(serverProfile?.statusVisibleUids, 100),
      showSafetyNumberPublicly:
        updates.showSafetyNumberPublicly ?? serverProfile?.showSafetyNumberPublicly ?? true,
      profileViewsEnabled:
        updates.profileViewsEnabled ?? serverProfile?.profileViewsEnabled ?? true,
      updatedAt: serverTimestamp(),
    };
    const effectivePhoto = serverProfile?.photoURL;
    if (effectivePhoto && isSafeHttpUrlRule(effectivePhoto)) {
      createDirPayload.photoURL = effectivePhoto;
    }
    const effectiveUsername = normalizedUsername || serverProfile?.username;
    if (effectiveUsername && isValidUsernameFormat(effectiveUsername)) {
      createDirPayload.username = effectiveUsername;
    }
    const effectiveAvatar =
      updates.avatarDataUrl !== undefined ? normalizedAvatarUrl : serverProfile?.avatarDataUrl;
    if (effectiveAvatar && isSafeProfileMediaRule(effectiveAvatar, MAX_PROFILE_AVATAR_DATA_LENGTH)) {
      createDirPayload.avatarDataUrl = normalizeProfileMediaDataUrl(effectiveAvatar);
    }
    const effectiveCover =
      updates.coverDataUrl !== undefined ? normalizedCoverUrl : serverProfile?.coverDataUrl;
    if (effectiveCover && isSafeProfileMediaRule(effectiveCover, MAX_PROFILE_COVER_DATA_LENGTH)) {
      createDirPayload.coverDataUrl = normalizeProfileMediaDataUrl(effectiveCover);
    }
    const effectiveFrameId =
      updates.photoFrameId !== undefined ? updates.photoFrameId : serverProfile?.photoFrameId;
    if (isValidProfileFrameId(effectiveFrameId)) {
      createDirPayload.photoFrameId = effectiveFrameId;
      const effectiveFrameExpiry =
        updates.photoFrameId !== undefined
          ? updates.photoFrameExpiresAtMs
          : serverProfile?.photoFrameExpiresAtMs;
      if (
        typeof effectiveFrameExpiry === 'number' &&
        Number.isFinite(effectiveFrameExpiry) &&
        effectiveFrameExpiry > 0
      ) {
        createDirPayload.photoFrameExpiresAtMs = Math.floor(effectiveFrameExpiry);
      }
    }
    return createDirPayload;
  };

  // Update or create public directory document cleanly with full repair fallback
  if (dirExists) {
    try {
      await updateDirectoryDocWithRepair(uid, dirUpdate);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `userDirectory/${uid}`);
    }
  } else {
    const createDirPayload = await buildCreateDirPayload();
    try {
      await setDoc(dirRef, createDirPayload);
    } catch (createErr) {
      try {
        await updateDirectoryDocWithRepair(uid, dirUpdate, createDirPayload);
      } catch {
        handleFirestoreError(createErr, OperationType.CREATE, `userDirectory/${uid}`);
      }
    }
  }

  // Sync discovery lookup indices independently so lookup collisions or transient index checks
  // never block or misattribute profile saves.
  const lookupTasks: Promise<unknown>[] = [];

  if (email) {
    lookupTasks.push(
      (async () => {
        const hash = await hashEmailForLookup(email);
        const emailLookupRef = doc(db, 'emailLookups', hash);
        const existingEmailSnap = await getDoc(emailLookupRef);
        if (allowEmailSearch) {
          if (!existingEmailSnap.exists() || (existingEmailSnap.data() as { uid?: string }).uid === uid) {
            await setDoc(emailLookupRef, {
              uid,
              displayName: safeName,
              safetyFingerprint,
              updatedAt: serverTimestamp(),
            });
          }
        } else if (
          existingEmailSnap.exists() &&
          (existingEmailSnap.data() as { uid?: string }).uid === uid
        ) {
          await deleteDoc(emailLookupRef);
        }
      })().catch(() => undefined)
    );
  }

  if (prevPhone && (prevPhone !== safePhone || !allowPhoneSearch)) {
    lookupTasks.push(
      (async () => {
        const oldPhoneHash = await hashPhoneForLookup(prevPhone);
        const oldPhoneRef = doc(db, 'phoneLookups', oldPhoneHash);
        const existingOldPhone = await getDoc(oldPhoneRef);
        if (existingOldPhone.exists() && (existingOldPhone.data() as { uid?: string }).uid === uid) {
          await deleteDoc(oldPhoneRef);
        }
      })().catch(() => undefined)
    );
  }

  if (safePhone) {
    lookupTasks.push(
      (async () => {
        const newPhoneHash = await hashPhoneForLookup(safePhone);
        const newPhoneRef = doc(db, 'phoneLookups', newPhoneHash);
        const existingNewPhone = await getDoc(newPhoneRef);
        if (allowPhoneSearch) {
          if (!existingNewPhone.exists() || (existingNewPhone.data() as { uid?: string }).uid === uid) {
            await setDoc(newPhoneRef, {
              uid,
              displayName: safeName,
              safetyFingerprint,
              updatedAt: serverTimestamp(),
            });
          }
        } else if (
          safePhone !== prevPhone &&
          existingNewPhone.exists() &&
          (existingNewPhone.data() as { uid?: string }).uid === uid
        ) {
          await deleteDoc(newPhoneRef);
        }
      })().catch(() => undefined)
    );
  }

  if (hasUsernameArg && prevUsername && prevUsername !== normalizedUsername) {
    lookupTasks.push(
      (async () => {
        const oldUnameRef = doc(db, 'usernameLookups', prevUsername);
        const oldUnameSnap = await getDoc(oldUnameRef);
        if (oldUnameSnap.exists() && (oldUnameSnap.data() as { uid?: string }).uid === uid) {
          await deleteDoc(oldUnameRef);
        }
      })().catch(() => undefined)
    );
  }

  if (hasUsernameArg && normalizedUsername) {
    lookupTasks.push(
      (async () => {
        const unameRef = doc(db, 'usernameLookups', normalizedUsername);
        const unameSnap = await getDoc(unameRef);
        if (!unameSnap.exists() || (unameSnap.data() as { uid?: string }).uid === uid) {
          await setDoc(unameRef, {
            uid,
            username: normalizedUsername,
            displayName: safeName,
            safetyFingerprint,
            searchable: allowUsernameSearch,
            updatedAt: serverTimestamp(),
          });
        }
      })().catch(() => undefined)
    );
  }

  await Promise.all(lookupTasks);

  return {
    normalizedUsername: normalizedUsername || undefined,
    usernameChangeCount: nextUsernameChangeCount,
  };
}

export async function setChatTypingState(
  chatId: string,
  uid: string,
  displayName: string,
  memberUids: string[],
  isTyping: boolean,
  activity: 'typing' | 'recording' = 'typing'
): Promise<void> {
  const typingRef = doc(db, 'chats', chatId, 'typing', uid);
  try {
    await setDoc(typingRef, {
      uid,
      displayName: displayName.slice(0, 80) || 'User',
      memberUids,
      isTyping,
      activity,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-critical ephemeral typing indicator; ignore transient offline write errors
  }
}

export async function checkIsAdmin(uid: string, email?: string | null): Promise<boolean> {
  if (email && email.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

async function writeAdminAuditLog(
  actorId: string,
  actorName: string,
  action: string,
  detail: string
): Promise<void> {
  try {
    await addDoc(collection(db, 'auditLogs'), {
      actorId,
      actorName: actorName.slice(0, 80),
      action: action.slice(0, 80),
      detail: detail.slice(0, 240),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'auditLogs');
  }
}

export async function logAdminQaCheck(
  actorId: string,
  actorName: string,
  detail: string
): Promise<void> {
  await writeAdminAuditLog(actorId, actorName, 'QA System & Call Health Check', detail);
}

export async function saveWorkspaceSettings(
  settings: Omit<WorkspaceSettings, 'updatedBy' | 'updatedAt'>,
  actorUid: string,
  actorName: string
): Promise<void> {
  const payload = {
    allowVoiceCalls: settings.allowVoiceCalls,
    allowVideoCalls: settings.allowVideoCalls !== false,
    allowMediaSharing: settings.allowMediaSharing,
    allowStatuses: settings.allowStatuses !== false,
    allowVoiceNotes: settings.allowVoiceNotes !== false,
    allowStickersAndReactions: settings.allowStickersAndReactions !== false,
    allowLocationSharing: settings.allowLocationSharing !== false,
    allowTypingIndicators: settings.allowTypingIndicators,
    requireBiometricPolicy: settings.requireBiometricPolicy,
    maintenanceMode: settings.maintenanceMode,
    maintenanceNotice: (settings.maintenanceNotice || '').slice(0, 200),
    maxGroupMembers: Math.max(2, Math.min(25, Math.round(settings.maxGroupMembers))),
    latestVersion: settings.latestVersion.trim().slice(0, 32) || '2.4.0',
    updatedBy: actorUid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'appSettings', 'global'), payload);
    await writeAdminAuditLog(
      actorUid,
      actorName,
      'UPDATE_POLICY',
      `Updated workspace policy (v${payload.latestVersion}, Voice=${payload.allowVoiceCalls}, Video=${payload.allowVideoCalls}, Media=${payload.allowMediaSharing}, Status=${payload.allowStatuses}, Audio=${payload.allowVoiceNotes})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appSettings/global');
  }
}

export async function publishSystemAnnouncement(
  input: {
    title: string;
    version: string;
    category: AnnouncementCategory;
    summary: string;
    published: boolean;
  },
  actorUid: string,
  actorName: string
): Promise<void> {
  try {
    await addDoc(collection(db, 'systemAnnouncements'), {
      title: input.title.trim().slice(0, 100),
      version: input.version.trim().slice(0, 32) || '2.4.0',
      category: input.category,
      summary: input.summary.trim().slice(0, 500),
      published: input.published,
      authorId: actorUid,
      createdAt: serverTimestamp(),
    });
    await writeAdminAuditLog(
      actorUid,
      actorName,
      'PUBLISH_UPDATE',
      `Published ${input.category} update: ${input.title.trim().slice(0, 100)}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'systemAnnouncements');
  }
}

export async function updateSystemAnnouncement(
  id: string,
  input: {
    title: string;
    version: string;
    category: AnnouncementCategory;
    summary: string;
    published: boolean;
  },
  actorUid: string,
  actorName: string
): Promise<void> {
  try {
    const cleanTitle = input.title.trim().slice(0, 100);
    await updateDoc(doc(db, 'systemAnnouncements', id), {
      title: cleanTitle,
      version: input.version.trim().slice(0, 32) || '2.4.0',
      category: input.category,
      summary: input.summary.trim().slice(0, 500),
      published: input.published,
    });
    await writeAdminAuditLog(
      actorUid,
      actorName,
      'EDIT_UPDATE',
      `Edited announcement (${cleanTitle}) [live=${input.published}]`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `systemAnnouncements/${id}`);
  }
}

export async function toggleAnnouncementPublished(
  id: string,
  published: boolean,
  actorUid: string,
  actorName: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'systemAnnouncements', id), { published });
    await writeAdminAuditLog(
      actorUid,
      actorName,
      'TOGGLE_UPDATE',
      `Set announcement ${id} published=${published}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `systemAnnouncements/${id}`);
  }
}

export async function deleteSystemAnnouncement(
  id: string,
  actorUid: string,
  actorName: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'systemAnnouncements', id));
    await writeAdminAuditLog(actorUid, actorName, 'DELETE_UPDATE', `Deleted announcement ${id}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `systemAnnouncements/${id}`);
  }
}

export async function grantAdminAccess(
  targetUid: string,
  targetDisplayName: string,
  actorUid: string,
  actorName: string,
  options?: {
    role?: AdminRole;
    teamTitle?: string;
  }
): Promise<void> {
  try {
    const role: AdminRole = options?.role || 'moderator';
    const cleanTitle = options?.teamTitle?.trim().slice(0, 60) || '';
    const payload: Record<string, unknown> = {
      uid: targetUid,
      displayName: targetDisplayName.slice(0, 80),
      grantedBy: actorUid,
      role,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanTitle) payload.teamTitle = cleanTitle;
    await setDoc(doc(db, 'admins', targetUid), payload);
    await writeAdminAuditLog(
      actorUid,
      actorName,
      'GRANT_ADMIN',
      `Granted ${role} admin access to ${targetDisplayName} (${targetUid})`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${targetUid}`);
  }
}

export async function updateAdminMemberRole(
  targetUid: string,
  targetDisplayName: string,
  updates: {
    role: AdminRole;
    teamTitle?: string;
  },
  actorUid: string,
  actorName: string
): Promise<void> {
  try {
    const cleanTitle = updates.teamTitle?.trim().slice(0, 60) || '';
    await updateDoc(doc(db, 'admins', targetUid), {
      role: updates.role,
      teamTitle: cleanTitle ? cleanTitle : deleteField(),
      displayName: targetDisplayName.slice(0, 80),
      updatedAt: serverTimestamp(),
    });
    await writeAdminAuditLog(
      actorUid,
      actorName,
      'UPDATE_ADMIN_ROLE',
      `Updated ${targetDisplayName} role to ${updates.role}${cleanTitle ? ` (${cleanTitle})` : ''}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `admins/${targetUid}`);
  }
}

export async function revokeAdminAccess(
  targetUid: string,
  actorUid: string,
  actorName: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', targetUid));
    await writeAdminAuditLog(
      actorUid,
      actorName,
      'REVOKE_ADMIN',
      `Revoked admin access from ${targetUid}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${targetUid}`);
  }
}

export async function adminModerateUserDirectory(
  targetUid: string,
  targetDisplayName: string,
  updates: {
    verifiedBadge?: boolean;
    accountStatus?: AccountModerationStatus;
    moderationNote?: string;
  },
  actorUid: string,
  actorName: string
): Promise<void> {
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    const summaryParts: string[] = [];
    if (typeof updates.verifiedBadge === 'boolean') {
      payload.verifiedBadge = updates.verifiedBadge;
      summaryParts.push(`verified=${updates.verifiedBadge}`);
    }
    if (updates.accountStatus) {
      payload.accountStatus = updates.accountStatus;
      summaryParts.push(`status=${updates.accountStatus}`);
    }
    if (typeof updates.moderationNote === 'string') {
      const cleanNote = updates.moderationNote.trim().slice(0, 300);
      payload.moderationNote = cleanNote ? cleanNote : deleteField();
      if (cleanNote) summaryParts.push('note updated');
    }
    await updateDoc(doc(db, 'userDirectory', targetUid), payload);
    await writeAdminAuditLog(
      actorUid,
      actorName,
      'MODERATE_USER',
      `Updated ${targetDisplayName} (${targetUid}): ${summaryParts.join(', ')}`.slice(0, 240)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `userDirectory/${targetUid}`);
  }
}

export async function adminSetGlobalFeedPinned(
  postId: string,
  pinned: boolean,
  actorUid: string,
  actorName: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'globalFeedPosts', postId), {
      pinned,
      updatedAt: serverTimestamp(),
    });
    await writeAdminAuditLog(
      actorUid,
      actorName,
      pinned ? 'PIN_FEED_POST' : 'UNPIN_FEED_POST',
      `${pinned ? 'Pinned' : 'Unpinned'} Global Feed post ${postId}`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `globalFeedPosts/${postId}`);
  }
}

export async function adminDeleteContentItem(
  input: {
    targetType: 'post' | 'status' | 'page' | 'group';
    targetId: string;
    title: string;
    chunkCount?: number;
  },
  actorUid: string,
  actorName: string
): Promise<void> {
  if (input.targetType === 'post') {
    await deleteGlobalFeedPost(input.targetId);
  } else if (input.targetType === 'status') {
    await deleteStatusPost(input.targetId, input.chunkCount || 0);
  } else if (input.targetType === 'page') {
    await deleteCommunityPage(input.targetId);
  } else if (input.targetType === 'group') {
    await deleteCommunityGroup(input.targetId);
  }
  await writeAdminAuditLog(
    actorUid,
    actorName,
    'REMOVE_CONTENT',
    `Removed ${input.targetType} "${input.title.slice(0, 80)}" (${input.targetId})`
  );
}

function canReturnLookupMatch(
  entry: UserDirectoryEntry,
  method: 'username' | 'email' | 'phone' | 'uid',
  options?: { viewerUid?: string; bypassPrivacy?: boolean }
): boolean {
  if (options?.bypassPrivacy) return true;
  if (options?.viewerUid && options.viewerUid === entry.uid) return true;
  if (method === 'username') return entry.allowSearchByUsername !== false;
  if (method === 'email') return entry.allowSearchByEmail !== false;
  if (method === 'phone') return entry.allowSearchByPhone !== false;
  return true;
}

export async function lookupUserByEmailOrUid(
  input: string,
  options?: { viewerUid?: string; bypassPrivacy?: boolean }
): Promise<UserDirectoryEntry | null> {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let targetUid = trimmed;
  let lookupMethod: 'username' | 'email' | 'phone' | 'uid' = 'uid';
  const normalizedPhone = !trimmed.includes('@') ? normalizePhoneNumber(trimmed) : '';

  if (trimmed.startsWith('@')) {
    const uname = normalizeUsername(trimmed);
    if (!isValidUsernameFormat(uname)) return null;
    lookupMethod = 'username';
    try {
      const snap = await getDoc(doc(db, 'usernameLookups', uname));
      if (!snap.exists()) return null;
      const unameData = snap.data() as { uid: string; searchable?: boolean };
      if (
        unameData.searchable === false &&
        !options?.bypassPrivacy &&
        unameData.uid !== options?.viewerUid
      ) {
        return null;
      }
      targetUid = unameData.uid;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `usernameLookups/${uname}`);
    }
  } else if (trimmed.includes('@')) {
    lookupMethod = 'email';
    const hash = await hashEmailForLookup(trimmed);
    const lookupRef = doc(db, 'emailLookups', hash);
    try {
      const lookupSnap = await getDoc(lookupRef);
      if (!lookupSnap.exists()) return null;
      targetUid = (lookupSnap.data() as { uid: string }).uid;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `emailLookups/${hash}`);
    }
  } else if (
    normalizedPhone &&
    (trimmed.startsWith('+') || /[\s()-]/.test(trimmed) || /^\d{7,15}$/.test(trimmed))
  ) {
    lookupMethod = 'phone';
    const phoneHash = await hashPhoneForLookup(normalizedPhone);
    const phoneLookupRef = doc(db, 'phoneLookups', phoneHash);
    try {
      const lookupSnap = await getDoc(phoneLookupRef);
      if (lookupSnap.exists()) {
        targetUid = (lookupSnap.data() as { uid: string }).uid;
      } else if (/[\s()+-]/.test(trimmed) || /^\d{7,15}$/.test(trimmed)) {
        return null;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `phoneLookups/${phoneHash}`);
    }
  }

  if (/^[a-zA-Z0-9_\-]+$/.test(targetUid)) {
    const dirRef = doc(db, 'userDirectory', targetUid);
    try {
      const dirSnap = await getDoc(dirRef);
      if (dirSnap.exists()) {
        const entry = dirSnap.data() as UserDirectoryEntry;
        if (canReturnLookupMatch(entry, lookupMethod, options)) {
          return entry;
        }
        return null;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `userDirectory/${targetUid}`);
    }
  }

  // Fallback: check if user entered bare username without '@'
  const maybeUname = normalizeUsername(trimmed);
  if (lookupMethod === 'uid' && isValidUsernameFormat(maybeUname)) {
    try {
      const unameSnap = await getDoc(doc(db, 'usernameLookups', maybeUname));
      if (unameSnap.exists()) {
        const unameData = unameSnap.data() as { uid: string; searchable?: boolean };
        if (
          unameData.searchable === false &&
          !options?.bypassPrivacy &&
          unameData.uid !== options?.viewerUid
        ) {
          return null;
        }
        const dirSnap = await getDoc(doc(db, 'userDirectory', unameData.uid));
        if (dirSnap.exists()) {
          const entry = dirSnap.data() as UserDirectoryEntry;
          if (canReturnLookupMatch(entry, 'username', options)) {
            return entry;
          }
        }
      }
    } catch {
      return null;
    }
  }

  return null;
}

export type PeopleSearchMatchSource = 'username' | 'email' | 'phone' | 'id' | 'name' | 'contact';

export interface PeopleSearchResult {
  entry: UserDirectoryEntry;
  matchSource: PeopleSearchMatchSource;
}

export async function searchClearLinePeople(
  rawQuery: string,
  viewerUid: string,
  savedContacts: Array<{ contactUid: string; displayName: string; phoneNumber?: string }> = [],
  preloadedDirectory?: UserDirectoryEntry[]
): Promise<{ results: PeopleSearchResult[]; isSpecificIdentifier: boolean }> {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return { results: [], isSpecificIdentifier: false };
  }

  const qLower = trimmed.toLowerCase();
  const qNoAt = qLower.replace(/^@+/, '');
  const normalizedPhone = !trimmed.includes('@') ? normalizePhoneNumber(trimmed) : '';
  const isSpecificIdentifier =
    trimmed.startsWith('@') ||
    trimmed.includes('@') ||
    Boolean(
      normalizedPhone &&
        (trimmed.startsWith('+') || /[\s()-]/.test(trimmed) || /^\d{7,15}$/.test(trimmed))
    );

  const resultMap = new Map<string, PeopleSearchResult>();

  // 1. Privacy-enforced exact identifier lookup (@username, email, mobile number, or User ID)
  try {
    const exact = await lookupUserByEmailOrUid(trimmed, { viewerUid });
    if (exact && exact.uid !== viewerUid) {
      const source: PeopleSearchMatchSource = trimmed.startsWith('@')
        ? 'username'
        : trimmed.includes('@')
        ? 'email'
        : normalizedPhone
        ? 'phone'
        : (exact.username || '').toLowerCase() === qNoAt
        ? 'username'
        : 'id';
      resultMap.set(exact.uid, { entry: exact, matchSource: source });
    }
  } catch {
    // Ignore transient exact lookup error and still show partial public/contact matches
  }

  // 2. Filter public directory profiles (name, bio, or searchable @username)
  try {
    const publicList =
      preloadedDirectory && preloadedDirectory.length > 0
        ? preloadedDirectory
        : await listDiscoverableUsers(80);

    for (const entry of publicList) {
      if (entry.uid === viewerUid || resultMap.has(entry.uid)) continue;
      const usernameAllowed = entry.allowSearchByUsername !== false;
      const matchesUsername =
        usernameAllowed && Boolean(entry.username && entry.username.toLowerCase().includes(qNoAt));
      const matchesName = entry.displayName.toLowerCase().includes(qLower);
      const matchesBio = Boolean(entry.bio && entry.bio.toLowerCase().includes(qLower));

      if (matchesUsername) {
        resultMap.set(entry.uid, { entry, matchSource: 'username' });
      } else if (matchesName || matchesBio) {
        resultMap.set(entry.uid, { entry, matchSource: 'name' });
      }
    }
  } catch {
    // Graceful fallback offline
  }

  // 3. Match viewer's saved contacts by local name or stored number
  const contactMatches = savedContacts
    .filter(
      (c) =>
        c.contactUid !== viewerUid &&
        !resultMap.has(c.contactUid) &&
        (c.displayName.toLowerCase().includes(qLower) ||
          (c.phoneNumber || '').toLowerCase().includes(qLower))
    )
    .slice(0, 8);

  if (contactMatches.length > 0) {
    const resolved = await Promise.all(
      contactMatches.map((c) =>
        lookupUserByEmailOrUid(c.contactUid, { viewerUid, bypassPrivacy: true }).catch(() => null)
      )
    );
    for (const entry of resolved) {
      if (entry && entry.uid !== viewerUid && !resultMap.has(entry.uid)) {
        resultMap.set(entry.uid, { entry, matchSource: 'contact' });
      }
    }
  }

  return {
    results: Array.from(resultMap.values()),
    isSpecificIdentifier,
  };
}

export async function saveUserContact(
  ownerId: string,
  entry: UserDirectoryEntry,
  verified = false,
  extra?: { phoneNumber?: string; listTags?: string[] }
): Promise<void> {
  const contactRef = doc(db, 'users', ownerId, 'contacts', entry.uid);
  try {
    const existing = await getDoc(contactRef);
    if (existing.exists()) {
      const updatePayload: Record<string, unknown> = {
        displayName: entry.displayName,
        safetyFingerprint: entry.safetyFingerprint,
        verified,
      };
      if (extra?.phoneNumber !== undefined) {
        updatePayload.phoneNumber = extra.phoneNumber.slice(0, 32);
      }
      if (extra?.listTags !== undefined) {
        updatePayload.listTags = extra.listTags.slice(0, 20);
      }
      await updateDoc(contactRef, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        ownerId,
        contactUid: entry.uid,
        displayName: entry.displayName,
        safetyFingerprint: entry.safetyFingerprint,
        verified,
        listTags: extra?.listTags?.slice(0, 20) || [],
        addedAt: serverTimestamp(),
      };
      if (extra?.phoneNumber) {
        createPayload.phoneNumber = extra.phoneNumber.slice(0, 32);
      }
      await setDoc(contactRef, createPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${ownerId}/contacts/${entry.uid}`);
  }
}

export async function createSelfSyncRoom(
  user: User,
  myPrivateKey: CryptoKey,
  myPublicKeyJwk: JsonWebKey
): Promise<string> {
  const chatId = `self_${user.uid}`.slice(0, 128);
  const chatRef = doc(db, 'chats', chatId);
  try {
    const cached = await getDocFromCache(chatRef);
    if (cached.exists()) return chatId;
  } catch {
    // Cache miss; check server
  }
  try {
    const existing = await getDoc(chatRef);
    if (existing.exists()) return chatId;
  } catch {
    // Proceed to create if not yet accessible/nonexistent
  }

  const roomKey = await generateRoomKey();
  const wrapped = await wrapRoomKeyForMember(roomKey, myPrivateKey, myPublicKeyJwk);
  const myFingerprint = await computeSafetyFingerprint(myPublicKeyJwk);
  const displayName = cleanDisplayName(user);

  const batch = writeBatch(db);
  batch.set(doc(db, 'chats', chatId), {
    type: 'self',
    title: 'Saved Notes (My Devices)',
    createdBy: user.uid,
    memberUids: [user.uid],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'chats', chatId, 'members', user.uid), {
    uid: user.uid,
    displayName,
    role: 'admin',
    memberUids: [user.uid],
    wrappedRoomKeyCiphertext: wrapped.ciphertext,
    wrappedRoomKeyIv: wrapped.iv,
    senderPublicKeyJwk: myPublicKeyJwk,
    recipientPublicKeyFingerprint: myFingerprint,
    joinedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `chats/${chatId}`);
  }
  return chatId;
}

export async function rewrapRoomKeyForMember(input: {
  chatId: string;
  roomKey: CryptoKey;
  myPrivateKey: CryptoKey;
  myPublicKeyJwk: JsonWebKey;
  targetMember: { uid: string; displayName: string; publicKeyJwk: JsonWebKey; safetyFingerprint?: string };
  memberUids: string[];
  role?: 'admin' | 'member';
}): Promise<void> {
  const targetMemberRef = doc(db, 'chats', input.chatId, 'members', input.targetMember.uid);
  const targetFingerprint =
    input.targetMember.safetyFingerprint ||
    (await computeSafetyFingerprint(input.targetMember.publicKeyJwk));
  const wrapped = await wrapRoomKeyForMember(
    input.roomKey,
    input.myPrivateKey,
    input.targetMember.publicKeyJwk
  );
  const safeName = input.targetMember.displayName?.trim().slice(0, 80) || 'ClearLine User';

  try {
    const snap = await getDoc(targetMemberRef);
    if (snap.exists()) {
      const existing = snap.data() as Partial<ChatMember>;
      const existingUids = Array.isArray(existing.memberUids) ? existing.memberUids : [];
      const sameMembers =
        existingUids.length === input.memberUids.length &&
        input.memberUids.every((uid) => existingUids.includes(uid));
      if (
        sameMembers &&
        existing.recipientPublicKeyFingerprint === targetFingerprint &&
        existing.wrappedRoomKeyCiphertext &&
        existing.wrappedRoomKeyIv
      ) {
        return;
      }
      await updateDoc(targetMemberRef, {
        displayName: safeName,
        memberUids: input.memberUids,
        wrappedRoomKeyCiphertext: wrapped.ciphertext,
        wrappedRoomKeyIv: wrapped.iv,
        senderPublicKeyJwk: input.myPublicKeyJwk,
        recipientPublicKeyFingerprint: targetFingerprint,
      });
    } else {
      await setDoc(targetMemberRef, {
        uid: input.targetMember.uid,
        displayName: safeName,
        role: input.role || 'member',
        memberUids: input.memberUids,
        wrappedRoomKeyCiphertext: wrapped.ciphertext,
        wrappedRoomKeyIv: wrapped.iv,
        senderPublicKeyJwk: input.myPublicKeyJwk,
        recipientPublicKeyFingerprint: targetFingerprint,
        joinedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (!isFirestoreUnavailableError(error)) {
      console.warn('Unable to sync member room key envelope:', error);
    }
  }
}

export async function resyncDirectChatRoomKey(input: {
  chat: ChatRoom;
  me: User;
  myPrivateKey: CryptoKey;
  myPublicKeyJwk: JsonWebKey;
  peer?: UserDirectoryEntry;
  forceRotate?: boolean;
}): Promise<CryptoKey> {
  const { chat, me, myPrivateKey, myPublicKeyJwk, forceRotate } = input;
  const peerUid = chat.memberUids.find((uid) => uid !== me.uid);
  let peerEntry = input.peer;
  if (!peerEntry && peerUid) {
    const dirSnap = await getDoc(doc(db, 'userDirectory', peerUid)).catch(() => null);
    if (dirSnap?.exists()) {
      peerEntry = dirSnap.data() as UserDirectoryEntry;
    }
  }

  // First try unwrapping the existing room key so prior encrypted history remains readable.
  const existingKey = !forceRotate
    ? await resolveRoomKeyForChat(chat, me.uid, myPrivateKey).catch(() => null)
    : null;
  const roomKey = existingKey || (await generateRoomKey());
  const myName = cleanDisplayName(me);
  const myFingerprint = await computeSafetyFingerprint(myPublicKeyJwk);
  const myWrapped = await wrapRoomKeyForMember(roomKey, myPrivateKey, myPublicKeyJwk);

  const upsertMember = async (
    uid: string,
    payload: {
      displayName: string;
      role: 'admin' | 'member';
      wrapped: { ciphertext: string; iv: string };
      recipientFingerprint: string;
    }
  ) => {
    const ref = doc(db, 'chats', chat.id, 'members', uid);
    const snap = await getDoc(ref).catch(() => null);
    if (snap?.exists()) {
      await updateDoc(ref, {
        displayName: payload.displayName,
        memberUids: chat.memberUids,
        wrappedRoomKeyCiphertext: payload.wrapped.ciphertext,
        wrappedRoomKeyIv: payload.wrapped.iv,
        senderPublicKeyJwk: myPublicKeyJwk,
        recipientPublicKeyFingerprint: payload.recipientFingerprint,
      });
    } else {
      await setDoc(ref, {
        uid,
        displayName: payload.displayName,
        role: payload.role,
        memberUids: chat.memberUids,
        wrappedRoomKeyCiphertext: payload.wrapped.ciphertext,
        wrappedRoomKeyIv: payload.wrapped.iv,
        senderPublicKeyJwk: myPublicKeyJwk,
        recipientPublicKeyFingerprint: payload.recipientFingerprint,
        joinedAt: serverTimestamp(),
      });
    }
  };

  await upsertMember(me.uid, {
    displayName: myName,
    role: chat.createdBy === me.uid ? 'admin' : 'member',
    wrapped: myWrapped,
    recipientFingerprint: myFingerprint,
  });

  if (peerEntry && peerEntry.uid !== me.uid && peerEntry.publicKeyJwk) {
    const peerFingerprint =
      peerEntry.safetyFingerprint || (await computeSafetyFingerprint(peerEntry.publicKeyJwk));
    const peerWrapped = await wrapRoomKeyForMember(roomKey, myPrivateKey, peerEntry.publicKeyJwk);
    await upsertMember(peerEntry.uid, {
      displayName: peerEntry.displayName.slice(0, 80) || 'ClearLine User',
      role: chat.createdBy === peerEntry.uid ? 'admin' : 'member',
      wrapped: peerWrapped,
      recipientFingerprint: peerFingerprint,
    });
  }

  return roomKey;
}

export async function createEncryptedDirectChat(
  me: User,
  myPrivateKey: CryptoKey,
  myPublicKeyJwk: JsonWebKey,
  peer: UserDirectoryEntry
): Promise<string> {
  const sorted = [me.uid, peer.uid].sort();
  let chatId = `dm_${sorted[0]}_${sorted[1]}`;
  if (chatId.length > 120) {
    const hash = await hashEmailForLookup(chatId);
    chatId = `dm_${hash.slice(0, 40)}`;
  }

  const myName = cleanDisplayName(me);
  const memberUids = Array.from(new Set([me.uid, peer.uid]));
  const myFingerprint = await computeSafetyFingerprint(myPublicKeyJwk);
  const peerFingerprint =
    peer.safetyFingerprint || (await computeSafetyFingerprint(peer.publicKeyJwk));

  try {
    const existingSnap = await getDoc(doc(db, 'chats', chatId));
    if (existingSnap.exists()) {
      const existingChat = { id: existingSnap.id, ...(existingSnap.data() as Omit<ChatRoom, 'id'>) };
      const existingRoomKey = await resolveRoomKeyForChat(existingChat, me.uid, myPrivateKey);
      if (existingRoomKey) {
        if (peer.uid !== me.uid && peer.publicKeyJwk) {
          await rewrapRoomKeyForMember({
            chatId,
            roomKey: existingRoomKey,
            myPrivateKey,
            myPublicKeyJwk,
            targetMember: {
              uid: peer.uid,
              displayName: peer.displayName,
              publicKeyJwk: peer.publicKeyJwk,
              safetyFingerprint: peerFingerprint,
            },
            memberUids: existingChat.memberUids,
            role: existingChat.createdBy === peer.uid ? 'admin' : 'member',
          });
        }
      } else {
        await resyncDirectChatRoomKey({
          chat: existingChat,
          me,
          myPrivateKey,
          myPublicKeyJwk,
          peer,
        }).catch(() => undefined);
      }
      return chatId;
    }
  } catch {
    // Proceed to create if not accessible/nonexistent
  }

  const roomKey = await generateRoomKey();
  const myWrapped = await wrapRoomKeyForMember(roomKey, myPrivateKey, myPublicKeyJwk);
  const peerWrapped = await wrapRoomKeyForMember(roomKey, myPrivateKey, peer.publicKeyJwk);

  const batch = writeBatch(db);
  batch.set(doc(db, 'chats', chatId), {
    type: 'direct',
    title: peer.displayName.slice(0, 80) || 'Direct Chat',
    createdBy: me.uid,
    memberUids,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'chats', chatId, 'members', me.uid), {
    uid: me.uid,
    displayName: myName,
    role: 'admin',
    memberUids,
    wrappedRoomKeyCiphertext: myWrapped.ciphertext,
    wrappedRoomKeyIv: myWrapped.iv,
    senderPublicKeyJwk: myPublicKeyJwk,
    recipientPublicKeyFingerprint: myFingerprint,
    joinedAt: serverTimestamp(),
  });

  if (peer.uid !== me.uid) {
    batch.set(doc(db, 'chats', chatId, 'members', peer.uid), {
      uid: peer.uid,
      displayName: peer.displayName.slice(0, 80) || 'ClearLine User',
      role: 'member',
      memberUids,
      wrappedRoomKeyCiphertext: peerWrapped.ciphertext,
      wrappedRoomKeyIv: peerWrapped.iv,
      senderPublicKeyJwk: myPublicKeyJwk,
      recipientPublicKeyFingerprint: peerFingerprint,
      joinedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `chats/${chatId}`);
  }
  return chatId;
}

export async function createEncryptedGroupChat(
  me: User,
  myPrivateKey: CryptoKey,
  myPublicKeyJwk: JsonWebKey,
  title: string,
  peers: UserDirectoryEntry[],
  maxMembers = 25
): Promise<string> {
  const chatId = doc(collection(db, 'chats')).id;
  const roomKey = await generateRoomKey();
  const myName = cleanDisplayName(me);
  const myFingerprint = await computeSafetyFingerprint(myPublicKeyJwk);
  const limit = Math.max(1, Math.min(24, maxMembers - 1));
  const uniquePeers = peers.filter((p) => p.uid !== me.uid).slice(0, limit);
  const memberUids = [me.uid, ...uniquePeers.map((p) => p.uid)];

  const batch = writeBatch(db);
  batch.set(doc(db, 'chats', chatId), {
    type: 'group',
    title: title.trim().slice(0, 80) || 'Encrypted Group',
    createdBy: me.uid,
    memberUids,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const myWrapped = await wrapRoomKeyForMember(roomKey, myPrivateKey, myPublicKeyJwk);
  batch.set(doc(db, 'chats', chatId, 'members', me.uid), {
    uid: me.uid,
    displayName: myName,
    role: 'admin',
    memberUids,
    wrappedRoomKeyCiphertext: myWrapped.ciphertext,
    wrappedRoomKeyIv: myWrapped.iv,
    senderPublicKeyJwk: myPublicKeyJwk,
    recipientPublicKeyFingerprint: myFingerprint,
    joinedAt: serverTimestamp(),
  });

  for (const peer of uniquePeers) {
    const wrapped = await wrapRoomKeyForMember(roomKey, myPrivateKey, peer.publicKeyJwk);
    const peerFingerprint =
      peer.safetyFingerprint || (await computeSafetyFingerprint(peer.publicKeyJwk));
    batch.set(doc(db, 'chats', chatId, 'members', peer.uid), {
      uid: peer.uid,
      displayName: peer.displayName.slice(0, 80) || 'ClearLine User',
      role: 'member',
      memberUids,
      wrappedRoomKeyCiphertext: wrapped.ciphertext,
      wrappedRoomKeyIv: wrapped.iv,
      senderPublicKeyJwk: myPublicKeyJwk,
      recipientPublicKeyFingerprint: peerFingerprint,
      joinedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `chats/${chatId}`);
  }
  return chatId;
}

export async function resolveRoomKeyForChat(
  chat: ChatRoom,
  myUid: string,
  myPrivateKey: CryptoKey
): Promise<CryptoKey | null> {
  const memberRef = doc(db, 'chats', chat.id, 'members', myUid);
  try {
    const snap = await getDocFromServer(memberRef).catch(() => getDoc(memberRef));
    if (!snap.exists()) return null;
    const member = snap.data() as ChatMember;
    return await unwrapRoomKey(
      member.wrappedRoomKeyCiphertext,
      member.wrappedRoomKeyIv,
      member.senderPublicKeyJwk,
      myPrivateKey
    );
  } catch (error) {
    console.warn('Unable to unwrap room key for chat', chat.id, error);
    return null;
  }
}

export async function markMessagesDelivered(
  chatId: string,
  uid: string,
  messageIds: string[],
  updateChatPreview = false
): Promise<void> {
  if (!chatId || !uid) return;
  const targets = messageIds.slice(-20);
  const batch = writeBatch(db);
  let hasWrites = false;

  for (const msgId of targets) {
    batch.update(doc(db, 'chats', chatId, 'messages', msgId), {
      deliveredTo: arrayUnion(uid),
    });
    hasWrites = true;
  }
  if (updateChatPreview) {
    batch.update(doc(db, 'chats', chatId), {
      lastMessageDeliveredTo: arrayUnion(uid),
    });
    hasWrites = true;
  }
  if (!hasWrites) return;
  try {
    await batch.commit();
  } catch {
    // Non-fatal background receipt sync
  }
}

export async function markMessagesRead(
  chatId: string,
  uid: string,
  messageIds: string[],
  updateChatPreview = false
): Promise<void> {
  if (!chatId || !uid) return;
  const targets = messageIds.slice(-25);
  const batch = writeBatch(db);
  let hasWrites = false;

  for (const msgId of targets) {
    batch.update(doc(db, 'chats', chatId, 'messages', msgId), {
      deliveredTo: arrayUnion(uid),
      readBy: arrayUnion(uid),
    });
    hasWrites = true;
  }
  if (updateChatPreview) {
    batch.update(doc(db, 'chats', chatId), {
      lastMessageDeliveredTo: arrayUnion(uid),
      lastMessageReadBy: arrayUnion(uid),
    });
    hasWrites = true;
  }
  if (!hasWrites) return;
  try {
    await batch.commit();
  } catch {
    // Non-fatal background receipt sync
  }
}

export async function deleteEncryptedMessage(chatId: string, messageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'chats', chatId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `chats/${chatId}/messages/${messageId}`);
  }
}

const ALLOWED_DISAPPEARING_TIMERS = new Set([0, 300, 3600, 86400, 604800, 2592000]);

export async function updateChatDisappearingTimer(
  chatId: string,
  timerSec: number
): Promise<void> {
  const safeTimer = ALLOWED_DISAPPEARING_TIMERS.has(timerSec) ? timerSec : 0;
  try {
    await updateDoc(doc(db, 'chats', chatId), {
      disappearingTimerSec: safeTimer,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}`);
  }
}

export async function toggleMessageReaction(
  chatId: string,
  messageId: string,
  uid: string,
  emoji: string
): Promise<void> {
  const safeEmoji = emoji.trim().slice(0, 12);
  if (!safeEmoji) return;
  const msgRef = doc(db, 'chats', chatId, 'messages', messageId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(msgRef);
      if (!snap.exists()) return;
      const data = snap.data() as { reactions?: Record<string, string[]> };
      const current: Record<string, string[]> = { ...(data.reactions || {}) };
      const existingList = Array.isArray(current[safeEmoji]) ? current[safeEmoji] : [];
      const hasReacted = existingList.includes(uid);
      const nextList = hasReacted
        ? existingList.filter((id) => id !== uid)
        : [...existingList, uid];

      if (nextList.length === 0) {
        delete current[safeEmoji];
      } else {
        if (!current[safeEmoji] && Object.keys(current).length >= 16) {
          throw new Error('Maximum of 16 reaction emojis per message reached.');
        }
        current[safeEmoji] = nextList;
      }

      tx.update(msgRef, { reactions: current });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}/messages/${messageId}`);
  }
}

const VIDEO_CHUNK_SIZE = 420000;

export async function createStatusPost(
  input: {
    authorId: string;
    authorName: string;
    authorPhotoURL?: string;
    authorUsername?: string;
    kind: StatusPostKind;
    text?: string;
    bgStyle?: string;
    fontStyle?: StatusFontStyle;
    locationLabel?: string;
    audienceType?: StatusAudienceType;
    allowedUids?: string[];
    imageDataUrl?: string;
    videoDataUrl?: string;
    videoMimeType?: string;
    videoDurationSec?: number;
    durationHours: StatusDurationHours;
  },
  onProgress?: (pct: number) => void
): Promise<string> {
  assertPublishCooldown(`status:${input.authorId}`, 2500);
  const statusRef = doc(collection(db, 'statusPosts'));
  const statusId = statusRef.id;
  const expiresAt = Timestamp.fromMillis(
    Date.now() + input.durationHours * 60 * 60 * 1000
  );

  const payload: Record<string, unknown> = {
    authorId: input.authorId,
    authorName: input.authorName.trim().slice(0, 80) || 'ClearLine User',
    kind: input.kind,
    durationHours: input.durationHours,
    active: true,
    reactions: {},
    viewedBy: [],
    createdAt: serverTimestamp(),
    expiresAt,
  };

  if (input.authorPhotoURL && input.authorPhotoURL.length <= 512) {
    payload.authorPhotoURL = input.authorPhotoURL;
  }
  if (input.authorUsername && isValidUsernameFormat(input.authorUsername)) {
    payload.authorUsername = normalizeUsername(input.authorUsername);
  }
  if (input.text?.trim()) {
    payload.text = input.text.trim().slice(0, 500);
  }
  if (input.bgStyle) {
    payload.bgStyle = input.bgStyle.slice(0, 40);
  }
  if (input.fontStyle) {
    payload.fontStyle = input.fontStyle;
  }
  if (input.locationLabel?.trim()) {
    payload.locationLabel = input.locationLabel.trim().slice(0, 80);
  }
  if (input.audienceType) {
    payload.audienceType = input.audienceType;
  }
  if (input.allowedUids && input.allowedUids.length > 0) {
    payload.allowedUids = Array.from(new Set(input.allowedUids)).slice(0, 100);
  }

  let videoChunks: string[] = [];
  if (input.kind === 'image' && input.imageDataUrl) {
    if (input.imageDataUrl.length > 475000) {
      throw new Error('Status image exceeds 475 KB compressed limit.');
    }
    payload.imageDataUrl = input.imageDataUrl;
  } else if (input.kind === 'video' && input.videoDataUrl) {
    for (let i = 0; i < input.videoDataUrl.length; i += VIDEO_CHUNK_SIZE) {
      videoChunks.push(input.videoDataUrl.slice(i, i + VIDEO_CHUNK_SIZE));
    }
    if (videoChunks.length === 0 || videoChunks.length > 16) {
      throw new Error('Video file is too large (keep 30s–60s clip under ~4.8 MB).');
    }
    payload.videoMimeType = (input.videoMimeType || 'video/webm').slice(0, 100);
    payload.videoChunkCount = videoChunks.length;
    if (typeof input.videoDurationSec === 'number' && Number.isFinite(input.videoDurationSec)) {
      payload.videoDurationSec = Math.max(1, Math.min(60, Math.round(input.videoDurationSec)));
    } else {
      payload.videoDurationSec = 15;
    }
  }

  let parentCreated = false;
  const writtenChunkIndices: number[] = [];
  try {
    await setDoc(statusRef, payload);
    parentCreated = true;
    if (videoChunks.length > 0) {
      const BATCH_LIMIT = 4;
      for (let start = 0; start < videoChunks.length; start += BATCH_LIMIT) {
        const end = Math.min(videoChunks.length, start + BATCH_LIMIT);
        const batch = writeBatch(db);
        for (let i = start; i < end; i++) {
          batch.set(doc(db, 'statusPosts', statusId, 'chunks', String(i)), {
            authorId: input.authorId,
            index: i,
            data: videoChunks[i],
          });
        }
        await batch.commit();
        for (let i = start; i < end; i++) {
          writtenChunkIndices.push(i);
        }
        if (onProgress) {
          onProgress(Math.round((end / videoChunks.length) * 100));
        }
      }
    } else if (onProgress) {
      onProgress(100);
    }
  } catch (error) {
    // Clean up orphaned status/chunks if upload fails midway
    if (parentCreated) {
      for (const idx of writtenChunkIndices) {
        await deleteDoc(doc(db, 'statusPosts', statusId, 'chunks', String(idx))).catch(() => {});
      }
      await deleteDoc(statusRef).catch(() => {});
    }
    handleFirestoreError(error, OperationType.CREATE, `statusPosts/${statusId}`);
  }
  return statusId;
}

export async function fetchStatusVideoDataUrl(
  statusId: string,
  authorId: string,
  expectedChunkCount?: number
): Promise<string> {
  const chunksQuery = query(
    collection(db, 'statusPosts', statusId, 'chunks'),
    where('authorId', '==', authorId)
  );
  try {
    const maxAttempts = 4;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const snap = await getDocs(chunksQuery);
      const ordered = snap.docs
        .map((d) => d.data() as Omit<StatusVideoChunk, 'id'>)
        .sort((a, b) => a.index - b.index);
      const hasAllExpected =
        ordered.length > 0 &&
        (!expectedChunkCount || ordered.length >= expectedChunkCount);
      if (hasAllExpected) {
        return ordered.map((c) => c.data).join('');
      }
      if (attempt < maxAttempts - 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 650));
      }
    }
    throw new Error('Video status chunks are still uploading or unavailable.');
  } catch (error) {
    if (error instanceof Error && error.message.includes('Video status chunks')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.LIST, `statusPosts/${statusId}/chunks`);
  }
}

export async function deleteStatusPost(
  statusId: string,
  chunkCount = 0
): Promise<void> {
  try {
    for (let i = 0; i < chunkCount; i++) {
      await deleteDoc(doc(db, 'statusPosts', statusId, 'chunks', String(i)));
    }
    await deleteDoc(doc(db, 'statusPosts', statusId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `statusPosts/${statusId}`);
  }
}

export async function toggleStatusReaction(
  statusId: string,
  uid: string,
  emoji: string
): Promise<void> {
  const safeEmoji = emoji.trim().slice(0, 12);
  if (!safeEmoji) return;
  const statusRef = doc(db, 'statusPosts', statusId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(statusRef);
      if (!snap.exists()) return;
      const data = snap.data() as { reactions?: Record<string, string[]> };
      const current: Record<string, string[]> = { ...(data.reactions || {}) };
      const existingList = Array.isArray(current[safeEmoji]) ? current[safeEmoji] : [];
      const hasReacted = existingList.includes(uid);
      const nextList = hasReacted
        ? existingList.filter((id) => id !== uid)
        : [...existingList, uid];

      if (nextList.length === 0) {
        delete current[safeEmoji];
      } else {
        current[safeEmoji] = nextList;
      }

      tx.update(statusRef, { reactions: current });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `statusPosts/${statusId}`);
  }
}

export async function markStatusViewed(statusId: string, uid: string): Promise<void> {
  if (!statusId || !uid) return;
  const statusRef = doc(db, 'statusPosts', statusId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(statusRef);
      if (!snap.exists()) return;
      const data = snap.data() as { authorId?: string; viewedBy?: string[] };
      if (data.authorId === uid) return;
      const current = Array.isArray(data.viewedBy) ? data.viewedBy : [];
      if (current.includes(uid) || current.length >= 200) return;
      tx.update(statusRef, { viewedBy: [...current, uid] });
    });
  } catch {
    // Non-fatal view tracking
  }
}

export {
  PRESENCE_STALE_MS,
  extractTimestampMillis,
  resolveEffectivePresence,
  canViewerSeeLastSeen,
  canViewerSeeOnlineStatus,
  formatPeerLastSeenLabel,
} from './presence';

export function canViewerSeeProfile(
  entry:
    | Pick<UserDirectoryEntry, 'uid' | 'profileVisibility' | 'profileVisibleUids'>
    | undefined,
  viewerUid: string
): boolean {
  if (!entry) return false;
  if (entry.uid === viewerUid) return true;
  const vis = entry.profileVisibility || 'public';
  if (vis === 'private') return false;
  if (vis === 'specific') {
    return Array.isArray(entry.profileVisibleUids) && entry.profileVisibleUids.includes(viewerUid);
  }
  return true;
}

export function canViewerCallUser(
  entry: Pick<UserDirectoryEntry, 'uid' | 'displayName' | 'callPermission'> | undefined,
  viewerUid: string,
  options?: { isSavedContact?: boolean }
): { allowed: boolean; reason?: string } {
  if (!entry || entry.uid === viewerUid) return { allowed: true };
  const perm = entry.callPermission || 'everyone';
  if (perm === 'nobody') {
    return {
      allowed: false,
      reason: `${entry.displayName || 'This user'} disabled incoming voice & video calls in Privacy Settings.`,
    };
  }
  if (perm === 'contacts' && !options?.isSavedContact) {
    return {
      allowed: false,
      reason: 'Calls to this user are restricted to their saved contacts.',
    };
  }
  return { allowed: true };
}

export function canViewerAddToGroup(
  entry: Pick<UserDirectoryEntry, 'uid' | 'displayName' | 'groupInvitePermission'> | undefined,
  viewerUid: string,
  options?: { isSavedContact?: boolean }
): { allowed: boolean; reason?: string } {
  if (!entry || entry.uid === viewerUid) return { allowed: true };
  const perm = entry.groupInvitePermission || 'everyone';
  if (perm === 'nobody') {
    return {
      allowed: false,
      reason: `${entry.displayName} does not allow being added to groups.`,
    };
  }
  if (perm === 'contacts' && !options?.isSavedContact) {
    return {
      allowed: false,
      reason: `${entry.displayName} only allows saved contacts to add them to groups.`,
    };
  }
  return { allowed: true };
}

export async function verifyDirectChatPermission(
  viewerUid: string,
  peer: Pick<UserDirectoryEntry, 'uid' | 'displayName' | 'messagePermission'>,
  isSavedContact: boolean
): Promise<{ allowed: boolean; reason?: string }> {
  if (!peer || peer.uid === viewerUid) return { allowed: true };
  const perm = peer.messagePermission || 'everyone';
  if (perm === 'everyone') return { allowed: true };
  if (perm === 'contacts') {
    return isSavedContact
      ? { allowed: true }
      : {
          allowed: false,
          reason: `${peer.displayName} only accepts direct messages from saved contacts.`,
        };
  }
  // 'followers': check if viewer follows peer OR peer follows viewer
  try {
    const [e1, e2] = await Promise.all([
      getDoc(doc(db, 'userFollows', `${viewerUid}_${peer.uid}`)),
      getDoc(doc(db, 'userFollows', `${peer.uid}_${viewerUid}`)),
    ]);
    if (e1.exists() || e2.exists()) {
      return { allowed: true };
    }
  } catch {
    // Allow fallback if offline
  }
  return {
    allowed: false,
    reason: `${peer.displayName} only accepts messages from followers or followed accounts. Follow their profile first.`,
  };
}

export function canViewerSeeStatusPost(
  post: StatusPost,
  authorEntry:
    | Pick<UserDirectoryEntry, 'uid' | 'statusVisibility' | 'statusVisibleUids'>
    | undefined,
  viewerUid: string,
  savedContactUids: Set<string>
): boolean {
  if (post.authorId === viewerUid) return true;

  // 1. Author-wide status visibility rule
  const authorVis = authorEntry?.statusVisibility || 'everyone';
  if (authorVis === 'nobody') return false;
  if (authorVis === 'contacts' && !savedContactUids.has(post.authorId)) return false;
  if (
    authorVis === 'specific' &&
    !(Array.isArray(authorEntry?.statusVisibleUids) && authorEntry.statusVisibleUids.includes(viewerUid))
  ) {
    return false;
  }

  // 2. Per-status audience targeting rule
  const postAud = post.audienceType || 'everyone';
  if (postAud === 'everyone') return true;
  if (Array.isArray(post.allowedUids) && post.allowedUids.length > 0) {
    return post.allowedUids.includes(viewerUid);
  }
  if (postAud === 'contacts') {
    return savedContactUids.has(post.authorId);
  }
  return false;
}

export async function listDiscoverableUsers(maxResults = 36): Promise<UserDirectoryEntry[]> {
  try {
    const q = query(
      collection(db, 'userDirectory'),
      where('profileVisibility', '==', 'public'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserDirectoryEntry);
  } catch (error) {
    if (isFirestoreUnavailableError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, 'userDirectory');
  }
}

export async function listAllDirectoryUsersForAdmin(
  maxResults = 150
): Promise<UserDirectoryEntry[]> {
  try {
    const q = query(
      collection(db, 'userDirectory'),
      where('uid', '>=', ''),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as UserDirectoryEntry)
      .sort((a, b) => a.displayName.localeCompare(b.displayName));
  } catch (error) {
    if (isFirestoreUnavailableError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, 'userDirectory');
  }
}

export async function getFollowEdge(
  followerUid: string,
  targetUid: string
): Promise<FollowEdge | null> {
  if (!followerUid || !targetUid || followerUid === targetUid) return null;
  const edgeId = `${followerUid}_${targetUid}`;
  try {
    const snap = await getDoc(doc(db, 'userFollows', edgeId));
    if (!snap.exists()) return null;
    return {
      id: snap.id,
      ...(snap.data() as Omit<FollowEdge, 'id'>),
    };
  } catch {
    return null;
  }
}

export async function followOrSubscribeUser(input: {
  followerUid: string;
  followerName: string;
  targetEntry: Pick<UserDirectoryEntry, 'uid' | 'displayName' | 'profileVisibility'>;
  subscribed: boolean;
}): Promise<void> {
  if (input.followerUid === input.targetEntry.uid) return;
  const edgeId = `${input.followerUid}_${input.targetEntry.uid}`;
  const ref = doc(db, 'userFollows', edgeId);
  const isPublic = (input.targetEntry.profileVisibility || 'public') === 'public';
  const safeFollowerName = (input.followerName || '').trim().slice(0, 80) || 'ClearLine User';
  const safeTargetName = (input.targetEntry.displayName || '').trim().slice(0, 80) || 'ClearLine User';
  try {
    const existing = await getDocFromServer(ref).catch(() => getDoc(ref));
    if (existing.exists()) {
      await updateDoc(ref, {
        followerName: safeFollowerName,
        targetName: safeTargetName,
        subscribed: input.subscribed,
        isPublic,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        followerUid: input.followerUid,
        targetUid: input.targetEntry.uid,
        followerName: safeFollowerName,
        targetName: safeTargetName,
        subscribed: input.subscribed,
        isPublic,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `userFollows/${edgeId}`);
  }
}

export async function unfollowUser(followerUid: string, targetUid: string): Promise<void> {
  if (followerUid === targetUid) return;
  const edgeId = `${followerUid}_${targetUid}`;
  try {
    await deleteDoc(doc(db, 'userFollows', edgeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `userFollows/${edgeId}`);
  }
}

export async function fetchTargetProfileMetrics(
  viewedUid: string,
  viewerUid: string
): Promise<{
  followersCount: number;
  subscribersCount: number;
  followingCount: number;
  myEdge: FollowEdge | null;
}> {
  const myEdge = await getFollowEdge(viewerUid, viewedUid);
  let followersCount = 0;
  let subscribersCount = 0;
  let followingCount = 0;

  try {
    const followersQuery =
      viewedUid === viewerUid
        ? query(collection(db, 'userFollows'), where('targetUid', '==', viewedUid))
        : query(
            collection(db, 'userFollows'),
            where('targetUid', '==', viewedUid),
            where('isPublic', '==', true)
          );
    const followingQuery =
      viewedUid === viewerUid
        ? query(collection(db, 'userFollows'), where('followerUid', '==', viewedUid))
        : query(
            collection(db, 'userFollows'),
            where('followerUid', '==', viewedUid),
            where('isPublic', '==', true)
          );

    const [followersSnap, followingSnap] = await Promise.all([
      getDocs(followersQuery),
      getDocs(followingQuery),
    ]);

    followersCount = followersSnap.size;
    subscribersCount = followersSnap.docs.filter(
      (d) => (d.data() as { subscribed?: boolean }).subscribed === true
    ).length;
    followingCount = followingSnap.size;
  } catch {
    // Graceful fallback if offline or restricted
  }

  return { followersCount, subscribersCount, followingCount, myEdge };
}

export async function listUserFollowEdges(
  viewedUid: string,
  viewerUid: string,
  mode: 'followers' | 'subscribers' | 'following'
): Promise<FollowEdge[]> {
  if (!viewedUid || !viewerUid) return [];
  try {
    const isSelf = viewedUid === viewerUid;
    const baseQuery =
      mode === 'following'
        ? isSelf
          ? query(collection(db, 'userFollows'), where('followerUid', '==', viewedUid), limit(200))
          : query(
              collection(db, 'userFollows'),
              where('followerUid', '==', viewedUid),
              where('isPublic', '==', true),
              limit(200)
            )
        : isSelf
          ? query(collection(db, 'userFollows'), where('targetUid', '==', viewedUid), limit(200))
          : query(
              collection(db, 'userFollows'),
              where('targetUid', '==', viewedUid),
              where('isPublic', '==', true),
              limit(200)
            );

    const snap = await getDocs(baseQuery);
    let edges = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<FollowEdge, 'id'>),
    }));
    if (mode === 'subscribers') {
      edges = edges.filter((e) => e.subscribed === true);
    }
    return edges.sort(
      (a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0)
    );
  } catch {
    return [];
  }
}

const profileViewSessionCooldown = new Map<string, number>();

export async function recordProfileView(
  targetUid: string,
  viewerProfile: {
    uid: string;
    displayName: string;
    username?: string;
    photoURL?: string;
    avatarDataUrl?: string;
    profileViewsEnabled?: boolean;
  },
  targetEntry?: { profileViewsEnabled?: boolean } | null
): Promise<void> {
  if (!targetUid || !viewerProfile.uid || targetUid === viewerProfile.uid) return;
  if (viewerProfile.profileViewsEnabled === false || targetEntry?.profileViewsEnabled === false) {
    return;
  }

  const cooldownKey = `${viewerProfile.uid}->${targetUid}`;
  const lastRecorded = profileViewSessionCooldown.get(cooldownKey) || 0;
  const now = Date.now();
  if (now - lastRecorded < 180_000) return;
  profileViewSessionCooldown.set(cooldownKey, now);

  const viewRef = doc(db, 'userDirectory', targetUid, 'profileViews', viewerProfile.uid);
  const safeName = (viewerProfile.displayName || '').trim().slice(0, 80) || 'ClearLine User';
  const safeUsername = viewerProfile.username
    ? viewerProfile.username.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24)
    : '';
  const safePhotoRefCandidate =
    viewerProfile.avatarDataUrl && /^(preset|icon|emoji|anim):/.test(viewerProfile.avatarDataUrl)
      ? viewerProfile.avatarDataUrl.slice(0, 512)
      : viewerProfile.photoURL && /^https?:\/\//i.test(viewerProfile.photoURL)
        ? viewerProfile.photoURL.slice(0, 512)
        : '';

  try {
    const existingSnap = await getDocFromServer(viewRef).catch(() => getDoc(viewRef));
    if (existingSnap.exists()) {
      const prevCount = Number((existingSnap.data() as { viewCount?: number }).viewCount || 1);
      await updateDoc(viewRef, {
        viewerName: safeName,
        ...(safeUsername.length >= 3 ? { viewerUsername: safeUsername } : {}),
        ...(safePhotoRefCandidate ? { viewerPhotoRef: safePhotoRefCandidate } : {}),
        viewCount: Math.min(1000000, Math.max(1, prevCount + 1)),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(viewRef, {
        targetUid,
        viewerUid: viewerProfile.uid,
        viewerName: safeName,
        ...(safeUsername.length >= 3 ? { viewerUsername: safeUsername } : {}),
        ...(safePhotoRefCandidate ? { viewerPhotoRef: safePhotoRefCandidate } : {}),
        viewCount: 1,
        viewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal: profile views are optional and must never block viewing a profile
  }
}

export async function fetchProfileViews(
  targetUid: string,
  maxRows = 100
): Promise<{ totalViews: number; viewers: ProfileViewRecord[] }> {
  if (!targetUid) return { totalViews: 0, viewers: [] };
  try {
    const q = query(
      collection(db, 'userDirectory', targetUid, 'profileViews'),
      where('targetUid', '==', targetUid),
      limit(Math.max(1, Math.min(200, maxRows)))
    );
    const snap = await getDocs(q);
    const viewers = snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ProfileViewRecord, 'id'>),
      }))
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
    const totalViews = viewers.reduce(
      (sum, item) => sum + (typeof item.viewCount === 'number' && item.viewCount > 0 ? item.viewCount : 1),
      0
    );
    return { totalViews, viewers };
  } catch {
    return { totalViews: 0, viewers: [] };
  }
}

export async function deleteProfileView(targetUid: string, viewerId: string): Promise<void> {
  if (!targetUid || !viewerId) return;
  try {
    await deleteDoc(doc(db, 'userDirectory', targetUid, 'profileViews', viewerId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `userDirectory/${targetUid}/profileViews/${viewerId}`
    );
  }
}

export async function updateContactListTags(
  ownerId: string,
  contactUid: string,
  listTags: string[]
): Promise<void> {
  const safeTags = Array.from(new Set(listTags.map((t) => t.trim()).filter(Boolean))).slice(0, 20);
  try {
    await updateDoc(doc(db, 'users', ownerId, 'contacts', contactUid), {
      listTags: safeTags,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${ownerId}/contacts/${contactUid}`);
  }
}

export async function saveCustomContactLists(
  uid: string,
  customContactLists: string[]
): Promise<void> {
  const safeLists = Array.from(
    new Set(customContactLists.map((l) => l.trim().slice(0, 40)).filter(Boolean))
  ).slice(0, 30);
  try {
    await updateUserDocWithRepair(uid, {
      customContactLists: safeLists,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function syncPhoneContactsOnline(
  ownerId: string,
  entries: { name: string; phoneNumber: string; listTags?: string[] }[]
): Promise<{ savedCount: number; matchedCount: number }> {
  let savedCount = 0;
  let matchedCount = 0;

  for (const raw of entries) {
    const normalizedPhone = normalizePhoneNumber(raw.phoneNumber);
    if (!normalizedPhone) continue;
    const phoneHash = await hashPhoneForLookup(normalizedPhone);
    const docId = `ph_${phoneHash.slice(0, 32)}`;
    const safeName = raw.name.trim().slice(0, 80) || normalizedPhone;

    let matchedUid: string | undefined;
    try {
      const lookupSnap = await getDoc(doc(db, 'phoneLookups', phoneHash));
      if (lookupSnap.exists()) {
        const data = lookupSnap.data() as { uid?: string };
        if (data.uid && data.uid !== ownerId) {
          const dirSnap = await getDoc(doc(db, 'userDirectory', data.uid));
          const dirData = dirSnap.exists() ? (dirSnap.data() as UserDirectoryEntry) : undefined;
          if (!dirData || dirData.allowSearchByPhone !== false) {
            matchedUid = data.uid;
            matchedCount += 1;
          }
        }
      }
    } catch {
      // Proceed saving number online even if lookup is unavailable
    }

    const contactRef = doc(db, 'users', ownerId, 'phoneContacts', docId);
    try {
      const existingSnap = await getDoc(contactRef);
      if (existingSnap.exists()) {
        const updatePayload: Record<string, unknown> = {
          name: safeName,
          phoneNumber: normalizedPhone.slice(0, 32),
          phoneHash,
          updatedAt: serverTimestamp(),
        };
        if (matchedUid) updatePayload.matchedUid = matchedUid;
        if (raw.listTags && raw.listTags.length > 0) {
          updatePayload.listTags = raw.listTags.slice(0, 20);
        }
        await updateDoc(contactRef, updatePayload);
      } else {
        const createPayload: Record<string, unknown> = {
          ownerId,
          name: safeName,
          phoneNumber: normalizedPhone.slice(0, 32),
          phoneHash,
          listTags: raw.listTags?.slice(0, 20) || [],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (matchedUid) createPayload.matchedUid = matchedUid;
        await setDoc(contactRef, createPayload);
      }
      savedCount += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${ownerId}/phoneContacts/${docId}`);
    }
  }

  return { savedCount, matchedCount };
}

export async function updatePhoneContactTags(
  ownerId: string,
  contactId: string,
  listTags: string[]
): Promise<void> {
  const safeTags = Array.from(new Set(listTags.map((t) => t.trim()).filter(Boolean))).slice(0, 20);
  try {
    await updateDoc(doc(db, 'users', ownerId, 'phoneContacts', contactId), {
      listTags: safeTags,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `users/${ownerId}/phoneContacts/${contactId}`
    );
  }
}

export async function deletePhoneContact(ownerId: string, contactId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', ownerId, 'phoneContacts', contactId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `users/${ownerId}/phoneContacts/${contactId}`
    );
  }
}

export async function toggleArchiveChat(
  uid: string,
  chatId: string,
  currentArchivedIds: string[]
): Promise<string[]> {
  const cleanCurrent = Array.from(
    new Set(
      currentArchivedIds.filter(
        (id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 128
      )
    )
  );
  const safeChatId = typeof chatId === 'string' ? chatId.trim() : '';
  if (!safeChatId || safeChatId.length > 128) {
    return cleanCurrent;
  }
  const exists = cleanCurrent.includes(safeChatId);
  const nextIds = exists
    ? cleanCurrent.filter((id) => id !== safeChatId)
    : [...cleanCurrent, safeChatId].slice(0, 200);
  try {
    await updateUserDocWithRepair(uid, {
      archivedChatIds: nextIds,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
  return nextIds;
}

export async function archiveIndividualMessage(
  ownerId: string,
  chatId: string,
  chatTitle: string,
  msg: DecryptedMessage
): Promise<void> {
  const archiveId = `arc_${chatId}_${msg.id}`.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  const payload: Record<string, unknown> = {
    ownerId,
    chatId,
    chatTitle: chatTitle.trim().slice(0, 80) || 'Encrypted Chat',
    messageId: msg.id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128),
    senderName: msg.senderName.trim().slice(0, 80) || 'ClearLine User',
    kind: msg.kind,
    text: (msg.text || '').slice(0, 4000),
    originalCreatedAtMs: msg.createdAtMs,
    archivedAt: serverTimestamp(),
  };
  if (msg.mediaName) {
    payload.mediaName = msg.mediaName.slice(0, 128);
  }

  try {
    await setDoc(doc(db, 'users', ownerId, 'archivedMessages', archiveId), payload);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `users/${ownerId}/archivedMessages/${archiveId}`
    );
  }
}

export async function unarchiveIndividualMessage(
  ownerId: string,
  archiveId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', ownerId, 'archivedMessages', archiveId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `users/${ownerId}/archivedMessages/${archiveId}`
    );
  }
}

// ---------------------------------------------------------------------------
// Public & Private Pages
// ---------------------------------------------------------------------------

export function generateCommunityInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function sanitizeSafeWebsite(raw?: string | null): string | undefined {
  const trimmed = (raw || '').trim();
  if (!trimmed) return undefined;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 200);
    }
  } catch {
    // Ignore invalid URL
  }
  return undefined;
}

function sanitizeTags(tags?: string[]): string[] | undefined {
  if (!tags || tags.length === 0) return undefined;
  const cleaned = Array.from(
    new Set(
      tags
        .map((t) => t.trim().replace(/^#+/, '').slice(0, 28))
        .filter((t) => t.length > 0)
    )
  ).slice(0, 10);
  return cleaned.length > 0 ? cleaned : undefined;
}

export async function checkPageHandleAvailability(
  handle: string,
  excludePageId?: string
): Promise<boolean> {
  const safeHandle = normalizeUsername(handle);
  if (!safeHandle || !isValidUsernameFormat(safeHandle)) return false;
  try {
    const q = query(
      collection(db, 'pages'),
      where('visibility', '==', 'public'),
      where('handle', '==', safeHandle),
      limit(2)
    );
    const snap = await getDocs(q);
    if (snap.empty) return true;
    if (excludePageId && snap.docs.every((d) => d.id === excludePageId)) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export async function createCommunityPage(input: {
  ownerId: string;
  ownerName: string;
  title: string;
  handle?: string;
  category: string;
  description?: string;
  rules?: string;
  welcomeNote?: string;
  location?: string;
  website?: string;
  tags?: string[];
  visibility: PageVisibility;
  coverDataUrl?: string;
  avatarDataUrl?: string;
  allowReactions: boolean;
  allowComments: boolean;
  allowMemberPosts: boolean;
  allowPolls?: boolean;
  allowEvents?: boolean;
  requirePostApproval?: boolean;
  slowModeSec: number;
  initialMemberUids?: string[];
  initialMemberNames?: Record<string, string>;
}): Promise<CommunityPage> {
  const pageRef = doc(collection(db, 'pages'));
  const pageId = pageRef.id;
  const safeHandle = input.handle ? normalizeUsername(input.handle) : '';
  if (safeHandle && !isValidUsernameFormat(safeHandle)) {
    throw new Error('Page handle must be 3–24 lowercase letters, numbers, or underscores.');
  }
  if (input.avatarDataUrl && input.avatarDataUrl.length > 195000) {
    throw new Error('Page avatar exceeds 195 KB limit.');
  }
  if (input.coverDataUrl && input.coverDataUrl.length > 345000) {
    throw new Error('Page cover exceeds 345 KB limit.');
  }

  const invitedUids = Array.from(
    new Set([input.ownerId, ...(input.initialMemberUids || [])])
  ).slice(0, 50);

  const payload: Record<string, unknown> = {
    ownerId: input.ownerId,
    ownerName: input.ownerName.trim().slice(0, 80) || 'ClearLine Creator',
    title: input.title.trim().slice(0, 80) || 'Untitled Page',
    category: input.category.trim().slice(0, 40) || 'Community',
    description: (input.description || '').trim().slice(0, 400),
    visibility: input.visibility,
    allowReactions: Boolean(input.allowReactions),
    allowComments: Boolean(input.allowComments),
    allowMemberPosts: Boolean(input.allowMemberPosts),
    allowPolls: input.allowPolls !== false,
    allowEvents: input.allowEvents !== false,
    requirePostApproval: Boolean(input.requirePostApproval),
    slowModeSec: Math.max(0, Math.min(60, Math.round(input.slowModeSec))),
    memberUids: invitedUids,
    followersCount: invitedUids.length,
    postsCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (safeHandle) payload.handle = safeHandle;
  if (input.rules?.trim()) payload.rules = input.rules.trim().slice(0, 1000);
  if (input.welcomeNote?.trim()) payload.welcomeNote = input.welcomeNote.trim().slice(0, 400);
  if (input.location?.trim()) payload.location = input.location.trim().slice(0, 80);
  const safeSite = sanitizeSafeWebsite(input.website);
  if (safeSite) payload.website = safeSite;
  const cleanTags = sanitizeTags(input.tags);
  if (cleanTags) payload.tags = cleanTags;
  if (input.coverDataUrl) payload.coverDataUrl = input.coverDataUrl;
  if (input.avatarDataUrl) payload.avatarDataUrl = input.avatarDataUrl;

  const batch = writeBatch(db);
  batch.set(pageRef, payload);
  batch.set(doc(db, 'pages', pageId, 'followers', input.ownerId), {
    pageId,
    pageOwnerId: input.ownerId,
    isPublic: input.visibility === 'public',
    uid: input.ownerId,
    displayName: input.ownerName.trim().slice(0, 80) || 'ClearLine Creator',
    role: 'owner',
    subscribed: true,
    status: 'active',
    joinedAt: serverTimestamp(),
  });

  for (const uid of invitedUids) {
    if (uid === input.ownerId) continue;
    batch.set(doc(db, 'pages', pageId, 'followers', uid), {
      pageId,
      pageOwnerId: input.ownerId,
      isPublic: input.visibility === 'public',
      uid,
      displayName: (input.initialMemberNames?.[uid] || 'ClearLine Member').slice(0, 80),
      role: 'subscriber',
      subscribed: true,
      status: 'active',
      joinedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    const createdSnap = await getDoc(pageRef);
    return {
      id: pageId,
      ...(createdSnap.data() as Omit<CommunityPage, 'id'>),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `pages/${pageId}`);
  }
}

export async function updateCommunityPageSettings(
  pageId: string,
  updates: {
    title: string;
    handle?: string;
    category: string;
    description: string;
    rules?: string | null;
    welcomeNote?: string | null;
    location?: string | null;
    website?: string | null;
    tags?: string[];
    visibility: PageVisibility;
    coverDataUrl?: string | null;
    avatarDataUrl?: string | null;
    allowReactions: boolean;
    allowComments: boolean;
    allowMemberPosts: boolean;
    allowPolls?: boolean;
    allowEvents?: boolean;
    requirePostApproval?: boolean;
    slowModeSec: number;
  }
): Promise<void> {
  const safeHandle = updates.handle !== undefined ? normalizeUsername(updates.handle) : undefined;
  if (safeHandle && !isValidUsernameFormat(safeHandle)) {
    throw new Error('Page handle must be 3–24 lowercase letters, numbers, or underscores.');
  }
  const payload: Record<string, unknown> = {
    title: updates.title.trim().slice(0, 80) || 'Untitled Page',
    category: updates.category.trim().slice(0, 40) || 'Community',
    description: updates.description.trim().slice(0, 400),
    visibility: updates.visibility,
    allowReactions: Boolean(updates.allowReactions),
    allowComments: Boolean(updates.allowComments),
    allowMemberPosts: Boolean(updates.allowMemberPosts),
    allowPolls: updates.allowPolls !== false,
    allowEvents: updates.allowEvents !== false,
    requirePostApproval: Boolean(updates.requirePostApproval),
    slowModeSec: Math.max(0, Math.min(60, Math.round(updates.slowModeSec))),
    updatedAt: serverTimestamp(),
  };
  if (safeHandle !== undefined) {
    payload.handle = safeHandle ? safeHandle : deleteField();
  }
  if (updates.rules !== undefined) {
    payload.rules = updates.rules && updates.rules.trim() ? updates.rules.trim().slice(0, 1000) : deleteField();
  }
  if (updates.welcomeNote !== undefined) {
    payload.welcomeNote = updates.welcomeNote && updates.welcomeNote.trim() ? updates.welcomeNote.trim().slice(0, 400) : deleteField();
  }
  if (updates.location !== undefined) {
    payload.location = updates.location && updates.location.trim() ? updates.location.trim().slice(0, 80) : deleteField();
  }
  if (updates.website !== undefined) {
    const safeSite = sanitizeSafeWebsite(updates.website);
    payload.website = safeSite ? safeSite : deleteField();
  }
  if (updates.tags !== undefined) {
    const cleanTags = sanitizeTags(updates.tags);
    payload.tags = cleanTags ? cleanTags : deleteField();
  }
  if (updates.coverDataUrl !== undefined) {
    payload.coverDataUrl = updates.coverDataUrl ? updates.coverDataUrl : deleteField();
  }
  if (updates.avatarDataUrl !== undefined) {
    payload.avatarDataUrl = updates.avatarDataUrl ? updates.avatarDataUrl : deleteField();
  }

  try {
    await updateDoc(doc(db, 'pages', pageId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `pages/${pageId}`);
  }
}

export async function deleteCommunityPage(pageId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'pages', pageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `pages/${pageId}`);
  }
}

export async function fetchCommunityPageById(pageId: string): Promise<CommunityPage | null> {
  try {
    const snap = await getDoc(doc(db, 'pages', pageId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<CommunityPage, 'id'>) };
  } catch {
    return null;
  }
}

export async function listPublicPages(maxResults = 40): Promise<CommunityPage[]> {
  try {
    const q = query(
      collection(db, 'pages'),
      where('visibility', '==', 'public'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityPage, 'id'>) }));
  } catch (error) {
    if (isFirestoreUnavailableError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, 'pages');
  }
}

export async function followOrRequestPage(
  page: CommunityPage,
  uid: string,
  displayName: string,
  subscribed = true
): Promise<'active' | 'pending'> {
  const followerRef = doc(db, 'pages', page.id, 'followers', uid);
  const status: 'active' | 'pending' = page.visibility === 'public' ? 'active' : 'pending';
  try {
    const existing = await getDoc(followerRef);
    if (existing.exists()) {
      await updateDoc(followerRef, {
        subscribed,
        displayName: displayName.trim().slice(0, 80) || 'ClearLine Member',
      });
      return (existing.data() as PageFollower).status;
    }

    await setDoc(followerRef, {
      pageId: page.id,
      pageOwnerId: page.ownerId,
      isPublic: page.visibility === 'public',
      uid,
      displayName: displayName.trim().slice(0, 80) || 'ClearLine Member',
      role: 'subscriber',
      subscribed,
      status,
      joinedAt: serverTimestamp(),
    });

    if (page.visibility === 'public') {
      const nextUids = Array.from(new Set([...page.memberUids, uid])).slice(0, 50);
      await updateDoc(doc(db, 'pages', page.id), {
        memberUids: nextUids,
        followersCount: Math.max(page.followersCount + 1, nextUids.length),
        updatedAt: serverTimestamp(),
      });
    }
    return status;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pages/${page.id}/followers/${uid}`);
  }
}

export async function unfollowOrLeavePage(page: CommunityPage, uid: string): Promise<void> {
  if (uid === page.ownerId) return;
  try {
    await deleteDoc(doc(db, 'pages', page.id, 'followers', uid));
    if (page.memberUids.includes(uid)) {
      const nextUids = page.memberUids.filter((id) => id !== uid);
      await updateDoc(doc(db, 'pages', page.id), {
        memberUids: nextUids,
        followersCount: Math.max(1, page.followersCount - 1),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `pages/${page.id}/followers/${uid}`);
  }
}

export async function approveOrPromotePageFollower(
  page: CommunityPage,
  followerUid: string,
  nextStatus: 'active' | 'remove',
  role: 'moderator' | 'subscriber' = 'subscriber'
): Promise<void> {
  const followerRef = doc(db, 'pages', page.id, 'followers', followerUid);
  try {
    if (nextStatus === 'remove') {
      await deleteDoc(followerRef);
      const nextUids = page.memberUids.filter((id) => id !== followerUid);
      await updateDoc(doc(db, 'pages', page.id), {
        memberUids: nextUids,
        followersCount: Math.max(1, nextUids.length),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    await updateDoc(followerRef, {
      status: 'active',
      role,
      isPublic: page.visibility === 'public',
    });
    const nextUids = Array.from(new Set([...page.memberUids, followerUid])).slice(0, 50);
    await updateDoc(doc(db, 'pages', page.id), {
      memberUids: nextUids,
      followersCount: Math.max(page.followersCount, nextUids.length),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `pages/${page.id}/followers/${followerUid}`);
  }
}

export async function inviteUserToPage(
  page: CommunityPage,
  target: Pick<UserDirectoryEntry, 'uid' | 'displayName'>
): Promise<void> {
  const followerRef = doc(db, 'pages', page.id, 'followers', target.uid);
  try {
    const existing = await getDoc(followerRef);
    if (!existing.exists()) {
      await setDoc(followerRef, {
        pageId: page.id,
        pageOwnerId: page.ownerId,
        isPublic: page.visibility === 'public',
        uid: target.uid,
        displayName: target.displayName.trim().slice(0, 80) || 'ClearLine Member',
        role: 'subscriber',
        subscribed: true,
        status: 'active',
        joinedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(followerRef, { status: 'active' });
    }
    const nextUids = Array.from(new Set([...page.memberUids, target.uid])).slice(0, 50);
    await updateDoc(doc(db, 'pages', page.id), {
      memberUids: nextUids,
      followersCount: Math.max(page.followersCount, nextUids.length),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pages/${page.id}/followers/${target.uid}`);
  }
}

export async function createPagePost(
  page: CommunityPage,
  input: {
    authorId: string;
    authorName: string;
    kind?: CommunityItemKind;
    text: string;
    imageDataUrl?: string;
    topicTag?: string;
    replyToId?: string;
    replyToAuthor?: string;
    replyToSnippet?: string;
    pollQuestion?: string;
    pollOptions?: string[];
    pollMultiple?: boolean;
    eventTitle?: string;
    eventDateMs?: number;
    eventLocation?: string;
    pinned?: boolean;
  }
): Promise<void> {
  assertPublishCooldown(`pagePost:${input.authorId}`, 2000);
  if (input.imageDataUrl && input.imageDataUrl.length > 445000) {
    throw new Error('Post image exceeds 445 KB limit.');
  }
  const kind: CommunityItemKind =
    input.kind || (input.imageDataUrl ? 'image' : 'text');

  const postRef = doc(collection(db, 'pages', page.id, 'posts'));
  const payload: Record<string, unknown> = {
    pageId: page.id,
    pageOwnerId: page.ownerId,
    isPublic: page.visibility === 'public',
    pageMemberUids: page.memberUids.slice(0, 50),
    authorId: input.authorId,
    authorName: input.authorName.trim().slice(0, 80) || 'ClearLine Member',
    kind,
    text: input.text.trim().slice(0, 2000),
    pinned: Boolean(input.pinned),
    reactions: {},
    commentsCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.imageDataUrl) {
    payload.imageDataUrl = input.imageDataUrl;
  }
  if (input.topicTag?.trim()) {
    payload.topicTag = input.topicTag.trim().replace(/^#+/, '').slice(0, 32);
  }
  if (input.replyToId) {
    payload.replyToId = input.replyToId;
    if (input.replyToAuthor?.trim()) payload.replyToAuthor = input.replyToAuthor.trim().slice(0, 80);
    if (input.replyToSnippet?.trim()) payload.replyToSnippet = input.replyToSnippet.trim().slice(0, 120);
  }
  if (kind === 'poll') {
    const cleanOpts = (input.pollOptions || [])
      .map((o) => o.trim().slice(0, 100))
      .filter(Boolean)
      .slice(0, 8);
    if (cleanOpts.length < 2) {
      throw new Error('Polls require at least 2 options.');
    }
    payload.pollQuestion = (input.pollQuestion || input.text).trim().slice(0, 200);
    payload.pollOptions = cleanOpts;
    payload.pollVotes = {};
    payload.pollMultiple = Boolean(input.pollMultiple);
  }
  if (kind === 'event') {
    if (!input.eventTitle?.trim() || !input.eventDateMs) {
      throw new Error('Events require a title and date/time.');
    }
    payload.eventTitle = input.eventTitle.trim().slice(0, 120);
    payload.eventDateMs = input.eventDateMs;
    if (input.eventLocation?.trim()) {
      payload.eventLocation = input.eventLocation.trim().slice(0, 120);
    }
    payload.eventRsvps = { going: [input.authorId] };
  }

  try {
    await setDoc(postRef, payload);
    await updateDoc(doc(db, 'pages', page.id), {
      postsCount: page.postsCount + 1,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `pages/${page.id}/posts/${postRef.id}`);
  }
}

export async function editPagePost(
  pageId: string,
  postId: string,
  updates: { text: string; topicTag?: string | null; imageDataUrl?: string | null }
): Promise<void> {
  const cleanText = updates.text.trim().slice(0, 2000);
  if (updates.imageDataUrl && updates.imageDataUrl.length > 445000) {
    throw new Error('Updated photo exceeds 445 KB limit.');
  }
  const postRef = doc(db, 'pages', pageId, 'posts', postId);
  const now = Date.now();
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(postRef);
      if (!snap.exists()) return;
      const existing = snap.data() as Partial<PagePost>;
      const prevText = (existing.text || '').trim();
      const prevCount = typeof existing.editCount === 'number' ? existing.editCount : 0;
      const prevHistory: EditHistoryEntry[] = Array.isArray(existing.editHistory)
        ? existing.editHistory.slice(-4)
        : [];
      const nextHistory: EditHistoryEntry[] =
        prevText && prevText !== cleanText
          ? [...prevHistory, { text: prevText.slice(0, 2000), editedAtMs: now }].slice(-5)
          : prevHistory;

      const payload: Record<string, unknown> = {
        text: cleanText,
        editCount: prevCount + 1,
        lastEditedAtMs: now,
        editHistory: nextHistory,
        updatedAt: serverTimestamp(),
      };
      if (updates.topicTag !== undefined) {
        payload.topicTag =
          updates.topicTag && updates.topicTag.trim()
            ? updates.topicTag.trim().replace(/^#+/, '').slice(0, 32)
            : deleteField();
      }
      if (updates.imageDataUrl !== undefined) {
        payload.imageDataUrl = updates.imageDataUrl ? updates.imageDataUrl : deleteField();
      }
      tx.update(postRef, payload);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `pages/${pageId}/posts/${postId}`);
  }
}

export async function togglePagePostReaction(
  pageId: string,
  postId: string,
  uid: string,
  emoji: string
): Promise<void> {
  const safeEmoji = emoji.trim().slice(0, 12);
  if (!safeEmoji) return;
  const postRef = doc(db, 'pages', pageId, 'posts', postId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(postRef);
      if (!snap.exists()) return;
      const data = snap.data() as { reactions?: Record<string, string[]> };
      const current: Record<string, string[]> = { ...(data.reactions || {}) };
      const existingList = Array.isArray(current[safeEmoji]) ? current[safeEmoji] : [];
      const hasReacted = existingList.includes(uid);
      const nextList = hasReacted
        ? existingList.filter((id) => id !== uid)
        : [...existingList, uid];
      if (nextList.length === 0) {
        delete current[safeEmoji];
      } else {
        current[safeEmoji] = nextList;
      }
      tx.update(postRef, { reactions: current, updatedAt: serverTimestamp() });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `pages/${pageId}/posts/${postId}`);
  }
}

export async function togglePinPagePost(
  pageId: string,
  postId: string,
  pinned: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'pages', pageId, 'posts', postId), {
      pinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `pages/${pageId}/posts/${postId}`);
  }
}

export async function deletePagePost(pageId: string, postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'pages', pageId, 'posts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `pages/${pageId}/posts/${postId}`);
  }
}

// ---------------------------------------------------------------------------
// Public & Private Community Groups
// ---------------------------------------------------------------------------

export async function findPublicGroupByInviteCode(
  code: string
): Promise<CommunityGroup | null> {
  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleanCode.length < 4) return null;
  try {
    const q = query(
      collection(db, 'communityGroups'),
      where('visibility', '==', 'public'),
      where('inviteCode', '==', cleanCode),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return { id: d.id, ...(d.data() as Omit<CommunityGroup, 'id'>) };
  } catch {
    return null;
  }
}

export async function createCommunityGroup(input: {
  ownerId: string;
  ownerName: string;
  title: string;
  category: string;
  description?: string;
  rules?: string;
  welcomeNote?: string;
  location?: string;
  tags?: string[];
  inviteCode?: string;
  visibility: GroupVisibility;
  joinPolicy: GroupJoinPolicy;
  coverDataUrl?: string;
  avatarDataUrl?: string;
  slowModeSec: number;
  maxMembers: number;
  allowMediaSharing: boolean;
  allowReactions: boolean;
  allowComments?: boolean;
  allowMemberInvites: boolean;
  allowPolls?: boolean;
  allowEvents?: boolean;
  linkedChatId?: string;
  initialMemberUids?: string[];
  initialMemberNames?: Record<string, string>;
}): Promise<CommunityGroup> {
  const groupRef = doc(collection(db, 'communityGroups'));
  const groupId = groupRef.id;
  if (input.avatarDataUrl && input.avatarDataUrl.length > 195000) {
    throw new Error('Group avatar exceeds 195 KB limit.');
  }
  if (input.coverDataUrl && input.coverDataUrl.length > 345000) {
    throw new Error('Group cover exceeds 345 KB limit.');
  }

  const maxCap = Math.max(2, Math.min(100, Math.round(input.maxMembers)));
  const memberUids = Array.from(
    new Set([input.ownerId, ...(input.initialMemberUids || [])])
  ).slice(0, Math.min(50, maxCap));

  const inviteCode =
    (input.inviteCode || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 16) || generateCommunityInviteCode();

  const payload: Record<string, unknown> = {
    ownerId: input.ownerId,
    ownerName: input.ownerName.trim().slice(0, 80) || 'ClearLine Admin',
    title: input.title.trim().slice(0, 80) || 'New Group',
    category: input.category.trim().slice(0, 40) || 'General',
    description: (input.description || '').trim().slice(0, 400),
    inviteCode,
    visibility: input.visibility,
    joinPolicy: input.joinPolicy,
    slowModeSec: Math.max(0, Math.min(60, Math.round(input.slowModeSec))),
    maxMembers: maxCap,
    allowMediaSharing: Boolean(input.allowMediaSharing),
    allowReactions: Boolean(input.allowReactions),
    allowComments: input.allowComments !== false,
    allowMemberInvites: Boolean(input.allowMemberInvites),
    allowPolls: input.allowPolls !== false,
    allowEvents: input.allowEvents !== false,
    memberUids,
    membersCount: memberUids.length,
    messagesCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.rules?.trim()) payload.rules = input.rules.trim().slice(0, 1000);
  if (input.welcomeNote?.trim()) payload.welcomeNote = input.welcomeNote.trim().slice(0, 400);
  if (input.location?.trim()) payload.location = input.location.trim().slice(0, 80);
  const cleanTags = sanitizeTags(input.tags);
  if (cleanTags) payload.tags = cleanTags;
  if (input.coverDataUrl) payload.coverDataUrl = input.coverDataUrl;
  if (input.avatarDataUrl) payload.avatarDataUrl = input.avatarDataUrl;
  if (input.linkedChatId) payload.linkedChatId = input.linkedChatId;

  const batch = writeBatch(db);
  batch.set(groupRef, payload);
  batch.set(doc(db, 'communityGroups', groupId, 'members', input.ownerId), {
    groupId,
    groupOwnerId: input.ownerId,
    isPublic: input.visibility === 'public',
    uid: input.ownerId,
    displayName: input.ownerName.trim().slice(0, 80) || 'ClearLine Admin',
    role: 'owner',
    status: 'active',
    joinedAt: serverTimestamp(),
  });

  for (const uid of memberUids) {
    if (uid === input.ownerId) continue;
    batch.set(doc(db, 'communityGroups', groupId, 'members', uid), {
      groupId,
      groupOwnerId: input.ownerId,
      isPublic: input.visibility === 'public',
      uid,
      displayName: (input.initialMemberNames?.[uid] || 'ClearLine Member').slice(0, 80),
      role: 'member',
      status: 'active',
      joinedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    const createdSnap = await getDoc(groupRef);
    return {
      id: groupId,
      ...(createdSnap.data() as Omit<CommunityGroup, 'id'>),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `communityGroups/${groupId}`);
  }
}

export async function updateCommunityGroupSettings(
  groupId: string,
  updates: {
    title: string;
    category: string;
    description: string;
    rules?: string | null;
    welcomeNote?: string | null;
    location?: string | null;
    tags?: string[];
    inviteCode?: string;
    visibility: GroupVisibility;
    joinPolicy: GroupJoinPolicy;
    coverDataUrl?: string | null;
    avatarDataUrl?: string | null;
    slowModeSec: number;
    maxMembers: number;
    allowMediaSharing: boolean;
    allowReactions: boolean;
    allowComments?: boolean;
    allowMemberInvites: boolean;
    allowPolls?: boolean;
    allowEvents?: boolean;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    title: updates.title.trim().slice(0, 80) || 'Untitled Group',
    category: updates.category.trim().slice(0, 40) || 'General',
    description: updates.description.trim().slice(0, 400),
    visibility: updates.visibility,
    joinPolicy: updates.joinPolicy,
    slowModeSec: Math.max(0, Math.min(60, Math.round(updates.slowModeSec))),
    maxMembers: Math.max(2, Math.min(100, Math.round(updates.maxMembers))),
    allowMediaSharing: Boolean(updates.allowMediaSharing),
    allowReactions: Boolean(updates.allowReactions),
    allowComments: updates.allowComments !== false,
    allowMemberInvites: Boolean(updates.allowMemberInvites),
    allowPolls: updates.allowPolls !== false,
    allowEvents: updates.allowEvents !== false,
    updatedAt: serverTimestamp(),
  };
  if (updates.rules !== undefined) {
    payload.rules = updates.rules && updates.rules.trim() ? updates.rules.trim().slice(0, 1000) : deleteField();
  }
  if (updates.welcomeNote !== undefined) {
    payload.welcomeNote = updates.welcomeNote && updates.welcomeNote.trim() ? updates.welcomeNote.trim().slice(0, 400) : deleteField();
  }
  if (updates.location !== undefined) {
    payload.location = updates.location && updates.location.trim() ? updates.location.trim().slice(0, 80) : deleteField();
  }
  if (updates.tags !== undefined) {
    const cleanTags = sanitizeTags(updates.tags);
    payload.tags = cleanTags ? cleanTags : deleteField();
  }
  if (updates.inviteCode !== undefined) {
    const cleanCode = updates.inviteCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
    if (cleanCode.length >= 4) {
      payload.inviteCode = cleanCode;
    }
  }
  if (updates.coverDataUrl !== undefined) {
    payload.coverDataUrl = updates.coverDataUrl ? updates.coverDataUrl : deleteField();
  }
  if (updates.avatarDataUrl !== undefined) {
    payload.avatarDataUrl = updates.avatarDataUrl ? updates.avatarDataUrl : deleteField();
  }

  try {
    await updateDoc(doc(db, 'communityGroups', groupId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `communityGroups/${groupId}`);
  }
}

export async function deleteCommunityGroup(groupId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'communityGroups', groupId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `communityGroups/${groupId}`);
  }
}

export async function fetchCommunityGroupById(groupId: string): Promise<CommunityGroup | null> {
  try {
    const snap = await getDoc(doc(db, 'communityGroups', groupId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<CommunityGroup, 'id'>) };
  } catch {
    return null;
  }
}

export async function listPublicCommunityGroups(maxResults = 40): Promise<CommunityGroup[]> {
  try {
    const q = query(
      collection(db, 'communityGroups'),
      where('visibility', '==', 'public'),
      limit(maxResults)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CommunityGroup, 'id'>),
    }));
  } catch (error) {
    if (isFirestoreUnavailableError(error)) return [];
    handleFirestoreError(error, OperationType.LIST, 'communityGroups');
  }
}

export async function joinOrRequestCommunityGroup(
  group: CommunityGroup,
  uid: string,
  displayName: string
): Promise<'active' | 'pending'> {
  if (group.joinPolicy === 'invite_only') {
    throw new Error('This group is invite-only. Ask the group owner to invite you.');
  }
  if (group.membersCount >= group.maxMembers) {
    throw new Error(`This group has reached its ${group.maxMembers}-member limit.`);
  }
  const memberRef = doc(db, 'communityGroups', group.id, 'members', uid);
  const isInstant = group.visibility === 'public' && group.joinPolicy === 'open';
  const status: 'active' | 'pending' = isInstant ? 'active' : 'pending';

  try {
    const existing = await getDoc(memberRef);
    if (existing.exists()) {
      return (existing.data() as CommunityGroupMember).status;
    }

    await setDoc(memberRef, {
      groupId: group.id,
      groupOwnerId: group.ownerId,
      isPublic: group.visibility === 'public',
      uid,
      displayName: displayName.trim().slice(0, 80) || 'ClearLine Member',
      role: 'member',
      status,
      joinedAt: serverTimestamp(),
    });

    if (isInstant) {
      const nextUids = Array.from(new Set([...group.memberUids, uid])).slice(0, 50);
      await updateDoc(doc(db, 'communityGroups', group.id), {
        memberUids: nextUids,
        membersCount: Math.max(group.membersCount + 1, nextUids.length),
        updatedAt: serverTimestamp(),
      });
    }
    return status;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `communityGroups/${group.id}/members/${uid}`);
  }
}

export async function leaveCommunityGroup(group: CommunityGroup, uid: string): Promise<void> {
  if (uid === group.ownerId) return;
  try {
    await deleteDoc(doc(db, 'communityGroups', group.id, 'members', uid));
    if (group.memberUids.includes(uid)) {
      const nextUids = group.memberUids.filter((id) => id !== uid);
      await updateDoc(doc(db, 'communityGroups', group.id), {
        memberUids: nextUids,
        membersCount: Math.max(1, group.membersCount - 1),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `communityGroups/${group.id}/members/${uid}`
    );
  }
}

export async function approveOrPromoteGroupMember(
  group: CommunityGroup,
  memberUid: string,
  action: 'approve' | 'remove' | 'admin' | 'member'
): Promise<void> {
  const memberRef = doc(db, 'communityGroups', group.id, 'members', memberUid);
  try {
    if (action === 'remove') {
      await deleteDoc(memberRef);
      const nextUids = group.memberUids.filter((id) => id !== memberUid);
      await updateDoc(doc(db, 'communityGroups', group.id), {
        memberUids: nextUids,
        membersCount: Math.max(1, nextUids.length),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const nextRole = action === 'admin' ? 'admin' : 'member';
    await updateDoc(memberRef, {
      status: 'active',
      role: nextRole,
      isPublic: group.visibility === 'public',
    });
    const nextUids = Array.from(new Set([...group.memberUids, memberUid])).slice(0, 50);
    await updateDoc(doc(db, 'communityGroups', group.id), {
      memberUids: nextUids,
      membersCount: Math.max(group.membersCount, nextUids.length),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `communityGroups/${group.id}/members/${memberUid}`
    );
  }
}

export async function inviteUserToCommunityGroup(
  group: CommunityGroup,
  target: Pick<UserDirectoryEntry, 'uid' | 'displayName'>
): Promise<void> {
  if (group.membersCount >= group.maxMembers) {
    throw new Error(`Group has reached its ${group.maxMembers}-member limit.`);
  }
  const memberRef = doc(db, 'communityGroups', group.id, 'members', target.uid);
  try {
    const existing = await getDoc(memberRef);
    if (!existing.exists()) {
      await setDoc(memberRef, {
        groupId: group.id,
        groupOwnerId: group.ownerId,
        isPublic: group.visibility === 'public',
        uid: target.uid,
        displayName: target.displayName.trim().slice(0, 80) || 'ClearLine Member',
        role: 'member',
        status: 'active',
        joinedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(memberRef, { status: 'active' });
    }
    const nextUids = Array.from(new Set([...group.memberUids, target.uid])).slice(0, 50);
    await updateDoc(doc(db, 'communityGroups', group.id), {
      memberUids: nextUids,
      membersCount: Math.max(group.membersCount, nextUids.length),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `communityGroups/${group.id}/members/${target.uid}`
    );
  }
}

export async function sendCommunityGroupMessage(
  group: CommunityGroup,
  input: {
    senderId: string;
    senderName: string;
    kind?: CommunityItemKind;
    text: string;
    imageDataUrl?: string;
    topicTag?: string;
    replyToId?: string;
    replyToAuthor?: string;
    replyToSnippet?: string;
    pollQuestion?: string;
    pollOptions?: string[];
    pollMultiple?: boolean;
    eventTitle?: string;
    eventDateMs?: number;
    eventLocation?: string;
    pinned?: boolean;
  }
): Promise<void> {
  assertPublishCooldown(`groupMsg:${input.senderId}`, 2000);
  if (input.imageDataUrl && input.imageDataUrl.length > 445000) {
    throw new Error('Group image exceeds 445 KB limit.');
  }
  const kind: CommunityItemKind =
    input.kind || (input.imageDataUrl ? 'image' : 'text');

  const msgRef = doc(collection(db, 'communityGroups', group.id, 'messages'));
  const payload: Record<string, unknown> = {
    groupId: group.id,
    groupOwnerId: group.ownerId,
    isPublic: group.visibility === 'public',
    groupMemberUids: group.memberUids.slice(0, 50),
    senderId: input.senderId,
    senderName: input.senderName.trim().slice(0, 80) || 'ClearLine Member',
    kind,
    text: input.text.trim().slice(0, 2000),
    pinned: Boolean(input.pinned),
    reactions: {},
    commentsCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.imageDataUrl) {
    payload.imageDataUrl = input.imageDataUrl;
  }
  if (input.topicTag?.trim()) {
    payload.topicTag = input.topicTag.trim().replace(/^#+/, '').slice(0, 32);
  }
  if (input.replyToId) {
    payload.replyToId = input.replyToId;
    if (input.replyToAuthor?.trim()) payload.replyToAuthor = input.replyToAuthor.trim().slice(0, 80);
    if (input.replyToSnippet?.trim()) payload.replyToSnippet = input.replyToSnippet.trim().slice(0, 120);
  }
  if (kind === 'poll') {
    const cleanOpts = (input.pollOptions || [])
      .map((o) => o.trim().slice(0, 100))
      .filter(Boolean)
      .slice(0, 8);
    if (cleanOpts.length < 2) {
      throw new Error('Polls require at least 2 options.');
    }
    payload.pollQuestion = (input.pollQuestion || input.text).trim().slice(0, 200);
    payload.pollOptions = cleanOpts;
    payload.pollVotes = {};
    payload.pollMultiple = Boolean(input.pollMultiple);
  }
  if (kind === 'event') {
    if (!input.eventTitle?.trim() || !input.eventDateMs) {
      throw new Error('Events require a title and date/time.');
    }
    payload.eventTitle = input.eventTitle.trim().slice(0, 120);
    payload.eventDateMs = input.eventDateMs;
    if (input.eventLocation?.trim()) {
      payload.eventLocation = input.eventLocation.trim().slice(0, 120);
    }
    payload.eventRsvps = { going: [input.senderId] };
  }

  try {
    await setDoc(msgRef, payload);
    await updateDoc(doc(db, 'communityGroups', group.id), {
      messagesCount: group.messagesCount + 1,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `communityGroups/${group.id}/messages/${msgRef.id}`
    );
  }
}

export async function editCommunityGroupMessage(
  groupId: string,
  messageId: string,
  updates: { text: string; topicTag?: string | null; imageDataUrl?: string | null }
): Promise<void> {
  const cleanText = updates.text.trim().slice(0, 2000);
  if (updates.imageDataUrl && updates.imageDataUrl.length > 445000) {
    throw new Error('Updated photo exceeds 445 KB limit.');
  }
  const msgRef = doc(db, 'communityGroups', groupId, 'messages', messageId);
  const now = Date.now();
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(msgRef);
      if (!snap.exists()) return;
      const existing = snap.data() as Partial<CommunityGroupMessage>;
      const prevText = (existing.text || '').trim();
      const prevCount = typeof existing.editCount === 'number' ? existing.editCount : 0;
      const prevHistory: EditHistoryEntry[] = Array.isArray(existing.editHistory)
        ? existing.editHistory.slice(-4)
        : [];
      const nextHistory: EditHistoryEntry[] =
        prevText && prevText !== cleanText
          ? [...prevHistory, { text: prevText.slice(0, 2000), editedAtMs: now }].slice(-5)
          : prevHistory;

      const payload: Record<string, unknown> = {
        text: cleanText,
        editCount: prevCount + 1,
        lastEditedAtMs: now,
        editHistory: nextHistory,
        updatedAt: serverTimestamp(),
      };
      if (updates.topicTag !== undefined) {
        payload.topicTag =
          updates.topicTag && updates.topicTag.trim()
            ? updates.topicTag.trim().replace(/^#+/, '').slice(0, 32)
            : deleteField();
      }
      if (updates.imageDataUrl !== undefined) {
        payload.imageDataUrl = updates.imageDataUrl ? updates.imageDataUrl : deleteField();
      }
      tx.update(msgRef, payload);
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `communityGroups/${groupId}/messages/${messageId}`
    );
  }
}

export async function toggleCommunityGroupMessageReaction(
  groupId: string,
  messageId: string,
  uid: string,
  emoji: string
): Promise<void> {
  const safeEmoji = emoji.trim().slice(0, 12);
  if (!safeEmoji) return;
  const msgRef = doc(db, 'communityGroups', groupId, 'messages', messageId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(msgRef);
      if (!snap.exists()) return;
      const data = snap.data() as { reactions?: Record<string, string[]> };
      const current: Record<string, string[]> = { ...(data.reactions || {}) };
      const existingList = Array.isArray(current[safeEmoji]) ? current[safeEmoji] : [];
      const hasReacted = existingList.includes(uid);
      const nextList = hasReacted
        ? existingList.filter((id) => id !== uid)
        : [...existingList, uid];
      if (nextList.length === 0) {
        delete current[safeEmoji];
      } else {
        current[safeEmoji] = nextList;
      }
      tx.update(msgRef, { reactions: current, updatedAt: serverTimestamp() });
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `communityGroups/${groupId}/messages/${messageId}`
    );
  }
}

export async function togglePinCommunityGroupMessage(
  groupId: string,
  messageId: string,
  pinned: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'communityGroups', groupId, 'messages', messageId), {
      pinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `communityGroups/${groupId}/messages/${messageId}`
    );
  }
}

export async function deleteCommunityGroupMessage(
  groupId: string,
  messageId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'communityGroups', groupId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `communityGroups/${groupId}/messages/${messageId}`
    );
  }
}

export async function voteCommunityPoll(
  kind: 'page' | 'group',
  parentId: string,
  itemId: string,
  uid: string,
  optionIndex: number,
  allowMultiple = false
): Promise<void> {
  const itemRef =
    kind === 'page'
      ? doc(db, 'pages', parentId, 'posts', itemId)
      : doc(db, 'communityGroups', parentId, 'messages', itemId);
  const key = String(optionIndex);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(itemRef);
      if (!snap.exists()) return;
      const data = snap.data() as { pollVotes?: Record<string, string[]>; pollMultiple?: boolean };
      const multi = allowMultiple || Boolean(data.pollMultiple);
      const current: Record<string, string[]> = { ...(data.pollVotes || {}) };
      const existingForKey = Array.isArray(current[key]) ? current[key] : [];
      const alreadyVotedHere = existingForKey.includes(uid);

      if (!multi) {
        for (const k of Object.keys(current)) {
          current[k] = (Array.isArray(current[k]) ? current[k] : []).filter((id) => id !== uid);
          if (current[k].length === 0) delete current[k];
        }
        if (!alreadyVotedHere) {
          current[key] = [...(current[key] || []), uid];
        }
      } else {
        if (alreadyVotedHere) {
          const filtered = existingForKey.filter((id) => id !== uid);
          if (filtered.length === 0) delete current[key];
          else current[key] = filtered;
        } else {
          current[key] = [...existingForKey, uid];
        }
      }
      tx.update(itemRef, { pollVotes: current, updatedAt: serverTimestamp() });
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      kind === 'page'
        ? `pages/${parentId}/posts/${itemId}`
        : `communityGroups/${parentId}/messages/${itemId}`
    );
  }
}

export async function rsvpCommunityEvent(
  kind: 'page' | 'group',
  parentId: string,
  itemId: string,
  uid: string,
  rsvpStatus: 'going' | 'interested' | 'cant'
): Promise<void> {
  const itemRef =
    kind === 'page'
      ? doc(db, 'pages', parentId, 'posts', itemId)
      : doc(db, 'communityGroups', parentId, 'messages', itemId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(itemRef);
      if (!snap.exists()) return;
      const data = snap.data() as { eventRsvps?: Record<string, string[]> };
      const current: Record<string, string[]> = { ...(data.eventRsvps || {}) };
      const prevInTarget = Array.isArray(current[rsvpStatus]) && current[rsvpStatus].includes(uid);
      for (const bucket of ['going', 'interested', 'cant']) {
        if (Array.isArray(current[bucket])) {
          current[bucket] = current[bucket].filter((id) => id !== uid);
          if (current[bucket].length === 0) delete current[bucket];
        }
      }
      if (!prevInTarget) {
        current[rsvpStatus] = [...(current[rsvpStatus] || []), uid];
      }
      tx.update(itemRef, { eventRsvps: current, updatedAt: serverTimestamp() });
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      kind === 'page'
        ? `pages/${parentId}/posts/${itemId}`
        : `communityGroups/${parentId}/messages/${itemId}`
    );
  }
}

export async function createCommunityComment(
  kind: 'page' | 'group',
  input: {
    parentId: string;
    targetId: string;
    communityOwnerId: string;
    isPublic: boolean;
    communityMemberUids: string[];
    authorId: string;
    authorName: string;
    text: string;
  }
): Promise<CommunityComment> {
  const cleanText = input.text.trim().slice(0, 1000);
  if (!cleanText) {
    throw new Error('Write a reply before posting.');
  }
  const colPath =
    kind === 'page'
      ? collection(db, 'pages', input.parentId, 'posts', input.targetId, 'comments')
      : collection(db, 'communityGroups', input.parentId, 'messages', input.targetId, 'comments');
  const commentRef = doc(colPath);
  const targetRef =
    kind === 'page'
      ? doc(db, 'pages', input.parentId, 'posts', input.targetId)
      : doc(db, 'communityGroups', input.parentId, 'messages', input.targetId);

  const payload = {
    parentId: input.parentId,
    targetId: input.targetId,
    communityOwnerId: input.communityOwnerId,
    isPublic: input.isPublic,
    communityMemberUids: input.communityMemberUids.slice(0, 50),
    authorId: input.authorId,
    authorName: input.authorName.trim().slice(0, 80) || 'ClearLine Member',
    text: cleanText,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(commentRef, payload);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(targetRef);
        if (!snap.exists()) return;
        const curr = (snap.data() as { commentsCount?: number }).commentsCount || 0;
        tx.update(targetRef, { commentsCount: curr + 1, updatedAt: serverTimestamp() });
      });
    } catch {
      // Non-blocking if parent update race occurs
    }
    return {
      id: commentRef.id,
      ...payload,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      kind === 'page'
        ? `pages/${input.parentId}/posts/${input.targetId}/comments/${commentRef.id}`
        : `communityGroups/${input.parentId}/messages/${input.targetId}/comments/${commentRef.id}`
    );
  }
}

export async function deleteCommunityComment(
  kind: 'page' | 'group',
  parentId: string,
  targetId: string,
  commentId: string
): Promise<void> {
  const commentRef =
    kind === 'page'
      ? doc(db, 'pages', parentId, 'posts', targetId, 'comments', commentId)
      : doc(db, 'communityGroups', parentId, 'messages', targetId, 'comments', commentId);
  const targetRef =
    kind === 'page'
      ? doc(db, 'pages', parentId, 'posts', targetId)
      : doc(db, 'communityGroups', parentId, 'messages', targetId);
  try {
    await deleteDoc(commentRef);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(targetRef);
        if (!snap.exists()) return;
        const curr = (snap.data() as { commentsCount?: number }).commentsCount || 0;
        tx.update(targetRef, {
          commentsCount: Math.max(0, curr - 1),
          updatedAt: serverTimestamp(),
        });
      });
    } catch {
      // Non-blocking counter decrement
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      kind === 'page'
        ? `pages/${parentId}/posts/${targetId}/comments/${commentId}`
        : `communityGroups/${parentId}/messages/${targetId}/comments/${commentId}`
    );
  }
}

// ---------------------------------------------------------------------------
// Per-Chat Wallpaper & Appearance Customization
// ---------------------------------------------------------------------------

export async function saveChatCustomization(
  ownerId: string,
  chatId: string,
  input: {
    patternId: ChatWallpaperPatternId;
    customImageDataUrl?: string | null;
    dimOpacity: number;
    bubbleStyle?: ChatBubbleStyle;
  }
): Promise<void> {
  if (input.customImageDataUrl && input.customImageDataUrl.length > 375000) {
    throw new Error('Custom chat wallpaper exceeds 375 KB compressed limit.');
  }

  const ref = doc(db, 'users', ownerId, 'chatCustomizations', chatId);
  const clampedDim = Math.max(0, Math.min(80, Math.round(input.dimOpacity)));
  const bubbleStyle: ChatBubbleStyle = input.bubbleStyle || 'default';

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const patch: Record<string, unknown> = {
        patternId: input.patternId,
        dimOpacity: clampedDim,
        bubbleStyle,
        updatedAt: serverTimestamp(),
      };
      if (input.patternId === 'custom' && input.customImageDataUrl) {
        patch.customImageDataUrl = input.customImageDataUrl;
      } else {
        patch.customImageDataUrl = deleteField();
      }
      await updateDoc(ref, patch);
    } else {
      const payload: Record<string, unknown> = {
        ownerId,
        chatId,
        patternId: input.patternId,
        dimOpacity: clampedDim,
        bubbleStyle,
        updatedAt: serverTimestamp(),
      };
      if (input.patternId === 'custom' && input.customImageDataUrl) {
        payload.customImageDataUrl = input.customImageDataUrl;
      }
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `users/${ownerId}/chatCustomizations/${chatId}`
    );
  }
}

export async function resetChatCustomization(ownerId: string, chatId: string): Promise<void> {
  const ref = doc(db, 'users', ownerId, 'chatCustomizations', chatId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const existing = snap.data() as { clearedAtMs?: number; pinned?: boolean; muted?: boolean };
    if (existing.clearedAtMs || existing.pinned || existing.muted) {
      await updateDoc(ref, {
        patternId: 'default',
        customImageDataUrl: deleteField(),
        dimOpacity: 0,
        bubbleStyle: 'default',
        updatedAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `users/${ownerId}/chatCustomizations/${chatId}`
    );
  }
}

// ---------------------------------------------------------------------------
// Scheduled Encrypted Messages
// ---------------------------------------------------------------------------

export async function createScheduledMessage(input: {
  ownerId: string;
  ownerName: string;
  chatId: string;
  chatTitle: string;
  memberUids: string[];
  kind: MessageKind;
  ciphertext: string;
  iv: string;
  previewCiphertext: string;
  previewIv: string;
  mediaMimeType?: string;
  mediaName?: string;
  mediaSize?: number;
  replyToId?: string;
  clientMessageId: string;
  scheduledForMs: number;
}): Promise<string> {
  const schedRef = doc(collection(db, 'scheduledMessages'));
  const payload: Record<string, unknown> = {
    ownerId: input.ownerId,
    ownerName: input.ownerName.trim().slice(0, 80) || 'ClearLine User',
    chatId: input.chatId,
    chatTitle: input.chatTitle.trim().slice(0, 80) || 'Encrypted Chat',
    memberUids: input.memberUids.slice(0, 25),
    kind: input.kind,
    ciphertext: input.ciphertext,
    iv: input.iv,
    previewCiphertext: input.previewCiphertext,
    previewIv: input.previewIv,
    clientMessageId: input.clientMessageId,
    scheduledForMs: input.scheduledForMs,
    scheduledFor: Timestamp.fromMillis(input.scheduledForMs),
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.mediaMimeType) payload.mediaMimeType = input.mediaMimeType.slice(0, 128);
  if (input.mediaName) payload.mediaName = input.mediaName.slice(0, 256);
  if (typeof input.mediaSize === 'number') payload.mediaSize = input.mediaSize;
  if (input.replyToId) payload.replyToId = input.replyToId;

  try {
    await setDoc(schedRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `scheduledMessages/${schedRef.id}`);
  }
  return schedRef.id;
}

export async function rescheduleScheduledMessage(
  scheduleId: string,
  newScheduledForMs: number
): Promise<void> {
  try {
    await updateDoc(doc(db, 'scheduledMessages', scheduleId), {
      scheduledForMs: newScheduledForMs,
      scheduledFor: Timestamp.fromMillis(newScheduledForMs),
      status: 'pending',
      errorMessage: deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `scheduledMessages/${scheduleId}`);
  }
}

export async function cancelScheduledMessage(scheduleId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'scheduledMessages', scheduleId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `scheduledMessages/${scheduleId}`);
  }
}

export async function deleteScheduledMessage(scheduleId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'scheduledMessages', scheduleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `scheduledMessages/${scheduleId}`);
  }
}

async function dispatchClaimedScheduledMessage(
  scheduleId: string,
  data: ScheduledMessage
): Promise<boolean> {
  const ref = doc(db, 'scheduledMessages', scheduleId);
  let claimed = false;
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const current = snap.data() as ScheduledMessage;
      if (current.status !== 'pending' && current.status !== 'failed') return;
      tx.update(ref, {
        status: 'processing',
        updatedAt: serverTimestamp(),
      });
      claimed = true;
    });
  } catch {
    return false;
  }

  if (!claimed) return false;

  const outboxPayload: OfflineOutboxItem = {
    id: data.clientMessageId,
    chatId: data.chatId,
    clientMessageId: data.clientMessageId,
    senderId: data.ownerId,
    senderName: data.ownerName,
    memberUids: data.memberUids,
    kind: data.kind,
    ciphertext: data.ciphertext,
    iv: data.iv,
    previewCiphertext: data.previewCiphertext,
    previewIv: data.previewIv,
    mediaMimeType: data.mediaMimeType,
    mediaName: data.mediaName,
    mediaSize: data.mediaSize,
    replyToId: data.replyToId,
    localTextPreview: '',
    createdAtMs: Date.now(),
  };

  try {
    await sendEncryptedMessageBatch(outboxPayload);
    await updateDoc(ref, {
      status: 'sent',
      sentAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    const errMsg =
      err instanceof Error ? err.message.slice(0, 220) : 'Unable to deliver scheduled message.';
    try {
      await updateDoc(ref, {
        status: 'failed',
        errorMessage: errMsg,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore secondary update failure
    }
    return false;
  }
}

export async function sendScheduledMessageNow(scheduleId: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'scheduledMessages', scheduleId));
    if (!snap.exists()) return false;
    const item = { id: snap.id, ...(snap.data() as Omit<ScheduledMessage, 'id'>) };
    return await dispatchClaimedScheduledMessage(scheduleId, item);
  } catch {
    return false;
  }
}

export async function processDueScheduledMessages(ownerId: string): Promise<number> {
  if (!ownerId || !navigator.onLine) return 0;
  try {
    const q = query(
      collection(db, 'scheduledMessages'),
      where('ownerId', '==', ownerId),
      where('status', '==', 'pending')
    );
    const snap = await getDocs(q);
    const now = Date.now();
    const due = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ScheduledMessage, 'id'>) }))
      .filter((item) => item.scheduledForMs <= now)
      .sort((a, b) => a.scheduledForMs - b.scheduledForMs);

    let dispatchedCount = 0;
    for (const item of due) {
      const ok = await dispatchClaimedScheduledMessage(item.id, item);
      if (ok) dispatchedCount++;
    }
    return dispatchedCount;
  } catch {
    return 0;
  }
}

// ---------------------------------------------------------------------------
// Global Feed (Location & Multi-Audience Targeting)
// ---------------------------------------------------------------------------

export async function resolveGlobalFeedAudienceUids(input: {
  authorId: string;
  audienceType: GlobalFeedAudience;
  customListName?: string;
  specificUids?: string[];
  savedContacts: UserContact[];
  phoneContacts?: PhoneContact[];
}): Promise<string[]> {
  if (input.audienceType === 'public') return [];

  if (input.audienceType === 'specific') {
    return Array.from(
      new Set((input.specificUids || []).filter((uid) => uid && uid !== input.authorId))
    ).slice(0, 100);
  }

  if (input.audienceType === 'followers' || input.audienceType === 'subscribers') {
    try {
      const q =
        input.audienceType === 'subscribers'
          ? query(
              collection(db, 'userFollows'),
              where('targetUid', '==', input.authorId),
              where('subscribed', '==', true)
            )
          : query(collection(db, 'userFollows'), where('targetUid', '==', input.authorId));
      const snap = await getDocs(q);
      const uids = snap.docs
        .map((d) => (d.data() as FollowEdge).followerUid)
        .filter((uid) => Boolean(uid) && uid !== input.authorId);
      return Array.from(new Set(uids)).slice(0, 100);
    } catch {
      return [];
    }
  }

  // 'friends', 'family', or 'custom_list' resolved from savedContacts + matched phoneContacts
  const targetTag =
    input.audienceType === 'friends'
      ? 'friends'
      : input.audienceType === 'family'
      ? 'family'
      : (input.customListName || '').trim().toLowerCase();

  if (!targetTag) return [];

  const matchedUids = new Set<string>();
  input.savedContacts.forEach((c) => {
    const tags = (c.listTags || []).map((t) => t.trim().toLowerCase());
    if (tags.includes(targetTag) && c.contactUid !== input.authorId) {
      matchedUids.add(c.contactUid);
    }
  });
  (input.phoneContacts || []).forEach((pc) => {
    if (!pc.matchedUid || pc.matchedUid === input.authorId) return;
    const tags = (pc.listTags || []).map((t) => t.trim().toLowerCase());
    if (tags.includes(targetTag)) {
      matchedUids.add(pc.matchedUid);
    }
  });

  return Array.from(matchedUids).slice(0, 100);
}

export async function createGlobalFeedPost(input: {
  authorId: string;
  authorName: string;
  authorUsername?: string;
  authorPhotoURL?: string;
  text: string;
  imageDataUrl?: string;
  locationLabel?: string;
  locationLat?: number;
  locationLng?: number;
  category?: GlobalFeedCategory | string;
  audienceType: GlobalFeedAudience;
  customListName?: string;
  allowedUids: string[];
  allowReactions?: boolean;
  allowComments?: boolean;
  pinned?: boolean;
}): Promise<string> {
  assertPublishCooldown(`feed:${input.authorId}`, 2500);
  if (input.imageDataUrl && input.imageDataUrl.length > 445000) {
    throw new Error('Feed image exceeds 445 KB compressed limit.');
  }
  const postRef = doc(collection(db, 'globalFeedPosts'));
  const payload: Record<string, unknown> = {
    authorId: input.authorId,
    authorName: input.authorName.trim().slice(0, 80) || 'ClearLine User',
    text: input.text.trim().slice(0, 2000),
    audienceType: input.audienceType,
    allowedUids: Array.from(new Set(input.allowedUids)).slice(0, 100),
    allowReactions: input.allowReactions !== false,
    allowComments: input.allowComments !== false,
    pinned: Boolean(input.pinned),
    reactions: {},
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.authorUsername && isValidUsernameFormat(input.authorUsername)) {
    payload.authorUsername = normalizeUsername(input.authorUsername);
  }
  if (input.authorPhotoURL && input.authorPhotoURL.length <= 512) {
    payload.authorPhotoURL = input.authorPhotoURL;
  }
  if (input.imageDataUrl) {
    payload.imageDataUrl = input.imageDataUrl;
  }
  if (input.category?.trim()) {
    payload.category = input.category.trim().slice(0, 32);
  }
  if (input.locationLabel?.trim()) {
    payload.locationLabel = input.locationLabel.trim().slice(0, 80);
  }
  if (
    typeof input.locationLat === 'number' &&
    Number.isFinite(input.locationLat) &&
    input.locationLat >= -90 &&
    input.locationLat <= 90
  ) {
    payload.locationLat = Number(input.locationLat.toFixed(4));
  }
  if (
    typeof input.locationLng === 'number' &&
    Number.isFinite(input.locationLng) &&
    input.locationLng >= -180 &&
    input.locationLng <= 180
  ) {
    payload.locationLng = Number(input.locationLng.toFixed(4));
  }
  if (input.audienceType === 'custom_list' && input.customListName?.trim()) {
    payload.customListName = input.customListName.trim().slice(0, 40);
  }

  try {
    await setDoc(postRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `globalFeedPosts/${postRef.id}`);
  }
  return postRef.id;
}

export async function updateGlobalFeedPost(
  postId: string,
  updates: {
    text?: string;
    imageDataUrl?: string | null;
    locationLabel?: string | null;
    locationLat?: number | null;
    locationLng?: number | null;
    category?: string | null;
    audienceType?: GlobalFeedAudience;
    customListName?: string | null;
    allowedUids?: string[];
    allowReactions?: boolean;
    allowComments?: boolean;
    pinned?: boolean;
    recordEdit?: boolean;
  }
): Promise<void> {
  if (updates.imageDataUrl && updates.imageDataUrl.length > 445000) {
    throw new Error('Updated feed image exceeds 445 KB compressed limit.');
  }
  const postRef = doc(db, 'globalFeedPosts', postId);
  const now = Date.now();
  const shouldRecordEdit = updates.recordEdit !== false;

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(postRef);
      if (!snap.exists()) return;
      const existing = snap.data() as Partial<GlobalFeedPost>;
      const payload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (typeof updates.text === 'string') {
        payload.text = updates.text.trim().slice(0, 2000);
      }
      if (updates.imageDataUrl !== undefined) {
        payload.imageDataUrl = updates.imageDataUrl ? updates.imageDataUrl : deleteField();
      }
      if (updates.locationLabel !== undefined) {
        payload.locationLabel =
          updates.locationLabel && updates.locationLabel.trim()
            ? updates.locationLabel.trim().slice(0, 80)
            : deleteField();
      }
      if (updates.locationLat !== undefined) {
        payload.locationLat =
          typeof updates.locationLat === 'number' &&
          Number.isFinite(updates.locationLat) &&
          updates.locationLat >= -90 &&
          updates.locationLat <= 90
            ? Number(updates.locationLat.toFixed(4))
            : deleteField();
      }
      if (updates.locationLng !== undefined) {
        payload.locationLng =
          typeof updates.locationLng === 'number' &&
          Number.isFinite(updates.locationLng) &&
          updates.locationLng >= -180 &&
          updates.locationLng <= 180
            ? Number(updates.locationLng.toFixed(4))
            : deleteField();
      }
      if (updates.category !== undefined) {
        payload.category =
          updates.category && updates.category.trim()
            ? updates.category.trim().slice(0, 32)
            : deleteField();
      }
      if (updates.audienceType !== undefined) {
        payload.audienceType = updates.audienceType;
      }
      if (updates.customListName !== undefined) {
        payload.customListName =
          updates.customListName && updates.customListName.trim()
            ? updates.customListName.trim().slice(0, 40)
            : deleteField();
      }
      if (updates.allowedUids !== undefined) {
        payload.allowedUids = Array.from(new Set(updates.allowedUids)).slice(0, 100);
      }
      if (typeof updates.allowReactions === 'boolean') {
        payload.allowReactions = updates.allowReactions;
      }
      if (typeof updates.allowComments === 'boolean') {
        payload.allowComments = updates.allowComments;
      }
      if (typeof updates.pinned === 'boolean') {
        payload.pinned = updates.pinned;
      }

      if (shouldRecordEdit) {
        const prevText = (existing.text || '').trim();
        const nextText = typeof payload.text === 'string' ? payload.text : prevText;
        const prevCount = typeof existing.editCount === 'number' ? existing.editCount : 0;
        const prevHistory: EditHistoryEntry[] = Array.isArray(existing.editHistory)
          ? existing.editHistory.slice(-4)
          : [];
        const nextHistory: EditHistoryEntry[] =
          prevText && prevText !== nextText
            ? [...prevHistory, { text: prevText.slice(0, 2000), editedAtMs: now }].slice(-5)
            : prevHistory;
        payload.editCount = prevCount + 1;
        payload.lastEditedAtMs = now;
        payload.editHistory = nextHistory;
      }

      tx.update(postRef, payload);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `globalFeedPosts/${postId}`);
  }
}

export async function toggleGlobalFeedReaction(
  postId: string,
  uid: string,
  emoji: string
): Promise<void> {
  const safeEmoji = emoji.trim().slice(0, 12);
  if (!safeEmoji) return;
  const postRef = doc(db, 'globalFeedPosts', postId);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(postRef);
      if (!snap.exists()) return;
      const data = snap.data() as { reactions?: Record<string, string[]> };
      const current: Record<string, string[]> = { ...(data.reactions || {}) };
      const existingList = Array.isArray(current[safeEmoji]) ? current[safeEmoji] : [];
      const hasReacted = existingList.includes(uid);
      const nextList = hasReacted
        ? existingList.filter((id) => id !== uid)
        : [...existingList, uid];
      if (nextList.length === 0) {
        delete current[safeEmoji];
      } else {
        current[safeEmoji] = nextList;
      }
      tx.update(postRef, { reactions: current, updatedAt: serverTimestamp() });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `globalFeedPosts/${postId}`);
  }
}

export async function deleteGlobalFeedPost(postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'globalFeedPosts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `globalFeedPosts/${postId}`);
  }
}

export async function createGlobalFeedComment(
  post: GlobalFeedPost,
  input: {
    authorId: string;
    authorName: string;
    authorUsername?: string;
    authorPhotoURL?: string;
    text: string;
  }
): Promise<string> {
  const cleanText = input.text.trim().slice(0, 1000);
  if (!cleanText) {
    throw new Error('Write a comment before posting.');
  }

  let postAuthorId = post.authorId;
  let postAudienceType = post.audienceType;
  let postAllowedUids = Array.isArray(post.allowedUids) ? post.allowedUids.slice(0, 100) : [];

  try {
    const livePostSnap = await getDoc(doc(db, 'globalFeedPosts', post.id));
    if (!livePostSnap.exists()) {
      throw new Error('This post is no longer available.');
    }
    const liveData = livePostSnap.data() as Partial<GlobalFeedPost>;
    if (liveData.allowComments === false) {
      throw new Error('Comments are turned off for this post.');
    }
    if (liveData.authorId) postAuthorId = liveData.authorId;
    if (liveData.audienceType) postAudienceType = liveData.audienceType;
    if (Array.isArray(liveData.allowedUids)) {
      postAllowedUids = liveData.allowedUids.slice(0, 100);
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('no longer available') || error.message.includes('Comments are turned off'))
    ) {
      throw error;
    }
  }

  const commentRef = doc(collection(db, 'globalFeedPosts', post.id, 'comments'));
  const payload: Record<string, unknown> = {
    postId: post.id,
    postAuthorId,
    postAudienceType,
    postAllowedUids,
    authorId: input.authorId,
    authorName: input.authorName.trim().slice(0, 80) || 'ClearLine User',
    text: cleanText,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.authorUsername && isValidUsernameFormat(input.authorUsername)) {
    payload.authorUsername = normalizeUsername(input.authorUsername);
  }
  if (input.authorPhotoURL && input.authorPhotoURL.length <= 512) {
    payload.authorPhotoURL = input.authorPhotoURL;
  }

  try {
    await setDoc(commentRef, payload);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `globalFeedPosts/${post.id}/comments/${commentRef.id}`
    );
  }
  return commentRef.id;
}

export async function updateGlobalFeedComment(
  postId: string,
  commentId: string,
  text: string
): Promise<void> {
  const cleanText = text.trim().slice(0, 1000);
  if (!cleanText) throw new Error('Comment cannot be empty.');
  try {
    await updateDoc(doc(db, 'globalFeedPosts', postId, 'comments', commentId), {
      text: cleanText,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `globalFeedPosts/${postId}/comments/${commentId}`
    );
  }
}

export async function deleteGlobalFeedComment(
  postId: string,
  commentId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'globalFeedPosts', postId, 'comments', commentId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `globalFeedPosts/${postId}/comments/${commentId}`
    );
  }
}

// ============================================================================
// Support Tickets (Questions, Feedback, Feature Requests, Bug Reports)
// ============================================================================

export async function submitSupportTicket(input: {
  authorId: string;
  authorName: string;
  authorEmail?: string;
  type: SupportTicketType;
  category: SupportTicketCategory;
  subject: string;
  message: string;
  priority?: SupportTicketPriority;
  diagnosticsNote?: string;
}): Promise<string> {
  const cleanSubject = input.subject.trim().slice(0, 120);
  const cleanMessage = input.message.trim().slice(0, 3000);
  if (!cleanSubject || !cleanMessage) {
    throw new Error('Please enter both a subject and details.');
  }

  const ticketRef = doc(collection(db, 'supportTickets'));
  const payload: Record<string, unknown> = {
    authorId: input.authorId,
    authorName: input.authorName.trim().slice(0, 80) || 'ClearLine User',
    type: input.type,
    category: input.category,
    subject: cleanSubject,
    message: cleanMessage,
    priority: input.priority || 'normal',
    status: 'open',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.authorEmail?.trim()) {
    payload.authorEmail = input.authorEmail.trim().slice(0, 254);
  }
  if (input.diagnosticsNote?.trim()) {
    payload.diagnosticsNote = input.diagnosticsNote.trim().slice(0, 500);
  }

  try {
    await setDoc(ticketRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `supportTickets/${ticketRef.id}`);
  }
  return ticketRef.id;
}

export async function updateOwnSupportTicket(
  ticketId: string,
  updates: {
    subject?: string;
    message?: string;
    category?: SupportTicketCategory;
    priority?: SupportTicketPriority;
    status?: 'open' | 'closed';
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.subject === 'string') {
    const clean = updates.subject.trim().slice(0, 120);
    if (!clean) throw new Error('Subject cannot be empty.');
    payload.subject = clean;
  }
  if (typeof updates.message === 'string') {
    const clean = updates.message.trim().slice(0, 3000);
    if (!clean) throw new Error('Message cannot be empty.');
    payload.message = clean;
  }
  if (updates.category) payload.category = updates.category;
  if (updates.priority) payload.priority = updates.priority;
  if (updates.status) payload.status = updates.status;

  try {
    await updateDoc(doc(db, 'supportTickets', ticketId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportTickets/${ticketId}`);
  }
}

export async function adminUpdateSupportTicket(
  ticketId: string,
  updates: {
    status?: SupportTicketStatus;
    priority?: SupportTicketPriority;
    adminReply?: string;
    adminRepliedBy?: string;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.status) payload.status = updates.status;
  if (updates.priority) payload.priority = updates.priority;
  if (typeof updates.adminReply === 'string') {
    const cleanReply = updates.adminReply.trim().slice(0, 2000);
    if (cleanReply) {
      payload.adminReply = cleanReply;
      payload.adminRepliedBy = (updates.adminRepliedBy || 'ClearLine Admin').trim().slice(0, 80);
      payload.adminRepliedAt = serverTimestamp();
    } else {
      payload.adminReply = deleteField();
      payload.adminRepliedBy = deleteField();
      payload.adminRepliedAt = deleteField();
    }
  }

  try {
    await updateDoc(doc(db, 'supportTickets', ticketId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportTickets/${ticketId}`);
  }
}

export async function deleteSupportTicket(ticketId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'supportTickets', ticketId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `supportTickets/${ticketId}`);
  }
}

// ============================================================================
// Content & Account Reports
// ============================================================================

export async function submitContentReport(input: {
  reporterId: string;
  reporterName: string;
  targetType: ReportTargetType;
  targetId: string;
  parentId?: string;
  targetTitle: string;
  targetOwnerId?: string;
  targetOwnerName?: string;
  reason: ReportReason;
  details?: string;
}): Promise<string> {
  const cleanTargetId = input.targetId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanTargetId) {
    throw new Error('Invalid target for report.');
  }

  const reportRef = doc(collection(db, 'reports'));
  const payload: Record<string, unknown> = {
    reporterId: input.reporterId,
    reporterName: input.reporterName.trim().slice(0, 80) || 'ClearLine User',
    targetType: input.targetType,
    targetId: cleanTargetId,
    targetTitle: input.targetTitle.trim().slice(0, 140) || 'Reported item',
    reason: input.reason,
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.parentId) {
    const cleanParent = input.parentId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    if (cleanParent) payload.parentId = cleanParent;
  }
  if (input.targetOwnerId) {
    const cleanOwnerId = input.targetOwnerId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    if (cleanOwnerId) payload.targetOwnerId = cleanOwnerId;
  }
  if (input.targetOwnerName?.trim()) {
    payload.targetOwnerName = input.targetOwnerName.trim().slice(0, 80);
  }
  if (input.details?.trim()) {
    payload.details = input.details.trim().slice(0, 1500);
  }

  try {
    await setDoc(reportRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportRef.id}`);
  }
  return reportRef.id;
}

export async function adminUpdateReport(
  reportId: string,
  updates: {
    status: ReportStatus;
    adminNote?: string;
    reviewedBy?: string;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    status: updates.status,
    reviewedBy: (updates.reviewedBy || 'ClearLine Admin').trim().slice(0, 80),
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.adminNote === 'string') {
    const cleanNote = updates.adminNote.trim().slice(0, 1000);
    payload.adminNote = cleanNote ? cleanNote : deleteField();
  }

  try {
    await updateDoc(doc(db, 'reports', reportId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function deleteReport(reportId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'reports', reportId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reports/${reportId}`);
  }
}

// ============================================================================
// Block / Unblock Users
// ============================================================================

export async function blockUserAccount(input: {
  ownerId: string;
  blockedUid: string;
  blockedName: string;
  blockedUsername?: string;
  reason?: string;
}): Promise<void> {
  if (!input.ownerId || !input.blockedUid || input.ownerId === input.blockedUid) {
    throw new Error('Cannot block your own account.');
  }
  const blockRef = doc(db, 'users', input.ownerId, 'blockedUsers', input.blockedUid);
  try {
    const existing = await getDoc(blockRef);
    if (existing.exists()) return;

    const payload: Record<string, unknown> = {
      ownerId: input.ownerId,
      blockedUid: input.blockedUid,
      blockedName: input.blockedName.trim().slice(0, 80) || 'ClearLine User',
      createdAt: serverTimestamp(),
    };
    if (input.blockedUsername && isValidUsernameFormat(input.blockedUsername)) {
      payload.blockedUsername = normalizeUsername(input.blockedUsername);
    }
    if (input.reason?.trim()) {
      payload.reason = input.reason.trim().slice(0, 200);
    }
    await setDoc(blockRef, payload);
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `users/${input.ownerId}/blockedUsers/${input.blockedUid}`
    );
  }
}

export async function unblockUserAccount(
  ownerId: string,
  blockedUid: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', ownerId, 'blockedUsers', blockedUid));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `users/${ownerId}/blockedUsers/${blockedUid}`
    );
  }
}

// ============================================================================
// Hide Content (Limited Time or Forever)
// ============================================================================

export function computeHiddenUntilMs(
  durationMode: HideDurationMode,
  customHours?: number
): number {
  const now = Date.now();
  switch (durationMode) {
    case '1h':
      return now + 60 * 60 * 1000;
    case '24h':
      return now + 24 * 60 * 60 * 1000;
    case '7d':
      return now + 7 * 24 * 60 * 60 * 1000;
    case '30d':
      return now + 30 * 24 * 60 * 60 * 1000;
    case 'custom': {
      const clampedHours = Math.max(1, Math.min(24 * 365, Math.round(customHours || 12)));
      return now + clampedHours * 60 * 60 * 1000;
    }
    case 'forever':
    default:
      return 0;
  }
}

export function getHiddenContentDocId(
  targetType: HiddenContentTargetType,
  targetId: string
): string {
  const safeTarget = targetId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 100);
  return `${targetType}__${safeTarget}`.slice(0, 128);
}

export function isHiddenItemActive(
  item: Pick<HiddenContentItem, 'durationMode' | 'hiddenUntilMs'>,
  nowMs: number = Date.now()
): boolean {
  if (item.durationMode === 'forever' || item.hiddenUntilMs === 0) {
    return true;
  }
  return item.hiddenUntilMs > nowMs;
}

export async function hideContentItem(input: {
  ownerId: string;
  targetType: HiddenContentTargetType;
  targetId: string;
  parentId?: string;
  authorId?: string;
  authorName?: string;
  previewText?: string;
  durationMode: HideDurationMode;
  customHours?: number;
}): Promise<string> {
  const itemId = getHiddenContentDocId(input.targetType, input.targetId);
  const itemRef = doc(db, 'users', input.ownerId, 'hiddenContent', itemId);
  const hiddenUntilMs = computeHiddenUntilMs(input.durationMode, input.customHours);
  const previewText = input.previewText?.trim().slice(0, 140) || undefined;

  try {
    const existing = await getDoc(itemRef);
    if (existing.exists()) {
      const updatePayload: Record<string, unknown> = {
        durationMode: input.durationMode,
        hiddenUntilMs,
        updatedAt: serverTimestamp(),
      };
      if (previewText) updatePayload.previewText = previewText;
      await updateDoc(itemRef, updatePayload);
      return itemId;
    }

    const cleanTargetId = input.targetId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
    const createPayload: Record<string, unknown> = {
      ownerId: input.ownerId,
      targetType: input.targetType,
      targetId: cleanTargetId,
      durationMode: input.durationMode,
      hiddenUntilMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (input.parentId) {
      const cleanParent = input.parentId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
      if (cleanParent) createPayload.parentId = cleanParent;
    }
    if (input.authorId) {
      const cleanAuthor = input.authorId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
      if (cleanAuthor) createPayload.authorId = cleanAuthor;
    }
    if (input.authorName?.trim()) {
      createPayload.authorName = input.authorName.trim().slice(0, 80);
    }
    if (previewText) {
      createPayload.previewText = previewText;
    }
    await setDoc(itemRef, createPayload);
    return itemId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `users/${input.ownerId}/hiddenContent/${itemId}`
    );
  }
  return itemId;
}

export async function unhideContentItem(ownerId: string, itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', ownerId, 'hiddenContent', itemId));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `users/${ownerId}/hiddenContent/${itemId}`
    );
  }
}

// ---------------------------------------------------------------------------
// Encrypted Chat Message Editing, History Clearing & Room Deletion
// ---------------------------------------------------------------------------

export async function editEncryptedMessage(input: {
  chatId: string;
  messageId: string;
  roomKey: CryptoKey;
  nextText: string;
  currentEditCount?: number;
}): Promise<void> {
  const cleanText = input.nextText.trim().slice(0, 4000);
  if (!cleanText) throw new Error('Edited message cannot be empty.');
  const encrypted = await encryptPayload(input.roomKey, { text: cleanText });
  const msgRef = doc(db, 'chats', input.chatId, 'messages', input.messageId);
  const now = Date.now();
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(msgRef);
      if (!snap.exists()) return;
      const prevCount =
        typeof (snap.data() as { editCount?: number }).editCount === 'number'
          ? (snap.data() as { editCount?: number }).editCount!
          : input.currentEditCount || 0;
      tx.update(msgRef, {
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        editCount: prevCount + 1,
        lastEditedAtMs: now,
      });
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `chats/${input.chatId}/messages/${input.messageId}`
    );
  }
}

export async function toggleChatPinOrMute(
  ownerId: string,
  chatId: string,
  patch: { pinned?: boolean; muted?: boolean }
): Promise<void> {
  const ref = doc(db, 'users', ownerId, 'chatCustomizations', chatId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const updatePayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (typeof patch.pinned === 'boolean') updatePayload.pinned = patch.pinned;
      if (typeof patch.muted === 'boolean') updatePayload.muted = patch.muted;
      await updateDoc(ref, updatePayload);
    } else {
      await setDoc(ref, {
        ownerId,
        chatId,
        patternId: 'default',
        dimOpacity: 0,
        bubbleStyle: 'default',
        ...(typeof patch.pinned === 'boolean' ? { pinned: patch.pinned } : {}),
        ...(typeof patch.muted === 'boolean' ? { muted: patch.muted } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${ownerId}/chatCustomizations/${chatId}`);
  }
}

export async function clearChatHistoryForUser(input: {
  ownerId: string;
  chatId: string;
  deleteOwnMessages?: boolean;
}): Promise<{ clearedAtMs: number; deletedMessages: number }> {
  const clearedAtMs = Date.now();
  await clearOfflineMessagesForChat(input.chatId);

  const customRef = doc(db, 'users', input.ownerId, 'chatCustomizations', input.chatId);
  try {
    const existing = await getDoc(customRef);
    if (existing.exists()) {
      await updateDoc(customRef, {
        clearedAtMs,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(customRef, {
        ownerId: input.ownerId,
        chatId: input.chatId,
        patternId: 'default',
        dimOpacity: 0,
        bubbleStyle: 'default',
        clearedAtMs,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `users/${input.ownerId}/chatCustomizations/${input.chatId}`
    );
  }

  let deletedMessages = 0;
  if (input.deleteOwnMessages) {
    try {
      const ownMsgsQuery = query(
        collection(db, 'chats', input.chatId, 'messages'),
        where('memberUids', 'array-contains', input.ownerId)
      );
      const snap = await getDocs(ownMsgsQuery);
      const ownDocs = snap.docs.filter(
        (d) => (d.data() as { senderId?: string }).senderId === input.ownerId
      );
      const CHUNK = 350;
      for (let i = 0; i < ownDocs.length; i += CHUNK) {
        const batch = writeBatch(db);
        const slice = ownDocs.slice(i, i + CHUNK);
        slice.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        deletedMessages += slice.length;
      }
    } catch {
      // Per-user cutoff still protects local/device chat history
    }
  }

  return { clearedAtMs, deletedMessages };
}

export async function purgeOrDeleteChatRoom(input: {
  chat: ChatRoom;
  uid: string;
  isAdmin: boolean;
}): Promise<{ outcome: 'deleted' | 'left' | 'cleared'; deletedMessages: number }> {
  const { chat, uid, isAdmin } = input;
  await clearOfflineMessagesForChat(chat.id);
  const canDeleteRoom =
    chat.createdBy === uid || chat.type === 'direct' || isAdmin;
  const canDeleteAllMessages = chat.createdBy === uid || isAdmin;

  let deletedMessages = 0;

  if (chat.type === 'self') {
    try {
      const msgSnap = await getDocs(
        query(
          collection(db, 'chats', chat.id, 'messages'),
          where('memberUids', 'array-contains', uid)
        )
      );
      const CHUNK = 350;
      for (let i = 0; i < msgSnap.docs.length; i += CHUNK) {
        const batch = writeBatch(db);
        const slice = msgSnap.docs.slice(i, i + CHUNK);
        slice.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        deletedMessages += slice.length;
      }
      await updateDoc(doc(db, 'chats', chat.id), {
        lastMessageCiphertext: deleteField(),
        lastMessageIv: deleteField(),
        lastMessageSenderId: deleteField(),
        lastMessageAt: deleteField(),
        updatedAt: serverTimestamp(),
      });
      await clearChatHistoryForUser({ ownerId: uid, chatId: chat.id });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `chats/${chat.id}`);
    }
    return { outcome: 'cleared', deletedMessages };
  }

  try {
    const msgSnap = await getDocs(
      query(
        collection(db, 'chats', chat.id, 'messages'),
        where('memberUids', 'array-contains', uid)
      )
    );
    const docsToDelete = canDeleteAllMessages
      ? msgSnap.docs
      : msgSnap.docs.filter((d) => (d.data() as { senderId?: string }).senderId === uid);
    const CHUNK = 350;
    for (let i = 0; i < docsToDelete.length; i += CHUNK) {
      const batch = writeBatch(db);
      const slice = docsToDelete.slice(i, i + CHUNK);
      slice.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      deletedMessages += slice.length;
    }
  } catch {
    // Continue room cleanup
  }

  await deleteDoc(doc(db, 'chats', chat.id, 'liveLocations', uid)).catch(() => {});
  await deleteDoc(doc(db, 'chats', chat.id, 'typing', uid)).catch(() => {});
  await deleteDoc(doc(db, 'users', uid, 'chatCustomizations', chat.id)).catch(() => {});

  if (canDeleteRoom) {
    try {
      const membersSnap = await getDocs(
        query(
          collection(db, 'chats', chat.id, 'members'),
          where('memberUids', 'array-contains', uid)
        )
      );
      const liveLocSnap = await getDocs(
        query(
          collection(db, 'chats', chat.id, 'liveLocations'),
          where('memberUids', 'array-contains', uid)
        )
      );
      const batch = writeBatch(db);
      membersSnap.docs.forEach((d) => {
        if (chat.createdBy === uid || isAdmin || d.id === uid) {
          batch.delete(d.ref);
        }
      });
      liveLocSnap.docs.forEach((d) => {
        if (chat.createdBy === uid || isAdmin || d.id === uid) {
          batch.delete(d.ref);
        }
      });
      await batch.commit();
    } catch {
      // Best-effort subcollection cleanup before deleting room
    }

    try {
      await deleteDoc(doc(db, 'chats', chat.id));
      return { outcome: 'deleted', deletedMessages };
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `chats/${chat.id}`);
    }
  }

  // Group non-creator: leave chat cleanly by removing self from memberUids
  try {
    const remainingMembers = chat.memberUids.filter((id) => id !== uid);
    await deleteDoc(doc(db, 'chats', chat.id, 'members', uid)).catch(() => {});
    await updateDoc(doc(db, 'chats', chat.id), {
      memberUids: remainingMembers,
      updatedAt: serverTimestamp(),
    });
    return { outcome: 'left', deletedMessages };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chat.id}`);
  }
}

// ---------------------------------------------------------------------------
// Mutual Live Location Sharing (1 min up to 24 hours max)
// ---------------------------------------------------------------------------

export function formatLiveCoords(
  lat: number,
  lng: number,
  precisionMode: LiveLocationPrecisionMode
): { lat: number; lng: number } {
  const digits = precisionMode === 'city' ? 2 : 5;
  return {
    lat: Number(Math.max(-90, Math.min(90, lat)).toFixed(digits)),
    lng: Number(Math.max(-180, Math.min(180, lng)).toFixed(digits)),
  };
}

export async function startOrPingLiveLocationShare(input: {
  chat: ChatRoom;
  uid: string;
  displayName: string;
  lat: number;
  lng: number;
  accuracyMeters?: number;
  headingDeg?: number;
  speedKmh?: number;
  label?: string;
  precisionMode: LiveLocationPrecisionMode;
  transportMode: LiveLocationTransportMode;
  durationMinutes: number;
  isInitialStart?: boolean;
}): Promise<LiveLocationShare> {
  const safeDurationMins = Math.max(1, Math.min(1440, Math.round(input.durationMinutes)));
  const coords = formatLiveCoords(input.lat, input.lng, input.precisionMode);
  const chatRef = doc(db, 'chats', input.chat.id);
  const locRef = doc(db, 'chats', input.chat.id, 'liveLocations', input.uid);
  const now = Date.now();

  try {
    const result = await runTransaction(db, async (tx) => {
      const [chatSnap, snap] = await Promise.all([tx.get(chatRef), tx.get(locRef)]);
      const existing = snap.exists() ? (snap.data() as Partial<LiveLocationShare>) : null;
      const authoritativeMemberUids =
        chatSnap.exists() && Array.isArray((chatSnap.data() as Partial<ChatRoom>).memberUids)
          ? (chatSnap.data() as ChatRoom).memberUids
          : input.chat.memberUids;
      const existingStartedAtMs =
        typeof existing?.startedAtMs === 'number' && Number.isFinite(existing.startedAtMs)
          ? existing.startedAtMs
          : 0;
      const monotonicNow = Math.max(now, existingStartedAtMs);

      const shouldResetTimer =
        Boolean(input.isInitialStart) ||
        !existing ||
        existing.status === 'stopped' ||
        (existing.expiresAtMs || 0) <= monotonicNow;

      const startedAtMs = shouldResetTimer
        ? monotonicNow
        : existingStartedAtMs || monotonicNow;
      const lastPingAtMs = Math.max(monotonicNow, startedAtMs);
      const expiresAtMs = shouldResetTimer
        ? lastPingAtMs + safeDurationMins * 60_000
        : Math.min(
            lastPingAtMs + 1440 * 60_000,
            Math.max(existing!.expiresAtMs || lastPingAtMs + safeDurationMins * 60_000, lastPingAtMs + 60_000)
          );
      const updatesCount =
        shouldResetTimer || !existing
          ? Math.max(existing?.updatesCount ? existing.updatesCount + 1 : 1, 1)
          : (existing.updatesCount || 1) + 1;

      const payload: Record<string, unknown> = {
        chatId: input.chat.id,
        uid: input.uid,
        displayName: (input.displayName || 'ClearLine User').trim().slice(0, 80) || 'ClearLine User',
        memberUids: authoritativeMemberUids,
        lat: coords.lat,
        lng: coords.lng,
        precisionMode: input.precisionMode,
        transportMode: input.transportMode,
        durationMinutes: safeDurationMins,
        updatesCount: Math.min(100000, updatesCount),
        status: 'active',
        startedAtMs,
        expiresAtMs,
        lastPingAtMs,
        updatedAt: serverTimestamp(),
      };

      if (typeof input.accuracyMeters === 'number' && Number.isFinite(input.accuracyMeters)) {
        payload.accuracyMeters = Math.max(0, Math.min(100000, Math.round(input.accuracyMeters)));
      }
      if (typeof input.headingDeg === 'number' && Number.isFinite(input.headingDeg)) {
        payload.headingDeg = Math.max(0, Math.min(360, Math.round(input.headingDeg)));
      }
      if (typeof input.speedKmh === 'number' && Number.isFinite(input.speedKmh)) {
        payload.speedKmh = Math.max(0, Math.min(1000, Math.round(input.speedKmh)));
      }
      if (input.label?.trim()) {
        payload.label = input.label.trim().slice(0, 120);
      }

      if (snap.exists()) {
        tx.update(locRef, payload);
      } else {
        tx.set(locRef, payload);
      }

      return {
        id: input.uid,
        ...(payload as Omit<LiveLocationShare, 'id' | 'updatedAt'>),
        updatedAt: null,
      } as LiveLocationShare;
    });
    return result;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `chats/${input.chat.id}/liveLocations/${input.uid}`
    );
  }
}

export async function extendLiveLocationShare(
  chatId: string,
  uid: string,
  addMinutes: number
): Promise<void> {
  const locRef = doc(db, 'chats', chatId, 'liveLocations', uid);
  const now = Date.now();
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(locRef);
      if (!snap.exists()) return;
      const existing = snap.data() as LiveLocationShare;
      const safeNow = Math.max(now, existing.startedAtMs || 0);
      const baseMs = Math.max(safeNow, existing.expiresAtMs || safeNow);
      const maxCapMs = safeNow + 1440 * 60_000;
      const nextExpiresAtMs = Math.min(maxCapMs, baseMs + Math.round(addMinutes) * 60_000);
      const nextDurationMins = Math.max(
        1,
        Math.min(1440, Math.round((nextExpiresAtMs - existing.startedAtMs) / 60_000))
      );
      tx.update(locRef, {
        expiresAtMs: nextExpiresAtMs,
        durationMinutes: nextDurationMins,
        lastPingAtMs: safeNow,
        status: 'active',
        updatedAt: serverTimestamp(),
      });
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}/liveLocations/${uid}`);
  }
}

export async function setLiveLocationStatus(
  chatId: string,
  uid: string,
  status: LiveLocationStatus
): Promise<void> {
  const locRef = doc(db, 'chats', chatId, 'liveLocations', uid);
  try {
    const snap = await getDoc(locRef);
    if (!snap.exists()) return;
    const existing = snap.data() as Partial<LiveLocationShare>;
    const safePingMs = Math.max(Date.now(), existing.startedAtMs || 0);
    await updateDoc(locRef, {
      status,
      lastPingAtMs: safePingMs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}/liveLocations/${uid}`);
  }
}

export function subscribeChatLiveLocations(
  chatId: string,
  viewerUid: string,
  onData: (shares: LiveLocationShare[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'chats', chatId, 'liveLocations'),
    where('memberUids', 'array-contains', viewerUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<LiveLocationShare, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      if (isFirestoreUnavailableError(error)) return;
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, `chats/${chatId}/liveLocations`);
      }
    }
  );
}

// ---------------------------------------------------------------------------
// Universal Search & Explore Catalog Loader
// ---------------------------------------------------------------------------

export interface UniversalSearchCatalog {
  users: UserDirectoryEntry[];
  pages: CommunityPage[];
  groups: CommunityGroup[];
  feedPosts: GlobalFeedPost[];
}

export async function fetchUniversalSearchCatalog(
  viewerUid: string
): Promise<UniversalSearchCatalog> {
  const [
    users,
    publicPages,
    myPagesSnap,
    publicGroups,
    myGroupsSnap,
    publicFeedSnap,
    myFeedSnap,
    targetedFeedSnap,
  ] = await Promise.all([
    listDiscoverableUsers(45).catch(() => [] as UserDirectoryEntry[]),
    listPublicPages(45).catch(() => [] as CommunityPage[]),
    getDocs(
      query(
        collection(db, 'pages'),
        where('memberUids', 'array-contains', viewerUid),
        limit(30)
      )
    ).catch(() => null),
    listPublicCommunityGroups(45).catch(() => [] as CommunityGroup[]),
    getDocs(
      query(
        collection(db, 'communityGroups'),
        where('memberUids', 'array-contains', viewerUid),
        limit(30)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'globalFeedPosts'),
        where('audienceType', '==', 'public'),
        limit(50)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'globalFeedPosts'),
        where('authorId', '==', viewerUid),
        limit(30)
      )
    ).catch(() => null),
    getDocs(
      query(
        collection(db, 'globalFeedPosts'),
        where('allowedUids', 'array-contains', viewerUid),
        limit(30)
      )
    ).catch(() => null),
  ]);

  const pageMap = new Map<string, CommunityPage>();
  publicPages.forEach((p) => pageMap.set(p.id, p));
  myPagesSnap?.docs.forEach((d) =>
    pageMap.set(d.id, { id: d.id, ...(d.data() as Omit<CommunityPage, 'id'>) })
  );

  const groupMap = new Map<string, CommunityGroup>();
  publicGroups.forEach((g) => groupMap.set(g.id, g));
  myGroupsSnap?.docs.forEach((d) =>
    groupMap.set(d.id, { id: d.id, ...(d.data() as Omit<CommunityGroup, 'id'>) })
  );

  const feedMap = new Map<string, GlobalFeedPost>();
  [publicFeedSnap, myFeedSnap, targetedFeedSnap].forEach((snap) => {
    snap?.docs.forEach((d) =>
      feedMap.set(d.id, { id: d.id, ...(d.data() as Omit<GlobalFeedPost, 'id'>) })
    );
  });

  const sortedFeed = Array.from(feedMap.values()).sort(
    (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
  );

  return {
    users,
    pages: Array.from(pageMap.values()),
    groups: Array.from(groupMap.values()),
    feedPosts: sortedFeed,
  };
}

// ---------------------------------------------------------------------------
// Encrypted Cloud Key Backup, Push Subscriptions & Chunked Media Fetching
// ---------------------------------------------------------------------------

export async function saveEncryptedKeyBackup(
  uid: string,
  input: {
    kdf: 'PBKDF2-SHA256';
    iterations: number;
    salt: string;
    iv: string;
    wrappedKeyCiphertext: string;
    publicKeyJwk: JsonWebKey;
    safetyFingerprint: string;
    hint?: string;
  }
): Promise<UserKeyBackup> {
  const backupRef = doc(db, 'users', uid, 'keyBackup', 'identity');
  try {
    const existing = await getDoc(backupRef);
    const payload: Record<string, unknown> = {
      ownerId: uid,
      algorithm: 'AES-GCM',
      kdf: input.kdf,
      iterations: Math.max(100000, Math.min(1000000, Math.round(input.iterations))),
      salt: input.salt,
      iv: input.iv,
      wrappedKeyCiphertext: input.wrappedKeyCiphertext,
      publicKeyJwk: input.publicKeyJwk,
      safetyFingerprint: input.safetyFingerprint,
      updatedAt: serverTimestamp(),
    };
    if (input.hint?.trim()) {
      payload.hint = input.hint.trim().slice(0, 120);
    }
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
      await setDoc(backupRef, payload);
    } else {
      await setDoc(backupRef, payload, { merge: false });
    }
    const saved = await getDoc(backupRef);
    return {
      id: saved.id,
      ...(saved.data() as Omit<UserKeyBackup, 'id'>),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/keyBackup/identity`);
  }
}

export async function fetchEncryptedKeyBackup(uid: string): Promise<UserKeyBackup | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'keyBackup', 'identity'));
    if (!snap.exists()) return null;
    return {
      id: snap.id,
      ...(snap.data() as Omit<UserKeyBackup, 'id'>),
    };
  } catch {
    return null;
  }
}

export async function deleteEncryptedKeyBackup(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'keyBackup', 'identity'));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/keyBackup/identity`);
  }
}

export async function syncDirectoryKeyAfterRestore(
  uid: string,
  publicKeyJwk: JsonWebKey,
  safetyFingerprint: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'userDirectory', uid), {
      publicKeyJwk,
      safetyFingerprint,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if userDirectory is created/updated elsewhere
  }
}

export async function savePushDeviceSubscription(
  uid: string,
  input: {
    deviceId: string;
    endpoint: string;
    p256dh?: string;
    auth?: string;
    permission: NotificationPermission;
    userAgent?: string;
  }
): Promise<void> {
  const safeDeviceId = input.deviceId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80) || 'web_device';
  const ref = doc(db, 'users', uid, 'pushDevices', safeDeviceId);
  try {
    const existing = await getDoc(ref);
    const payload: Record<string, unknown> = {
      ownerId: uid,
      deviceId: safeDeviceId,
      endpoint: input.endpoint.slice(0, 1024),
      permission: input.permission,
      userAgent: (
        input.userAgent ||
        (typeof navigator !== 'undefined' ? navigator.userAgent : 'ClearLine Web')
      ).slice(0, 240),
      updatedAt: serverTimestamp(),
    };
    if (input.p256dh) payload.p256dh = input.p256dh.slice(0, 512);
    if (input.auth) payload.auth = input.auth.slice(0, 512);
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
    }
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/pushDevices/${safeDeviceId}`);
  }
}

export async function fetchChatMessageChunks(
  chatId: string,
  messageId: string,
  viewerUid: string
): Promise<Array<{ index: number; ciphertext: string; iv: string }>> {
  try {
    const q = query(
      collection(db, 'chats', chatId, 'messages', messageId, 'chunks'),
      where('memberUids', 'array-contains', viewerUid)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as { index: number; ciphertext: string; iv: string })
      .sort((a, b) => a.index - b.index);
  } catch {
    return [];
  }
}







