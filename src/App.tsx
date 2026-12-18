import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  Activity,
  Bell,
  Eye,
  Globe,
  KeyRound,
  MessageSquare,
  Phone,
  PhoneMissed,
  Radio,
  Shield,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { BiometricLockScreen } from './components/BiometricLockScreen';
import { ChatViewport } from './components/ChatViewport';
import { ErrorBoundary } from './components/ErrorBoundary';
import type {
  MediaEditorApplyResult,
  MediaEditorInitialMedia,
} from './components/MediaEditorModal';
import { ProfileAvatar } from './components/ProfileMediaVisuals';
import { Sidebar, type PrimaryMainTab } from './components/Sidebar';
import type { SupportTab } from './components/SupportModal';
import type { UniversalSearchTab } from './components/UniversalSearchModal';
import type { ProfileTab } from './components/UserProfileModal';
import type { YouHubSubView } from './components/YouHubPanel';
import { VoiceCallOverlay } from './components/VoiceCallOverlay';
import { useGlobalFeedPosts } from './hooks/useGlobalFeedPosts';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { resetRtcConfigCache, useVoiceCall } from './hooks/useVoiceCall';

const AdminPanelModal = lazy(() =>
  import('./components/AdminPanelModal').then((m) => ({ default: m.AdminPanelModal }))
);
const ArchivedVaultModal = lazy(() =>
  import('./components/ArchivedVaultModal').then((m) => ({ default: m.ArchivedVaultModal }))
);
const CommunitiesHubPanel = lazy(() =>
  import('./components/CommunitiesHubPanel').then((m) => ({ default: m.CommunitiesHubPanel }))
);
const ContactsManagerModal = lazy(() =>
  import('./components/ContactsManagerModal').then((m) => ({ default: m.ContactsManagerModal }))
);
const DemoAiCallModal = lazy(() =>
  import('./components/DemoAiCallModal').then((m) => ({ default: m.DemoAiCallModal }))
);
const DiagnosticsModal = lazy(() =>
  import('./components/DiagnosticsModal').then((m) => ({ default: m.DiagnosticsModal }))
);
const DiscoverPeopleModal = lazy(() =>
  import('./components/DiscoverPeopleModal').then((m) => ({ default: m.DiscoverPeopleModal }))
);
const ForwardMessageModal = lazy(() =>
  import('./components/ForwardMessageModal').then((m) => ({ default: m.ForwardMessageModal }))
);
const GlobalFeedModal = lazy(() =>
  import('./components/GlobalFeedModal').then((m) => ({ default: m.GlobalFeedModal }))
);
const KeyBackupModal = lazy(() =>
  import('./components/KeyBackupModal').then((m) => ({ default: m.KeyBackupModal }))
);
const MediaEditorModal = lazy(() =>
  import('./components/MediaEditorModal').then((m) => ({ default: m.MediaEditorModal }))
);
const NewChatModal = lazy(() =>
  import('./components/NewChatModal').then((m) => ({ default: m.NewChatModal }))
);
const PagesGroupsModal = lazy(() =>
  import('./components/PagesGroupsModal').then((m) => ({ default: m.PagesGroupsModal }))
);
const ProfileSetupModal = lazy(() =>
  import('./components/ProfileSetupModal').then((m) => ({ default: m.ProfileSetupModal }))
);
const ProfileViewerModal = lazy(() =>
  import('./components/ProfileViewerModal').then((m) => ({ default: m.ProfileViewerModal }))
);
const QuickCallModal = lazy(() =>
  import('./components/QuickCallModal').then((m) => ({ default: m.QuickCallModal }))
);
const ReportModal = lazy(() =>
  import('./components/ReportModal').then((m) => ({ default: m.ReportModal }))
);
const SafetyNumberModal = lazy(() =>
  import('./components/SafetyNumberModal').then((m) => ({ default: m.SafetyNumberModal }))
);
const ScheduledMessagesModal = lazy(() =>
  import('./components/ScheduledMessagesModal').then((m) => ({ default: m.ScheduledMessagesModal }))
);
const SettingsDrawer = lazy(() =>
  import('./components/SettingsDrawer').then((m) => ({ default: m.SettingsDrawer }))
);
const StatusStoriesModal = lazy(() =>
  import('./components/StatusStoriesModal').then((m) => ({ default: m.StatusStoriesModal }))
);
const SupportModal = lazy(() =>
  import('./components/SupportModal').then((m) => ({ default: m.SupportModal }))
);
const UniversalSearchModal = lazy(() =>
  import('./components/UniversalSearchModal').then((m) => ({ default: m.UniversalSearchModal }))
);
const UpdatesHubPanel = lazy(() =>
  import('./components/UpdatesHubPanel').then((m) => ({ default: m.UpdatesHubPanel }))
);
const UserProfileModal = lazy(() =>
  import('./components/UserProfileModal').then((m) => ({ default: m.UserProfileModal }))
);
const YouHubPanel = lazy(() =>
  import('./components/YouHubPanel').then((m) => ({ default: m.YouHubPanel }))
);
import {
  archiveIndividualMessage,
  blockUserAccount,
  BOOTSTRAPPED_ADMIN_EMAIL,
  canViewerCallUser,
  canViewerSeeOnlineStatus,
  canViewerSeeStatusPost,
  checkIsAdmin,
  clearChatHistoryForUser,
  createEncryptedDirectChat,
  createEncryptedGroupChat,
  createGlobalFeedPost,
  createScheduledMessage,
  createSelfSyncRoom,
  createStatusPost,
  DEFAULT_WORKSPACE_SETTINGS,
  deleteEncryptedMessage,
  deleteProfileView,
  editEncryptedMessage,
  extendLiveLocationShare,
  fetchChatMessageChunks,
  fetchEncryptedKeyBackup,
  followOrRequestPage,
  formatPeerLastSeenLabel,
  hideContentItem,
  initializeUserIdentityAndProfile,
  isHiddenItemActive,
  listPublicCommunityGroups,
  listPublicPages,
  lookupUserByEmailOrUid,
  markMessagesDelivered,
  markMessagesRead,
  processDueScheduledMessages,
  purgeOrDeleteChatRoom,
  resetChatCustomization,
  resolveGlobalFeedAudienceUids,
  resolveEffectivePresence,
  resolveRoomKeyForChat,
  resyncDirectChatRoomKey,
  rewrapRoomKeyForMember,
  saveChatCustomization,
  savePushDeviceSubscription,
  saveUserContact,
  setChatTypingState,
  setLiveLocationStatus,
  startOrPingLiveLocationShare,
  subscribeChatLiveLocations,
  toggleArchiveChat,
  toggleChatPinOrMute,
  toggleMessageReaction,
  toggleStatusReaction,
  unarchiveIndividualMessage,
  unblockUserAccount,
  unfollowOrLeavePage,
  unhideContentItem,
  updateChatDisappearingTimer,
  updateContactListTags,
  updateUserPreferences,
  updateUserPresence,
  updateUserProfileAndDirectory,
  verifyDirectChatPermission,
} from './lib/chatService';
import {
  createClientMessageId,
  getDirectChatPeerUid,
  parseTimestampFromClientMessageId,
  resolveChatDisplayTitle,
} from './lib/chatDisplay';
import {
  decryptMediaChunks,
  decryptPayload,
  encryptMediaChunks,
  encryptPayload,
  normalizePhoneNumber,
  unwrapRoomKey,
} from './lib/crypto';
import {
  auth,
  db,
  handleFirestoreError,
  isFirebaseAuthPopupRaceError,
  isFirestoreUnavailableError,
  OperationType,
  signInWithGooglePopup,
  signOutAuth,
  testConnection,
} from './lib/firebase';
import {
  getDiagnosticsSnapshot,
  installGlobalErrorMonitor,
  runAutoHealthScan,
  setAutoDiagnosticsEnabled,
  subscribeDiagnostics,
  type DiagnosticFixActionId,
  type DiagnosticsSnapshot,
} from './lib/autoDiagnostics';
import {
  clearAllMediaDrafts,
  listMediaDrafts,
  type DraftTargetDestination,
} from './lib/mediaDrafts';
import {
  buildEncryptedLocationMessageText,
  detectDeviceGpsLocation,
  type WorldwidePlaceSuggestion,
} from './lib/geolocation';
import { applyDocumentLocale, detectBrowserLocale } from './lib/locales';
import { useTranslation } from './lib/i18n';
import {
  playMessageChime,
  playMessageSentPop,
  playPresenceChime,
  registerPushSubscription,
  requestPushPermission,
  showPushNotification,
} from './lib/notifications';
import { detectPresenceTransitionAlert } from './lib/presence';
import { clearTranslationCache } from './lib/translator';
import { scrubLocalDeviceData } from './lib/urlSafety';
import {
  clearAllOfflineOutbox,
  enqueueOfflineMessage,
  flushOfflineOutbox,
  listOfflineMessages,
  removeOfflineMessage,
  sendEncryptedMessageBatch,
} from './lib/offlineQueue';
import {
  clearCallHistory,
  loadCallHistory,
  loadFavoriteCallUids,
  recordCallLogEntry,
  toggleFavoriteCallUid,
} from './lib/callHistory';
import type {
  AccountModerationStatus,
  AdminRecord,
  ArchivedMessage,
  BlockedUser,
  CallLogEntry,
  CallMode,
  CallPermission,
  ChatBubbleStyle,
  ChatCustomization,
  ChatMember,
  ChatRoom,
  ChatWallpaperPatternId,
  CommunityGroup,
  CommunityPage,
  ContentReport,
  DecryptedMessage,
  DecryptedPayload,
  EncryptedMessageDoc,
  FollowEdge,
  GifMessageMeta,
  GlobalFeedAudience,
  GroupInvitePermission,
  HiddenContentItem,
  HiddenContentTargetType,
  HideDurationMode,
  LiveLocationPrecisionMode,
  LiveLocationShare,
  LiveLocationTransportMode,
  MessageKind,
  MessagePermission,
  OfflineOutboxItem,
  OnlineShareMode,
  OnlineVisibility,
  PhoneContact,
  ProfileViewRecord,
  ProfileVisibility,
  RegistrationDraft,
  ReportTargetInput,
  ScheduledMessage,
  StatusDurationHours,
  StatusPost,
  StatusPostKind,
  StatusVisibility,
  StickerMessageMeta,
  SupportTicket,
  SystemAnnouncement,
  ThemePreference,
  TypingActivity,
  TypingIndicatorDoc,
  UserContact,
  UserDirectoryEntry,
  UserPresence,
  UserPrivateProfile,
  WorkspaceSettings,
} from './types/chat';

async function buildEncryptedOutboxPayload(
  roomKey: CryptoKey,
  input: {
    text: string;
    mediaDataUrl?: string;
    sticker?: StickerMessageMeta;
    gif?: GifMessageMeta;
    forwarded?: boolean;
    clientCreatedAtMs?: number;
    mediaDurationSec?: number;
    mediaWidth?: number;
    mediaHeight?: number;
    videoPosterDataUrl?: string;
    waveform?: number[];
  }
): Promise<{
  ciphertext: string;
  iv: string;
  chunkCount?: number;
  encryptedChunks?: { index: number; ciphertext: string; iv: string }[];
}> {
  const richMeta = {
    ...(input.sticker ? { sticker: input.sticker } : {}),
    ...(input.gif ? { gif: input.gif } : {}),
    ...(input.forwarded ? { forwarded: true } : {}),
    ...(typeof input.clientCreatedAtMs === 'number'
      ? { clientCreatedAtMs: input.clientCreatedAtMs }
      : {}),
    ...(typeof input.mediaDurationSec === 'number'
      ? { mediaDurationSec: input.mediaDurationSec }
      : {}),
    ...(typeof input.mediaWidth === 'number' ? { mediaWidth: input.mediaWidth } : {}),
    ...(typeof input.mediaHeight === 'number' ? { mediaHeight: input.mediaHeight } : {}),
    ...(input.videoPosterDataUrl ? { videoPosterDataUrl: input.videoPosterDataUrl } : {}),
    ...(Array.isArray(input.waveform) && input.waveform.length > 0
      ? { waveform: input.waveform.slice(0, 48) }
      : {}),
  };

  const direct = await encryptPayload(roomKey, {
    text: input.text,
    mediaDataUrl: input.mediaDataUrl,
    ...richMeta,
  });
  if (direct.ciphertext.length <= 440000) {
    return { ciphertext: direct.ciphertext, iv: direct.iv };
  }
  if (!input.mediaDataUrl) {
    throw new Error('Encrypted message exceeds maximum single-document size.');
  }
  const metaEncrypted = await encryptPayload(roomKey, {
    text: input.text,
    ...richMeta,
  });
  const encryptedChunks = await encryptMediaChunks(roomKey, input.mediaDataUrl, 300000);
  return {
    ciphertext: metaEncrypted.ciphertext,
    iv: metaEncrypted.iv,
    chunkCount: encryptedChunks.length,
    encryptedChunks,
  };
}

function ClearLineApp() {
  const isOnline = useOnlineStatus();
  const [firestoreOffline, setFirestoreOffline] = useState(false);
  const [theme, setTheme] = useState<ThemePreference>(() => {
    const saved = localStorage.getItem('clearline_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const [guestLocale, setGuestLocale] = useState<string>(() => {
    return localStorage.getItem('clearline_locale') || detectBrowserLocale();
  });

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const registrationDraftRef = useRef<RegistrationDraft | undefined>(undefined);
  const signInInFlightRef = useRef(false);

  const [profile, setProfile] = useState<UserPrivateProfile | null>(null);
  const profileRef = useRef<UserPrivateProfile | null>(null);
  profileRef.current = profile;
  const [currentPresence, setCurrentPresence] = useState<UserPresence>('online');
  const manualPresenceModeRef = useRef<'auto' | 'away' | 'offline'>('auto');
  const [isAdmin, setIsAdmin] = useState(false);
  const [myAdminRecord, setMyAdminRecord] = useState<AdminRecord | null>(null);
  const [myAccountStatus, setMyAccountStatus] = useState<AccountModerationStatus>('active');
  const [myModerationNote, setMyModerationNote] = useState<string>('');
  const [myVerifiedBadge, setMyVerifiedBadge] = useState(false);
  const [myPrivateKey, setMyPrivateKey] = useState<CryptoKey | null>(null);
  const [myPublicKeyJwk, setMyPublicKeyJwk] = useState<JsonWebKey | null>(null);
  const [myFingerprint, setMyFingerprint] = useState<string>('');
  const [isLocked, setIsLocked] = useState(false);

  const [workspaceSettings, setWorkspaceSettings] = useState<
    Omit<WorkspaceSettings, 'updatedBy' | 'updatedAt'>
  >(DEFAULT_WORKSPACE_SETTINGS);
  const [announcements, setAnnouncements] = useState<SystemAnnouncement[]>([]);

  const [chats, setChats] = useState<ChatRoom[]>([]);
  const [roomKeys, setRoomKeys] = useState<Record<string, CryptoKey>>({});
  const roomKeysRef = useRef<Record<string, CryptoKey>>({});
  const roomKeyHistoryRef = useRef<Record<string, CryptoKey[]>>({});
  const pushRoomKeyHistory = useCallback((chatId: string, key: CryptoKey | null | undefined) => {
    if (!chatId || !key) return;
    const prevList = roomKeyHistoryRef.current[chatId] || [];
    if (prevList.includes(key)) return;
    roomKeyHistoryRef.current[chatId] = [key, ...prevList].slice(0, 6);
  }, []);
  const [decryptedPreviews, setDecryptedPreviews] = useState<Record<string, string>>({});
  const previewDecryptionCacheRef = useRef<Map<string, string>>(new Map());
  const notifiedChatMsgRef = useRef<Map<string, string>>(new Map());
  const syncedMemberWrapRef = useRef<Set<string>>(new Set());
  const lastDeliveryAckRef = useRef<Set<string>>(new Set());
  const lastReadAckRef = useRef<Set<string>>(new Set());
  const [failedOutboxErrors, setFailedOutboxErrors] = useState<Record<string, string>>({});
  const [optimisticReactions, setOptimisticReactions] = useState<
    Record<string, Record<string, string[]>>
  >({});
  const [contacts, setContacts] = useState<UserContact[]>([]);
  const contactsRef = useRef<UserContact[]>([]);
  contactsRef.current = contacts;
  const [phoneContacts, setPhoneContacts] = useState<PhoneContact[]>([]);
  const [archivedMessages, setArchivedMessages] = useState<ArchivedMessage[]>([]);
  const [chatCustomizations, setChatCustomizations] = useState<Record<string, ChatCustomization>>(
    {}
  );
  const chatCustomizationsRef = useRef<Record<string, ChatCustomization>>({});
  chatCustomizationsRef.current = chatCustomizations;
  const [peerDirectories, setPeerDirectories] = useState<Record<string, UserDirectoryEntry>>({});
  const peerDirectoriesRef = useRef<Record<string, UserDirectoryEntry>>({});
  peerDirectoriesRef.current = peerDirectories;
  const [myFollowingEdges, setMyFollowingEdges] = useState<FollowEdge[]>([]);
  const myFollowingEdgesRef = useRef<FollowEdge[]>([]);
  myFollowingEdgesRef.current = myFollowingEdges;
  const [myFollowersEdges, setMyFollowersEdges] = useState<FollowEdge[]>([]);
  const [myProfileViews, setMyProfileViews] = useState<ProfileViewRecord[]>([]);
  const prevPeerEffectivePresenceRef = useRef<Map<string, UserPresence | 'hidden'>>(new Map());
  const lastPresenceAlertAtRef = useRef<Map<string, number>>(new Map());
  const seenFollowerStateRef = useRef<Map<string, boolean> | null>(null);
  const seenProfileViewCountRef = useRef<Map<string, number> | null>(null);
  const seenStatusIdsRef = useRef<Set<string> | null>(null);
  const seenFeedPostIdsRef = useRef<Set<string> | null>(null);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [hiddenContentItems, setHiddenContentItems] = useState<HiddenContentItem[]>([]);
  const [mySupportTickets, setMySupportTickets] = useState<SupportTicket[]>([]);
  const [myReports, setMyReports] = useState<ContentReport[]>([]);

  const [soundAlertsEnabled, setSoundAlertsEnabled] = useState<boolean>(() => {
    return localStorage.getItem('clearline_sound_enabled') !== 'false';
  });
  const [enterToSend, setEnterToSend] = useState<boolean>(() => {
    return localStorage.getItem('clearline_enter_to_send') !== 'false';
  });
  const [imageQualityPreset, setImageQualityPreset] = useState<'standard' | 'saver'>(() => {
    return localStorage.getItem('clearline_image_quality') === 'saver' ? 'saver' : 'standard';
  });
  const [textScalePct, setTextScalePct] = useState<number>(() => {
    const raw = Number(localStorage.getItem('clearline_text_scale') || 100);
    return Number.isFinite(raw) && raw >= 90 && raw <= 120 ? raw : 100;
  });
  const [autoLockMinutes, setAutoLockMinutes] = useState<number>(() => {
    const raw = Number(localStorage.getItem('clearline_auto_lock_mins') || 0);
    return Number.isFinite(raw) && raw >= 0 && raw <= 30 ? raw : 0;
  });
  const [defaultStatusHours, setDefaultStatusHours] = useState<StatusDurationHours>(() => {
    const raw = Number(localStorage.getItem('clearline_default_status_hours') || 24);
    const valid = [24, 48, 72, 96, 120, 144, 168];
    return (valid.includes(raw) ? raw : 24) as StatusDurationHours;
  });
  const [showSmartReplies, setShowSmartReplies] = useState<boolean>(() => {
    return localStorage.getItem('clearline_show_smart_replies') !== 'false';
  });
  const [liveLocationDefaultMins, setLiveLocationDefaultMins] = useState<number>(() => {
    const raw = Number(localStorage.getItem('clearline_live_loc_mins') || 30);
    return Number.isFinite(raw) && raw >= 1 && raw <= 1440 ? raw : 30;
  });
  const [livePingIntervalSec, setLivePingIntervalSec] = useState<number>(() => {
    const raw = Number(localStorage.getItem('clearline_live_loc_ping_sec') || 10);
    return [5, 10, 30].includes(raw) ? raw : 10;
  });
  const [distanceUnit, setDistanceUnit] = useState<'km' | 'mi'>(() => {
    return localStorage.getItem('clearline_distance_unit') === 'mi' ? 'mi' : 'km';
  });
  const [privacyShieldEnabled, setPrivacyShieldEnabled] = useState<boolean>(() => {
    return localStorage.getItem('clearline_privacy_shield') !== 'false';
  });
  const [lockOnTabSwitch, setLockOnTabSwitch] = useState<boolean>(() => {
    return localStorage.getItem('clearline_lock_on_tab_switch') === 'true';
  });
  const [isPrivacyShieldActive, setIsPrivacyShieldActive] = useState(false);
  const [expiryNowMs, setExpiryNowMs] = useState(() => Date.now());

  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const activeChatIdRef = useRef<string | null>(null);
  activeChatIdRef.current = activeChatId;

  useEffect(() => {
    if (!firebaseUser?.uid || !activeChatId || typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(`clearline_last_chat_v1_${firebaseUser.uid}`, activeChatId);
    } catch {
      // Ignore storage quota errors
    }
  }, [firebaseUser?.uid, activeChatId]);
  const pushEnabledRef = useRef(false);
  pushEnabledRef.current = Boolean(profile?.pushEnabled);
  const soundAlertsEnabledRef = useRef(true);
  soundAlertsEnabledRef.current = soundAlertsEnabled;
  const decryptedPayloadCacheRef = useRef<Map<string, DecryptedPayload>>(new Map());
  const peerUnsubsRef = useRef<Map<string, () => void>>(new Map());
  const [mainTab, setMainTab] = useState<PrimaryMainTab>('chats');
  const mainTabRef = useRef<PrimaryMainTab>('chats');
  mainTabRef.current = mainTab;
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(min-width: 768px)');
    const handleViewportChange = () => setIsDesktopViewport(mql.matches);
    handleViewportChange();
    mql.addEventListener('change', handleViewportChange);
    return () => mql.removeEventListener('change', handleViewportChange);
  }, []);
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('list');
  const mobileViewRef = useRef<'list' | 'chat'>('list');
  mobileViewRef.current = mobileView;
  const isChatInForeground = useCallback((chatId: string | null | undefined) => {
    if (!chatId || typeof document === 'undefined' || document.hidden) return false;
    if (activeChatIdRef.current !== chatId) return false;
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
    if (isMobileViewport) {
      return mobileViewRef.current === 'chat';
    }
    return mainTabRef.current === 'chats';
  }, []);
  const handleCloseChat = useCallback(() => {
    setActiveChatId(null);
    setMobileView('list');
    if (firebaseUser?.uid && typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(`clearline_last_chat_v1_${firebaseUser.uid}`);
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [firebaseUser?.uid]);
  const [inAppAlert, setInAppAlert] = useState<{
    id: string;
    kind:
      | 'message'
      | 'missed-call'
      | 'follow'
      | 'subscribe'
      | 'online'
      | 'offline'
      | 'story'
      | 'post'
      | 'profile-view';
    title: string;
    body: string;
    chatId?: string;
    profileUid?: string;
  } | null>(null);
  const inAppAlertTimerRef = useRef<number | null>(null);
  const showInAppAlert = useCallback(
    (alert: {
      id: string;
      kind:
        | 'message'
        | 'missed-call'
        | 'follow'
        | 'subscribe'
        | 'online'
        | 'offline'
        | 'story'
        | 'post'
        | 'profile-view';
      title: string;
      body: string;
      chatId?: string;
      profileUid?: string;
    }) => {
      setInAppAlert(alert);
      if (inAppAlertTimerRef.current !== null) {
        window.clearTimeout(inAppAlertTimerRef.current);
      }
      inAppAlertTimerRef.current = window.setTimeout(() => {
        setInAppAlert((curr) => (curr?.id === alert.id ? null : curr));
      }, 6500);
    },
    []
  );
  const [rawServerMsgDocs, setRawServerMsgDocs] = useState<EncryptedMessageDoc[]>([]);
  const [decryptedServerMessages, setDecryptedServerMessages] = useState<DecryptedMessage[]>([]);
  const [chatLiveLocations, setChatLiveLocations] = useState<LiveLocationShare[]>([]);
  const [isWatchingLiveGps, setIsWatchingLiveGps] = useState(false);
  const [liveGpsError, setLiveGpsError] = useState<string | null>(null);
  const liveConfigRef = useRef<{
    precisionMode: LiveLocationPrecisionMode;
    transportMode: LiveLocationTransportMode;
    label?: string;
    durationMinutes: number;
  }>({
    precisionMode: 'exact',
    transportMode: 'walking',
    durationMinutes: 30,
  });
  const [typingDocs, setTypingDocs] = useState<TypingIndicatorDoc[]>([]);
  const [typingNowMs, setTypingNowMs] = useState(() => Date.now());
  const [outboxItems, setOutboxItems] = useState<OfflineOutboxItem[]>([]);
  const inFlightOptimisticRef = useRef<Map<string, OfflineOutboxItem>>(new Map());
  const sendQueueByChatRef = useRef<Map<string, Promise<void>>>(new Map());
  const lastSentMsRef = useRef(0);
  const [chunkUploadProgress, setChunkUploadProgress] = useState<
    Record<string, { completed: number; total: number }>
  >({});
  const [scheduledMessages, setScheduledMessages] = useState<ScheduledMessage[]>([]);
  const [statusPosts, setStatusPosts] = useState<StatusPost[]>([]);
  const [statusNowMs, setStatusNowMs] = useState(() => Date.now());
  const [peerPermissionNotice, setPeerPermissionNotice] = useState<string | null>(null);

  const [showNewChatModal, setShowNewChatModal] = useState(false);
  const [showContactsModal, setShowContactsModal] = useState(false);
  const [showDiscoverModal, setShowDiscoverModal] = useState(false);
  const [showUniversalSearchModal, setShowUniversalSearchModal] = useState(false);
  const [universalSearchInitialQuery, setUniversalSearchInitialQuery] = useState('');
  const [universalSearchInitialTab, setUniversalSearchInitialTab] =
    useState<UniversalSearchTab>('all');
  const [sidebarChatActionTarget, setSidebarChatActionTarget] = useState<{
    chat: ChatRoom;
    mode: 'clear' | 'delete';
  } | null>(null);
  const [sidebarChatDeleteOwnMsgs, setSidebarChatDeleteOwnMsgs] = useState(false);
  const [sidebarChatActionBusy, setSidebarChatActionBusy] = useState(false);
  const [sidebarChatActionError, setSidebarChatActionError] = useState<string | null>(null);
  const [showGlobalFeedModal, setShowGlobalFeedModal] = useState(false);
  const [globalFeedOpenComposer, setGlobalFeedOpenComposer] = useState(false);
  const [youInitialView, setYouInitialView] = useState<YouHubSubView>('main');
  const [showScheduledModal, setShowScheduledModal] = useState(false);
  const [discoverInitialQuery, setDiscoverInitialQuery] = useState('');
  const [viewedProfileUid, setViewedProfileUid] = useState<string | null>(null);
  const [showArchivedModal, setShowArchivedModal] = useState(false);
  const [forwardTargetMessage, setForwardTargetMessage] = useState<DecryptedMessage | null>(null);
  const [showSafetyModal, setShowSafetyModal] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [supportInitialTab, setSupportInitialTab] = useState<SupportTab>('ask');
  const [reportTarget, setReportTarget] = useState<ReportTargetInput | null>(null);
  const [showSettingsDrawer, setShowSettingsDrawer] = useState(false);
  const [settingsInitialSection, setSettingsInitialSection] = useState<'all' | 'customization'>(
    'all'
  );
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileModalInitialTab, setProfileModalInitialTab] = useState<ProfileTab>('identity');
  const [showProfileSetupModal, setShowProfileSetupModal] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [showDemoAiCallModal, setShowDemoAiCallModal] = useState(false);
  const [demoCallInitialMode, setDemoCallInitialMode] = useState<CallMode>('voice');
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [statusModalMode, setStatusModalMode] = useState<'hub' | 'compose' | 'view'>('compose');
  const [statusComposeKind, setStatusComposeKind] = useState<StatusPostKind>('text');
  const [statusAuthorId, setStatusAuthorId] = useState<string | null>(null);
  const [showPagesGroupsModal, setShowPagesGroupsModal] = useState(false);
  const [pagesGroupsTab, setPagesGroupsTab] = useState<'pages' | 'groups' | 'create'>('pages');
  const [pagesGroupsCreateKind, setPagesGroupsCreateKind] = useState<'page' | 'group'>('page');
  const [deepLinkedPageId, setDeepLinkedPageId] = useState<string | null>(null);
  const [deepLinkedGroupId, setDeepLinkedGroupId] = useState<string | null>(null);
  const [joinedPages, setJoinedPages] = useState<CommunityPage[]>([]);
  const [publicPages, setPublicPages] = useState<CommunityPage[]>([]);
  const [joinedGroups, setJoinedGroups] = useState<CommunityGroup[]>([]);
  const [publicGroups, setPublicGroups] = useState<CommunityGroup[]>([]);
  const [callLogs, setCallLogs] = useState<CallLogEntry[]>([]);
  const [favoriteCallUids, setFavoriteCallUids] = useState<string[]>([]);

  const [diagnosticsSnapshot, setDiagnosticsSnapshot] = useState<DiagnosticsSnapshot>(() =>
    getDiagnosticsSnapshot()
  );
  const [showDiagnosticsModal, setShowDiagnosticsModal] = useState(false);
  const [showMediaEditorModal, setShowMediaEditorModal] = useState(false);
  const [mediaEditorInitialMedia, setMediaEditorInitialMedia] =
    useState<MediaEditorInitialMedia | null>(null);
  const [mediaEditorInitialDest, setMediaEditorInitialDest] =
    useState<DraftTargetDestination>('post');
  const mediaEditorApplyCbRef = useRef<((res: MediaEditorApplyResult) => void) | null>(null);
  const [mediaDraftsCount, setMediaDraftsCount] = useState(0);
  const [animatedReactionsEnabled, setAnimatedReactionsEnabled] = useState<boolean>(() => {
    return localStorage.getItem('clearline_animated_reactions') !== 'false';
  });
  const [voicePlaybackSpeed, setVoicePlaybackSpeed] = useState<1 | 1.5 | 2>(() => {
    const raw = Number(localStorage.getItem('clearline_voice_speed') || 1);
    return raw === 1.5 || raw === 2 ? raw : 1;
  });
  const [voiceAutoPlayNext, setVoiceAutoPlayNext] = useState<boolean>(() => {
    return localStorage.getItem('clearline_voice_autoplay_next') !== 'false';
  });
  const [autoAdvanceStories, setAutoAdvanceStories] = useState<boolean>(() => {
    return localStorage.getItem('clearline_auto_advance_stories') !== 'false';
  });
  const [defaultCallDataSaver, setDefaultCallDataSaver] = useState<boolean>(() => {
    return localStorage.getItem('clearline_call_data_saver') === 'true';
  });

  const [hasKeyBackup, setHasKeyBackup] = useState(false);
  const [cloudBackupMismatch, setCloudBackupMismatch] = useState(false);
  const [showKeyBackupModal, setShowKeyBackupModal] = useState(false);
  const [keyBackupInitialTab, setKeyBackupInitialTab] = useState<'backup' | 'restore' | 'transfer'>('backup');

  const [messageDisplayLimit, setMessageDisplayLimit] = useState(80);
  const [decryptedChunkMedia, setDecryptedChunkMedia] = useState<Record<string, string>>({});
  const mediaChunkCacheRef = useRef<Record<string, string>>({});
  const pendingChunkFetchRef = useRef<Set<string>>(new Set());
  const chunkRetryAttemptsRef = useRef<Record<string, number>>({});
  const [chunkRetryNonce, setChunkRetryNonce] = useState(0);

  const [lastReadAtMap, setLastReadAtMap] = useState<Record<string, number>>({});
  const lastReadAtRef = useRef<Record<string, number>>({});
  lastReadAtRef.current = lastReadAtMap;
  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>({});

  const openDemoAiCall = useCallback((mode: CallMode = 'voice') => {
    setDemoCallInitialMode(mode);
    setShowDemoAiCallModal(true);
  }, []);

  const openMediaEditorStudio = useCallback(
    (opts?: {
      media?: MediaEditorInitialMedia | null;
      destination?: DraftTargetDestination;
      onApply?: ((res: MediaEditorApplyResult) => void) | null;
    }) => {
      setMediaEditorInitialMedia(opts?.media || null);
      setMediaEditorInitialDest(opts?.destination || 'post');
      mediaEditorApplyCbRef.current = opts?.onApply || null;
      setShowMediaEditorModal(true);
    },
    []
  );

  const openUniversalSearch = useCallback(
    (initialQuery = '', initialTab: UniversalSearchTab = 'all') => {
      setUniversalSearchInitialQuery(initialQuery);
      setUniversalSearchInitialTab(initialTab);
      setShowUniversalSearchModal(true);
    },
    []
  );

  const initialChatSnapshotRef = useRef(true);
  const seenMessageIdsRef = useRef<Set<string>>(new Set());

  const isBootstrappedAdmin =
    Boolean(firebaseUser?.email) &&
    firebaseUser!.email!.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;

  const activeLocale = profile?.locale || guestLocale || detectBrowserLocale();
  const { t } = useTranslation(activeLocale);

  // Sync <html lang> and <html dir="ltr"|"rtl"> whenever activeLocale changes
  useEffect(() => {
    applyDocumentLocale(activeLocale);
  }, [activeLocale]);

  // Sync Tailwind dark class & interface text scale on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('clearline_theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.style.fontSize = `${textScalePct}%`;
    localStorage.setItem('clearline_text_scale', String(textScalePct));
  }, [textScalePct]);

  // Auto-lock inactivity timer when biometric/PIN lock is enabled
  useEffect(() => {
    if (!profile?.biometricEnabled || isLocked || autoLockMinutes <= 0) return;
    let timerId: number | null = null;
    const resetTimer = () => {
      if (timerId !== null) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        setIsLocked(true);
      }, autoLockMinutes * 60 * 1000);
    };
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      if (timerId !== null) window.clearTimeout(timerId);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [profile?.biometricEnabled, isLocked, autoLockMinutes]);

  // Privacy Screen Shield + optional immediate lock when returning from another tab/app
  useEffect(() => {
    if (!firebaseUser || isLocked) {
      setIsPrivacyShieldActive(false);
      return;
    }
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        if (privacyShieldEnabled) {
          setIsPrivacyShieldActive(true);
        }
      } else if (document.visibilityState === 'visible') {
        setIsPrivacyShieldActive(false);
        if (lockOnTabSwitch && profile?.biometricEnabled) {
          setIsLocked(true);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [firebaseUser, isLocked, privacyShieldEnabled, lockOnTabSwitch, profile?.biometricEnabled]);

  // Global Ctrl+K / Cmd+K shortcut + Escape closing for overlay sheets & confirm dialogs
  useEffect(() => {
    if (!firebaseUser || !profile || isLocked) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowUniversalSearchModal((prev) => !prev);
      } else if (e.key === 'Escape') {
        if (sidebarChatActionTarget && !sidebarChatActionBusy) {
          setSidebarChatActionTarget(null);
          setSidebarChatActionError(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [firebaseUser, profile, isLocked, sidebarChatActionTarget, sidebarChatActionBusy]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        manualPresenceModeRef.current = 'auto';
        setCurrentPresence('online');
        setIsAdmin(false);
        setMyPrivateKey(null);
        setMyPublicKeyJwk(null);
        setMyFingerprint('');
        setChats([]);
        roomKeysRef.current = {};
        setRoomKeys({});
        setIsAdmin(false);
        setMyAdminRecord(null);
        setMyAccountStatus('active');
        setMyModerationNote('');
        setMyVerifiedBadge(false);
        setFailedOutboxErrors({});
        setOptimisticReactions({});
        setRawServerMsgDocs([]);
        setDecryptedServerMessages([]);
        setTypingDocs([]);
        setAnnouncements([]);
        setStatusPosts([]);
        setScheduledMessages([]);
        setContacts([]);
        setPhoneContacts([]);
        setArchivedMessages([]);
        setChatCustomizations({});
        setPeerDirectories({});
        setMyFollowingEdges([]);
        setMyFollowersEdges([]);
        setMyProfileViews([]);
        prevPeerEffectivePresenceRef.current.clear();
        lastPresenceAlertAtRef.current.clear();
        seenFollowerStateRef.current = null;
        seenProfileViewCountRef.current = null;
        seenStatusIdsRef.current = null;
        seenFeedPostIdsRef.current = null;
        setBlockedUsers([]);
        setHiddenContentItems([]);
        setMySupportTickets([]);
        setMyReports([]);
        setViewedProfileUid(null);
        setShowDiscoverModal(false);
        setMainTab('chats');
        setShowGlobalFeedModal(false);
        setJoinedPages([]);
        setPublicPages([]);
        setJoinedGroups([]);
        setPublicGroups([]);
        setCallLogs([]);
        setFavoriteCallUids([]);
        setShowProfileModal(false);
        setShowProfileSetupModal(false);
        setShowScheduledModal(false);
        setShowSupportModal(false);
        setReportTarget(null);
        setPeerPermissionNotice(null);
        setIsLocked(false);
        setHasKeyBackup(false);
        setCloudBackupMismatch(false);
        setShowKeyBackupModal(false);
        setLastReadAtMap({});
        setUnreadCounts({});
        mediaChunkCacheRef.current = {};
        decryptedPayloadCacheRef.current.clear();
        previewDecryptionCacheRef.current.clear();
        notifiedChatMsgRef.current.clear();
        syncedMemberWrapRef.current.clear();
        lastDeliveryAckRef.current.clear();
        lastReadAckRef.current.clear();
        resetRtcConfigCache();
        setDecryptedChunkMedia({});
        setAuthReady(true);
        return;
      }

      try {
        const draft = registrationDraftRef.current;
        registrationDraftRef.current = undefined;
        const [init, adminFlag] = await Promise.all([
          initializeUserIdentityAndProfile(user, theme, draft),
          checkIsAdmin(user.uid, user.email),
        ]);
        setProfile(init.profile);
        manualPresenceModeRef.current = 'auto';
        const initialAutoPresence: UserPresence =
          typeof navigator !== 'undefined' && !navigator.onLine
            ? 'offline'
            : typeof document !== 'undefined' && document.hidden
            ? 'away'
            : 'online';
        setCurrentPresence(initialAutoPresence);
        if (init.directoryEntry.presence !== initialAutoPresence) {
          void updateUserPresence(user.uid, initialAutoPresence).catch(() => undefined);
        }
        setIsAdmin(adminFlag);
        setMyPrivateKey(init.privateKey);
        setMyPublicKeyJwk(init.publicKeyJwk);
        setMyFingerprint(init.safetyFingerprint);
        setTheme(init.profile.themePreference || 'dark');
        setIsLocked(Boolean(init.profile.biometricEnabled));

        // Offer optional post-registration profile photo & cover setup for new accounts (unless completed or skipped)
        try {
          const setupStorageKey = `clearline_profile_setup_done_v1_${user.uid}`;
          const setupDone = localStorage.getItem(setupStorageKey);
          const lacksCustomProfile =
            !init.profile.avatarDataUrl && !init.profile.coverDataUrl && !init.profile.bio?.trim();
          if ((init.isNewAccount || Boolean(draft)) && !setupDone && lacksCustomProfile) {
            setShowProfileSetupModal(true);
          }
        } catch {
          if (init.isNewAccount) {
            setShowProfileSetupModal(true);
          }
        }

        try {
          const savedRead = localStorage.getItem(`clearline_last_read_${user.uid}`);
          if (savedRead) {
            const parsedRead = JSON.parse(savedRead) as Record<string, number>;
            if (parsedRead && typeof parsedRead === 'object') {
              setLastReadAtMap(parsedRead);
            }
          }
        } catch {
          // Ignore malformed local read state
        }

        void fetchEncryptedKeyBackup(user.uid).then((backup) => {
          setHasKeyBackup(Boolean(backup));
          if (backup && backup.safetyFingerprint !== init.safetyFingerprint) {
            setCloudBackupMismatch(true);
          }
        });

        if (
          init.profile.pushEnabled &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          void registerPushSubscription()
            .then((sub) => (sub ? savePushDeviceSubscription(user.uid, sub) : undefined))
            .catch(() => undefined);
        }

        const selfChatFallbackId = `self_${user.uid}`.slice(0, 128);
        const selfRoomPromise = createSelfSyncRoom(
          user,
          init.privateKey,
          init.publicKeyJwk
        ).catch(() => selfChatFallbackId);

        // Handle ?connect=, ?chatId=, ?page=, ?group= deep invite/notification links
        const params = new URLSearchParams(window.location.search);
        const connectUid = params.get('connect');
        const chatIdParam = params.get('chatId');
        const pageParam = params.get('page');
        const groupParam = params.get('group');

        if (connectUid && connectUid !== user.uid) {
          const [peer, selfChatId] = await Promise.all([
            lookupUserByEmailOrUid(connectUid, { viewerUid: user.uid }),
            selfRoomPromise,
          ]);
          if (peer && peer.uid !== user.uid) {
            await saveUserContact(user.uid, peer, false);
            const directId = await createEncryptedDirectChat(
              user,
              init.privateKey,
              init.publicKeyJwk,
              peer
            );
            setActiveChatId(directId);
            setMainTab('chats');
            setMobileView('chat');
            window.history.replaceState({}, '', window.location.pathname);
          } else if (peer && peer.uid === user.uid) {
            setActiveChatId((prev) => prev || selfChatId);
            setViewedProfileUid(user.uid);
            window.history.replaceState({}, '', window.location.pathname);
          } else {
            setActiveChatId((prev) => prev || selfChatId);
          }
        } else if (chatIdParam) {
          setActiveChatId(chatIdParam);
          setMainTab('chats');
          setMobileView('chat');
          window.history.replaceState({}, '', window.location.pathname);
          void selfRoomPromise;
        } else if (pageParam) {
          setActiveChatId((prev) => prev || selfChatFallbackId);
          setDeepLinkedGroupId(null);
          setDeepLinkedPageId(pageParam);
          setPagesGroupsTab('pages');
          setShowPagesGroupsModal(true);
          window.history.replaceState({}, '', window.location.pathname);
          void selfRoomPromise;
        } else if (groupParam) {
          setActiveChatId((prev) => prev || selfChatFallbackId);
          setDeepLinkedPageId(null);
          setDeepLinkedGroupId(groupParam);
          setPagesGroupsTab('groups');
          setShowPagesGroupsModal(true);
          window.history.replaceState({}, '', window.location.pathname);
          void selfRoomPromise;
        } else {
          let rememberedChatId: string | null = null;
          try {
            rememberedChatId = localStorage.getItem(`clearline_last_chat_v1_${user.uid}`);
          } catch {
            rememberedChatId = null;
          }
          setActiveChatId((prev) => prev || rememberedChatId || selfChatFallbackId);
          void selfRoomPromise;
        }
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'Unable to initialize encrypted identity.'
        );
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Service worker & direct Web Notification click deep-link listeners
  useEffect(() => {
    if (!authReady || !firebaseUser || isLocked) return;
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        chatId?: string;
        profileUid?: string;
      } | undefined;
      if (data?.type === 'CLEARLINE_NOTIFICATION_CLICK') {
        if (data.chatId) {
          setActiveChatId(data.chatId);
          setMainTab('chats');
          setMobileView('chat');
          setInAppAlert(null);
        } else if (data.profileUid) {
          setViewedProfileUid(data.profileUid);
          setInAppAlert(null);
        }
      }
    };
    const onOpenChatEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ chatId?: string }>).detail;
      if (detail?.chatId) {
        setActiveChatId(detail.chatId);
        setMainTab('chats');
        setMobileView('chat');
        setInAppAlert(null);
      }
    };
    const onOpenProfileEvent = (ev: Event) => {
      const detail = (ev as CustomEvent<{ profileUid?: string }>).detail;
      if (detail?.profileUid) {
        setViewedProfileUid(detail.profileUid);
        setInAppAlert(null);
      }
    };
    window.addEventListener('clearline:open-chat', onOpenChatEvent);
    window.addEventListener('clearline:open-profile', onOpenProfileEvent);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }
    return () => {
      window.removeEventListener('clearline:open-chat', onOpenChatEvent);
      window.removeEventListener('clearline:open-profile', onOpenProfileEvent);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, [authReady, firebaseUser, isLocked]);

  // Mark active chat as read whenever switching rooms, opening on mobile, or returning to foreground
  useEffect(() => {
    setMessageDisplayLimit(80);
    if (!firebaseUser || !activeChatId) return;
    const markActiveRead = () => {
      if (!isChatInForeground(activeChatId)) return;
      const now = Date.now();
      setLastReadAtMap((prev) => {
        const next = { ...prev, [activeChatId]: now };
        try {
          localStorage.setItem(`clearline_last_read_${firebaseUser.uid}`, JSON.stringify(next));
        } catch {
          // Ignore storage quota issues
        }
        return next;
      });
      setUnreadCounts((prev) => {
        if (!prev[activeChatId]) return prev;
        const copy = { ...prev };
        delete copy[activeChatId];
        return copy;
      });
    };
    markActiveRead();
    document.addEventListener('visibilitychange', markActiveRead);
    return () => document.removeEventListener('visibilitychange', markActiveRead);
  }, [firebaseUser, activeChatId, mobileView, isChatInForeground]);

  // Subscribe to global workspace settings
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const settingsRef = doc(db, 'appSettings', 'global');
    const unsub = onSnapshot(
      settingsRef,
      (snap) => {
        setFirestoreOffline(false);
        if (snap.exists()) {
          const data = snap.data() as WorkspaceSettings;
          setWorkspaceSettings({
            allowVoiceCalls: data.allowVoiceCalls,
            allowVideoCalls: data.allowVideoCalls !== false,
            allowMediaSharing: data.allowMediaSharing,
            allowTypingIndicators: data.allowTypingIndicators,
            allowStatuses: data.allowStatuses !== false,
            allowVoiceNotes: data.allowVoiceNotes !== false,
            allowStickersAndReactions: data.allowStickersAndReactions !== false,
            allowLocationSharing: data.allowLocationSharing !== false,
            requireBiometricPolicy: data.requireBiometricPolicy,
            maintenanceMode: data.maintenanceMode,
            maintenanceNotice: data.maintenanceNotice || '',
            maxGroupMembers: data.maxGroupMembers,
            latestVersion: data.latestVersion,
          });
        } else {
          setWorkspaceSettings(DEFAULT_WORKSPACE_SETTINGS);
        }
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(error, OperationType.GET, 'appSettings/global');
      }
    );
    return () => unsub();
  }, [authReady, firebaseUser]);

  // Live subscription to caller's own admin grant & moderation status
  useEffect(() => {
    if (!authReady || !firebaseUser) {
      setMyAdminRecord(null);
      setMyAccountStatus('active');
      setMyModerationNote('');
      return;
    }
    const adminRef = doc(db, 'admins', firebaseUser.uid);
    const unsubAdmin = onSnapshot(
      adminRef,
      (snap) => {
        if (snap.exists()) {
          const rec = { id: snap.id, ...(snap.data() as Omit<AdminRecord, 'id'>) };
          setMyAdminRecord(rec);
          setIsAdmin(true);
        } else {
          setMyAdminRecord(null);
          setIsAdmin(isBootstrappedAdmin);
        }
      },
      () => {
        setMyAdminRecord(null);
        setIsAdmin(isBootstrappedAdmin);
      }
    );

    const selfDirRef = doc(db, 'userDirectory', firebaseUser.uid);
    const unsubSelfDir = onSnapshot(
      selfDirRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserDirectoryEntry;
          setMyAccountStatus(data.accountStatus || 'active');
          setMyModerationNote(data.moderationNote || '');
          setMyVerifiedBadge(Boolean(data.verifiedBadge));
          setPeerDirectories((prev) => ({
            ...prev,
            [firebaseUser.uid]: data,
          }));
        } else {
          setMyAccountStatus('active');
          setMyModerationNote('');
          setMyVerifiedBadge(false);
        }
      },
      () => undefined
    );

    return () => {
      unsubAdmin();
      unsubSelfDir();
    };
  }, [authReady, firebaseUser, isBootstrappedAdmin]);

  // Subscribe to published system announcements
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    const annQuery = query(
      collection(db, 'systemAnnouncements'),
      where('published', '==', true),
      limit(30)
    );
    const unsub = onSnapshot(
      annQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SystemAnnouncement, 'id'>),
          }))
          .sort(
            (a, b) =>
              (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
        setAnnouncements(list);
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'systemAnnouncements');
      }
    );
    return () => unsub();
  }, [authReady, firebaseUser]);

  // Subscribe to active ephemeral status updates (24h to 7d) + notify on subscribed stories
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || isLocked) return;
    seenStatusIdsRef.current = null;
    const statusQuery = query(
      collection(db, 'statusPosts'),
      where('active', '==', true),
      limit(100)
    );
    const unsub = onSnapshot(
      statusQuery,
      (snap) => {
        const now = Date.now();
        setStatusNowMs(now);
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StatusPost, 'id'>),
        }));
        const prevSeen = seenStatusIdsRef.current;
        if (prevSeen === null) {
          seenStatusIdsRef.current = new Set(list.map((p) => p.id));
        } else {
          const subscribedSet = new Set(
            myFollowingEdgesRef.current.filter((e) => e.subscribed).map((e) => e.targetUid)
          );
          const shouldAlertContent = profileRef.current?.notifySubscribedContent !== false;
          for (const post of list) {
            if (prevSeen.has(post.id)) continue;
            prevSeen.add(post.id);
            if (
              post.authorId !== firebaseUser.uid &&
              shouldAlertContent &&
              subscribedSet.has(post.authorId) &&
              canViewerSeeStatusPost(
                post,
                peerDirectoriesRef.current[post.authorId],
                firebaseUser.uid,
                new Set(contactsRef.current.map((c) => c.contactUid))
              )
            ) {
              const title = `${post.authorName} posted a status`;
              const body =
                post.text?.trim() ||
                (post.kind === 'video' ? 'Shared a new video story' : 'Shared a new photo story');
              if (soundAlertsEnabledRef.current) {
                playPresenceChime('follow');
              }
              if (!document.hidden) {
                showInAppAlert({
                  id: `story-${post.id}`,
                  kind: 'story',
                  title,
                  body,
                  profileUid: post.authorId,
                });
              }
              if (pushEnabledRef.current) {
                void showPushNotification(title, body, `story-${post.id}`, {
                  profileUid: post.authorId,
                  kind: 'story',
                });
              }
            }
          }
        }
        setStatusPosts(list);
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'statusPosts');
      }
    );
    return () => unsub();
  }, [authReady, firebaseUser, profile?.uid, isLocked, showInAppAlert]);

  useEffect(() => {
    if (statusPosts.length === 0) return;
    const timer = window.setInterval(() => {
      setStatusNowMs(Date.now());
    }, 30000);
    return () => window.clearInterval(timer);
  }, [statusPosts.length]);

  const savedContactUidSet = useMemo(
    () => new Set(contacts.map((c) => c.contactUid)),
    [contacts]
  );

  const blockedUidSet = useMemo(
    () => new Set(blockedUsers.map((b) => b.blockedUid)),
    [blockedUsers]
  );

  const activeHiddenKeySet = useMemo(() => {
    const keys = new Set<string>();
    for (const item of hiddenContentItems) {
      if (isHiddenItemActive(item, statusNowMs)) {
        keys.add(`${item.targetType}:${item.targetId}`);
      }
    }
    return keys;
  }, [hiddenContentItems, statusNowMs]);

  const activeStatusPosts = useMemo(() => {
    const viewerUid = firebaseUser?.uid || '';
    return statusPosts
      .filter((post) => {
        if (blockedUidSet.has(post.authorId)) return false;
        if (activeHiddenKeySet.has(`status:${post.id}`)) return false;
        const expMs = post.expiresAt?.toMillis?.();
        if (expMs && expMs <= statusNowMs) return false;
        return canViewerSeeStatusPost(
          post,
          peerDirectories[post.authorId],
          viewerUid,
          savedContactUidSet
        );
      })
      .sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
  }, [
    statusPosts,
    statusNowMs,
    peerDirectories,
    firebaseUser?.uid,
    savedContactUidSet,
    blockedUidSet,
    activeHiddenKeySet,
  ]);

  // Load persisted call logs and favorite call contacts per user
  useEffect(() => {
    if (!firebaseUser?.uid) {
      setCallLogs([]);
      setFavoriteCallUids([]);
      return;
    }
    setCallLogs(loadCallHistory(firebaseUser.uid));
    setFavoriteCallUids(loadFavoriteCallUids(firebaseUser.uid));
  }, [firebaseUser?.uid]);

  // Subscribe to joined pages & community groups and load public spaces for Updates/Communities hubs
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || isLocked) return;
    const pagesQ = query(
      collection(db, 'pages'),
      where('memberUids', 'array-contains', firebaseUser.uid),
      limit(40)
    );
    const groupsQ = query(
      collection(db, 'communityGroups'),
      where('memberUids', 'array-contains', firebaseUser.uid),
      limit(40)
    );
    const unsubPages = onSnapshot(
      pagesQ,
      (snap) => {
        setJoinedPages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CommunityPage, 'id'>),
          }))
        );
      },
      (error) => {
        if (!isFirestoreUnavailableError(error)) {
          handleFirestoreError(error, OperationType.LIST, 'pages');
        }
      }
    );
    const unsubGroups = onSnapshot(
      groupsQ,
      (snap) => {
        setJoinedGroups(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CommunityGroup, 'id'>),
          }))
        );
      },
      (error) => {
        if (!isFirestoreUnavailableError(error)) {
          handleFirestoreError(error, OperationType.LIST, 'communityGroups');
        }
      }
    );

    let cancelled = false;
    void listPublicPages(30)
      .then((list) => {
        if (!cancelled) setPublicPages(list);
      })
      .catch(() => undefined);
    void listPublicCommunityGroups(30)
      .then((list) => {
        if (!cancelled) setPublicGroups(list);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      unsubPages();
      unsubGroups();
    };
  }, [authReady, firebaseUser, profile, isLocked]);

  // Subscribe to user's scheduled encrypted messages
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || isLocked) return;
    const schedQuery = query(
      collection(db, 'scheduledMessages'),
      where('ownerId', '==', firebaseUser.uid),
      limit(100)
    );
    const unsub = onSnapshot(
      schedQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ScheduledMessage, 'id'>),
          }))
          .sort((a, b) => a.scheduledForMs - b.scheduledForMs);
        setScheduledMessages(list);
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'scheduledMessages');
      }
    );
    return () => unsub();
  }, [authReady, firebaseUser, profile, isLocked]);

  // Scheduled messages automatic delivery processor
  useEffect(() => {
    if (!authReady || !firebaseUser || isLocked || !isOnline) return;
    const runSweep = () => {
      if (document.visibilityState === 'hidden') return;
      void processDueScheduledMessages(firebaseUser.uid);
    };
    runSweep();
    const timer = window.setInterval(runSweep, 10_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void processDueScheduledMessages(firebaseUser.uid);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [authReady, firebaseUser, isLocked, isOnline]);

  const pendingScheduledCount = useMemo(
    () => scheduledMessages.filter((s) => s.status === 'pending').length,
    [scheduledMessages]
  );

  // Refresh offline outbox state while preserving sub-frame optimistic in-flight items
  const refreshOutbox = useCallback(async () => {
    const items = await listOfflineMessages();
    const merged = [...items];
    inFlightOptimisticRef.current.forEach((optItem, id) => {
      if (!merged.some((x) => x.id === id)) {
        merged.push(optItem);
      }
    });
    setOutboxItems(merged);
  }, []);

  const handleFlushOutbox = useCallback(async () => {
    const failedIds: Record<string, string> = {};
    await flushOfflineOutbox((item, reason) => {
      failedIds[item.id] = reason.includes('permission')
        ? 'Permission denied while sending message.'
        : 'Unable to deliver message right now.';
    });
    if (Object.keys(failedIds).length > 0) {
      setFailedOutboxErrors((prev) => ({ ...prev, ...failedIds }));
    }
    await refreshOutbox();
  }, [refreshOutbox]);

  useEffect(() => {
    void refreshOutbox();
  }, [refreshOutbox]);

  useEffect(() => {
    if (!isOnline || !firebaseUser || isLocked) return;
    void handleFlushOutbox();
    const handleVisibilityReturn = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        void handleFlushOutbox();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityReturn);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityReturn);
    };
  }, [isOnline, firebaseUser, isLocked, handleFlushOutbox]);

  useEffect(() => {
    const unsubDiag = subscribeDiagnostics(() => {
      setDiagnosticsSnapshot(getDiagnosticsSnapshot());
    });
    const unsubErr = installGlobalErrorMonitor();
    void listMediaDrafts().then((d) => setMediaDraftsCount(d.length));
    return () => {
      unsubDiag();
      unsubErr();
    };
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    void runAutoHealthScan({
      isOnline,
      firestoreOffline,
      pendingOutboxCount: outboxItems.length,
    });
  }, [authReady, firebaseUser, isOnline, firestoreOffline, outboxItems.length]);

  // Subscribe to user's chats (refs avoid re-subscribing when activeChatId or alert toggles change)
  useEffect(() => {
    if (!authReady || !firebaseUser || isLocked || !myPrivateKey) return;

    const chatsQuery = query(
      collection(db, 'chats'),
      where('memberUids', 'array-contains', firebaseUser.uid),
      limit(150)
    );

    const unsub = onSnapshot(
      chatsQuery,
      async (snapshot) => {
        setFirestoreOffline(false);
        const loaded: ChatRoom[] = snapshot.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ChatRoom, 'id'>),
          }))
          .sort(
            (a, b) =>
              (b.lastMessageAt?.toMillis?.() ?? b.updatedAt?.toMillis?.() ?? 0) -
              (a.lastMessageAt?.toMillis?.() ?? a.updatedAt?.toMillis?.() ?? 0)
          );
        setChats(loaded);

        const currentActiveChatId = activeChatIdRef.current;
        const nextKeys: Record<string, CryptoKey> = { ...roomKeysRef.current };
        const nextPreviews: Record<string, string> = {};
        const previewCache = previewDecryptionCacheRef.current;

        // Prioritize resolving the currently active chat room key immediately so messages unlock without waiting
        if (currentActiveChatId && !nextKeys[currentActiveChatId]) {
          const activeRoomDoc = loaded.find((c) => c.id === currentActiveChatId);
          if (activeRoomDoc) {
            const unlockedActive = await resolveRoomKeyForChat(
              activeRoomDoc,
              firebaseUser.uid,
              myPrivateKey
            );
            if (unlockedActive) {
              nextKeys[activeRoomDoc.id] = unlockedActive;
              roomKeysRef.current = { ...roomKeysRef.current, [activeRoomDoc.id]: unlockedActive };
              setRoomKeys((prev) => ({ ...prev, [activeRoomDoc.id]: unlockedActive }));
            }
          }
        }

        const contactMap = new Map(contactsRef.current.map((c) => [c.contactUid, c.displayName]));

        await Promise.all(
          loaded.map(async (chat) => {
            if (!nextKeys[chat.id]) {
              const unwrapped = await resolveRoomKeyForChat(
                chat,
                firebaseUser.uid,
                myPrivateKey
              );
              if (unwrapped) nextKeys[chat.id] = unwrapped;
            }
            const key = nextKeys[chat.id];
            if (key && chat.lastMessageCiphertext && chat.lastMessageIv) {
              const cacheKey = `${chat.id}:${chat.lastMessageCiphertext}:${chat.lastMessageIv}`;
              let previewText = previewCache.get(cacheKey);
              if (previewText === undefined) {
                try {
                  const dec = await decryptPayload(
                    key,
                    chat.lastMessageCiphertext,
                    chat.lastMessageIv
                  );
                  previewText = dec.text;
                  if (previewCache.size >= 400) {
                    const first = previewCache.keys().next().value;
                    if (first) previewCache.delete(first);
                  }
                  previewCache.set(cacheKey, previewText);
                } catch {
                  previewText = 'Encrypted message';
                }
              }
              nextPreviews[chat.id] = previewText;

              const msgSig = `${chat.lastMessageSenderId || ''}:${chat.lastMessageIv}`;
              const prevSig = notifiedChatMsgRef.current.get(chat.id);
              const isIncoming =
                Boolean(chat.lastMessageSenderId) &&
                chat.lastMessageSenderId !== firebaseUser.uid;

              if (
                isIncoming &&
                !isChatInForeground(chat.id) &&
                !(chat.lastMessageDeliveredTo || []).includes(firebaseUser.uid)
              ) {
                const delivKey = `${chat.id}:${chat.lastMessageIv}`;
                if (!lastDeliveryAckRef.current.has(delivKey)) {
                  lastDeliveryAckRef.current.add(delivKey);
                  void markMessagesDelivered(chat.id, firebaseUser.uid, [], true);
                }
              }

              if (
                !initialChatSnapshotRef.current &&
                prevSig !== msgSig &&
                isIncoming &&
                !chatCustomizationsRef.current[chat.id]?.muted &&
                !isChatInForeground(chat.id)
              ) {
                notifiedChatMsgRef.current.set(chat.id, msgSig);
                const peerUid = getDirectChatPeerUid(chat, firebaseUser.uid);
                const resolvedTitle = resolveChatDisplayTitle(chat, firebaseUser.uid, {
                  peerDirectories: peerDirectoriesRef.current,
                  participantNames: participantNamesMapRef.current[chat.id],
                  savedContactName: peerUid ? contactMap.get(peerUid) : undefined,
                  currentUserDisplayName: profileRef.current?.displayName,
                });
                if (soundAlertsEnabledRef.current) {
                  playMessageChime();
                }
                if (!document.hidden) {
                  showInAppAlert({
                    id: `msg-${chat.id}-${Date.now()}`,
                    kind: 'message',
                    title: resolvedTitle,
                    body: previewText,
                    chatId: chat.id,
                  });
                }
                if (pushEnabledRef.current) {
                  void showPushNotification(resolvedTitle, previewText, `chat-${chat.id}`, {
                    chatId: chat.id,
                  });
                }
              } else if (initialChatSnapshotRef.current && chat.lastMessageIv) {
                notifiedChatMsgRef.current.set(chat.id, msgSig);
              }
            }
          })
        );

        const unreadIncrements: Array<{ chatId: string; delta: number }> = [];
        for (const chat of loaded) {
          const isIncoming =
            Boolean(chat.lastMessageSenderId) && chat.lastMessageSenderId !== firebaseUser.uid;
          const isBackgroundOrHidden = !isChatInForeground(chat.id);
          const msgMs = chat.lastMessageAt?.toMillis?.() ?? 0;
          const readMs = lastReadAtRef.current[chat.id] || 0;
          if (isIncoming && isBackgroundOrHidden && msgMs > readMs) {
            unreadIncrements.push({
              chatId: chat.id,
              delta: initialChatSnapshotRef.current ? 0 : 1,
            });
          }
        }
        if (unreadIncrements.length > 0) {
          setUnreadCounts((prev) => {
            const next = { ...prev };
            for (const { chatId, delta } of unreadIncrements) {
              next[chatId] = Math.max(1, (next[chatId] || 0) + delta);
            }
            return next;
          });
        }

        initialChatSnapshotRef.current = false;
        roomKeysRef.current = nextKeys;
        setRoomKeys(nextKeys);
        setDecryptedPreviews((prev) => ({ ...prev, ...nextPreviews }));
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'chats');
      }
    );

    return () => unsub();
  }, [authReady, firebaseUser, isLocked, myPrivateKey, isChatInForeground, showInAppAlert]);

  // Subscribe to saved contacts
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || isLocked) return;
    const contactsQuery = query(
      collection(db, 'users', firebaseUser.uid, 'contacts'),
      where('ownerId', '==', firebaseUser.uid),
      limit(200)
    );
    const unsub = onSnapshot(
      contactsQuery,
      (snap) => {
        setContacts(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<UserContact, 'id'>),
          }))
        );
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(
          error,
          OperationType.LIST,
          `users/${firebaseUser.uid}/contacts`
        );
      }
    );
    return () => unsub();
  }, [authReady, firebaseUser, profile, isLocked]);

  // Subscribe to synced online mobile phone contacts
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || isLocked) return;
    const phoneQuery = query(
      collection(db, 'users', firebaseUser.uid, 'phoneContacts'),
      where('ownerId', '==', firebaseUser.uid),
      limit(300)
    );
    const unsub = onSnapshot(
      phoneQuery,
      (snap) => {
        setPhoneContacts(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PhoneContact, 'id'>),
          }))
        );
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(
          error,
          OperationType.LIST,
          `users/${firebaseUser.uid}/phoneContacts`
        );
      }
    );
    return () => unsub();
  }, [authReady, firebaseUser, profile, isLocked]);

  // Subscribe to archived individual messages
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || isLocked) return;
    const archivedQuery = query(
      collection(db, 'users', firebaseUser.uid, 'archivedMessages'),
      where('ownerId', '==', firebaseUser.uid),
      limit(150)
    );
    const unsub = onSnapshot(
      archivedQuery,
      (snap) => {
        setArchivedMessages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ArchivedMessage, 'id'>),
          }))
        );
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(
          error,
          OperationType.LIST,
          `users/${firebaseUser.uid}/archivedMessages`
        );
      }
    );
    return () => unsub();
  }, [authReady, firebaseUser, profile, isLocked]);

  // Subscribe to per-chat wallpaper & appearance customizations
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || isLocked) return;
    const customQuery = query(
      collection(db, 'users', firebaseUser.uid, 'chatCustomizations'),
      where('ownerId', '==', firebaseUser.uid),
      limit(100)
    );
    const unsub = onSnapshot(
      customQuery,
      (snap) => {
        const map: Record<string, ChatCustomization> = {};
        snap.docs.forEach((d) => {
          const item = { id: d.id, ...(d.data() as Omit<ChatCustomization, 'id'>) };
          map[item.chatId || d.id] = item;
        });
        setChatCustomizations(map);
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(
          error,
          OperationType.LIST,
          `users/${firebaseUser.uid}/chatCustomizations`
        );
      }
    );
    return () => unsub();
  }, [authReady, firebaseUser, profile, isLocked]);

  // Subscribe to users I follow / subscribe to + people following / subscribing to me
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || isLocked) return;
    seenFollowerStateRef.current = null;

    const followQuery = query(
      collection(db, 'userFollows'),
      where('followerUid', '==', firebaseUser.uid),
      limit(200)
    );
    const unsubFollowing = onSnapshot(
      followQuery,
      (snap) => {
        setMyFollowingEdges(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<FollowEdge, 'id'>),
          }))
        );
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'userFollows');
      }
    );

    const followersQuery = query(
      collection(db, 'userFollows'),
      where('targetUid', '==', firebaseUser.uid),
      limit(200)
    );
    const unsubFollowers = onSnapshot(
      followersQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<FollowEdge, 'id'>),
          }))
          .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
        setMyFollowersEdges(list);

        const prevKnown = seenFollowerStateRef.current;
        if (prevKnown === null) {
          seenFollowerStateRef.current = new Map(list.map((e) => [e.id, Boolean(e.subscribed)]));
          return;
        }
        const allowFollowAlert = profileRef.current?.notifyOnFollow !== false;
        for (const edge of list) {
          const hadEdge = prevKnown.has(edge.id);
          const prevSubscribed = prevKnown.get(edge.id) === true;
          prevKnown.set(edge.id, Boolean(edge.subscribed));
          if (!allowFollowAlert) continue;
          const isNewFollow = !hadEdge;
          const isNewSubscribe = (!hadEdge && edge.subscribed) || (hadEdge && !prevSubscribed && edge.subscribed);
          if (isNewFollow || isNewSubscribe) {
            const title = edge.followerName || 'Someone on ClearLine';
            const body = edge.subscribed
              ? 'Subscribed to your posts, stories & alerts'
              : 'Started following your profile';
            const alertKind = edge.subscribed ? 'subscribe' : 'follow';
            if (soundAlertsEnabledRef.current) {
              playPresenceChime('follow');
            }
            if (!document.hidden) {
              showInAppAlert({
                id: `${alertKind}-${edge.id}-${Date.now()}`,
                kind: alertKind,
                title,
                body,
                profileUid: edge.followerUid,
              });
            }
            if (pushEnabledRef.current) {
              void showPushNotification(title, body, `follow-${edge.followerUid}`, {
                profileUid: edge.followerUid,
                kind: alertKind,
              });
            }
          }
        }
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'userFollows');
      }
    );

    return () => {
      unsubFollowing();
      unsubFollowers();
    };
  }, [authReady, firebaseUser, profile?.uid, isLocked, showInAppAlert]);

  // Subscribe to live profile views on own userDirectory entry
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || isLocked) return;
    seenProfileViewCountRef.current = null;
    const viewsQuery = query(
      collection(db, 'userDirectory', firebaseUser.uid, 'profileViews'),
      where('targetUid', '==', firebaseUser.uid),
      limit(100)
    );
    const unsubViews = onSnapshot(
      viewsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ProfileViewRecord, 'id'>),
          }))
          .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
        setMyProfileViews(list);

        const prevMap = seenProfileViewCountRef.current;
        if (prevMap === null) {
          seenProfileViewCountRef.current = new Map(list.map((v) => [v.viewerUid, v.viewCount || 1]));
          return;
        }
        const allowViewAlert =
          profileRef.current?.profileViewsEnabled !== false &&
          profileRef.current?.notifyOnProfileView !== false;
        for (const view of list) {
          const prevCount = prevMap.get(view.viewerUid) || 0;
          const nextCount = view.viewCount || 1;
          prevMap.set(view.viewerUid, nextCount);
          if (!allowViewAlert) continue;
          if (nextCount > prevCount) {
            const title = `${view.viewerName} viewed your profile`;
            const body = view.viewerUsername
              ? `@${view.viewerUsername} · Tap to view profile`
              : 'Tap to inspect profile & mutual connections';
            if (soundAlertsEnabledRef.current) {
              playPresenceChime('view');
            }
            if (!document.hidden) {
              showInAppAlert({
                id: `view-${view.viewerUid}-${nextCount}-${Date.now()}`,
                kind: 'profile-view',
                title,
                body,
                profileUid: view.viewerUid,
              });
            }
            if (pushEnabledRef.current) {
              void showPushNotification(title, body, `profile-view-${view.viewerUid}`, {
                profileUid: view.viewerUid,
                kind: 'profile-view',
              });
            }
          }
        }
      },
      () => {
        // Non-fatal if profileViews index or subcollection temporarily unavailable
      }
    );
    return () => unsubViews();
  }, [authReady, firebaseUser, profile?.uid, isLocked, showInAppAlert]);

  // Subscribe to blocked users, hidden content, user's support tickets, and user's submitted reports
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || isLocked) return;

    const blockedQuery = query(
      collection(db, 'users', firebaseUser.uid, 'blockedUsers'),
      where('ownerId', '==', firebaseUser.uid),
      limit(100)
    );
    const unsubBlocked = onSnapshot(
      blockedQuery,
      (snap) => {
        setBlockedUsers(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<BlockedUser, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
        );
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(
          error,
          OperationType.LIST,
          `users/${firebaseUser.uid}/blockedUsers`
        );
      }
    );

    const hiddenQuery = query(
      collection(db, 'users', firebaseUser.uid, 'hiddenContent'),
      where('ownerId', '==', firebaseUser.uid),
      limit(100)
    );
    const unsubHidden = onSnapshot(
      hiddenQuery,
      (snap) => {
        setHiddenContentItems(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<HiddenContentItem, 'id'>) }))
            .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0))
        );
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(
          error,
          OperationType.LIST,
          `users/${firebaseUser.uid}/hiddenContent`
        );
      }
    );

    const ticketsQuery = query(
      collection(db, 'supportTickets'),
      where('authorId', '==', firebaseUser.uid),
      limit(50)
    );
    const unsubTickets = onSnapshot(
      ticketsQuery,
      (snap) => {
        setMySupportTickets(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
            .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0))
        );
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'supportTickets');
      }
    );

    const reportsQuery = query(
      collection(db, 'reports'),
      where('reporterId', '==', firebaseUser.uid),
      limit(50)
    );
    const unsubReports = onSnapshot(
      reportsQuery,
      (snap) => {
        setMyReports(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<ContentReport, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
        );
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'reports');
      }
    );

    return () => {
      unsubBlocked();
      unsubHidden();
      unsubTickets();
      unsubReports();
    };
  }, [authReady, firebaseUser, profile, isLocked]);

  const { posts: globalFeedPosts } = useGlobalFeedPosts(
    firebaseUser?.uid,
    Boolean(authReady && firebaseUser && profile && !isLocked)
  );

  // Notify when subscribed peers publish new Global Feed posts
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile || isLocked) return;
    if (seenFeedPostIdsRef.current === null) {
      if (globalFeedPosts.length > 0) {
        seenFeedPostIdsRef.current = new Set(globalFeedPosts.map((p) => p.id));
      }
      return;
    }
    const subscribedSet = new Set(
      myFollowingEdges.filter((e) => e.subscribed).map((e) => e.targetUid)
    );
    const shouldAlert = profile.notifySubscribedContent !== false;
    for (const post of globalFeedPosts) {
      if (seenFeedPostIdsRef.current.has(post.id)) continue;
      seenFeedPostIdsRef.current.add(post.id);
      if (
        !shouldAlert ||
        post.authorId === firebaseUser.uid ||
        blockedUidSet.has(post.authorId) ||
        !subscribedSet.has(post.authorId)
      ) {
        continue;
      }
      const canViewPost =
        post.audienceType === 'public' || Boolean(post.allowedUids?.includes(firebaseUser.uid));
      if (!canViewPost) continue;
      const title = `${post.authorName} shared a new post`;
      const body = post.text?.trim() || 'New photo update in Global Feed';
      if (soundAlertsEnabledRef.current) {
        playPresenceChime('follow');
      }
      if (!document.hidden) {
        showInAppAlert({
          id: `post-${post.id}`,
          kind: 'post',
          title,
          body,
          profileUid: post.authorId,
        });
      }
      if (pushEnabledRef.current) {
        void showPushNotification(title, body, `post-${post.id}`, {
          profileUid: post.authorId,
          kind: 'post',
        });
      }
    }
  }, [
    authReady,
    firebaseUser,
    profile,
    isLocked,
    globalFeedPosts,
    myFollowingEdges,
    blockedUidSet,
    showInAppAlert,
  ]);

  const visibleGlobalFeedPosts = useMemo(() => {
    const viewerUid = firebaseUser?.uid || '';
    return globalFeedPosts.filter((post) => {
      if (!post.authorId || blockedUidSet.has(post.authorId)) return false;
      if (activeHiddenKeySet.has(`post:${post.id}`)) return false;
      if (post.authorId === viewerUid) return true;
      if (post.audienceType === 'public') return true;
      return Boolean(viewerUid && post.allowedUids?.includes(viewerUid));
    });
  }, [globalFeedPosts, firebaseUser?.uid, blockedUidSet, activeHiddenKeySet]);

  const homeQuickCallPeers = useMemo(() => {
    const viewerUid = firebaseUser?.uid || '';
    return Object.values(peerDirectories)
      .filter((entry) => entry && entry.uid && entry.uid !== viewerUid && !blockedUidSet.has(entry.uid))
      .sort((a, b) => {
        const aSaved = savedContactUidSet.has(a.uid);
        const bSaved = savedContactUidSet.has(b.uid);
        const aOnline =
          canViewerSeeOnlineStatus(a, viewerUid, { isSavedContact: aSaved }) &&
          resolveEffectivePresence(a, expiryNowMs) === 'online'
            ? 1
            : 0;
        const bOnline =
          canViewerSeeOnlineStatus(b, viewerUid, { isSavedContact: bSaved }) &&
          resolveEffectivePresence(b, expiryNowMs) === 'online'
            ? 1
            : 0;
        if (aOnline !== bOnline) return bOnline - aOnline;
        if (aSaved !== bSaved) return (bSaved ? 1 : 0) - (aSaved ? 1 : 0);
        return (a.displayName || '').localeCompare(b.displayName || '');
      });
  }, [peerDirectories, firebaseUser?.uid, blockedUidSet, savedContactUidSet, expiryNowMs]);

  const watchedOrSubscribedUidSet = useMemo(() => {
    const set = new Set<string>(profile?.watchedPresenceUids || []);
    for (const edge of myFollowingEdges) {
      if (edge.subscribed && edge.targetUid) {
        set.add(edge.targetUid);
      }
    }
    return set;
  }, [profile?.watchedPresenceUids, myFollowingEdges]);

  const watchedOrSubscribedUidSetRef = useRef<Set<string>>(new Set());
  watchedOrSubscribedUidSetRef.current = watchedOrSubscribedUidSet;

  // Subscribe to peer directory entries for live online status, avatars, @usernames + participant names
  // Prioritize watched/subscribed peers first so online/offline alerts always stay live
  const peerUidListKey = useMemo(() => {
    if (!firebaseUser) return '';
    const ordered: string[] = [];
    const seen = new Set<string>();
    const addUid = (uid: string | undefined) => {
      if (!uid || uid === firebaseUser.uid || seen.has(uid)) return;
      seen.add(uid);
      ordered.push(uid);
    };
    // Always prioritize members of the currently open chat first so sender names & online status are always hydrated
    if (activeChatId) {
      const currentChat = chats.find((c) => c.id === activeChatId);
      if (currentChat) {
        for (const uid of currentChat.memberUids) addUid(uid);
      }
    }
    for (const uid of profile?.watchedPresenceUids || []) addUid(uid);
    for (const edge of myFollowingEdges) {
      if (edge.subscribed) addUid(edge.targetUid);
    }
    for (const edge of myFollowingEdges) addUid(edge.targetUid);
    for (const contact of contacts) addUid(contact.contactUid);
    for (const chat of chats) {
      for (const uid of chat.memberUids) addUid(uid);
    }
    for (const post of activeStatusPosts) addUid(post.authorId);
    for (const edge of myFollowersEdges) addUid(edge.followerUid);
    for (const view of myProfileViews) addUid(view.viewerUid);
    return ordered.slice(0, 60).sort().join(',');
  }, [
    activeChatId,
    profile?.watchedPresenceUids,
    myFollowingEdges,
    contacts,
    chats,
    activeStatusPosts,
    myFollowersEdges,
    myProfileViews,
    firebaseUser,
  ]);

  // Incrementally diff peer directory subscriptions & fire live online/offline alerts for watched/subscribed peers
  useEffect(() => {
    const activeMap = peerUnsubsRef.current;
    if (!authReady || !firebaseUser || isLocked || !peerUidListKey) {
      activeMap.forEach((u) => u());
      activeMap.clear();
      return;
    }

    const desiredUids = new Set(peerUidListKey.split(',').filter(Boolean));
    for (const [uid, unsub] of activeMap.entries()) {
      if (!desiredUids.has(uid)) {
        unsub();
        activeMap.delete(uid);
      }
    }

    for (const uid of desiredUids) {
      if (activeMap.has(uid)) continue;
      const unsub = onSnapshot(
        doc(db, 'userDirectory', uid),
        (snap) => {
          if (snap.exists()) {
            const entry = snap.data() as UserDirectoryEntry;
            const prevEff = prevPeerEffectivePresenceRef.current.get(uid);
            const result = detectPresenceTransitionAlert({
              prevPresence: prevEff,
              nextEntry: entry,
              viewerUid: firebaseUser.uid,
              isSavedContact: contactsRef.current.some((c) => c.contactUid === uid),
              isWatchedOrSubscribed: watchedOrSubscribedUidSetRef.current.has(uid),
              notifyOnOnline: profileRef.current?.notifyOnOnline !== false,
              notifyOnOffline: profileRef.current?.notifyOnOffline !== false,
              nowMs: Date.now(),
            });
            prevPeerEffectivePresenceRef.current.set(uid, result.nextEffective);

            if (result.event) {
              const throttleKey = `${uid}:${result.event}`;
              const lastAlertAt = lastPresenceAlertAtRef.current.get(throttleKey) || 0;
              if (Date.now() - lastAlertAt > 12_000) {
                lastPresenceAlertAtRef.current.set(throttleKey, Date.now());
                const cameOnline = result.event === 'came_online';
                const alertKind = cameOnline ? 'online' : 'offline';
                const title = entry.displayName || 'ClearLine Contact';
                const body = cameOnline
                  ? 'Is now Online'
                  : 'Just went Offline';
                if (soundAlertsEnabledRef.current) {
                  playPresenceChime(alertKind);
                }
                if (!document.hidden) {
                  showInAppAlert({
                    id: `presence-${uid}-${alertKind}-${Date.now()}`,
                    kind: alertKind,
                    title,
                    body,
                    profileUid: uid,
                  });
                }
                if (pushEnabledRef.current) {
                  void showPushNotification(title, body, `presence-${uid}`, {
                    profileUid: uid,
                    kind: alertKind,
                  });
                }
              }
            }

            setPeerDirectories((prev) => ({ ...prev, [uid]: entry }));
          }
        },
        () => {
          // Ignore transient directory errors for individual peers
        }
      );
      activeMap.set(uid, unsub);
    }
  }, [authReady, firebaseUser, isLocked, peerUidListKey, showInAppAlert]);

  useEffect(() => {
    return () => {
      peerUnsubsRef.current.forEach((u) => u());
      peerUnsubsRef.current.clear();
    };
  }, []);

  const participantNamesMapRef = useRef<Record<string, string[]>>({});
  const participantNamesMap = useMemo(() => {
    const map: Record<string, string[]> = {};
    const contactNameMap = new Map(contacts.map((c) => [c.contactUid, c.displayName]));
    for (const chat of chats) {
      const names: string[] = [];
      for (const uid of chat.memberUids) {
        if (uid === firebaseUser?.uid) {
          if (chat.type === 'self' && profile?.displayName) {
            names.push(profile.displayName);
          }
          continue;
        }
        const name = peerDirectories[uid]?.displayName || contactNameMap.get(uid);
        if (name) names.push(name);
      }
      map[chat.id] = names;
    }
    return map;
  }, [chats, contacts, firebaseUser?.uid, peerDirectories, profile?.displayName]);
  participantNamesMapRef.current = participantNamesMap;

  // Subscribe to active chat's real-time typing indicators
  useEffect(() => {
    if (
      !authReady ||
      !firebaseUser ||
      isLocked ||
      !activeChatId ||
      !workspaceSettings.allowTypingIndicators
    ) {
      setTypingDocs([]);
      return;
    }

    const typingQuery = query(
      collection(db, 'chats', activeChatId, 'typing'),
      where('memberUids', 'array-contains', firebaseUser.uid),
      limit(25)
    );

    const unsub = onSnapshot(
      typingQuery,
      (snap) => {
        setTypingNowMs(Date.now());
        setTypingDocs(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TypingIndicatorDoc, 'id'>),
          }))
        );
      },
      () => {
        setTypingDocs([]);
      }
    );

    return () => unsub();
  }, [authReady, firebaseUser, isLocked, activeChatId, workspaceSettings.allowTypingIndicators]);

  // Expire stale typing indicators smoothly on a 2s interval
  useEffect(() => {
    if (!typingDocs.some((d) => d.isTyping)) return;
    const timer = window.setInterval(() => {
      setTypingNowMs(Date.now());
    }, 2000);
    return () => window.clearInterval(timer);
  }, [typingDocs]);

  const activeTypingDocs = useMemo(() => {
    if (!firebaseUser) return [];
    return typingDocs.filter((docItem) => {
      if (docItem.uid === firebaseUser.uid || !docItem.isTyping) return false;
      const updatedMs = docItem.updatedAt?.toMillis?.();
      if (!updatedMs) return true;
      return typingNowMs - updatedMs < 7500;
    });
  }, [typingDocs, firebaseUser, typingNowMs]);

  const activeTypingPeers = useMemo(
    () =>
      activeTypingDocs
        .filter((docItem) => docItem.activity !== 'recording')
        .map((docItem) => docItem.displayName),
    [activeTypingDocs]
  );

  const activeRecordingPeers = useMemo(
    () =>
      activeTypingDocs
        .filter((docItem) => docItem.activity === 'recording')
        .map((docItem) => docItem.displayName),
    [activeTypingDocs]
  );

  // Subscribe to active chat's encrypted message documents (stable listener, independent of roomKey/outbox updates)
  useEffect(() => {
    if (!authReady || !firebaseUser || isLocked || !activeChatId) {
      setRawServerMsgDocs([]);
      setDecryptedServerMessages([]);
      return;
    }

    const msgQuery = query(
      collection(db, 'chats', activeChatId, 'messages'),
      where('memberUids', 'array-contains', firebaseUser.uid),
      limit(600)
    );

    let initialLoad = true;
    const unsub = onSnapshot(
      msgQuery,
      (snapshot) => {
        const docs: EncryptedMessageDoc[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<EncryptedMessageDoc, 'id'>),
        }));

        if (!initialLoad && !chatCustomizationsRef.current[activeChatId]?.muted) {
          for (const docItem of docs) {
            if (
              docItem.senderId !== firebaseUser.uid &&
              !seenMessageIdsRef.current.has(docItem.id)
            ) {
              seenMessageIdsRef.current.add(docItem.id);
              if (isChatInForeground(activeChatId) && soundAlertsEnabledRef.current) {
                playMessageChime();
              }
            }
          }
        } else {
          for (const docItem of docs) {
            seenMessageIdsRef.current.add(docItem.id);
          }
        }
        initialLoad = false;
        setRawServerMsgDocs(docs);
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, `chats/${activeChatId}/messages`);
      }
    );

    return () => unsub();
  }, [authReady, firebaseUser, isLocked, activeChatId, isChatInForeground]);

  const activeRoomKey = activeChatId ? roomKeys[activeChatId] : undefined;

  // Real-time listener on caller's member key envelope so key repairs / rotations from peer sync live
  useEffect(() => {
    if (!authReady || !firebaseUser || isLocked || !activeChatId || !myPrivateKey) return;
    let lastSig = '';
    const memberRef = doc(db, 'chats', activeChatId, 'members', firebaseUser.uid);
    const unsub = onSnapshot(
      memberRef,
      async (snap) => {
        if (!snap.exists()) return;
        const member = snap.data() as Partial<ChatMember>;
        if (!member.wrappedRoomKeyCiphertext || !member.wrappedRoomKeyIv || !member.senderPublicKeyJwk) {
          return;
        }
        const sig = `${member.wrappedRoomKeyIv}:${member.wrappedRoomKeyCiphertext}`;
        if (sig === lastSig && roomKeysRef.current[activeChatId]) return;
        lastSig = sig;
        try {
          const unwrapped = await unwrapRoomKey(
            member.wrappedRoomKeyCiphertext,
            member.wrappedRoomKeyIv,
            member.senderPublicKeyJwk,
            myPrivateKey
          );
          if (roomKeysRef.current[activeChatId]) {
            pushRoomKeyHistory(activeChatId, roomKeysRef.current[activeChatId]);
          }
          pushRoomKeyHistory(activeChatId, unwrapped);
          roomKeysRef.current = { ...roomKeysRef.current, [activeChatId]: unwrapped };
          setRoomKeys((prev) => ({ ...prev, [activeChatId]: unwrapped }));
        } catch {
          // Wait for explicit resync or key restore if envelope mismatches
        }
      },
      () => {
        // Non-fatal background member envelope listener error
      }
    );
    return () => unsub();
  }, [authReady, firebaseUser, isLocked, activeChatId, myPrivateKey, pushRoomKeyHistory]);

  useEffect(() => {
    let cancelled = false;
    if (!activeChatId || rawServerMsgDocs.length === 0) {
      setDecryptedServerMessages([]);
      return;
    }

    void (async () => {
      const cache = decryptedPayloadCacheRef.current;
      const fallbackKeys = roomKeyHistoryRef.current[activeChatId] || [];
      const decryptedList: DecryptedMessage[] = await Promise.all(
        rawServerMsgDocs.map(async (docItem) => {
          const deterministicFallbackMs =
            docItem.createdAt?.toMillis?.() ??
            parseTimestampFromClientMessageId(docItem.clientMessageId) ??
            Date.now();
          if (!activeRoomKey) {
            return {
              id: docItem.id,
              clientMessageId: docItem.clientMessageId,
              senderId: docItem.senderId,
              senderName: docItem.senderName,
              kind: docItem.kind,
              text: 'Unlocking encrypted message...',
              reactions: docItem.reactions,
              deliveredTo: docItem.deliveredTo,
              readBy: docItem.readBy,
              editCount: docItem.editCount,
              lastEditedAtMs: docItem.lastEditedAtMs,
              expiresAtMs: docItem.expiresAtMs,
              createdAtMs: deterministicFallbackMs,
              status: 'sent' as const,
            };
          }
          const cacheKey = `${activeChatId}:${docItem.id}:${docItem.ciphertext}:${docItem.iv}`;
          let payload = cache.get(cacheKey);
          if (!payload) {
            const candidateKeys = [
              activeRoomKey,
              ...fallbackKeys.filter((k) => k !== activeRoomKey),
            ];
            for (const candidateKey of candidateKeys) {
              try {
                payload = await decryptPayload(
                  candidateKey,
                  docItem.ciphertext,
                  docItem.iv
                );
                break;
              } catch {
                // Try older session key if chat was rekeyed
              }
            }
            if (payload) {
              if (cache.size >= 800) {
                const oldestKey = cache.keys().next().value;
                if (oldestKey) cache.delete(oldestKey);
              }
              cache.set(cacheKey, payload);
            } else {
              return {
                id: docItem.id,
                clientMessageId: docItem.clientMessageId,
                senderId: docItem.senderId,
                senderName: docItem.senderName,
                kind: docItem.kind,
                text: 'Unable to decrypt message with current key.',
                reactions: docItem.reactions,
                deliveredTo: docItem.deliveredTo,
                readBy: docItem.readBy,
                editCount: docItem.editCount,
                lastEditedAtMs: docItem.lastEditedAtMs,
                expiresAtMs: docItem.expiresAtMs,
                createdAtMs: deterministicFallbackMs,
                status: 'sent' as const,
                decryptionError: true,
              };
            }
          }
          const resolvedCreatedAtMs =
            docItem.createdAt?.toMillis?.() ??
            payload.clientCreatedAtMs ??
            parseTimestampFromClientMessageId(docItem.clientMessageId) ??
            Date.now();
          return {
            id: docItem.id,
            clientMessageId: docItem.clientMessageId,
            senderId: docItem.senderId,
            senderName: docItem.senderName,
            kind: docItem.kind,
            text: payload.text,
            mediaDataUrl: payload.mediaDataUrl,
            sticker: payload.sticker,
            gif: payload.gif,
            forwarded: payload.forwarded,
            mediaDurationSec: payload.mediaDurationSec,
            mediaWidth: payload.mediaWidth,
            mediaHeight: payload.mediaHeight,
            videoPosterDataUrl: payload.videoPosterDataUrl,
            waveform: payload.waveform,
            mediaMimeType: docItem.mediaMimeType,
            mediaName: docItem.mediaName,
            mediaSize: docItem.mediaSize,
            chunkCount: docItem.chunkCount,
            replyToId: docItem.replyToId,
            reactions: docItem.reactions,
            deliveredTo: docItem.deliveredTo,
            readBy: docItem.readBy,
            editCount: docItem.editCount,
            lastEditedAtMs: docItem.lastEditedAtMs,
            expiresAtMs: docItem.expiresAtMs,
            createdAtMs: resolvedCreatedAtMs,
            status: 'sent' as const,
          };
        })
      );
      if (!cancelled) {
        setDecryptedServerMessages(
          decryptedList.sort((a, b) => a.createdAtMs - b.createdAtMs)
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeChatId, rawServerMsgDocs, activeRoomKey]);

  // Real-time delivery & read receipt updates for messages in active chat
  useEffect(() => {
    if (!firebaseUser || !activeChatId || isLocked || rawServerMsgDocs.length === 0) return;
    const inForeground = isChatInForeground(activeChatId);
    const readEnabled = profile?.readReceiptsEnabled !== false;
    const incoming = rawServerMsgDocs.filter((d) => d.senderId !== firebaseUser.uid);
    if (incoming.length === 0) return;

    const undeliveredIds = incoming
      .filter(
        (d) =>
          !(d.deliveredTo || []).includes(firebaseUser.uid) &&
          !lastDeliveryAckRef.current.has(`${activeChatId}:${d.id}`)
      )
      .map((d) => d.id);

    const unreadIds =
      inForeground && readEnabled
        ? incoming
            .filter(
              (d) =>
                !(d.readBy || []).includes(firebaseUser.uid) &&
                !lastReadAckRef.current.has(`${activeChatId}:${d.id}`)
            )
            .map((d) => d.id)
        : [];

    if (unreadIds.length > 0) {
      unreadIds.slice(-25).forEach((id) => {
        lastReadAckRef.current.add(`${activeChatId}:${id}`);
        lastDeliveryAckRef.current.add(`${activeChatId}:${id}`);
      });
      void markMessagesRead(activeChatId, firebaseUser.uid, unreadIds, true);
    } else if (undeliveredIds.length > 0) {
      undeliveredIds.slice(-20).forEach((id) => {
        lastDeliveryAckRef.current.add(`${activeChatId}:${id}`);
      });
      void markMessagesDelivered(activeChatId, firebaseUser.uid, undeliveredIds, true);
    }
  }, [
    firebaseUser,
    activeChatId,
    isLocked,
    rawServerMsgDocs,
    profile?.readReceiptsEnabled,
    mobileView,
    mainTab,
    isChatInForeground,
  ]);

  const messages = useMemo(() => {
    if (!activeChatId) return [];
    const sentIds = new Set(decryptedServerMessages.map((m) => m.clientMessageId));
    const localQueued: DecryptedMessage[] = outboxItems
      .filter((item) => item.chatId === activeChatId && !sentIds.has(item.clientMessageId))
      .map((item) => {
        const failErr = failedOutboxErrors[item.id];
        return {
          id: item.clientMessageId,
          clientMessageId: item.clientMessageId,
          senderId: item.senderId,
          senderName: item.senderName,
          kind: item.kind,
          text: item.localTextPreview,
          mediaDataUrl: item.localMediaDataUrl,
          videoPosterDataUrl: item.localVideoPosterDataUrl,
          mediaDurationSec: item.localMediaDurationSec,
          mediaWidth: item.localMediaWidth,
          mediaHeight: item.localMediaHeight,
          waveform: item.localWaveform,
          sticker: item.sticker,
          gif: item.gif,
          forwarded: item.forwarded,
          mediaMimeType: item.mediaMimeType,
          mediaName: item.mediaName,
          mediaSize: item.mediaSize,
          replyToId: item.replyToId,
          expiresAtMs: item.expiresAtMs,
          createdAtMs: item.createdAtMs,
          status: failErr ? 'failed' : 'queued',
          errorMessage: failErr,
        };
      });
    return [...decryptedServerMessages, ...localQueued].sort(
      (a, b) => a.createdAtMs - b.createdAtMs
    );
  }, [activeChatId, decryptedServerMessages, outboxItems, failedOutboxErrors]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  );

  // On-demand fallback unlock when opening/reopening a chat whose key wasn't cached yet
  useEffect(() => {
    if (!activeChat || !firebaseUser?.uid || !myPrivateKey || roomKeys[activeChat.id]) return;
    let cancelled = false;
    void resolveRoomKeyForChat(activeChat, firebaseUser.uid, myPrivateKey).then((unwrapped) => {
      if (!cancelled && unwrapped) {
        roomKeysRef.current = { ...roomKeysRef.current, [activeChat.id]: unwrapped };
        setRoomKeys((prev) =>
          prev[activeChat.id] ? prev : { ...prev, [activeChat.id]: unwrapped }
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeChat, firebaseUser?.uid, myPrivateKey, roomKeys]);

  // Tick clock for expiring messages and real-time stale presence evaluation
  useEffect(() => {
    if (!authReady || !firebaseUser || isLocked) return;
    setExpiryNowMs(Date.now());
    const tick = () => {
      if (typeof document === 'undefined' || !document.hidden) {
        setExpiryNowMs(Date.now());
      }
    };
    const timer = window.setInterval(tick, 15_000);
    const onVis = () => {
      if (!document.hidden) setExpiryNowMs(Date.now());
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [authReady, firebaseUser, isLocked]);

  // Automatic real-time online / away / offline presence + 45s heartbeat
  useEffect(() => {
    if (!authReady || !firebaseUser || !profile) return;
    const uid = firebaseUser.uid;
    let lastSyncedState: UserPresence | null = null;
    let lastHeartbeatAt = 0;

    const computeDesiredPresence = (): UserPresence => {
      if (!isOnline || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return 'offline';
      }
      if (manualPresenceModeRef.current === 'offline') return 'offline';
      if (
        manualPresenceModeRef.current === 'away' ||
        isLocked ||
        (typeof document !== 'undefined' && document.hidden)
      ) {
        return 'away';
      }
      return 'online';
    };

    const syncPresence = (forceHeartbeat = false) => {
      const desired = computeDesiredPresence();
      const now = Date.now();
      setCurrentPresence((prev) => (prev === desired ? prev : desired));
      if (
        desired !== lastSyncedState ||
        (forceHeartbeat && desired === 'online' && now - lastHeartbeatAt >= 40_000)
      ) {
        lastSyncedState = desired;
        lastHeartbeatAt = now;
        void updateUserPresence(uid, desired).catch(() => undefined);
      }
    };

    syncPresence(true);

    const heartbeatTimer = window.setInterval(() => {
      if (
        manualPresenceModeRef.current === 'auto' &&
        isOnline &&
        !isLocked &&
        (typeof document === 'undefined' || !document.hidden)
      ) {
        syncPresence(true);
      }
    }, 45_000);

    const handleVisibility = () => syncPresence(true);
    const handleOnlineEvt = () => syncPresence(true);
    const handleOfflineEvt = () => {
      lastSyncedState = 'offline';
      setCurrentPresence('offline');
      void updateUserPresence(uid, 'offline').catch(() => undefined);
    };
    const handleUnload = () => {
      lastSyncedState = 'offline';
      void updateUserPresence(uid, 'offline').catch(() => undefined);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnlineEvt);
    window.addEventListener('offline', handleOfflineEvt);
    window.addEventListener('pagehide', handleUnload);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      window.clearInterval(heartbeatTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnlineEvt);
      window.removeEventListener('offline', handleOfflineEvt);
      window.removeEventListener('pagehide', handleUnload);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [authReady, firebaseUser, profile?.uid, isLocked, isOnline]);

  useEffect(() => {
    if (!isOnline || !firebaseUser || isLocked || !activeChat) return;
    const expiredDocs = rawServerMsgDocs.filter(
      (d) =>
        Boolean(d.expiresAtMs) &&
        d.expiresAtMs! <= expiryNowMs &&
        (d.senderId === firebaseUser.uid || activeChat.createdBy === firebaseUser.uid || isAdmin)
    );
    if (expiredDocs.length === 0) return;
    for (const expired of expiredDocs) {
      delete mediaChunkCacheRef.current[`${activeChat.id}:${expired.id}`];
      void deleteEncryptedMessage(activeChat.id, expired.id).catch(() => undefined);
    }
  }, [isOnline, firebaseUser, isLocked, activeChat, rawServerMsgDocs, expiryNowMs, isAdmin]);

  const visibleMessages = useMemo(() => {
    if (!activeChatId) return messages;
    const cutoff = chatCustomizations[activeChatId]?.clearedAtMs || 0;
    return messages.filter(
      (m) =>
        (cutoff <= 0 || m.createdAtMs > cutoff) &&
        (!m.expiresAtMs || m.expiresAtMs > expiryNowMs)
    );
  }, [messages, activeChatId, chatCustomizations, expiryNowMs]);

  const hasMoreMessages = visibleMessages.length > messageDisplayLimit;
  const paginatedMessages = useMemo(
    () => (hasMoreMessages ? visibleMessages.slice(-messageDisplayLimit) : visibleMessages),
    [visibleMessages, hasMoreMessages, messageDisplayLimit]
  );

  // Lazy-fetch & decrypt chunked media attachments for messages currently in viewport window with auto-retry
  useEffect(() => {
    if (!firebaseUser || !activeChatId || !roomKeys[activeChatId]) return;
    const roomKey = roomKeys[activeChatId];
    const fallbackKeys = roomKeyHistoryRef.current[activeChatId] || [];
    const candidates = paginatedMessages.filter(
      (m) =>
        (m.chunkCount || 0) > 0 &&
        !m.mediaDataUrl &&
        !mediaChunkCacheRef.current[`${activeChatId}:${m.id}`] &&
        !pendingChunkFetchRef.current.has(`${activeChatId}:${m.id}`) &&
        (chunkRetryAttemptsRef.current[`${activeChatId}:${m.id}`] || 0) < 4
    );
    if (candidates.length === 0) return;

    let cancelled = false;
    const timers: number[] = [];
    for (const msg of candidates) {
      const cacheKey = `${activeChatId}:${msg.id}`;
      pendingChunkFetchRef.current.add(cacheKey);
      void (async () => {
        let succeeded = false;
        try {
          const chunks = await fetchChatMessageChunks(activeChatId, msg.id, firebaseUser.uid);
          if (chunks.length >= (msg.chunkCount || 1) && !cancelled) {
            const candidateKeys = [roomKey, ...fallbackKeys.filter((k) => k !== roomKey)];
            let assembled: string | null = null;
            for (const candidateKey of candidateKeys) {
              try {
                assembled = await decryptMediaChunks(candidateKey, chunks);
                break;
              } catch {
                // Try historical key if message was encrypted prior to rotation
              }
            }
            if (assembled && !cancelled) {
              mediaChunkCacheRef.current[cacheKey] = assembled;
              chunkRetryAttemptsRef.current[cacheKey] = 0;
              setDecryptedChunkMedia((prev) => ({ ...prev, [cacheKey]: assembled! }));
              succeeded = true;
            }
          }
        } catch {
          // Will schedule exponential retry below
        } finally {
          pendingChunkFetchRef.current.delete(cacheKey);
          if (!succeeded && !cancelled) {
            const nextAttempt = (chunkRetryAttemptsRef.current[cacheKey] || 0) + 1;
            chunkRetryAttemptsRef.current[cacheKey] = nextAttempt;
            if (nextAttempt < 4) {
              const delayMs = nextAttempt * 2000;
              const t = window.setTimeout(() => {
                if (!cancelled) setChunkRetryNonce((n) => n + 1);
              }, delayMs);
              timers.push(t);
            }
          }
        }
      })();
    }
    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [firebaseUser, activeChatId, roomKeys, paginatedMessages, chunkRetryNonce]);

  const handleRetryMediaChunks = useCallback((messageId: string) => {
    if (!activeChatId) return;
    const cacheKey = `${activeChatId}:${messageId}`;
    chunkRetryAttemptsRef.current[cacheKey] = 0;
    pendingChunkFetchRef.current.delete(cacheKey);
    delete mediaChunkCacheRef.current[cacheKey];
    setChunkRetryNonce((n) => n + 1);
  }, [activeChatId]);

  const displayedMessages = useMemo(() => {
    if (!activeChatId) return paginatedMessages;
    return paginatedMessages.map((msg) => {
      const optReact = optimisticReactions[msg.id];
      const hasChunksToHydrate = !msg.mediaDataUrl && Boolean(msg.chunkCount && msg.chunkCount > 0);
      const cacheKey = hasChunksToHydrate ? `${activeChatId}:${msg.id}` : '';
      const hydrated = hasChunksToHydrate
        ? decryptedChunkMedia[cacheKey] || mediaChunkCacheRef.current[cacheKey]
        : undefined;
      if (!optReact && !hydrated) return msg;
      return {
        ...msg,
        ...(hydrated ? { mediaDataUrl: hydrated } : {}),
        ...(optReact ? { reactions: optReact } : {}),
      };
    });
  }, [paginatedMessages, activeChatId, decryptedChunkMedia, optimisticReactions]);

  // Subscribe to real-time mutual live location shares for active chat
  useEffect(() => {
    if (!authReady || !firebaseUser || isLocked || !activeChatId) {
      setChatLiveLocations([]);
      setLiveGpsError(null);
      return;
    }
    const unsub = subscribeChatLiveLocations(
      activeChatId,
      firebaseUser.uid,
      (shares) => setChatLiveLocations(shares),
      () => {
        setChatLiveLocations([]);
      }
    );
    return () => unsub();
  }, [authReady, firebaseUser, isLocked, activeChatId]);

  const myActiveLiveShare = useMemo(() => {
    if (!firebaseUser) return null;
    return chatLiveLocations.find((s) => s.uid === firebaseUser.uid) || null;
  }, [chatLiveLocations, firebaseUser]);

  // Real-time GPS watchPosition + auto-ping loop when user has an active live location session
  useEffect(() => {
    if (
      !firebaseUser ||
      !profile ||
      !activeChat ||
      !myActiveLiveShare ||
      myActiveLiveShare.status !== 'active'
    ) {
      setIsWatchingLiveGps(false);
      return;
    }

    if (myActiveLiveShare.expiresAtMs <= Date.now()) {
      void setLiveLocationStatus(activeChat.id, firebaseUser.uid, 'stopped');
      setIsWatchingLiveGps(false);
      return;
    }

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      return;
    }

    let cancelled = false;
    let lastPingSentAt = 0;
    const minIntervalMs = Math.max(4000, livePingIntervalSec * 1000);
    setIsWatchingLiveGps(true);

    const pushCoords = (pos: GeolocationPosition, force = false) => {
      if (cancelled) return;
      const now = Date.now();
      if (now >= myActiveLiveShare.expiresAtMs) {
        void setLiveLocationStatus(activeChat.id, firebaseUser.uid, 'stopped');
        return;
      }
      if (!force && now - lastPingSentAt < minIntervalMs) return;
      lastPingSentAt = now;
      const speedKmh =
        typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed) && pos.coords.speed >= 0
          ? Math.round(pos.coords.speed * 3.6)
          : undefined;
      const headingDeg =
        typeof pos.coords.heading === 'number' && Number.isFinite(pos.coords.heading) && pos.coords.heading >= 0
          ? Math.round(pos.coords.heading)
          : undefined;

      void startOrPingLiveLocationShare({
        chat: activeChat,
        uid: firebaseUser.uid,
        displayName: profile.displayName,
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracyMeters: pos.coords.accuracy,
        headingDeg,
        speedKmh,
        label: liveConfigRef.current.label ?? myActiveLiveShare.label,
        precisionMode: liveConfigRef.current.precisionMode || myActiveLiveShare.precisionMode,
        transportMode: liveConfigRef.current.transportMode || myActiveLiveShare.transportMode,
        durationMinutes: myActiveLiveShare.durationMinutes,
        isInitialStart: false,
      }).catch((err) => {
        if (!cancelled) {
          setLiveGpsError(err instanceof Error ? err.message : 'Unable to send live GPS update.');
        }
      });
    };

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setLiveGpsError(null);
        pushCoords(pos);
      },
      (err) => {
        if (!cancelled) {
          setLiveGpsError(err.message || 'GPS signal interrupted.');
        }
      },
      {
        enableHighAccuracy: myActiveLiveShare.precisionMode === 'exact',
        maximumAge: 5000,
        timeout: 12000,
      }
    );

    const expiryTimer = window.setInterval(() => {
      if (Date.now() >= myActiveLiveShare.expiresAtMs) {
        void setLiveLocationStatus(activeChat.id, firebaseUser.uid, 'stopped');
      }
    }, 5000);

    return () => {
      cancelled = true;
      setIsWatchingLiveGps(false);
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(expiryTimer);
    };
  }, [
    firebaseUser,
    profile,
    activeChat,
    myActiveLiveShare?.status,
    myActiveLiveShare?.expiresAtMs,
    myActiveLiveShare?.precisionMode,
    myActiveLiveShare?.transportMode,
    myActiveLiveShare?.durationMinutes,
    myActiveLiveShare?.label,
    livePingIntervalSec,
  ]);

  const archivedChatIds = profile?.archivedChatIds || [];

  const totalUnreadCount = useMemo(
    () =>
      Object.entries(unreadCounts).reduce((sum, [cid, n]) => {
        if (archivedChatIds.includes(cid)) return sum;
        return sum + (n || 0);
      }, 0),
    [unreadCounts, archivedChatIds]
  );

  const totalUnseenStatusAuthors = useMemo(() => {
    if (!firebaseUser?.uid) return 0;
    const seenAuthors = new Set<string>();
    for (const post of activeStatusPosts) {
      if (post.authorId === firebaseUser.uid) continue;
      if (!(post.viewedBy || []).includes(firebaseUser.uid)) {
        seenAuthors.add(post.authorId);
      }
    }
    return seenAuthors.size;
  }, [activeStatusPosts, firebaseUser?.uid]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title =
        totalUnreadCount > 0
          ? `(${totalUnreadCount}) ClearLine — Encrypted Messaging`
          : 'ClearLine — Encrypted Team & Personal Messaging';
    }
    const navAny = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (typeof navAny.setAppBadge === 'function' && totalUnreadCount > 0) {
      void navAny.setAppBadge(totalUnreadCount).catch(() => undefined);
    } else if (typeof navAny.clearAppBadge === 'function' && totalUnreadCount === 0) {
      void navAny.clearAppBadge().catch(() => undefined);
    }
  }, [totalUnreadCount]);

  const activeChatPeerEntry = useMemo(() => {
    if (!activeChat || activeChat.type !== 'direct' || !firebaseUser) return undefined;
    const peerUid = activeChat.memberUids.find((uid) => uid !== firebaseUser.uid);
    return peerUid ? peerDirectories[peerUid] : undefined;
  }, [activeChat, firebaseUser, peerDirectories]);

  // Self-healing key envelope sync when a peer rotates identity key across browsers
  useEffect(() => {
    if (
      !activeChat ||
      activeChat.type !== 'direct' ||
      !activeRoomKey ||
      !activeChatPeerEntry?.publicKeyJwk ||
      !myPrivateKey ||
      !myPublicKeyJwk
    ) {
      return;
    }
    const fp = activeChatPeerEntry.safetyFingerprint || activeChatPeerEntry.uid;
    const wrapSig = `${activeChat.id}:${activeChatPeerEntry.uid}:${fp}`;
    if (syncedMemberWrapRef.current.has(wrapSig)) return;
    syncedMemberWrapRef.current.add(wrapSig);
    void rewrapRoomKeyForMember({
      chatId: activeChat.id,
      roomKey: activeRoomKey,
      myPrivateKey,
      myPublicKeyJwk,
      targetMember: activeChatPeerEntry,
      memberUids: activeChat.memberUids,
      role: activeChat.createdBy === activeChatPeerEntry.uid ? 'admin' : 'member',
    });
  }, [activeChat, activeRoomKey, activeChatPeerEntry, myPrivateKey, myPublicKeyJwk]);

  const activeChatPeerStatusLabel = useMemo(() => {
    if (!activeChatPeerEntry || !firebaseUser) return undefined;
    return formatPeerLastSeenLabel(activeChatPeerEntry, firebaseUser.uid, activeLocale, expiryNowMs, {
      isSavedContact: savedContactUidSet.has(activeChatPeerEntry.uid),
    });
  }, [activeChatPeerEntry, firebaseUser, activeLocale, expiryNowMs, savedContactUidSet]);

  const ownDirectoryFallback = useMemo<UserDirectoryEntry | null>(() => {
    if (!profile || !myPublicKeyJwk) return null;
    return {
      uid: profile.uid,
      displayName: profile.displayName,
      username: profile.username,
      usernameChangeCount: profile.usernameChangeCount ?? 0,
      profileCreatedAtMs:
        typeof profile.profileCreatedAtMs === 'number'
          ? profile.profileCreatedAtMs
          : profile.createdAt?.toMillis?.(),
      bio: profile.bio,
      socialLinks: profile.socialLinks || [],
      statusMessage: profile.statusMessage,
      photoURL: profile.photoURL,
      avatarDataUrl: profile.avatarDataUrl,
      coverDataUrl: profile.coverDataUrl,
      publicKeyJwk: myPublicKeyJwk,
      safetyFingerprint: myFingerprint,
      presence: currentPresence,
      onlineVisibility: profile.onlineVisibility,
      onlineVisibleUids: profile.onlineVisibleUids,
      onlineExceptUids: profile.onlineExceptUids,
      onlineShareMode: profile.onlineShareMode,
      profileVisibility: profile.profileVisibility,
      profileVisibleUids: profile.profileVisibleUids,
      allowSearchByUsername: profile.allowSearchByUsername !== false,
      allowSearchByEmail: profile.allowSearchByEmail !== false,
      allowSearchByPhone: profile.allowSearchByPhone !== false,
      messagePermission: profile.messagePermission || 'everyone',
      callPermission: profile.callPermission || 'everyone',
      groupInvitePermission: profile.groupInvitePermission || 'everyone',
      statusVisibility: profile.statusVisibility || 'everyone',
      statusVisibleUids: profile.statusVisibleUids,
      showSafetyNumberPublicly: profile.showSafetyNumberPublicly !== false,
      profileViewsEnabled: profile.profileViewsEnabled !== false,
      verifiedBadge: myVerifiedBadge,
      updatedAt: profile.updatedAt,
    };
  }, [profile, myPublicKeyJwk, myFingerprint, currentPresence, myVerifiedBadge]);

  const voiceCall = useVoiceCall(
    firebaseUser?.uid || null,
    profile?.displayName || 'ClearLine User',
    chats,
    Boolean(profile?.pushEnabled),
    {
      resolveChatTitle: (chat) =>
        resolveChatDisplayTitle(chat, firebaseUser?.uid, {
          peerDirectories,
          participantNames: participantNamesMap[chat.id],
          currentUserDisplayName: profile?.displayName,
        }),
      onMissedCall: (info) => {
        const callLabel = info.callMode === 'video' ? 'video' : 'voice';
        showInAppAlert({
          id: `missed-${info.callId}`,
          kind: 'missed-call',
          title: `Missed ${callLabel} call`,
          body: `${info.callerName} in ${info.chatTitle}`,
          chatId: info.chatId,
        });
        if (pushEnabledRef.current) {
          void showPushNotification(
            `Missed ${callLabel} call · ${info.callerName}`,
            `Tap to open ${info.chatTitle}`,
            `missed-${info.callId}`,
            { chatId: info.chatId }
          );
        }
      },
      onCallLogged: (info) => {
        if (!firebaseUser?.uid) return;
        const peerEntry = info.peerUid ? peerDirectories[info.peerUid] : undefined;
        const next = recordCallLogEntry(firebaseUser.uid, {
          id: info.callId,
          chatId: info.chatId,
          peerUid: info.peerUid,
          peerName: peerEntry?.displayName || info.peerName || info.chatTitle,
          peerAvatarDataUrl: peerEntry?.avatarDataUrl || peerEntry?.photoURL,
          callMode: info.callMode,
          direction: info.direction,
          startedAtMs: info.startedAtMs,
        });
        setCallLogs(next);
      },
    }
  );

  const handleEnableBrowserNotifications = useCallback(async () => {
    if (!profile) return;
    const perm = await requestPushPermission();
    if (perm === 'granted') {
      await updateUserPreferences(profile.uid, { pushEnabled: true });
      setProfile((prev) => (prev ? { ...prev, pushEnabled: true } : prev));
      const sub = await registerPushSubscription();
      if (sub) {
        await savePushDeviceSubscription(profile.uid, sub);
      }
      setPeerPermissionNotice('Message & call notifications enabled.');
    } else if (perm === 'denied') {
      setPeerPermissionNotice(
        'Browser notifications were blocked. Allow notifications in browser site settings.'
      );
    }
  }, [profile]);

  const handleSignIn = async (draft?: RegistrationDraft) => {
    if (signInInFlightRef.current) return;
    signInInFlightRef.current = true;
    setAuthError(null);
    setAuthLoading(true);
    registrationDraftRef.current = draft;
    try {
      await signInWithGooglePopup();
    } catch (err) {
      registrationDraftRef.current = undefined;
      const code =
        err && typeof err === 'object' && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      const projectId = auth.app?.options?.projectId || 'configured Firebase project';

      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Domain "${host}" is not authorized for Firebase project "${projectId}". Add "${host}" under Firebase Console -> Authentication -> Settings -> Authorized domains, or connect a Firebase project under this account.`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Sign-in popup was blocked by your browser. Allow popups for this site or open the app in a new tab and try again.'
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in window was closed before completing Google login.');
      } else if (code === 'auth/web-storage-unsupported') {
        setAuthError(
          'Browser storage or third-party cookies required for Google Sign-In are blocked in this embedded view. Open the app in a new tab or allow site storage and try again.'
        );
      } else if (isFirebaseAuthPopupRaceError(err)) {
        setAuthError(
          'Google Sign-In popup was interrupted before finishing. Please click Sign in with Google again or open the app in a standalone tab.'
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          `Google Sign-In is not enabled in Firebase Authentication -> Sign-in method for "${projectId}".`
        );
      } else {
        setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
      }
    } finally {
      signInInFlightRef.current = false;
      setAuthLoading(false);
    }
  };

  const handleClearTransientCaches = useCallback(async () => {
    clearTranslationCache();
    mediaChunkCacheRef.current = {};
    decryptedPayloadCacheRef.current.clear();
    setDecryptedChunkMedia({});
    await scrubLocalDeviceData({
      wipeKeys: false,
      onClearCaches: clearTranslationCache,
    });
  }, []);

  const handleSignOut = async () => {
    if (firebaseUser) {
      await updateUserPresence(firebaseUser.uid, 'offline').catch(() => undefined);
    }
    manualPresenceModeRef.current = 'auto';
    await handleClearTransientCaches();
    resetRtcConfigCache();
    roomKeysRef.current = {};
    setRoomKeys({});
    setRawServerMsgDocs([]);
    setDecryptedServerMessages([]);
    setDecryptedPreviews({});
    await signOutAuth();
  };

  const handleSignOutAndWipeDevice = async () => {
    if (firebaseUser) {
      await updateUserPresence(firebaseUser.uid, 'offline').catch(() => undefined);
    }
    manualPresenceModeRef.current = 'auto';
    await scrubLocalDeviceData({
      wipeKeys: true,
      onClearCaches: clearTranslationCache,
    });
    resetRtcConfigCache();
    await clearAllOfflineOutbox();
    setOutboxItems([]);
    roomKeysRef.current = {};
    setRoomKeys({});
    setRawServerMsgDocs([]);
    setDecryptedServerMessages([]);
    setDecryptedPreviews({});
    mediaChunkCacheRef.current = {};
    decryptedPayloadCacheRef.current.clear();
    setDecryptedChunkMedia({});
    await signOutAuth();
  };

  const handleToggleTheme = async () => {
    const next: ThemePreference = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (firebaseUser) {
      await updateUserPreferences(firebaseUser.uid, { themePreference: next });
    }
  };

  const handleTypingActivity = useCallback(
    (isTyping: boolean, activity: TypingActivity = 'typing') => {
      if (!firebaseUser || !profile || !activeChat || activeChat.type === 'self') return;
      if (profile.typingIndicatorsEnabled === false || !workspaceSettings.allowTypingIndicators) {
        return;
      }
      void setChatTypingState(
        activeChat.id,
        firebaseUser.uid,
        profile.displayName,
        activeChat.memberUids,
        isTyping,
        activity
      );
    },
    [firebaseUser, profile, activeChat, workspaceSettings.allowTypingIndicators]
  );

  const handleSendMessage = async (input: {
    kind: MessageKind;
    text: string;
    mediaDataUrl?: string;
    mediaMimeType?: string;
    mediaName?: string;
    mediaSize?: number;
    mediaDurationSec?: number;
    mediaWidth?: number;
    mediaHeight?: number;
    videoPosterDataUrl?: string;
    waveform?: number[];
    sticker?: StickerMessageMeta;
    gif?: GifMessageMeta;
    replyToId?: string;
    forwarded?: boolean;
  }) => {
    if (!firebaseUser || !profile || !activeChat) return;
    if (!isAdmin && myAccountStatus === 'suspended') {
      throw new Error(
        myModerationNote
          ? `Your account is currently suspended: ${myModerationNote}`
          : 'Your account is currently suspended. Contact Support for assistance.'
      );
    }
    const targetChat = activeChat;
    const roomKey = roomKeys[targetChat.id] || roomKeysRef.current[targetChat.id];
    if (!roomKey) throw new Error('Encryption key not ready yet. Tap Sync Encryption Key if unlocked.');

    const nowMs = Date.now();
    const clientCreatedAtMs =
      nowMs > lastSentMsRef.current ? nowMs : lastSentMsRef.current + 1;
    lastSentMsRef.current = clientCreatedAtMs;
    const clientMessageId = createClientMessageId('m', clientCreatedAtMs);
    const safeMediaName = input.mediaName ? input.mediaName.slice(0, 128) : undefined;
    const safeMediaMime = input.mediaMimeType ? input.mediaMimeType.slice(0, 100) : undefined;
    const timerSec = targetChat.disappearingTimerSec || 0;
    const expiresAtMs = timerSec > 0 ? clientCreatedAtMs + timerSec * 1000 : undefined;
    const isVideoAttachment = Boolean(safeMediaMime?.startsWith('video/'));
    const previewLabel = expiresAtMs
      ? 'Disappearing message'
      : input.gif
      ? `GIF · ${input.gif.title}`
      : input.sticker
      ? `Sticker · ${input.sticker.label}`
      : isVideoAttachment
      ? 'Video'
      : input.kind === 'image'
      ? 'Photo'
      : input.kind === 'audio'
      ? 'Voice note'
      : input.kind === 'file'
      ? safeMediaName || 'Attachment'
      : input.text.slice(0, 120);

    const optimisticOutboxItem: OfflineOutboxItem = {
      id: clientMessageId,
      chatId: targetChat.id,
      clientMessageId,
      senderId: firebaseUser.uid,
      senderName: (profile.displayName || 'ClearLine User').slice(0, 80),
      memberUids: targetChat.memberUids,
      kind: input.kind,
      ciphertext: '',
      iv: '',
      previewCiphertext: '',
      previewIv: '',
      mediaMimeType: safeMediaMime,
      mediaName: safeMediaName,
      mediaSize:
        typeof input.mediaSize === 'number'
          ? Math.max(0, Math.min(7000000, Math.round(input.mediaSize)))
          : undefined,
      sticker: input.sticker,
      gif: input.gif,
      replyToId: input.replyToId,
      forwarded: input.forwarded,
      expiresAtMs,
      localTextPreview: input.text,
      localMediaDataUrl: input.mediaDataUrl,
      localVideoPosterDataUrl: input.videoPosterDataUrl,
      localMediaDurationSec: input.mediaDurationSec,
      localMediaWidth: input.mediaWidth,
      localMediaHeight: input.mediaHeight,
      localWaveform: input.waveform,
      createdAtMs: clientCreatedAtMs,
    };

    // Sub-frame synchronous optimistic render + tactile pop before crypto/IndexedDB/Firestore
    inFlightOptimisticRef.current.set(optimisticOutboxItem.id, optimisticOutboxItem);
    setOutboxItems((prev) => [
      ...prev.filter((x) => x.id !== optimisticOutboxItem.id),
      optimisticOutboxItem,
    ]);
    playMessageSentPop();

    const prevQueue = sendQueueByChatRef.current.get(targetChat.id) || Promise.resolve();
    const deliveryTask = prevQueue
      .catch(() => undefined)
      .then(async () => {
        try {
          const [packed, previewEncrypted] = await Promise.all([
            buildEncryptedOutboxPayload(roomKey, {
              text: input.text,
              mediaDataUrl: input.mediaDataUrl,
              sticker: input.sticker,
              gif: input.gif,
              forwarded: input.forwarded,
              clientCreatedAtMs,
              mediaDurationSec: input.mediaDurationSec,
              mediaWidth: input.mediaWidth,
              mediaHeight: input.mediaHeight,
              videoPosterDataUrl: input.videoPosterDataUrl,
              waveform: input.waveform,
            }),
            encryptPayload(roomKey, { text: previewLabel }),
          ]);

          const sealedOutboxItem: OfflineOutboxItem = {
            ...optimisticOutboxItem,
            ciphertext: packed.ciphertext,
            iv: packed.iv,
            previewCiphertext: previewEncrypted.ciphertext,
            previewIv: previewEncrypted.iv,
            chunkCount: packed.chunkCount,
            encryptedChunks: packed.encryptedChunks,
          };

          inFlightOptimisticRef.current.set(sealedOutboxItem.id, sealedOutboxItem);
          setOutboxItems((prev) =>
            prev.map((x) => (x.id === sealedOutboxItem.id ? sealedOutboxItem : x))
          );
          await enqueueOfflineMessage(sealedOutboxItem).catch(() => undefined);

          if (navigator.onLine) {
            try {
              await sendEncryptedMessageBatch(sealedOutboxItem, (completed, total) => {
                setChunkUploadProgress((prev) => ({
                  ...prev,
                  [sealedOutboxItem.clientMessageId]: { completed, total },
                }));
              });
              setFailedOutboxErrors((prev) => {
                if (!prev[sealedOutboxItem.id]) return prev;
                const copy = { ...prev };
                delete copy[sealedOutboxItem.id];
                return copy;
              });
              await removeOfflineMessage(sealedOutboxItem.id).catch(() => undefined);
              inFlightOptimisticRef.current.delete(sealedOutboxItem.id);
              setOutboxItems((prev) => prev.filter((x) => x.id !== sealedOutboxItem.id));
            } catch (err) {
              if (!isFirestoreUnavailableError(err) && navigator.onLine) {
                const msg = err instanceof Error ? err.message : 'Unable to deliver message.';
                const friendly = msg.toLowerCase().includes('permission')
                  ? 'Delivery blocked by permissions. Verify account or re-sync room key.'
                  : msg.length > 140
                  ? 'Could not upload or send this message. Tap Retry.'
                  : msg;
                setFailedOutboxErrors((prev) => ({ ...prev, [sealedOutboxItem.id]: friendly }));
                setPeerPermissionNotice(friendly);
              }
            } finally {
              setChunkUploadProgress((prev) => {
                if (!prev[sealedOutboxItem.clientMessageId]) return prev;
                const copy = { ...prev };
                delete copy[sealedOutboxItem.clientMessageId];
                return copy;
              });
            }
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Unable to encrypt message.';
          setFailedOutboxErrors((prev) => ({
            ...prev,
            [optimisticOutboxItem.id]: msg.length > 140 ? 'Encryption failed. Tap Retry.' : msg,
          }));
          setPeerPermissionNotice(msg);
        } finally {
          inFlightOptimisticRef.current.delete(optimisticOutboxItem.id);
        }
      });

    sendQueueByChatRef.current.set(targetChat.id, deliveryTask);
  };

  const handleRetryFailedMessage = useCallback(
    async (messageId: string) => {
      const target =
        outboxItems.find((x) => x.id === messageId) ||
        (await listOfflineMessages()).find((x) => x.id === messageId);
      if (!target) return;
      setFailedOutboxErrors((prev) => {
        const copy = { ...prev };
        delete copy[messageId];
        return copy;
      });
      let preparedTarget = target;
      try {
        if (!preparedTarget.ciphertext || !preparedTarget.iv) {
          const roomKey = roomKeys[preparedTarget.chatId] || roomKeysRef.current[preparedTarget.chatId];
          if (!roomKey) {
            throw new Error('Encryption key not ready yet. Tap Sync Encryption Key if unlocked.');
          }
          const isVideoAttachment = Boolean(preparedTarget.mediaMimeType?.startsWith('video/'));
          const previewLabel = preparedTarget.expiresAtMs
            ? 'Disappearing message'
            : preparedTarget.gif
            ? `GIF · ${preparedTarget.gif.title}`
            : preparedTarget.sticker
            ? `Sticker · ${preparedTarget.sticker.label}`
            : isVideoAttachment
            ? 'Video'
            : preparedTarget.kind === 'image'
            ? 'Photo'
            : preparedTarget.kind === 'audio'
            ? 'Voice note'
            : preparedTarget.kind === 'file'
            ? preparedTarget.mediaName || 'Attachment'
            : (preparedTarget.localTextPreview || '').slice(0, 120);
          const [packed, previewEncrypted] = await Promise.all([
            buildEncryptedOutboxPayload(roomKey, {
              text: preparedTarget.localTextPreview || '',
              mediaDataUrl: preparedTarget.localMediaDataUrl,
              sticker: preparedTarget.sticker,
              gif: preparedTarget.gif,
              forwarded: preparedTarget.forwarded,
              clientCreatedAtMs: preparedTarget.createdAtMs,
              mediaDurationSec: preparedTarget.localMediaDurationSec,
              mediaWidth: preparedTarget.localMediaWidth,
              mediaHeight: preparedTarget.localMediaHeight,
              videoPosterDataUrl: preparedTarget.localVideoPosterDataUrl,
              waveform: preparedTarget.localWaveform,
            }),
            encryptPayload(roomKey, { text: previewLabel }),
          ]);
          preparedTarget = {
            ...preparedTarget,
            ciphertext: packed.ciphertext,
            iv: packed.iv,
            previewCiphertext: previewEncrypted.ciphertext,
            previewIv: previewEncrypted.iv,
            chunkCount: packed.chunkCount,
            encryptedChunks: packed.encryptedChunks,
          };
          setOutboxItems((prev) =>
            prev.map((x) => (x.id === preparedTarget.id ? preparedTarget : x))
          );
          await enqueueOfflineMessage(preparedTarget).catch(() => undefined);
        }

        await sendEncryptedMessageBatch(preparedTarget, (completed, total) => {
          setChunkUploadProgress((prev) => ({
            ...prev,
            [preparedTarget.clientMessageId]: { completed, total },
          }));
        });
        await removeOfflineMessage(preparedTarget.id).catch(() => undefined);
        inFlightOptimisticRef.current.delete(preparedTarget.id);
        await refreshOutbox();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Retry failed.';
        const friendly = msg.length > 140 ? 'Retry failed. Check connection and try again.' : msg;
        setFailedOutboxErrors((prev) => ({ ...prev, [messageId]: friendly }));
        setPeerPermissionNotice(friendly);
      } finally {
        setChunkUploadProgress((prev) => {
          if (!prev[preparedTarget.clientMessageId]) return prev;
          const copy = { ...prev };
          delete copy[preparedTarget.clientMessageId];
          return copy;
        });
      }
    },
    [outboxItems, refreshOutbox, roomKeys]
  );

  const handleDismissFailedMessage = useCallback(
    async (messageId: string) => {
      inFlightOptimisticRef.current.delete(messageId);
      await removeOfflineMessage(messageId).catch(() => undefined);
      setFailedOutboxErrors((prev) => {
        if (!prev[messageId]) return prev;
        const copy = { ...prev };
        delete copy[messageId];
        return copy;
      });
      setOutboxItems((prev) => prev.filter((x) => x.id !== messageId));
    },
    []
  );

  const handleResyncChatKey = useCallback(async () => {
    if (!activeChat || !firebaseUser || !myPrivateKey || !myPublicKeyJwk) return;
    let unlocked = await resolveRoomKeyForChat(activeChat, firebaseUser.uid, myPrivateKey);
    if (!unlocked && activeChat.type === 'direct') {
      unlocked = await resyncDirectChatRoomKey({
        chat: activeChat,
        me: firebaseUser,
        myPrivateKey,
        myPublicKeyJwk,
        peer: activeChatPeerEntry,
      });
      setPeerPermissionNotice('Encryption key synchronized cleanly with your contact.');
    } else if (unlocked) {
      setPeerPermissionNotice('Chat encryption key unlocked.');
    }
    if (unlocked) {
      roomKeysRef.current = { ...roomKeysRef.current, [activeChat.id]: unlocked };
      setRoomKeys((prev) => ({ ...prev, [activeChat.id]: unlocked! }));
    } else {
      setPeerPermissionNotice('Could not unlock room key automatically. Restore your key backup if needed.');
    }
  }, [activeChat, firebaseUser, myPrivateKey, myPublicKeyJwk, activeChatPeerEntry]);

  const handleToggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      if (!activeChat || !firebaseUser) return;
      const safeEmoji = emoji.trim().slice(0, 12);
      if (!safeEmoji) return;
      const baseMsg = messages.find((m) => m.id === messageId);
      const currentMap: Record<string, string[]> = {
        ...(optimisticReactions[messageId] || baseMsg?.reactions || {}),
      };
      const existingList = Array.isArray(currentMap[safeEmoji]) ? currentMap[safeEmoji] : [];
      const hasReacted = existingList.includes(firebaseUser.uid);
      const nextList = hasReacted
        ? existingList.filter((id) => id !== firebaseUser.uid)
        : [...existingList, firebaseUser.uid];
      if (nextList.length === 0) {
        delete currentMap[safeEmoji];
      } else {
        if (!currentMap[safeEmoji] && Object.keys(currentMap).length >= 16) {
          setPeerPermissionNotice('Maximum of 16 reaction emojis per message reached.');
          return;
        }
        currentMap[safeEmoji] = nextList;
      }

      setOptimisticReactions((prev) => ({ ...prev, [messageId]: currentMap }));
      try {
        await toggleMessageReaction(activeChat.id, messageId, firebaseUser.uid, safeEmoji);
        setOptimisticReactions((prev) => {
          if (!prev[messageId]) return prev;
          const copy = { ...prev };
          delete copy[messageId];
          return copy;
        });
      } catch (err) {
        setOptimisticReactions((prev) => {
          if (!prev[messageId]) return prev;
          const copy = { ...prev };
          delete copy[messageId];
          return copy;
        });
        setPeerPermissionNotice(
          err instanceof Error && err.message.includes('16')
            ? err.message
            : 'Unable to save reaction right now.'
        );
      }
    },
    [activeChat, firebaseUser, messages, optimisticReactions]
  );

  const handleScheduleMessage = async (input: {
    kind: MessageKind;
    text: string;
    replyToId?: string;
    scheduledForMs: number;
  }) => {
    if (!firebaseUser || !profile || !activeChat) return;
    const roomKey = roomKeys[activeChat.id];
    if (!roomKey) throw new Error('Encryption key not ready yet.');

    const clientMessageId = createClientMessageId('m');
    const encrypted = await encryptPayload(roomKey, { text: input.text });
    const previewEncrypted = await encryptPayload(roomKey, { text: input.text.slice(0, 120) });
    const resolvedTitle = resolveChatDisplayTitle(activeChat, firebaseUser.uid, {
      peerDirectories,
      participantNames: participantNamesMap[activeChat.id],
      currentUserDisplayName: profile.displayName,
    });

    await createScheduledMessage({
      ownerId: firebaseUser.uid,
      ownerName: profile.displayName,
      chatId: activeChat.id,
      chatTitle: resolvedTitle,
      memberUids: activeChat.memberUids,
      kind: input.kind,
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
      previewCiphertext: previewEncrypted.ciphertext,
      previewIv: previewEncrypted.iv,
      replyToId: input.replyToId,
      clientMessageId,
      scheduledForMs: input.scheduledForMs,
    });
  };

  const handleConfirmForwardMessages = async (
    message: DecryptedMessage,
    targetChatIds: string[]
  ) => {
    if (!firebaseUser || !profile || !myPrivateKey) return;
    for (const targetChatId of targetChatIds) {
      const targetChat = chats.find((c) => c.id === targetChatId);
      if (!targetChat) continue;

      let roomKey: CryptoKey | null | undefined = roomKeysRef.current[targetChatId];
      if (!roomKey) {
        roomKey = await resolveRoomKeyForChat(targetChat, firebaseUser.uid, myPrivateKey);
        if (roomKey) {
          roomKeysRef.current = { ...roomKeysRef.current, [targetChatId]: roomKey };
          setRoomKeys((prev) => ({ ...prev, [targetChatId]: roomKey! }));
        }
      }
      if (!roomKey) {
        const targetLabel = resolveChatDisplayTitle(targetChat, firebaseUser.uid, {
          peerDirectories,
          participantNames: participantNamesMap[targetChat.id],
          currentUserDisplayName: profile.displayName,
        });
        throw new Error(`Unable to unwrap encryption key for "${targetLabel}".`);
      }

      const clientCreatedAtMs = Date.now();
      const clientMessageId = createClientMessageId('fwd', clientCreatedAtMs);
      const packed = await buildEncryptedOutboxPayload(roomKey, {
        text: message.text,
        mediaDataUrl: message.mediaDataUrl,
        sticker: message.sticker,
        gif: message.gif,
        forwarded: true,
        clientCreatedAtMs,
        mediaDurationSec: message.mediaDurationSec,
        mediaWidth: message.mediaWidth,
        mediaHeight: message.mediaHeight,
        videoPosterDataUrl: message.videoPosterDataUrl,
        waveform: message.waveform,
      });
      const safeMediaName = message.mediaName ? message.mediaName.slice(0, 128) : undefined;
      const safeMediaMime = message.mediaMimeType ? message.mediaMimeType.slice(0, 100) : undefined;
      const previewLabel = message.gif
        ? `Forwarded GIF · ${message.gif.title}`
        : message.sticker
        ? `Forwarded sticker · ${message.sticker.label}`
        : message.kind === 'image'
        ? 'Forwarded photo'
        : message.kind === 'audio'
        ? 'Forwarded voice note'
        : message.kind === 'file'
        ? `Forwarded: ${safeMediaName || 'Attachment'}`
        : `Forwarded: ${message.text.slice(0, 100)}`;
      const previewEncrypted = await encryptPayload(roomKey, { text: previewLabel });

      const outboxItem: OfflineOutboxItem = {
        id: clientMessageId,
        chatId: targetChat.id,
        clientMessageId,
        senderId: firebaseUser.uid,
        senderName: (profile.displayName || 'ClearLine User').slice(0, 80),
        memberUids: targetChat.memberUids,
        kind: message.kind,
        ciphertext: packed.ciphertext,
        iv: packed.iv,
        previewCiphertext: previewEncrypted.ciphertext,
        previewIv: previewEncrypted.iv,
        mediaMimeType: safeMediaMime,
        mediaName: safeMediaName,
        mediaSize:
          typeof message.mediaSize === 'number'
            ? Math.max(0, Math.min(7000000, Math.round(message.mediaSize)))
            : undefined,
        chunkCount: packed.chunkCount,
        encryptedChunks: packed.encryptedChunks,
        sticker: message.sticker,
        gif: message.gif,
        forwarded: true,
        localTextPreview: message.text,
        localMediaDataUrl: message.mediaDataUrl,
        localVideoPosterDataUrl: message.videoPosterDataUrl,
        localMediaDurationSec: message.mediaDurationSec,
        localMediaWidth: message.mediaWidth,
        localMediaHeight: message.mediaHeight,
        localWaveform: message.waveform,
        createdAtMs: clientCreatedAtMs,
      };

      await enqueueOfflineMessage(outboxItem);
      if (navigator.onLine) {
        try {
          await sendEncryptedMessageBatch(outboxItem);
          await removeOfflineMessage(outboxItem.id);
        } catch {
          // Keeps item safely in offline outbox
        }
      }
    }
    await refreshOutbox();
    if (targetChatIds.length === 1) {
      setActiveChatId(targetChatIds[0]);
      setMainTab('chats');
      setMobileView('chat');
    }
  };

  const handleForwardExternalToChat = (input: {
    senderName: string;
    kind: 'text' | 'image';
    text: string;
    mediaDataUrl?: string;
    mediaName?: string;
  }) => {
    const ts = Date.now();
    setForwardTargetMessage({
      id: `ext_${ts.toString(36)}`,
      clientMessageId: `ext_cli_${ts.toString(36)}`,
      senderId: firebaseUser?.uid || 'external',
      senderName: input.senderName,
      kind: input.kind,
      text: input.text,
      mediaDataUrl: input.mediaDataUrl,
      mediaName: input.mediaName,
      createdAtMs: ts,
      status: 'sent',
      forwarded: true,
    });
  };

  const handleToggleArchiveChat = async (chatId: string) => {
    if (!profile) return;
    const nextIds = await toggleArchiveChat(profile.uid, chatId, profile.archivedChatIds || []);
    setProfile((prev) => (prev ? { ...prev, archivedChatIds: nextIds } : prev));
  };

  const handleArchiveMessage = async (msg: DecryptedMessage) => {
    if (!profile || !activeChat) return;
    const resolvedTitle = resolveChatDisplayTitle(activeChat, profile.uid, {
      peerDirectories,
      participantNames: participantNamesMap[activeChat.id],
      currentUserDisplayName: profile.displayName,
    });
    await archiveIndividualMessage(profile.uid, activeChat.id, resolvedTitle, msg);
  };

  const handleStartDirectChat = async (peer: UserDirectoryEntry) => {
    if (!firebaseUser || !myPrivateKey || !myPublicKeyJwk) return;
    const existingDirect = chats.find(
      (c) =>
        c.type === 'direct' &&
        c.memberUids.includes(firebaseUser.uid) &&
        c.memberUids.includes(peer.uid)
    );
    if (!existingDirect && peer.uid !== firebaseUser.uid) {
      const check = await verifyDirectChatPermission(
        firebaseUser.uid,
        peer,
        savedContactUidSet.has(peer.uid)
      );
      if (!check.allowed) {
        const msg = check.reason || `${peer.displayName} restricts direct messages.`;
        setPeerPermissionNotice(msg);
        throw new Error(msg);
      }
    }
    await saveUserContact(firebaseUser.uid, peer, false);
    const chatId = await createEncryptedDirectChat(
      firebaseUser,
      myPrivateKey,
      myPublicKeyJwk,
      peer
    );
    setActiveChatId(chatId);
    setMainTab('chats');
    setMobileView('chat');
  };

  const handleStartCall = (chat: ChatRoom, mode: CallMode) => {
    if (!firebaseUser) return;
    if (chat.type === 'direct') {
      const peerUid = chat.memberUids.find((uid) => uid !== firebaseUser.uid);
      const peerEntry = peerUid ? peerDirectories[peerUid] : undefined;
      const callCheck = canViewerCallUser(peerEntry, firebaseUser.uid, {
        isSavedContact: Boolean(peerUid && savedContactUidSet.has(peerUid)),
      });
      if (!callCheck.allowed) {
        setPeerPermissionNotice(callCheck.reason || 'This user restricts incoming calls.');
        return;
      }
    }
    void voiceCall.startCall(chat, mode);
  };

  const handleStartDirectCallFromProfile = async (
    peer: UserDirectoryEntry,
    mode: CallMode
  ) => {
    if (!firebaseUser || !myPrivateKey || !myPublicKeyJwk) return;
    const callCheck = canViewerCallUser(peer, firebaseUser.uid, {
      isSavedContact: savedContactUidSet.has(peer.uid),
    });
    if (!callCheck.allowed) {
      const msg = callCheck.reason || 'This user restricts incoming calls.';
      setPeerPermissionNotice(msg);
      throw new Error(msg);
    }
    await handleStartDirectChat(peer);
    const sorted = [firebaseUser.uid, peer.uid].sort();
    const candidateChat = chats.find(
      (c) =>
        c.type === 'direct' &&
        c.memberUids.includes(firebaseUser.uid) &&
        c.memberUids.includes(peer.uid)
    );
    const targetRoom: ChatRoom = candidateChat || {
      id: `dm_${sorted[0]}_${sorted[1]}`.slice(0, 120),
      type: 'direct',
      title: peer.displayName,
      createdBy: firebaseUser.uid,
      memberUids: [firebaseUser.uid, peer.uid],
      createdAt: peer.updatedAt,
      updatedAt: peer.updatedAt,
    };
    void voiceCall.startCall(targetRoom, mode);
  };

  const handleReplyToStatus = async (statusPost: StatusPost, replyText: string) => {
    if (!firebaseUser || !profile || !myPrivateKey || !myPublicKeyJwk) return;
    const peer =
      peerDirectories[statusPost.authorId] ||
      (await lookupUserByEmailOrUid(statusPost.authorId, {
        viewerUid: firebaseUser.uid,
        bypassPrivacy: true,
      }));
    if (!peer) {
      throw new Error('Author key directory entry is unavailable.');
    }

    const existingDirect = chats.find(
      (c) =>
        c.type === 'direct' &&
        c.memberUids.includes(firebaseUser.uid) &&
        c.memberUids.includes(peer.uid)
    );
    if (!existingDirect) {
      const check = await verifyDirectChatPermission(
        firebaseUser.uid,
        peer,
        savedContactUidSet.has(peer.uid)
      );
      if (!check.allowed) {
        throw new Error(check.reason || 'Messaging is restricted by this user.');
      }
    }

    const chatId = await createEncryptedDirectChat(
      firebaseUser,
      myPrivateKey,
      myPublicKeyJwk,
      peer
    );
    let roomKey: CryptoKey | null | undefined = roomKeysRef.current[chatId];
    if (!roomKey) {
      const chatObj = existingDirect || {
        id: chatId,
        type: 'direct' as const,
        title: peer.displayName,
        createdBy: firebaseUser.uid,
        memberUids: [firebaseUser.uid, peer.uid],
        createdAt: peer.updatedAt,
        updatedAt: peer.updatedAt,
      };
      roomKey = await resolveRoomKeyForChat(chatObj, firebaseUser.uid, myPrivateKey);
      if (roomKey) {
        roomKeysRef.current = { ...roomKeysRef.current, [chatId]: roomKey };
        setRoomKeys((prev) => ({ ...prev, [chatId]: roomKey! }));
      }
    }
    if (!roomKey) {
      throw new Error('Could not unwrap room encryption key for reply.');
    }

    const snippet = statusPost.text
      ? statusPost.text.slice(0, 60)
      : statusPost.kind === 'video'
      ? 'Video status'
      : 'Photo status';
    const fullText = `[Reply to status: "${snippet}"]\n${replyText}`;
    const clientMessageId = createClientMessageId('m');
    const encrypted = await encryptPayload(roomKey, { text: fullText });
    const previewEncrypted = await encryptPayload(roomKey, { text: replyText.slice(0, 120) });

    const outboxItem: OfflineOutboxItem = {
      id: clientMessageId,
      chatId,
      clientMessageId,
      senderId: firebaseUser.uid,
      senderName: profile.displayName,
      memberUids: [firebaseUser.uid, peer.uid],
      kind: 'text',
      ciphertext: encrypted.ciphertext,
      iv: encrypted.iv,
      previewCiphertext: previewEncrypted.ciphertext,
      previewIv: previewEncrypted.iv,
      localTextPreview: fullText,
      createdAtMs: Date.now(),
    };

    await enqueueOfflineMessage(outboxItem);
    if (navigator.onLine) {
      try {
        await sendEncryptedMessageBatch(outboxItem);
        await removeOfflineMessage(outboxItem.id);
      } catch {
        // Remains in outbox
      }
    }
    await refreshOutbox();
  };

  const handleCreateGroupAndReturnId = async (
    title: string,
    peers: UserDirectoryEntry[]
  ): Promise<string> => {
    if (!firebaseUser || !myPrivateKey || !myPublicKeyJwk) {
      throw new Error('Encrypted identity not ready.');
    }
    await Promise.all(peers.map((p) => saveUserContact(firebaseUser.uid, p, false)));
    return createEncryptedGroupChat(
      firebaseUser,
      myPrivateKey,
      myPublicKeyJwk,
      title,
      peers,
      workspaceSettings.maxGroupMembers
    );
  };

  const handleStartGroupChat = async (title: string, peers: UserDirectoryEntry[]) => {
    const chatId = await handleCreateGroupAndReturnId(title, peers);
    setActiveChatId(chatId);
    setMainTab('chats');
    setMobileView('chat');
  };

  const handleOpenSelfSync = async () => {
    if (!firebaseUser || !myPrivateKey || !myPublicKeyJwk) return;
    const chatId = await createSelfSyncRoom(firebaseUser, myPrivateKey, myPublicKeyJwk);
    setActiveChatId(chatId);
    setMainTab('chats');
    setMobileView('chat');
  };

  const handleSaveProfile = async (updates: {
    displayName: string;
    username: string;
    bio: string;
    socialLinks?: import('./types/chat').SocialProfileLink[];
    statusMessage: string;
    phoneNumber: string;
    locale: string;
    presence: UserPresence;
    onlineVisibility: OnlineVisibility;
    onlineVisibleUids: string[];
    onlineExceptUids?: string[];
    onlineShareMode?: OnlineShareMode;
    profileVisibility: ProfileVisibility;
    profileVisibleUids: string[];
    avatarDataUrl: string | null;
    coverDataUrl: string | null;
    photoFrameId?: string | null;
    photoFrameExpiresAtMs?: number | null;
    typingIndicatorsEnabled: boolean;
    readReceiptsEnabled: boolean;
    allowSearchByUsername: boolean;
    allowSearchByEmail: boolean;
    allowSearchByPhone: boolean;
    messagePermission: MessagePermission;
    callPermission: CallPermission;
    groupInvitePermission: GroupInvitePermission;
    statusVisibility: StatusVisibility;
    statusVisibleUids: string[];
    showSafetyNumberPublicly: boolean;
    profileViewsEnabled?: boolean;
    notifyOnFollow?: boolean;
    notifyOnOnline?: boolean;
    notifyOnOffline?: boolean;
    notifySubscribedContent?: boolean;
    notifyOnProfileView?: boolean;
    watchedPresenceUids?: string[];
  }) => {
    if (!profile) return;
    const nextOnlineExceptUids = updates.onlineExceptUids ?? profile.onlineExceptUids ?? [];
    const nextOnlineShareMode =
      updates.onlineShareMode ?? profile.onlineShareMode ?? 'same_as_last_seen';
    const result = await updateUserProfileAndDirectory(profile.uid, profile.email, myFingerprint, {
      displayName: updates.displayName,
      username: updates.username,
      previousUsername: profile.username || '',
      previousUsernameChangeCount: profile.usernameChangeCount ?? 0,
      bio: updates.bio,
      socialLinks: updates.socialLinks,
      statusMessage: updates.statusMessage,
      locale: updates.locale,
      presence: updates.presence,
      onlineVisibility: updates.onlineVisibility,
      onlineVisibleUids: updates.onlineVisibleUids,
      onlineExceptUids: nextOnlineExceptUids,
      onlineShareMode: nextOnlineShareMode,
      profileVisibility: updates.profileVisibility,
      profileVisibleUids: updates.profileVisibleUids,
      avatarDataUrl: updates.avatarDataUrl,
      coverDataUrl: updates.coverDataUrl,
      ...(updates.photoFrameId !== undefined
        ? {
            photoFrameId: updates.photoFrameId,
            photoFrameExpiresAtMs: updates.photoFrameExpiresAtMs ?? null,
          }
        : {}),
      phoneNumber: updates.phoneNumber,
      previousPhoneNumber: profile.phoneNumber || '',
      typingIndicatorsEnabled: updates.typingIndicatorsEnabled,
      readReceiptsEnabled: updates.readReceiptsEnabled,
      allowSearchByUsername: updates.allowSearchByUsername,
      allowSearchByEmail: updates.allowSearchByEmail,
      allowSearchByPhone: updates.allowSearchByPhone,
      messagePermission: updates.messagePermission,
      callPermission: updates.callPermission,
      groupInvitePermission: updates.groupInvitePermission,
      statusVisibility: updates.statusVisibility,
      statusVisibleUids: updates.statusVisibleUids,
      showSafetyNumberPublicly: updates.showSafetyNumberPublicly,
      profileViewsEnabled: updates.profileViewsEnabled ?? profile.profileViewsEnabled ?? true,
      notifyOnFollow: updates.notifyOnFollow ?? profile.notifyOnFollow ?? true,
      notifyOnOnline: updates.notifyOnOnline ?? profile.notifyOnOnline ?? true,
      notifyOnOffline: updates.notifyOnOffline ?? profile.notifyOnOffline ?? true,
      notifySubscribedContent:
        updates.notifySubscribedContent ?? profile.notifySubscribedContent ?? true,
      notifyOnProfileView: updates.notifyOnProfileView ?? profile.notifyOnProfileView ?? true,
      watchedPresenceUids: updates.watchedPresenceUids ?? profile.watchedPresenceUids ?? [],
    });
    const normalizedPhone = updates.phoneNumber ? normalizePhoneNumber(updates.phoneNumber) : '';
    manualPresenceModeRef.current =
      updates.presence === 'offline'
        ? 'offline'
        : updates.presence === 'away'
        ? 'away'
        : 'auto';
    setCurrentPresence(updates.presence);
    setProfile((prev) =>
      prev
        ? {
            ...prev,
            displayName: updates.displayName,
            username: result.normalizedUsername,
            usernameChangeCount: result.usernameChangeCount,
            bio: updates.bio || undefined,
            socialLinks: updates.socialLinks ?? prev.socialLinks,
            statusMessage: updates.statusMessage,
            phoneNumber: normalizedPhone,
            locale: updates.locale,
            onlineVisibility: updates.onlineVisibility,
            onlineVisibleUids: updates.onlineVisibleUids,
            onlineExceptUids: nextOnlineExceptUids,
            onlineShareMode: nextOnlineShareMode,
            profileVisibility: updates.profileVisibility,
            profileVisibleUids: updates.profileVisibleUids,
            avatarDataUrl: updates.avatarDataUrl || undefined,
            coverDataUrl: updates.coverDataUrl || undefined,
            photoFrameId:
              updates.photoFrameId !== undefined
                ? updates.photoFrameId || undefined
                : prev.photoFrameId,
            photoFrameExpiresAtMs:
              updates.photoFrameId !== undefined
                ? updates.photoFrameId && typeof updates.photoFrameExpiresAtMs === 'number'
                  ? updates.photoFrameExpiresAtMs
                  : undefined
                : prev.photoFrameExpiresAtMs,
            typingIndicatorsEnabled: updates.typingIndicatorsEnabled,
            readReceiptsEnabled: updates.readReceiptsEnabled,
            allowSearchByUsername: updates.allowSearchByUsername,
            allowSearchByEmail: updates.allowSearchByEmail,
            allowSearchByPhone: updates.allowSearchByPhone,
            messagePermission: updates.messagePermission,
            callPermission: updates.callPermission,
            groupInvitePermission: updates.groupInvitePermission,
            statusVisibility: updates.statusVisibility,
            statusVisibleUids: updates.statusVisibleUids,
            showSafetyNumberPublicly: updates.showSafetyNumberPublicly,
            profileViewsEnabled: updates.profileViewsEnabled ?? prev.profileViewsEnabled ?? true,
            notifyOnFollow: updates.notifyOnFollow ?? prev.notifyOnFollow ?? true,
            notifyOnOnline: updates.notifyOnOnline ?? prev.notifyOnOnline ?? true,
            notifyOnOffline: updates.notifyOnOffline ?? prev.notifyOnOffline ?? true,
            notifySubscribedContent:
              updates.notifySubscribedContent ?? prev.notifySubscribedContent ?? true,
            notifyOnProfileView: updates.notifyOnProfileView ?? prev.notifyOnProfileView ?? true,
            watchedPresenceUids: updates.watchedPresenceUids ?? prev.watchedPresenceUids ?? [],
          }
        : prev
    );
    setPeerDirectories((prev) => {
      const existingSelf = prev[profile.uid] || ownDirectoryFallback;
      if (!existingSelf) return prev;
      return {
        ...prev,
        [profile.uid]: {
          ...existingSelf,
          displayName: updates.displayName,
          username: result.normalizedUsername,
          usernameChangeCount: result.usernameChangeCount,
          bio: updates.bio || '',
          socialLinks: updates.socialLinks ?? existingSelf.socialLinks ?? [],
          statusMessage: updates.statusMessage,
          presence: updates.presence,
          onlineVisibility: updates.onlineVisibility,
          onlineVisibleUids: updates.onlineVisibleUids,
          onlineExceptUids: nextOnlineExceptUids,
          onlineShareMode: nextOnlineShareMode,
          profileVisibility: updates.profileVisibility,
          profileVisibleUids: updates.profileVisibleUids,
          avatarDataUrl: updates.avatarDataUrl || undefined,
          coverDataUrl: updates.coverDataUrl || undefined,
          photoFrameId:
            updates.photoFrameId !== undefined
              ? updates.photoFrameId || undefined
              : existingSelf.photoFrameId,
          photoFrameExpiresAtMs:
            updates.photoFrameId !== undefined
              ? updates.photoFrameId && typeof updates.photoFrameExpiresAtMs === 'number'
                ? updates.photoFrameExpiresAtMs
                : undefined
              : existingSelf.photoFrameExpiresAtMs,
          allowSearchByUsername: updates.allowSearchByUsername,
          allowSearchByEmail: updates.allowSearchByEmail,
          allowSearchByPhone: updates.allowSearchByPhone,
          messagePermission: updates.messagePermission,
          callPermission: updates.callPermission,
          groupInvitePermission: updates.groupInvitePermission,
          statusVisibility: updates.statusVisibility,
          statusVisibleUids: updates.statusVisibleUids,
          showSafetyNumberPublicly: updates.showSafetyNumberPublicly,
          profileViewsEnabled: updates.profileViewsEnabled ?? existingSelf.profileViewsEnabled ?? true,
        },
      };
    });
    setPeerPermissionNotice('Profile, privacy & alert changes saved.');
  };

  const handleUpdateNotificationPrefs = useCallback(
    async (
      patch: Partial<
        Pick<
          UserPrivateProfile,
          | 'profileViewsEnabled'
          | 'notifyOnFollow'
          | 'notifyOnOnline'
          | 'notifyOnOffline'
          | 'notifySubscribedContent'
          | 'notifyOnProfileView'
          | 'watchedPresenceUids'
        >
      >
    ) => {
      if (!profile) return;
      await updateUserPreferences(profile.uid, patch);
      setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
    },
    [profile]
  );

  const handleToggleWatchPeerPresence = useCallback(
    async (targetUid: string, targetName?: string) => {
      if (!profile || !targetUid || targetUid === profile.uid) return;
      const curr = profile.watchedPresenceUids || [];
      const exists = curr.includes(targetUid);
      const next = exists
        ? curr.filter((id) => id !== targetUid)
        : Array.from(new Set([...curr, targetUid])).slice(0, 100);
      await updateUserPreferences(profile.uid, { watchedPresenceUids: next });
      setProfile((prev) => (prev ? { ...prev, watchedPresenceUids: next } : prev));
      setPeerPermissionNotice(
        exists
          ? `Online & offline alerts paused for ${targetName || 'this contact'}.`
          : `You will get live Online & Offline alerts for ${targetName || 'this contact'}.`
      );
    },
    [profile]
  );

  const handleQuickSwitchOwnPresence = useCallback(
    async (nextPresence: UserPresence) => {
      if (!profile) return;
      manualPresenceModeRef.current =
        nextPresence === 'offline' ? 'offline' : nextPresence === 'away' ? 'away' : 'auto';
      setCurrentPresence(nextPresence);
      await updateUserPresence(profile.uid, nextPresence);
    },
    [profile]
  );

  const handleUpdatePrivacyPrefs = useCallback(
    async (
      patch: Partial<
        Pick<
          UserPrivateProfile,
          | 'onlineVisibility'
          | 'onlineVisibleUids'
          | 'onlineExceptUids'
          | 'onlineShareMode'
          | 'readReceiptsEnabled'
          | 'typingIndicatorsEnabled'
          | 'statusVisibility'
          | 'callPermission'
          | 'profileViewsEnabled'
        >
      >
    ) => {
      if (!profile) return;
      await updateUserProfileAndDirectory(profile.uid, profile.email, myFingerprint, {
        displayName: profile.displayName,
        username: profile.username || '',
        previousUsername: profile.username || '',
        previousUsernameChangeCount: profile.usernameChangeCount ?? 0,
        bio: profile.bio || '',
        socialLinks: profile.socialLinks,
        statusMessage: profile.statusMessage || '',
        locale: profile.locale || activeLocale,
        presence: currentPresence,
        onlineVisibility: patch.onlineVisibility ?? profile.onlineVisibility ?? 'everyone',
        onlineVisibleUids: patch.onlineVisibleUids ?? profile.onlineVisibleUids ?? [],
        onlineExceptUids: patch.onlineExceptUids ?? profile.onlineExceptUids ?? [],
        onlineShareMode: patch.onlineShareMode ?? profile.onlineShareMode ?? 'same_as_last_seen',
        profileVisibility: profile.profileVisibility ?? 'public',
        profileVisibleUids: profile.profileVisibleUids || [],
        avatarDataUrl: profile.avatarDataUrl || null,
        coverDataUrl: profile.coverDataUrl || null,
        phoneNumber: profile.phoneNumber || '',
        previousPhoneNumber: profile.phoneNumber || '',
        typingIndicatorsEnabled:
          patch.typingIndicatorsEnabled ?? profile.typingIndicatorsEnabled !== false,
        readReceiptsEnabled: patch.readReceiptsEnabled ?? profile.readReceiptsEnabled !== false,
        allowSearchByUsername: profile.allowSearchByUsername !== false,
        allowSearchByEmail: profile.allowSearchByEmail !== false,
        allowSearchByPhone: profile.allowSearchByPhone !== false,
        messagePermission: profile.messagePermission || 'everyone',
        callPermission: patch.callPermission ?? profile.callPermission ?? 'everyone',
        groupInvitePermission: profile.groupInvitePermission || 'everyone',
        statusVisibility: patch.statusVisibility ?? profile.statusVisibility ?? 'everyone',
        statusVisibleUids: profile.statusVisibleUids || [],
        showSafetyNumberPublicly: profile.showSafetyNumberPublicly !== false,
        profileViewsEnabled:
          patch.profileViewsEnabled ?? profile.profileViewsEnabled ?? true,
      });
      setProfile((prev) => (prev ? { ...prev, ...patch } : prev));
      setPeerDirectories((prev) =>
        prev[profile.uid]
          ? {
              ...prev,
              [profile.uid]: {
                ...prev[profile.uid],
                ...(patch.onlineVisibility !== undefined ? { onlineVisibility: patch.onlineVisibility } : {}),
                ...(patch.onlineVisibleUids !== undefined ? { onlineVisibleUids: patch.onlineVisibleUids } : {}),
                ...(patch.onlineExceptUids !== undefined ? { onlineExceptUids: patch.onlineExceptUids } : {}),
                ...(patch.onlineShareMode !== undefined ? { onlineShareMode: patch.onlineShareMode } : {}),
                ...(patch.statusVisibility !== undefined ? { statusVisibility: patch.statusVisibility } : {}),
                ...(patch.callPermission !== undefined ? { callPermission: patch.callPermission } : {}),
                ...(patch.profileViewsEnabled !== undefined ? { profileViewsEnabled: patch.profileViewsEnabled } : {}),
              },
            }
          : prev
      );
    },
    [profile, myFingerprint, activeLocale, currentPresence]
  );

  const handleQuickSaveStatusMessage = useCallback(
    async (statusMessage: string) => {
      if (!profile) return;
      const safeStatus = statusMessage.trim().slice(0, 120) || 'Available on ClearLine';
      await updateUserProfileAndDirectory(profile.uid, profile.email, myFingerprint, {
        displayName: profile.displayName,
        username: profile.username || '',
        previousUsername: profile.username || '',
        previousUsernameChangeCount: profile.usernameChangeCount ?? 0,
        bio: profile.bio || '',
        socialLinks: profile.socialLinks,
        statusMessage: safeStatus,
        locale: profile.locale || activeLocale,
        presence: currentPresence,
        onlineVisibility: profile.onlineVisibility ?? 'everyone',
        onlineVisibleUids: profile.onlineVisibleUids ?? [],
        onlineExceptUids: profile.onlineExceptUids ?? [],
        onlineShareMode: profile.onlineShareMode ?? 'same_as_last_seen',
        profileVisibility: profile.profileVisibility ?? 'public',
        profileVisibleUids: profile.profileVisibleUids || [],
        avatarDataUrl: profile.avatarDataUrl || null,
        coverDataUrl: profile.coverDataUrl || null,
        phoneNumber: profile.phoneNumber || '',
        previousPhoneNumber: profile.phoneNumber || '',
        typingIndicatorsEnabled: profile.typingIndicatorsEnabled !== false,
        readReceiptsEnabled: profile.readReceiptsEnabled !== false,
        allowSearchByUsername: profile.allowSearchByUsername !== false,
        allowSearchByEmail: profile.allowSearchByEmail !== false,
        allowSearchByPhone: profile.allowSearchByPhone !== false,
        messagePermission: profile.messagePermission || 'everyone',
        callPermission: profile.callPermission || 'everyone',
        groupInvitePermission: profile.groupInvitePermission || 'everyone',
        statusVisibility: profile.statusVisibility || 'everyone',
        statusVisibleUids: profile.statusVisibleUids || [],
        showSafetyNumberPublicly: profile.showSafetyNumberPublicly !== false,
        profileViewsEnabled: profile.profileViewsEnabled ?? true,
      });
      setProfile((prev) => (prev ? { ...prev, statusMessage: safeStatus } : prev));
      setPeerDirectories((prev) =>
        prev[profile.uid]
          ? {
              ...prev,
              [profile.uid]: {
                ...prev[profile.uid],
                statusMessage: safeStatus,
              },
            }
          : prev
      );
    },
    [profile, myFingerprint, activeLocale, currentPresence]
  );

  const handleToggleFollowPageQuick = useCallback(
    async (page: import('./types/chat').CommunityPage) => {
      if (!profile) return;
      const isJoined = page.memberUids.includes(profile.uid);
      if (isJoined) {
        if (page.ownerId === profile.uid) {
          setPeerPermissionNotice('You own this page. Manage it from Channels & Pages.');
          return;
        }
        await unfollowOrLeavePage(page, profile.uid);
        setPeerPermissionNotice(`Unfollowed ${page.title}`);
      } else {
        const res = await followOrRequestPage(page, profile.uid, profile.displayName, true);
        setPeerPermissionNotice(
          res === 'active' ? `Following ${page.title}` : `Join request sent to ${page.title}`
        );
      }
    },
    [profile]
  );

  const handleOpenSupport = useCallback((tab: SupportTab = 'ask') => {
    setSupportInitialTab(tab);
    setShowSupportModal(true);
  }, []);

  const handleBlockUser = useCallback(
    async (input: {
      blockedUid: string;
      blockedName: string;
      blockedUsername?: string;
      reason?: string;
    }) => {
      if (!firebaseUser) return;
      await blockUserAccount({
        ownerId: firebaseUser.uid,
        blockedUid: input.blockedUid,
        blockedName: input.blockedName,
        blockedUsername: input.blockedUsername,
        reason: input.reason,
      });
      setPeerPermissionNotice(`${input.blockedName} blocked. Their posts & statuses are now hidden.`);
    },
    [firebaseUser]
  );

  const handleUnblockUser = useCallback(
    async (blockedUid: string, blockedName?: string) => {
      if (!firebaseUser) return;
      await unblockUserAccount(firebaseUser.uid, blockedUid);
      setPeerPermissionNotice(`${blockedName || 'User'} unblocked.`);
    },
    [firebaseUser]
  );

  const handleHideContent = useCallback(
    async (input: {
      targetType: HiddenContentTargetType;
      targetId: string;
      parentId?: string;
      authorId?: string;
      authorName?: string;
      previewText?: string;
      durationMode: HideDurationMode;
      customHours?: number;
    }) => {
      if (!firebaseUser) return;
      await hideContentItem({
        ownerId: firebaseUser.uid,
        ...input,
      });
      setPeerPermissionNotice(
        input.durationMode === 'forever'
          ? 'Hidden permanently. Manage anytime in Support -> Blocked & Hidden.'
          : `Hidden for ${input.durationMode}. Manage anytime in Support -> Blocked & Hidden.`
      );
    },
    [firebaseUser]
  );

  const handleUnhideContent = useCallback(
    async (itemId: string) => {
      if (!firebaseUser) return;
      await unhideContentItem(firebaseUser.uid, itemId);
    },
    [firebaseUser]
  );

  const handleChangeLocale = useCallback(
    async (newLocale: string) => {
      const safe = newLocale.trim().slice(0, 20) || 'en-US';
      setGuestLocale(safe);
      localStorage.setItem('clearline_locale', safe);
      if (profile) {
        setProfile((prev) => (prev ? { ...prev, locale: safe } : prev));
        try {
          await updateUserPreferences(profile.uid, { locale: safe });
        } catch {
          // Local override remains active even offline
        }
      }
    },
    [profile]
  );

  const handleEditEncryptedMessage = useCallback(
    async (messageId: string, newText: string) => {
      if (!activeChat) return;
      const roomKey = roomKeys[activeChat.id];
      if (!roomKey) throw new Error('Encryption key not ready.');
      const targetMsg = messages.find((m) => m.id === messageId);
      await editEncryptedMessage({
        chatId: activeChat.id,
        messageId,
        roomKey,
        nextText: newText,
        currentEditCount: targetMsg?.editCount || 0,
      });
    },
    [activeChat, roomKeys, messages]
  );

  const handleClearChatHistoryForRoom = useCallback(
    async (chatId: string, deleteOwnMessages: boolean) => {
      if (!firebaseUser) return;
      const res = await clearChatHistoryForUser({
        ownerId: firebaseUser.uid,
        chatId,
        deleteOwnMessages,
      });
      await refreshOutbox();
      setPeerPermissionNotice(
        res.deletedMessages > 0
          ? `Chat cleared (${res.deletedMessages} of your sent messages also removed).`
          : 'Chat history cleared for your account.'
      );
    },
    [firebaseUser, refreshOutbox]
  );

  const handlePurgeOrDeleteChatForRoom = useCallback(
    async (chat: ChatRoom) => {
      if (!firebaseUser) return;
      const res = await purgeOrDeleteChatRoom({
        chat,
        uid: firebaseUser.uid,
        isAdmin,
      });
      await refreshOutbox();
      if (res.outcome !== 'cleared' && activeChatId === chat.id) {
        const remaining = chats.filter((c) => c.id !== chat.id);
        setActiveChatId(remaining[0]?.id || null);
        setMobileView('list');
      }
      const resolvedTitle = resolveChatDisplayTitle(chat, firebaseUser.uid, {
        peerDirectories,
        participantNames: participantNamesMap[chat.id],
        currentUserDisplayName: profile?.displayName,
      });
      setPeerPermissionNotice(
        res.outcome === 'deleted'
          ? `Deleted "${resolvedTitle}" and purged ${res.deletedMessages} message(s).`
          : res.outcome === 'left'
          ? `Left "${resolvedTitle}" and removed your history.`
          : `Cleared "${resolvedTitle}" (${res.deletedMessages} message(s) removed).`
      );
    },
    [firebaseUser, isAdmin, refreshOutbox, activeChatId, chats, peerDirectories, participantNamesMap, profile?.displayName]
  );

  const handleTogglePinChat = useCallback(
    async (chatId: string) => {
      if (!firebaseUser) return;
      const currentPinned = Boolean(chatCustomizations[chatId]?.pinned);
      await toggleChatPinOrMute(firebaseUser.uid, chatId, { pinned: !currentPinned });
    },
    [firebaseUser, chatCustomizations]
  );

  const handleToggleMuteChat = useCallback(
    async (chatId: string) => {
      if (!firebaseUser) return;
      const currentMuted = Boolean(chatCustomizations[chatId]?.muted);
      await toggleChatPinOrMute(firebaseUser.uid, chatId, { muted: !currentMuted });
    },
    [firebaseUser, chatCustomizations]
  );

  const handleStartLiveLocation = useCallback(
    async (opts: {
      durationMinutes: number;
      precisionMode: LiveLocationPrecisionMode;
      transportMode: LiveLocationTransportMode;
      label?: string;
      pingIntervalSec: number;
      notifyChat: boolean;
    }) => {
      if (!firebaseUser || !profile || !activeChat) return;
      setLiveGpsError(null);
      setLivePingIntervalSec(opts.pingIntervalSec);
      localStorage.setItem('clearline_live_loc_ping_sec', String(opts.pingIntervalSec));
      liveConfigRef.current = {
        precisionMode: opts.precisionMode,
        transportMode: opts.transportMode,
        label: opts.label,
        durationMinutes: opts.durationMinutes,
      };
      const geo = await detectDeviceGpsLocation({
        highAccuracy: opts.precisionMode === 'exact',
        coarsenForPrivacy: opts.precisionMode === 'city',
        resolveAddress: true,
      });
      await startOrPingLiveLocationShare({
        chat: activeChat,
        uid: firebaseUser.uid,
        displayName: profile.displayName,
        lat: geo.lat,
        lng: geo.lng,
        accuracyMeters: geo.accuracyMeters,
        label: opts.label || geo.label,
        precisionMode: opts.precisionMode,
        transportMode: opts.transportMode,
        durationMinutes: opts.durationMinutes,
        isInitialStart: true,
      });
      if (opts.notifyChat) {
        const hrs = Math.floor(opts.durationMinutes / 60);
        const mins = opts.durationMinutes % 60;
        const durLabel =
          hrs > 0 ? `${hrs}h${mins > 0 ? ` ${mins}m` : ''}` : `${mins} min`;
        const noticeText = `🛰️ Live location tracking started for ${durLabel}${
          opts.label ? ` · ${opts.label}` : ''
        }\n${buildEncryptedLocationMessageText({
          label: geo.label,
          lat: geo.lat,
          lng: geo.lng,
          accuracyMeters: geo.accuracyMeters,
        })}`;
        await handleSendMessage({ kind: 'text', text: noticeText });
      }
    },
    [firebaseUser, profile, activeChat, handleSendMessage]
  );

  const handlePingLiveLocationNow = useCallback(async () => {
    if (!firebaseUser || !profile || !activeChat || !myActiveLiveShare) return;
    setLiveGpsError(null);
    const geo = await detectDeviceGpsLocation({
      highAccuracy: myActiveLiveShare.precisionMode === 'exact',
      coarsenForPrivacy: myActiveLiveShare.precisionMode === 'city',
      resolveAddress: false,
    });
    await startOrPingLiveLocationShare({
      chat: activeChat,
      uid: firebaseUser.uid,
      displayName: profile.displayName,
      lat: geo.lat,
      lng: geo.lng,
      accuracyMeters: geo.accuracyMeters,
      label: liveConfigRef.current.label ?? myActiveLiveShare.label,
      precisionMode: myActiveLiveShare.precisionMode,
      transportMode: myActiveLiveShare.transportMode,
      durationMinutes: myActiveLiveShare.durationMinutes,
      isInitialStart: false,
    });
  }, [firebaseUser, profile, activeChat, myActiveLiveShare]);

  const handleExtendLiveLocation = useCallback(
    async (addMinutes: number) => {
      if (!firebaseUser || !activeChat) return;
      await extendLiveLocationShare(activeChat.id, firebaseUser.uid, addMinutes);
    },
    [firebaseUser, activeChat]
  );

  const handleTogglePauseLiveLocation = useCallback(async () => {
    if (!firebaseUser || !activeChat || !myActiveLiveShare) return;
    const nextStatus = myActiveLiveShare.status === 'paused' ? 'active' : 'paused';
    await setLiveLocationStatus(activeChat.id, firebaseUser.uid, nextStatus);
  }, [firebaseUser, activeChat, myActiveLiveShare]);

  const handleStopLiveLocation = useCallback(async () => {
    if (!firebaseUser || !activeChat) return;
    await setLiveLocationStatus(activeChat.id, firebaseUser.uid, 'stopped');
  }, [firebaseUser, activeChat]);

  const handleSharePlaceToActiveChat = useCallback(
    async (place: WorldwidePlaceSuggestion) => {
      if (!activeChat) return;
      const text = buildEncryptedLocationMessageText({
        label: place.label,
        lat: place.lat,
        lng: place.lng,
      });
      await handleSendMessage({ kind: 'text', text });
    },
    [activeChat, handleSendMessage]
  );

  const handleExecuteDiagnosticFix = useCallback(
    async (actionId: DiagnosticFixActionId) => {
      if (actionId === 'flush_outbox') {
        await handleFlushOutbox();
      } else if (actionId === 'clear_broken_drafts') {
        await clearAllMediaDrafts();
        setMediaDraftsCount(0);
      } else if (actionId === 'reset_ui_prefs') {
        localStorage.removeItem('clearline_text_scale');
        setTextScalePct(100);
        setAnimatedReactionsEnabled(true);
      } else if (actionId === 'retry_firestore') {
        const ok = await testConnection();
        setFirestoreOffline(!ok);
      } else if (actionId === 'reload_app') {
        window.location.reload();
        return;
      }
      await runAutoHealthScan({
        isOnline,
        firestoreOffline,
        pendingOutboxCount: outboxItems.length,
      });
    },
    [handleFlushOutbox, isOnline, firestoreOffline, outboxItems.length]
  );

  const handlePublishStudioToFeed = useCallback(
    async (input: {
      text: string;
      imageDataUrl?: string;
      category?: string;
      locationLabel?: string;
      audienceType: GlobalFeedAudience;
    }) => {
      if (!profile) throw new Error('Sign in required to publish.');
      const allowedUids = await resolveGlobalFeedAudienceUids({
        authorId: profile.uid,
        audienceType: input.audienceType,
        savedContacts: contacts,
        phoneContacts,
      });
      await createGlobalFeedPost({
        authorId: profile.uid,
        authorName: profile.displayName,
        authorUsername: profile.username,
        authorPhotoURL:
          profile.avatarDataUrl && profile.avatarDataUrl.length <= 512 && !profile.avatarDataUrl.startsWith('data:')
            ? profile.avatarDataUrl
            : profile.photoURL,
        text: input.text,
        imageDataUrl: input.imageDataUrl,
        category: input.category,
        locationLabel: input.locationLabel,
        audienceType: input.audienceType,
        allowedUids,
      });
    },
    [profile, contacts, phoneContacts]
  );

  const handlePublishStudioToStatus = useCallback(
    async (input: {
      kind: 'image' | 'video';
      text?: string;
      imageDataUrl?: string;
      videoDataUrl?: string;
      videoMimeType?: string;
      videoDurationSec?: number;
      locationLabel?: string;
    }) => {
      if (!profile) throw new Error('Sign in required to post status.');
      await createStatusPost({
        authorId: profile.uid,
        authorName: profile.displayName,
        authorPhotoURL:
          profile.avatarDataUrl && profile.avatarDataUrl.length <= 512 && !profile.avatarDataUrl.startsWith('data:')
            ? profile.avatarDataUrl
            : profile.photoURL,
        authorUsername: profile.username,
        kind: input.kind,
        text: input.text,
        imageDataUrl: input.imageDataUrl,
        videoDataUrl: input.videoDataUrl,
        videoMimeType: input.videoMimeType,
        videoDurationSec: input.videoDurationSec,
        locationLabel: input.locationLabel,
        durationHours: defaultStatusHours,
      });
    },
    [profile, defaultStatusHours]
  );

  const handleSendStudioToChat = useCallback(
    async (input: {
      chatId: string;
      kind: 'image' | 'file';
      text: string;
      mediaDataUrl: string;
      mediaMimeType: string;
      mediaName: string;
      mediaSize: number;
    }) => {
      if (!firebaseUser || !profile || !myPrivateKey) {
        throw new Error('Sign in required to send encrypted media.');
      }
      const targetChat = chats.find((c) => c.id === input.chatId);
      if (!targetChat) throw new Error('Target chat not found.');

      let roomKey: CryptoKey | null | undefined = roomKeysRef.current[input.chatId];
      if (!roomKey) {
        roomKey = await resolveRoomKeyForChat(targetChat, firebaseUser.uid, myPrivateKey);
        if (roomKey) {
          roomKeysRef.current = { ...roomKeysRef.current, [input.chatId]: roomKey };
          setRoomKeys((prev) => ({ ...prev, [input.chatId]: roomKey! }));
        }
      }
      if (!roomKey) {
        const targetLabel = resolveChatDisplayTitle(targetChat, firebaseUser.uid, {
          peerDirectories,
          participantNames: participantNamesMap[targetChat.id],
          currentUserDisplayName: profile.displayName,
        });
        throw new Error(`Unable to unlock encryption key for "${targetLabel}".`);
      }

      const clientMessageId = createClientMessageId('m');
      const packed = await buildEncryptedOutboxPayload(roomKey, {
        text: input.text,
        mediaDataUrl: input.mediaDataUrl,
      });
      const previewEncrypted = await encryptPayload(roomKey, {
        text: input.kind === 'image' ? 'Photo' : input.mediaName,
      });

      const outboxItem: OfflineOutboxItem = {
        id: clientMessageId,
        chatId: targetChat.id,
        clientMessageId,
        senderId: firebaseUser.uid,
        senderName: (profile.displayName || 'ClearLine User').slice(0, 80),
        memberUids: targetChat.memberUids,
        kind: input.kind,
        ciphertext: packed.ciphertext,
        iv: packed.iv,
        previewCiphertext: previewEncrypted.ciphertext,
        previewIv: previewEncrypted.iv,
        mediaMimeType: input.mediaMimeType.slice(0, 100),
        mediaName: input.mediaName.slice(0, 128),
        mediaSize: Math.max(0, Math.min(7000000, Math.round(input.mediaSize))),
        chunkCount: packed.chunkCount,
        encryptedChunks: packed.encryptedChunks,
        localTextPreview: input.text,
        localMediaDataUrl: input.mediaDataUrl,
        createdAtMs: Date.now(),
      };
      await enqueueOfflineMessage(outboxItem);
      await refreshOutbox();
      if (navigator.onLine) {
        try {
          await sendEncryptedMessageBatch(outboxItem);
          await removeOfflineMessage(outboxItem.id);
          await refreshOutbox();
        } catch {
          // Remains in offline outbox
        }
      }
      setActiveChatId(targetChat.id);
      setMobileView('chat');
    },
    [firebaseUser, profile, myPrivateKey, chats, refreshOutbox]
  );

  if (!authReady || (firebaseUser && !profile && !authError)) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F14] flex flex-col items-center justify-center px-6 text-center select-none">
        <div className="flex flex-col items-center gap-4">
          <div className="relative h-16 w-16 rounded-2xl overflow-hidden shadow-lg shadow-emerald-500/15 border border-slate-200 dark:border-slate-800 bg-[#0B0F14] flex items-center justify-center">
            <img
              src="/icon.svg"
              alt="ClearLine logo"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              ClearLine
            </h1>
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
              End-to-End Encrypted Workspace
            </p>
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="h-3.5 w-3.5 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin" />
            <span>Unlocking keys &amp; syncing chats...</span>
          </div>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !profile) {
    return (
      <AuthScreen
        onSignIn={handleSignIn}
        loading={authLoading}
        error={authError}
        theme={theme}
        locale={activeLocale}
        onChangeLocale={handleChangeLocale}
        onToggleTheme={() => void handleToggleTheme()}
      />
    );
  }

  if (isLocked) {
    return (
      <BiometricLockScreen
        uid={profile.uid}
        displayName={profile.displayName}
        credentialId={profile.biometricCredentialId}
        onUnlocked={() => setIsLocked(false)}
        onSignOut={() => void handleSignOut()}
      />
    );
  }

  const archivedChats = chats.filter((c) => archivedChatIds.includes(c.id));

  return (
    <div className="h-dvh w-full flex flex-col bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 overflow-hidden">
      {privacyShieldEnabled && isPrivacyShieldActive && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[100] bg-slate-950/92 backdrop-blur-2xl flex flex-col items-center justify-center p-6 text-center select-none"
        >
          <div className="h-14 w-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 flex items-center justify-center mb-3">
            <Shield className="h-7 w-7" />
          </div>
          <p className="text-base font-bold text-white tracking-tight">
            ClearLine Privacy Shield Active
          </p>
          <p className="mt-1 text-xs text-slate-400 max-w-xs">
            Decrypted messages are hidden while this window is inactive.
          </p>
        </div>
      )}
      {(() => {
        const callPeerUid = voiceCall.activeCall
          ? voiceCall.activeCall.direction === 'incoming' &&
            voiceCall.activeCall.callerId !== firebaseUser.uid
            ? voiceCall.activeCall.callerId
            : chats
                .find((c) => c.id === voiceCall.activeCall?.chatId)
                ?.memberUids.find((u) => u !== firebaseUser.uid)
          : voiceCall.incomingCall?.callerId;
        const callPeerEntry = callPeerUid ? peerDirectories[callPeerUid] : undefined;
        return (
          <VoiceCallOverlay
            activeCall={voiceCall.activeCall}
            incomingCall={voiceCall.incomingCall}
            audioLevel={voiceCall.audioLevel}
            remoteAudioLevel={voiceCall.remoteAudioLevel}
            peerMediaState={voiceCall.peerMediaState}
            audioInputDevices={voiceCall.audioInputDevices}
            audioOutputDevices={voiceCall.audioOutputDevices}
            selectedAudioInputId={voiceCall.selectedAudioInputId}
            selectedAudioOutputId={voiceCall.selectedAudioOutputId}
            callError={voiceCall.callError}
            localStream={voiceCall.localStream}
            remoteStream={voiceCall.remoteStream}
            peerAvatarDataUrl={callPeerEntry?.avatarDataUrl}
            peerPhotoURL={callPeerEntry?.photoURL}
            peerPhotoFrameId={callPeerEntry?.photoFrameId}
            peerPhotoFrameExpiresAtMs={callPeerEntry?.photoFrameExpiresAtMs}
            videoEffects={voiceCall.videoEffects}
            floatingReactions={voiceCall.floatingReactions}
            selfRaisedHand={voiceCall.selfRaisedHand}
            peerRaisedHand={voiceCall.peerRaisedHand}
            audioPrefs={voiceCall.audioPrefs}
            dataSaverMode={voiceCall.dataSaverMode}
            callQualityStats={voiceCall.callQualityStats}
            remoteVolume={voiceCall.remoteVolume}
            onChangeRemoteVolume={voiceCall.setRemoteAudioVolume}
            onSelectAudioInput={(id) => void voiceCall.switchAudioInputDevice(id)}
            onSelectAudioOutput={(id) => void voiceCall.switchAudioOutputDevice(id)}
            onClearError={voiceCall.clearCallError}
            onAnswer={(opts) => void voiceCall.answerIncomingCall(opts)}
            onDecline={() => void voiceCall.declineIncomingCall()}
            onEnd={() => void voiceCall.endActiveCall()}
            onToggleMute={voiceCall.toggleMute}
            onToggleHold={voiceCall.toggleHold}
            onToggleSpeaker={voiceCall.toggleSpeaker}
            onToggleVideo={voiceCall.toggleVideo}
            onToggleScreenShare={() => void voiceCall.toggleScreenShare()}
            onSwitchCamera={() => void voiceCall.switchCamera()}
            onUpdateVideoEffects={voiceCall.updateVideoEffects}
            onUpdateAudioPrefs={(prefs) => void voiceCall.updateAudioPrefs(prefs)}
            onToggleDataSaver={voiceCall.toggleDataSaverMode}
            onSendReaction={voiceCall.sendCallReaction}
            onToggleRaiseHand={voiceCall.toggleRaiseHand}
            onReconnect={() => void voiceCall.reconnectCall()}
          />
        );
      })()}

      {inAppAlert && (() => {
        const handleOpenAlert = () => {
          if (inAppAlert.chatId) {
            setActiveChatId(inAppAlert.chatId);
            setMainTab('chats');
            setMobileView('chat');
          } else if (inAppAlert.kind === 'story' && inAppAlert.profileUid) {
            setStatusComposeKind('text');
            setStatusModalMode('view');
            setStatusAuthorId(inAppAlert.profileUid);
            setShowStatusModal(true);
          } else if (inAppAlert.kind === 'post') {
            setGlobalFeedOpenComposer(false);
            setShowGlobalFeedModal(true);
          } else if (inAppAlert.profileUid) {
            setViewedProfileUid(inAppAlert.profileUid);
          }
          setInAppAlert(null);
        };
        const badgeStyle =
          inAppAlert.kind === 'missed-call'
            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
            : inAppAlert.kind === 'offline'
            ? 'bg-slate-200 dark:bg-slate-700/70 text-slate-600 dark:text-slate-300'
            : inAppAlert.kind === 'profile-view'
            ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
            : 'bg-[#008069]/15 dark:bg-[#00A884]/20 text-[#008069] dark:text-[#00A884]';
        const AlertIcon =
          inAppAlert.kind === 'missed-call'
            ? PhoneMissed
            : inAppAlert.kind === 'online'
            ? Wifi
            : inAppAlert.kind === 'offline'
            ? WifiOff
            : inAppAlert.kind === 'follow'
            ? UserPlus
            : inAppAlert.kind === 'profile-view'
            ? Eye
            : inAppAlert.kind === 'story'
            ? Radio
            : inAppAlert.kind === 'post'
            ? Globe
            : Bell;

        return (
          <div
            role="status"
            aria-live="polite"
            className="fixed top-3 right-3 left-3 sm:left-auto sm:w-[375px] z-[60] rounded-2xl bg-white dark:bg-[#202C33] border border-[#008069]/35 dark:border-[#00A884]/40 shadow-2xl px-3.5 py-2.5 flex items-center justify-between gap-2.5"
          >
            <button
              type="button"
              onClick={handleOpenAlert}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
            >
              <span className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 ${badgeStyle}`}>
                <AlertIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#111B21] dark:text-[#E9EDEF] truncate">
                  {inAppAlert.title}
                </p>
                <p className="text-[11px] text-[#54656F] dark:text-[#AEBAC1] truncate">
                  {inAppAlert.body}
                </p>
              </div>
            </button>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleOpenAlert}
                className="min-h-[30px] px-2.5 rounded-full bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21] text-[11px] font-semibold cursor-pointer"
              >
                {inAppAlert.chatId ? 'Open' : 'View'}
              </button>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setInAppAlert(null)}
                className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-full text-[#667781] dark:text-[#8696A0] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })()}

      {peerPermissionNotice && (
        <div
          role="alert"
          className="px-4 py-2 bg-amber-500/15 border-b border-amber-500/30 flex items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-200 shrink-0"
        >
          <span>{peerPermissionNotice}</span>
          <button
            type="button"
            onClick={() => setPeerPermissionNotice(null)}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {!isAdmin && myAccountStatus !== 'active' && (
        <div
          role="alert"
          className={`px-4 py-2 border-b flex items-center justify-between gap-3 text-xs shrink-0 ${
            myAccountStatus === 'suspended'
              ? 'bg-rose-500/15 border-rose-500/30 text-rose-900 dark:text-rose-200'
              : 'bg-amber-500/15 border-amber-500/30 text-amber-900 dark:text-amber-200'
          }`}
        >
          <span className="truncate">
            <strong>
              {myAccountStatus === 'suspended' ? 'Account Suspended:' : 'Account Restricted:'}
            </strong>{' '}
            {myModerationNote ||
              (myAccountStatus === 'suspended'
                ? 'Outbound messaging is paused by moderation policy.'
                : 'Some community privileges are currently limited.')}
          </span>
          <button
            type="button"
            onClick={() => setShowSupportModal(true)}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Contact Support
          </button>
        </div>
      )}

      {diagnosticsSnapshot.issues.some((i) => !i.resolved && i.severity === 'critical') && (
        <div
          role="alert"
          className="px-4 py-2 bg-rose-500/15 border-b border-rose-500/30 flex items-center justify-between gap-3 text-xs text-rose-800 dark:text-rose-200 shrink-0"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <Activity className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              Issue detected:{' '}
              {diagnosticsSnapshot.issues.find((i) => !i.resolved && i.severity === 'critical')?.title}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setShowDiagnosticsModal(true)}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Open Auto-Fix
          </button>
        </div>
      )}

      {cloudBackupMismatch && (
        <div
          role="alert"
          className="px-4 py-2 bg-sky-500/15 border-b border-sky-500/30 flex items-center justify-between gap-3 text-xs text-sky-900 dark:text-sky-200 shrink-0"
        >
          <span className="inline-flex items-center gap-1.5 truncate">
            <KeyRound className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              Cloud encryption key backup differs from this device&apos;s key. Restore to unlock older encrypted chats.
            </span>
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setKeyBackupInitialTab('restore');
                setShowKeyBackupModal(true);
              }}
              className="font-semibold underline cursor-pointer"
            >
              Restore Key Backup
            </button>
            <button
              type="button"
              onClick={() => setCloudBackupMismatch(false)}
              className="opacity-75 hover:opacity-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 flex min-h-0">
        {/* Left Navigation Column (Desktop always Sidebar; Mobile switches between Chats Sidebar, Calls, and Feed when in list view) */}
        {(isDesktopViewport || mobileView === 'list') && (
          <div
            className={`${
              !isDesktopViewport && mainTab !== 'chats'
                ? 'w-full flex-1'
                : 'w-full md:w-80 lg:w-[360px] shrink-0'
            } flex h-full`}
          >
            {isDesktopViewport || mainTab === 'chats' ? (
              <Sidebar
                profile={profile}
                currentPresence={currentPresence}
                myVerifiedBadge={myVerifiedBadge}
                locale={activeLocale}
                onChangeLocale={handleChangeLocale}
                isAdmin={isAdmin}
                maintenanceMode={workspaceSettings.maintenanceMode}
                maintenanceNotice={workspaceSettings.maintenanceNotice}
                chats={chats}
                decryptedPreviews={decryptedPreviews}
                participantNamesMap={participantNamesMap}
                archivedChatIds={archivedChatIds}
                archivedMessagesCount={archivedMessages.length}
                peerDirectories={peerDirectories}
                savedContactUidSet={savedContactUidSet}
                nowMs={expiryNowMs}
                activeChatId={activeChatId}
                statusPosts={activeStatusPosts}
                onSelectChat={(id) => {
                  setActiveChatId(id);
                  setMainTab('chats');
                  setMobileView('chat');
                }}
                onOpenNewChat={() => setShowNewChatModal(true)}
                onOpenContacts={() => setShowContactsModal(true)}
                onOpenArchivedVault={() => setShowArchivedModal(true)}
                onToggleArchiveChat={(chatId) => void handleToggleArchiveChat(chatId)}
                onOpenStatusComposer={() => {
                  setStatusComposeKind('text');
                  setStatusModalMode('compose');
                  setStatusAuthorId(null);
                  setShowStatusModal(true);
                }}
                onOpenStatusViewer={(authorId) => {
                  setStatusComposeKind('text');
                  setStatusModalMode(authorId ? 'view' : 'hub');
                  setStatusAuthorId(authorId || null);
                  setShowStatusModal(true);
                }}
                onOpenSettings={() => setShowSettingsDrawer(true)}
                onOpenSafety={() => setShowSafetyModal(true)}
                onOpenProfile={() => setShowProfileModal(true)}
                onOpenProfileViewer={(uid) => setViewedProfileUid(uid)}
                onStartDirectChat={handleStartDirectChat}
                onOpenQuickCall={() => {
                  setMainTab('calls');
                  setMobileView('list');
                }}
                onStartChatCall={handleStartCall}
                onStartDirectCall={handleStartDirectCallFromProfile}
                onOpenDiscover={(q) => {
                  setDiscoverInitialQuery(q || '');
                  setShowDiscoverModal(true);
                }}
                onOpenAdmin={() => setShowAdminModal(true)}
                onOpenPagesGroups={(tab = 'pages', createKind = 'page') => {
                  setDeepLinkedPageId(null);
                  setDeepLinkedGroupId(null);
                  setPagesGroupsTab(tab);
                  setPagesGroupsCreateKind(createKind);
                  setShowPagesGroupsModal(true);
                }}
                mainTab={mainTab}
                onSelectMainTab={(tab) => {
                  if (tab === 'you') setYouInitialView('main');
                  setMainTab(tab);
                  setMobileView('list');
                }}
                pendingScheduledCount={pendingScheduledCount}
                onOpenGlobalFeed={() => {
                  setGlobalFeedOpenComposer(false);
                  setShowGlobalFeedModal(true);
                }}
                onOpenScheduledMessages={() => setShowScheduledModal(true)}
                onOpenSupport={() => handleOpenSupport('ask')}
                isOnline={isOnline && !firestoreOffline}
                pendingOutboxCount={outboxItems.length}
                onFlushOutbox={() => void handleFlushOutbox()}
                chatCustomizations={chatCustomizations}
                onOpenUniversalSearch={(q) => openUniversalSearch(q || '', 'all')}
                onTogglePinChat={(chatId) => void handleTogglePinChat(chatId)}
                onToggleMuteChat={(chatId) => void handleToggleMuteChat(chatId)}
                onClearChatHistory={(chat) => {
                  setSidebarChatDeleteOwnMsgs(false);
                  setSidebarChatActionError(null);
                  setSidebarChatActionTarget({ chat, mode: 'clear' });
                }}
                onDeleteOrLeaveChat={(chat) => {
                  setSidebarChatActionError(null);
                  setSidebarChatActionTarget({ chat, mode: 'delete' });
                }}
                draftsCount={mediaDraftsCount}
                onOpenMediaEditor={() => openMediaEditorStudio({ destination: 'post' })}
                unresolvedIssuesCount={
                  diagnosticsSnapshot.issues.filter((i) => !i.resolved).length
                }
                onOpenDiagnostics={() => setShowDiagnosticsModal(true)}
                unreadCounts={unreadCounts}
                allowStatuses={workspaceSettings.allowStatuses !== false}
                onEnableBrowserNotifications={handleEnableBrowserNotifications}
              />
            ) : mainTab === 'updates' ? (
              <Suspense fallback={null}>
                <UpdatesHubPanel
                  profile={profile}
                  locale={activeLocale}
                  nowMs={expiryNowMs}
                  statusPosts={activeStatusPosts}
                  peerDirectories={peerDirectories}
                  savedContactUidSet={savedContactUidSet}
                  joinedPages={joinedPages}
                  publicPages={publicPages}
                  feedPosts={visibleGlobalFeedPosts}
                  allowStatuses={workspaceSettings.allowStatuses !== false}
                  onOpenStatusComposer={(initialKind = 'text') => {
                    setStatusComposeKind(initialKind);
                    setStatusModalMode('compose');
                    setStatusAuthorId(null);
                    setShowStatusModal(true);
                  }}
                  onOpenStatusViewer={(authorId) => {
                    setStatusComposeKind('text');
                    setStatusModalMode(authorId ? 'view' : 'hub');
                    setStatusAuthorId(authorId || null);
                    setShowStatusModal(true);
                  }}
                  onOpenStatusPrivacy={() => {
                    setYouInitialView('privacy');
                    setMainTab('you');
                    setMobileView('list');
                  }}
                  onOpenGlobalFeed={(openComposer) => {
                    setGlobalFeedOpenComposer(Boolean(openComposer));
                    setShowGlobalFeedModal(true);
                  }}
                  onOpenPagesHub={(tab = 'pages', createKind = 'page') => {
                    setDeepLinkedPageId(null);
                    setDeepLinkedGroupId(null);
                    setPagesGroupsTab(tab);
                    setPagesGroupsCreateKind(createKind);
                    setShowPagesGroupsModal(true);
                  }}
                  onOpenPageById={(pageId) => {
                    setDeepLinkedGroupId(null);
                    setDeepLinkedPageId(pageId);
                    setPagesGroupsTab('pages');
                    setShowPagesGroupsModal(true);
                  }}
                  onToggleFollowPage={handleToggleFollowPageQuick}
                  onOpenProfileViewer={(uid) => setViewedProfileUid(uid)}
                  onOpenUniversalSearch={(q) => openUniversalSearch(q || '', 'all')}
                />
              </Suspense>
            ) : mainTab === 'communities' ? (
              <Suspense fallback={null}>
                <CommunitiesHubPanel
                  profile={profile}
                  locale={activeLocale}
                  joinedGroups={joinedGroups}
                  publicGroups={publicGroups}
                  joinedPages={joinedPages}
                  publicPages={publicPages}
                  onOpenPagesGroups={(tab = 'groups', createKind = 'group') => {
                    setDeepLinkedPageId(null);
                    setDeepLinkedGroupId(null);
                    setPagesGroupsTab(tab);
                    setPagesGroupsCreateKind(createKind);
                    setShowPagesGroupsModal(true);
                  }}
                  onOpenGroupById={(groupId) => {
                    setDeepLinkedPageId(null);
                    setDeepLinkedGroupId(groupId);
                    setPagesGroupsTab('groups');
                    setShowPagesGroupsModal(true);
                  }}
                  onOpenPageById={(pageId) => {
                    setDeepLinkedGroupId(null);
                    setDeepLinkedPageId(pageId);
                    setPagesGroupsTab('pages');
                    setShowPagesGroupsModal(true);
                  }}
                  onOpenChatRoom={(chatId) => {
                    setActiveChatId(chatId);
                    setMainTab('chats');
                    setMobileView('chat');
                  }}
                />
              </Suspense>
            ) : mainTab === 'calls' ? (
              <Suspense fallback={null}>
                <QuickCallModal
                  variant="embedded"
                  isOpen={true}
                  onClose={() => setMainTab('chats')}
                  profile={profile}
                  chats={chats}
                  savedContacts={contacts}
                  peerDirectories={peerDirectories}
                  nowMs={expiryNowMs}
                  blockedUidSet={blockedUidSet}
                  allowVoiceCalls={workspaceSettings.allowVoiceCalls}
                  allowVideoCalls={workspaceSettings.allowVideoCalls !== false}
                  isAdmin={isAdmin}
                  maintenanceMode={workspaceSettings.maintenanceMode}
                  callLogs={callLogs}
                  onClearCallLogs={() => setCallLogs(clearCallHistory(firebaseUser.uid))}
                  favoritePeerUids={favoriteCallUids}
                  onToggleFavoritePeer={(peerUid) =>
                    setFavoriteCallUids(toggleFavoriteCallUid(firebaseUser.uid, peerUid))
                  }
                  onOpenScheduledMessages={() => setShowScheduledModal(true)}
                  onOpenCommunityEvents={() => {
                    setDeepLinkedPageId(null);
                    setDeepLinkedGroupId(null);
                    setPagesGroupsTab('groups');
                    setShowPagesGroupsModal(true);
                  }}
                  onStartChatCall={handleStartCall}
                  onStartDirectCall={handleStartDirectCallFromProfile}
                  onStartDirectChat={handleStartDirectChat}
                  onSelectChat={(chatId) => {
                    setActiveChatId(chatId);
                    setMainTab('chats');
                    setMobileView('chat');
                  }}
                  onViewProfile={(uid) => setViewedProfileUid(uid)}
                  onOpenDemoAiCall={openDemoAiCall}
                />
              </Suspense>
            ) : (
              <Suspense fallback={null}>
                <YouHubPanel
                  key={`mobile-${youInitialView}`}
                  profile={profile}
                  currentPresence={currentPresence}
                  myVerifiedBadge={myVerifiedBadge}
                  locale={activeLocale}
                  theme={theme}
                  isAdmin={isAdmin}
                  savedContacts={contacts}
                  peerDirectories={peerDirectories}
                  followersEdges={myFollowersEdges}
                  followingEdges={myFollowingEdges}
                  profileViews={myProfileViews}
                  blockedCount={blockedUsers.length}
                  pendingScheduledCount={pendingScheduledCount}
                  archivedCount={archivedChatIds.length + archivedMessages.length}
                  draftsCount={mediaDraftsCount}
                  unresolvedIssuesCount={
                    diagnosticsSnapshot.issues.filter((i) => !i.resolved).length
                  }
                  hasKeyBackup={hasKeyBackup}
                  initialView={youInitialView}
                  onUpdatePrivacyPrefs={handleUpdatePrivacyPrefs}
                  onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
                  onSwitchPresence={handleQuickSwitchOwnPresence}
                  onDeleteProfileView={(viewerUid) => deleteProfileView(profile.uid, viewerUid)}
                  onOpenProfileAlerts={() => {
                    setProfileModalInitialTab('alerts');
                    setShowProfileModal(true);
                  }}
                  onQuickSaveStatusMessage={handleQuickSaveStatusMessage}
                  onToggleTheme={() => void handleToggleTheme()}
                  onOpenProfile={() => {
                    setProfileModalInitialTab('identity');
                    setShowProfileModal(true);
                  }}
                  onOpenProfileViewer={(uid) => setViewedProfileUid(uid)}
                  onOpenStatusComposer={() => {
                    setStatusComposeKind('text');
                    setStatusModalMode('compose');
                    setStatusAuthorId(null);
                    setShowStatusModal(true);
                  }}
                  onOpenContacts={() => setShowContactsModal(true)}
                  onOpenDiscover={() => {
                    setDiscoverInitialQuery('');
                    setShowDiscoverModal(true);
                  }}
                  onOpenGlobalFeed={() => {
                    setGlobalFeedOpenComposer(false);
                    setShowGlobalFeedModal(true);
                  }}
                  onOpenPagesGroups={() => {
                    setDeepLinkedPageId(null);
                    setDeepLinkedGroupId(null);
                    setPagesGroupsTab('pages');
                    setShowPagesGroupsModal(true);
                  }}
                  onOpenScheduledMessages={() => setShowScheduledModal(true)}
                  onOpenArchivedVault={() => setShowArchivedModal(true)}
                  onOpenMediaEditor={() => openMediaEditorStudio({ destination: 'post' })}
                  onOpenChatCustomization={() => {
                    setSettingsInitialSection('customization');
                    setShowSettingsDrawer(true);
                  }}
                  onOpenSafety={() => setShowSafetyModal(true)}
                  onOpenKeyBackup={() => {
                    setKeyBackupInitialTab('backup');
                    setShowKeyBackupModal(true);
                  }}
                  onOpenSettings={() => setShowSettingsDrawer(true)}
                  onOpenSupport={handleOpenSupport}
                  onOpenDiagnostics={() => setShowDiagnosticsModal(true)}
                  onOpenDemoAiCall={() => openDemoAiCall('voice')}
                  onOpenAdmin={() => setShowAdminModal(true)}
                  onLockNow={() => setIsLocked(true)}
                  onSignOut={() => void handleSignOut()}
                />
              </Suspense>
            )}
          </div>
        )}

        {/* Right Primary Stage (Desktop: Chats / Updates / Communities / Calls / You; Mobile: Active Chat View) */}
        {(isDesktopViewport || mobileView === 'chat') && (
          <div className="flex flex-1 min-w-0 h-full">
            {isDesktopViewport && mainTab === 'updates' ? (
              <Suspense fallback={null}>
                <UpdatesHubPanel
                  profile={profile}
                  locale={activeLocale}
                  nowMs={expiryNowMs}
                  statusPosts={activeStatusPosts}
                  peerDirectories={peerDirectories}
                  savedContactUidSet={savedContactUidSet}
                  joinedPages={joinedPages}
                  publicPages={publicPages}
                  feedPosts={visibleGlobalFeedPosts}
                  allowStatuses={workspaceSettings.allowStatuses !== false}
                  onOpenStatusComposer={(initialKind = 'text') => {
                    setStatusComposeKind(initialKind);
                    setStatusModalMode('compose');
                    setStatusAuthorId(null);
                    setShowStatusModal(true);
                  }}
                  onOpenStatusViewer={(authorId) => {
                    setStatusComposeKind('text');
                    setStatusModalMode(authorId ? 'view' : 'hub');
                    setStatusAuthorId(authorId || null);
                    setShowStatusModal(true);
                  }}
                  onOpenStatusPrivacy={() => {
                    setYouInitialView('privacy');
                    setMainTab('you');
                    setMobileView('list');
                  }}
                  onOpenGlobalFeed={(openComposer) => {
                    setGlobalFeedOpenComposer(Boolean(openComposer));
                    setShowGlobalFeedModal(true);
                  }}
                  onOpenPagesHub={(tab = 'pages', createKind = 'page') => {
                    setDeepLinkedPageId(null);
                    setDeepLinkedGroupId(null);
                    setPagesGroupsTab(tab);
                    setPagesGroupsCreateKind(createKind);
                    setShowPagesGroupsModal(true);
                  }}
                  onOpenPageById={(pageId) => {
                    setDeepLinkedGroupId(null);
                    setDeepLinkedPageId(pageId);
                    setPagesGroupsTab('pages');
                    setShowPagesGroupsModal(true);
                  }}
                  onToggleFollowPage={handleToggleFollowPageQuick}
                  onOpenProfileViewer={(uid) => setViewedProfileUid(uid)}
                  onOpenUniversalSearch={(q) => openUniversalSearch(q || '', 'all')}
                />
              </Suspense>
            ) : isDesktopViewport && mainTab === 'communities' ? (
              <Suspense fallback={null}>
                <CommunitiesHubPanel
                  profile={profile}
                  locale={activeLocale}
                  joinedGroups={joinedGroups}
                  publicGroups={publicGroups}
                  joinedPages={joinedPages}
                  publicPages={publicPages}
                  onOpenPagesGroups={(tab = 'groups', createKind = 'group') => {
                    setDeepLinkedPageId(null);
                    setDeepLinkedGroupId(null);
                    setPagesGroupsTab(tab);
                    setPagesGroupsCreateKind(createKind);
                    setShowPagesGroupsModal(true);
                  }}
                  onOpenGroupById={(groupId) => {
                    setDeepLinkedPageId(null);
                    setDeepLinkedGroupId(groupId);
                    setPagesGroupsTab('groups');
                    setShowPagesGroupsModal(true);
                  }}
                  onOpenPageById={(pageId) => {
                    setDeepLinkedGroupId(null);
                    setDeepLinkedPageId(pageId);
                    setPagesGroupsTab('pages');
                    setShowPagesGroupsModal(true);
                  }}
                  onOpenChatRoom={(chatId) => {
                    setActiveChatId(chatId);
                    setMainTab('chats');
                    setMobileView('chat');
                  }}
                />
              </Suspense>
            ) : isDesktopViewport && mainTab === 'calls' ? (
              <Suspense fallback={null}>
                <QuickCallModal
                  variant="embedded"
                  isOpen={true}
                  onClose={() => setMainTab('chats')}
                  profile={profile}
                  chats={chats}
                  savedContacts={contacts}
                  peerDirectories={peerDirectories}
                  nowMs={expiryNowMs}
                  blockedUidSet={blockedUidSet}
                  allowVoiceCalls={workspaceSettings.allowVoiceCalls}
                  allowVideoCalls={workspaceSettings.allowVideoCalls !== false}
                  isAdmin={isAdmin}
                  maintenanceMode={workspaceSettings.maintenanceMode}
                  callLogs={callLogs}
                  onClearCallLogs={() => setCallLogs(clearCallHistory(firebaseUser.uid))}
                  favoritePeerUids={favoriteCallUids}
                  onToggleFavoritePeer={(peerUid) =>
                    setFavoriteCallUids(toggleFavoriteCallUid(firebaseUser.uid, peerUid))
                  }
                  onOpenScheduledMessages={() => setShowScheduledModal(true)}
                  onOpenCommunityEvents={() => {
                    setDeepLinkedPageId(null);
                    setDeepLinkedGroupId(null);
                    setPagesGroupsTab('groups');
                    setShowPagesGroupsModal(true);
                  }}
                  onStartChatCall={handleStartCall}
                  onStartDirectCall={handleStartDirectCallFromProfile}
                  onStartDirectChat={handleStartDirectChat}
                  onSelectChat={(chatId) => {
                    setActiveChatId(chatId);
                    setMainTab('chats');
                    setMobileView('chat');
                  }}
                  onViewProfile={(uid) => setViewedProfileUid(uid)}
                  onOpenDemoAiCall={openDemoAiCall}
                />
              </Suspense>
            ) : isDesktopViewport && mainTab === 'you' ? (
              <Suspense fallback={null}>
                <YouHubPanel
                  key={`desktop-${youInitialView}`}
                  profile={profile}
                  currentPresence={currentPresence}
                  myVerifiedBadge={myVerifiedBadge}
                  locale={activeLocale}
                  theme={theme}
                  isAdmin={isAdmin}
                  savedContacts={contacts}
                  peerDirectories={peerDirectories}
                  followersEdges={myFollowersEdges}
                  followingEdges={myFollowingEdges}
                  profileViews={myProfileViews}
                  blockedCount={blockedUsers.length}
                  pendingScheduledCount={pendingScheduledCount}
                  archivedCount={archivedChatIds.length + archivedMessages.length}
                  draftsCount={mediaDraftsCount}
                  unresolvedIssuesCount={
                    diagnosticsSnapshot.issues.filter((i) => !i.resolved).length
                  }
                  hasKeyBackup={hasKeyBackup}
                  initialView={youInitialView}
                  onUpdatePrivacyPrefs={handleUpdatePrivacyPrefs}
                  onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
                  onSwitchPresence={handleQuickSwitchOwnPresence}
                  onDeleteProfileView={(viewerUid) => deleteProfileView(profile.uid, viewerUid)}
                  onOpenProfileAlerts={() => {
                    setProfileModalInitialTab('alerts');
                    setShowProfileModal(true);
                  }}
                  onQuickSaveStatusMessage={handleQuickSaveStatusMessage}
                  onToggleTheme={() => void handleToggleTheme()}
                  onOpenProfile={() => {
                    setProfileModalInitialTab('identity');
                    setShowProfileModal(true);
                  }}
                  onOpenProfileViewer={(uid) => setViewedProfileUid(uid)}
                  onOpenStatusComposer={() => {
                    setStatusComposeKind('text');
                    setStatusModalMode('compose');
                    setStatusAuthorId(null);
                    setShowStatusModal(true);
                  }}
                  onOpenContacts={() => setShowContactsModal(true)}
                  onOpenDiscover={() => {
                    setDiscoverInitialQuery('');
                    setShowDiscoverModal(true);
                  }}
                  onOpenGlobalFeed={() => {
                    setGlobalFeedOpenComposer(false);
                    setShowGlobalFeedModal(true);
                  }}
                  onOpenPagesGroups={() => {
                    setDeepLinkedPageId(null);
                    setDeepLinkedGroupId(null);
                    setPagesGroupsTab('pages');
                    setShowPagesGroupsModal(true);
                  }}
                  onOpenScheduledMessages={() => setShowScheduledModal(true)}
                  onOpenArchivedVault={() => setShowArchivedModal(true)}
                  onOpenMediaEditor={() => openMediaEditorStudio({ destination: 'post' })}
                  onOpenChatCustomization={() => {
                    setSettingsInitialSection('customization');
                    setShowSettingsDrawer(true);
                  }}
                  onOpenSafety={() => setShowSafetyModal(true)}
                  onOpenKeyBackup={() => {
                    setKeyBackupInitialTab('backup');
                    setShowKeyBackupModal(true);
                  }}
                  onOpenSettings={() => setShowSettingsDrawer(true)}
                  onOpenSupport={handleOpenSupport}
                  onOpenDiagnostics={() => setShowDiagnosticsModal(true)}
                  onOpenDemoAiCall={() => openDemoAiCall('voice')}
                  onOpenAdmin={() => setShowAdminModal(true)}
                  onLockNow={() => setIsLocked(true)}
                  onSignOut={() => void handleSignOut()}
                />
              </Suspense>
            ) : (
              <ChatViewport
                chat={activeChat}
                messages={displayedMessages}
                hasMoreMessages={hasMoreMessages}
                onLoadMoreMessages={() => setMessageDisplayLimit((prev) => prev + 60)}
                onUpdateDisappearingTimer={
                  activeChat
                    ? (timerSec) => updateChatDisappearingTimer(activeChat.id, timerSec)
                    : undefined
                }
                currentUserId={firebaseUser.uid}
                locale={activeLocale}
                theme={theme}
                customization={activeChat ? chatCustomizations[activeChat.id] : undefined}
                typingPeers={activeTypingPeers}
                recordingPeers={activeRecordingPeers}
                isOnline={isOnline && !firestoreOffline}
                voicePlaybackSpeed={voicePlaybackSpeed}
                voiceAutoPlayNext={voiceAutoPlayNext}
                peerDirectories={peerDirectories}
                peerEntry={activeChatPeerEntry}
                peerOnlineStatusLabel={activeChatPeerStatusLabel}
                isChatArchived={Boolean(activeChat && archivedChatIds.includes(activeChat.id))}
                isPeerBlocked={Boolean(activeChatPeerEntry && blockedUidSet.has(activeChatPeerEntry.uid))}
                canSendTyping={
                  profile.typingIndicatorsEnabled !== false &&
                  workspaceSettings.allowTypingIndicators
                }
                isAdmin={isAdmin}
                workspaceSettings={workspaceSettings}
                enterToSend={enterToSend}
                imageQualityPreset={imageQualityPreset}
                onOpenUserProfile={(uid) => setViewedProfileUid(uid)}
                onTypingActivity={handleTypingActivity}
                onBackMobile={() => setMobileView('list')}
                onCloseChat={handleCloseChat}
                onSendMessage={handleSendMessage}
                onRetryFailedMessage={handleRetryFailedMessage}
                onDismissFailedMessage={handleDismissFailedMessage}
                onResyncChatKey={handleResyncChatKey}
                onRetryMediaChunks={handleRetryMediaChunks}
                chunkUploadProgress={chunkUploadProgress}
                onDeleteMessage={(msgId) =>
                  activeChat ? deleteEncryptedMessage(activeChat.id, msgId) : Promise.resolve()
                }
                onToggleReaction={handleToggleReaction}
                onForwardMessage={(msg) => setForwardTargetMessage(msg)}
                onArchiveMessage={handleArchiveMessage}
                onToggleArchiveChat={
                  activeChat ? () => void handleToggleArchiveChat(activeChat.id) : undefined
                }
                onStartCall={handleStartCall}
                onOpenChatCustomization={() => {
                  setSettingsInitialSection('customization');
                  setShowSettingsDrawer(true);
                }}
                onOpenSafetyModal={() => setShowSafetyModal(true)}
                onBlockPeer={
                  activeChatPeerEntry
                    ? () =>
                        void handleBlockUser({
                          blockedUid: activeChatPeerEntry.uid,
                          blockedName: activeChatPeerEntry.displayName,
                          blockedUsername: activeChatPeerEntry.username,
                          reason: 'Blocked from direct chat',
                        })
                    : undefined
                }
                onUnblockPeer={
                  activeChatPeerEntry
                    ? () =>
                        void handleUnblockUser(
                          activeChatPeerEntry.uid,
                          activeChatPeerEntry.displayName
                        )
                    : undefined
                }
                onReportTarget={(target) => setReportTarget(target)}
                onOpenNewChat={() => setShowNewChatModal(true)}
                pendingScheduledCount={pendingScheduledCount}
                onScheduleMessage={handleScheduleMessage}
                onOpenScheduledMessages={() => setShowScheduledModal(true)}
                roomKeyReady={Boolean(activeChat && roomKeys[activeChat.id])}
                readReceiptsEnabled={profile.readReceiptsEnabled !== false}
                showSmartReplies={showSmartReplies}
                onToggleSmartReplies={() => {
                  setShowSmartReplies((prev) => {
                    const next = !prev;
                    localStorage.setItem('clearline_show_smart_replies', String(next));
                    return next;
                  });
                }}
                onOpenDemoAiCall={openDemoAiCall}
                liveShares={chatLiveLocations}
                myLiveShare={myActiveLiveShare}
                isWatchingLiveGps={isWatchingLiveGps}
                liveGpsError={liveGpsError}
                defaultLiveDurationMins={liveLocationDefaultMins}
                livePingIntervalSec={livePingIntervalSec}
                distanceUnit={distanceUnit}
                onOpenUniversalSearch={() => openUniversalSearch('', 'chats')}
                onEditMessage={handleEditEncryptedMessage}
                onClearChatHistory={
                  activeChat
                    ? (deleteOwnMessages) =>
                        handleClearChatHistoryForRoom(activeChat.id, deleteOwnMessages)
                    : undefined
                }
                onDeleteOrLeaveChat={
                  activeChat ? () => handlePurgeOrDeleteChatForRoom(activeChat) : undefined
                }
                onStartLiveLocation={handleStartLiveLocation}
                onPingLiveLocationNow={handlePingLiveLocationNow}
                onExtendLiveLocation={handleExtendLiveLocation}
                onTogglePauseLiveLocation={handleTogglePauseLiveLocation}
                onStopLiveLocation={handleStopLiveLocation}
                onChangeLivePingIntervalSec={(sec) => {
                  setLivePingIntervalSec(sec);
                  localStorage.setItem('clearline_live_loc_ping_sec', String(sec));
                }}
                onChangeDistanceUnit={(unit) => {
                  setDistanceUnit(unit);
                  localStorage.setItem('clearline_distance_unit', unit);
                }}
                animatedReactionsEnabled={animatedReactionsEnabled}
                onOpenGlobalFeed={() => {
                  setGlobalFeedOpenComposer(false);
                  setShowGlobalFeedModal(true);
                }}
                onOpenGlobalFeedComposer={() => {
                  setGlobalFeedOpenComposer(true);
                  setShowGlobalFeedModal(true);
                }}
                onOpenQuickCall={() => {
                  setMainTab('calls');
                  setMobileView('list');
                }}
                onStartDirectCall={handleStartDirectCallFromProfile}
                onStartDirectChat={handleStartDirectChat}
                currentUserName={profile.displayName}
                homePeers={homeQuickCallPeers}
                homeFeedPosts={visibleGlobalFeedPosts}
                savedContactUidSet={savedContactUidSet}
                nowMs={expiryNowMs}
                onOpenMediaEditor={(media) =>
                  openMediaEditorStudio({
                    media: media || null,
                    destination: 'chat',
                    onApply: (res) => {
                      void handleSendMessage({
                        kind: res.kind === 'image' ? 'image' : 'file',
                        text: res.caption || res.name,
                        mediaDataUrl: res.dataUrl,
                        mediaMimeType: res.mimeType,
                        mediaName: res.name,
                        mediaSize: res.dataUrl.length,
                      });
                    },
                  })
                }
                isChatMuted={Boolean(activeChat && chatCustomizations[activeChat.id]?.muted)}
                isChatPinned={Boolean(activeChat && chatCustomizations[activeChat.id]?.pinned)}
                onToggleMuteChat={
                  activeChat ? () => void handleToggleMuteChat(activeChat.id) : undefined
                }
                onTogglePinChat={
                  activeChat ? () => void handleTogglePinChat(activeChat.id) : undefined
                }
                onOpenNewGroup={() => {
                  setDeepLinkedPageId(null);
                  setDeepLinkedGroupId(null);
                  setPagesGroupsTab('groups');
                  setPagesGroupsCreateKind('group');
                  setShowPagesGroupsModal(true);
                }}
                savedContacts={contacts}
                customContactLists={profile.customContactLists || []}
                onSaveContactListTags={async (peer, tags) => {
                  await saveUserContact(
                    firebaseUser.uid,
                    peer,
                    savedContactUidSet.has(peer.uid)
                  );
                  await updateContactListTags(firebaseUser.uid, peer.uid, tags);
                }}
              />
            )}
          </div>
        )}
      </div>

      {/* Mobile Bottom 5-Tab Navigation: Chats | Updates | Communities | Calls | You */}
      {mobileView === 'list' && (
        <nav
          aria-label="Primary navigation"
          className="md:hidden relative z-30 grid grid-cols-5 min-h-[66px] pb-[env(safe-area-inset-bottom)] border-t border-[#E9EDEF] dark:border-[#222E35] bg-white/95 dark:bg-[#111B21]/95 backdrop-blur-md shrink-0 px-1"
        >
          <button
            type="button"
            onClick={() => {
              setMainTab('chats');
              setMobileView('list');
            }}
            aria-current={mainTab === 'chats' ? 'page' : undefined}
            className="min-h-[54px] py-1 flex flex-col items-center justify-center gap-0.5 cursor-pointer"
          >
            <span
              className={`relative px-4 py-1 rounded-full transition-colors flex items-center justify-center ${
                mainTab === 'chats'
                  ? 'bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                  : 'text-[#54656F] dark:text-[#AEBAC1]'
              }`}
            >
              <MessageSquare className="h-5 w-5" />
              {totalUnreadCount > 0 && (
                <span className="absolute -top-0.5 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#25D366] text-[10px] font-mono font-bold text-[#111B21] flex items-center justify-center tabular-nums">
                  {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
                </span>
              )}
            </span>
            <span
              className={`text-[11px] truncate max-w-full px-0.5 ${
                mainTab === 'chats'
                  ? 'font-bold text-[#111B21] dark:text-[#E9EDEF]'
                  : 'font-medium text-[#54656F] dark:text-[#AEBAC1]'
              }`}
            >
              {t('chatsTab')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMainTab('updates');
              setMobileView('list');
            }}
            aria-current={mainTab === 'updates' ? 'page' : undefined}
            className="min-h-[54px] py-1 flex flex-col items-center justify-center gap-0.5 cursor-pointer"
          >
            <span
              className={`relative px-4 py-1 rounded-full transition-colors flex items-center justify-center ${
                mainTab === 'updates'
                  ? 'bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                  : 'text-[#54656F] dark:text-[#AEBAC1]'
              }`}
            >
              <Radio className="h-5 w-5" />
              {totalUnseenStatusAuthors > 0 && (
                <span className="absolute top-1 right-2.5 h-2 w-2 rounded-full bg-[#25D366]" />
              )}
            </span>
            <span
              className={`text-[11px] truncate max-w-full px-0.5 ${
                mainTab === 'updates'
                  ? 'font-bold text-[#111B21] dark:text-[#E9EDEF]'
                  : 'font-medium text-[#54656F] dark:text-[#AEBAC1]'
              }`}
            >
              {t('updatesTab')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMainTab('communities');
              setMobileView('list');
            }}
            aria-current={mainTab === 'communities' ? 'page' : undefined}
            className="min-h-[54px] py-1 flex flex-col items-center justify-center gap-0.5 cursor-pointer"
          >
            <span
              className={`px-4 py-1 rounded-full transition-colors flex items-center justify-center ${
                mainTab === 'communities'
                  ? 'bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                  : 'text-[#54656F] dark:text-[#AEBAC1]'
              }`}
            >
              <Users className="h-5 w-5" />
            </span>
            <span
              className={`text-[11px] truncate max-w-full px-0.5 ${
                mainTab === 'communities'
                  ? 'font-bold text-[#111B21] dark:text-[#E9EDEF]'
                  : 'font-medium text-[#54656F] dark:text-[#AEBAC1]'
              }`}
            >
              {t('communitiesTab')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMainTab('calls');
              setMobileView('list');
            }}
            aria-current={mainTab === 'calls' ? 'page' : undefined}
            className="min-h-[54px] py-1 flex flex-col items-center justify-center gap-0.5 cursor-pointer"
          >
            <span
              className={`px-4 py-1 rounded-full transition-colors flex items-center justify-center ${
                mainTab === 'calls'
                  ? 'bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                  : 'text-[#54656F] dark:text-[#AEBAC1]'
              }`}
            >
              <Phone className="h-5 w-5" />
            </span>
            <span
              className={`text-[11px] truncate max-w-full px-0.5 ${
                mainTab === 'calls'
                  ? 'font-bold text-[#111B21] dark:text-[#E9EDEF]'
                  : 'font-medium text-[#54656F] dark:text-[#AEBAC1]'
              }`}
            >
              {t('callsTab')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setYouInitialView('main');
              setMainTab('you');
              setMobileView('list');
            }}
            aria-current={mainTab === 'you' ? 'page' : undefined}
            className="min-h-[54px] py-1 flex flex-col items-center justify-center gap-0.5 cursor-pointer"
          >
            <span
              className={`px-3 py-0.5 rounded-full transition-colors flex items-center justify-center ${
                mainTab === 'you'
                  ? 'bg-[#D8FDD2] dark:bg-[#0A332C]'
                  : ''
              }`}
            >
              <ProfileAvatar
                avatarDataUrl={profile.avatarDataUrl}
                photoURL={profile.photoURL}
                displayName={profile.displayName}
                photoFrameId={profile.photoFrameId}
                photoFrameExpiresAtMs={profile.photoFrameExpiresAtMs}
                showFrameEmblem={false}
                className={`h-6 w-6 rounded-full ${
                  mainTab === 'you' ? 'ring-2 ring-[#008069] dark:ring-[#00A884]' : ''
                }`}
                textClassName="text-[10px] font-bold"
                iconClassName="h-3.5 w-3.5"
                emojiClassName="text-sm leading-none"
                fallbackBgClassName="bg-[#DFE5E7] dark:bg-[#2A3942] text-[#54656F] dark:text-[#E9EDEF]"
              />
            </span>
            <span
              className={`text-[11px] truncate max-w-full px-0.5 ${
                mainTab === 'you'
                  ? 'font-bold text-[#111B21] dark:text-[#E9EDEF]'
                  : 'font-medium text-[#54656F] dark:text-[#AEBAC1]'
              }`}
            >
              {t('youTab')}
            </span>
          </button>
        </nav>
      )}

      <Suspense fallback={null}>
        {showNewChatModal && (
          <NewChatModal
            isOpen={showNewChatModal}
            onClose={() => setShowNewChatModal(false)}
            currentUserId={firebaseUser.uid}
            maxGroupMembers={workspaceSettings.maxGroupMembers}
            savedContacts={contacts}
            customContactLists={profile.customContactLists || []}
            onStartDirectChat={handleStartDirectChat}
            onStartGroupChat={handleStartGroupChat}
            onOpenSelfSync={handleOpenSelfSync}
            onViewProfile={(uid) => {
              setShowNewChatModal(false);
              setViewedProfileUid(uid);
            }}
            onOpenDiscover={() => {
              setDiscoverInitialQuery('');
              setShowDiscoverModal(true);
            }}
          />
        )}

        {showContactsModal && (
          <ContactsManagerModal
            isOpen={showContactsModal}
            onClose={() => setShowContactsModal(false)}
            profile={profile}
            currentPresence={currentPresence}
            myFingerprint={myFingerprint}
            savedContacts={contacts}
            phoneContacts={phoneContacts}
            onStartDirectChat={handleStartDirectChat}
            onStartGroupChat={handleStartGroupChat}
            onProfilePhoneUpdated={(phoneNumber) =>
              setProfile((prev) => (prev ? { ...prev, phoneNumber } : prev))
            }
            onCustomListsUpdated={(customContactLists) =>
              setProfile((prev) => (prev ? { ...prev, customContactLists } : prev))
            }
            onViewProfile={(uid) => {
              setShowContactsModal(false);
              setViewedProfileUid(uid);
            }}
          />
        )}

        {showDiscoverModal && (
          <DiscoverPeopleModal
            isOpen={showDiscoverModal}
            initialQuery={discoverInitialQuery}
            onClose={() => {
              setShowDiscoverModal(false);
              setDiscoverInitialQuery('');
            }}
            profile={profile}
            savedContacts={contacts}
            myFollowingEdges={myFollowingEdges}
            nowMs={expiryNowMs}
            blockedUidSet={blockedUidSet}
            onViewProfile={(uid) => {
              setShowDiscoverModal(false);
              setDiscoverInitialQuery('');
              setViewedProfileUid(uid);
            }}
            onStartDirectChat={handleStartDirectChat}
          />
        )}

        {showArchivedModal && (
          <ArchivedVaultModal
            isOpen={showArchivedModal}
            onClose={() => setShowArchivedModal(false)}
            locale={activeLocale}
            archivedChats={archivedChats}
            archivedMessages={archivedMessages}
            decryptedPreviews={decryptedPreviews}
            onOpenChat={(chatId) => {
              setActiveChatId(chatId);
              setMainTab('chats');
              setMobileView('chat');
            }}
            onUnarchiveChat={handleToggleArchiveChat}
            onUnarchiveMessage={(archiveId) => unarchiveIndividualMessage(profile.uid, archiveId)}
          />
        )}

        {Boolean(forwardTargetMessage) && (
          <ForwardMessageModal
            isOpen={Boolean(forwardTargetMessage)}
            message={forwardTargetMessage}
            chats={chats}
            archivedChatIds={archivedChatIds}
            participantNamesMap={participantNamesMap}
            currentUserId={firebaseUser.uid}
            peerDirectories={peerDirectories}
            onClose={() => setForwardTargetMessage(null)}
            onConfirmForward={handleConfirmForwardMessages}
          />
        )}

        {showSafetyModal && (
          <SafetyNumberModal
            isOpen={showSafetyModal}
            onClose={() => setShowSafetyModal(false)}
            currentUserId={firebaseUser.uid}
            myFingerprint={myFingerprint}
            activeChat={activeChat}
            hasKeyBackup={hasKeyBackup}
            onOpenKeyBackup={() => {
              setShowSafetyModal(false);
              setKeyBackupInitialTab('backup');
              setShowKeyBackupModal(true);
            }}
          />
        )}

        {showProfileModal && (
          <UserProfileModal
            isOpen={showProfileModal}
            initialTab={profileModalInitialTab}
            onClose={() => {
              setShowProfileModal(false);
              setProfileModalInitialTab('identity');
            }}
            profile={profile}
            currentPresence={currentPresence}
            myVerifiedBadge={myVerifiedBadge}
            myFingerprint={myFingerprint}
            myProfileViewsCount={myProfileViews.length}
            savedContacts={contacts}
            onPreviewOwnProfile={() => {
              setShowProfileModal(false);
              setProfileModalInitialTab('identity');
              setViewedProfileUid(profile.uid);
            }}
            onSaveProfile={handleSaveProfile}
          />
        )}

        {showProfileSetupModal && (
          <ProfileSetupModal
            isOpen={showProfileSetupModal}
            onClose={() => setShowProfileSetupModal(false)}
            onSkip={() => {
              try {
                localStorage.setItem(
                  `clearline_profile_setup_done_v1_${profile.uid}`,
                  'skipped'
                );
              } catch {
                // Ignore storage errors
              }
              setShowProfileSetupModal(false);
              setPeerPermissionNotice(
                'You can add your profile photo, cover, and bio anytime from Profile or Quick Setup.'
              );
            }}
            profile={profile}
            currentPresence={currentPresence}
            onSaveProfile={handleSaveProfile}
          />
        )}

        {showSettingsDrawer && (
          <SettingsDrawer
            isOpen={showSettingsDrawer}
            initialSection={settingsInitialSection}
            onClose={() => {
              setShowSettingsDrawer(false);
              setSettingsInitialSection('all');
            }}
            profile={profile}
            locale={activeLocale}
            onChangeLocale={handleChangeLocale}
            isAdmin={isAdmin}
            workspaceSettings={workspaceSettings}
            announcements={announcements}
            chats={chats}
            activeChatId={activeChatId}
            chatCustomizations={chatCustomizations}
            savedContacts={contacts}
            phoneContacts={phoneContacts}
            theme={theme}
            soundEnabled={soundAlertsEnabled}
            enterToSend={enterToSend}
            imageQualityPreset={imageQualityPreset}
            textScalePct={textScalePct}
            autoLockMinutes={autoLockMinutes}
            defaultStatusHours={defaultStatusHours}
            onToggleTheme={() => void handleToggleTheme()}
            onToggleSound={() => {
              setSoundAlertsEnabled((prev) => {
                const next = !prev;
                localStorage.setItem('clearline_sound_enabled', String(next));
                return next;
              });
            }}
            onToggleEnterToSend={() => {
              setEnterToSend((prev) => {
                const next = !prev;
                localStorage.setItem('clearline_enter_to_send', String(next));
                return next;
              });
            }}
            onChangeImageQuality={(preset) => {
              setImageQualityPreset(preset);
              localStorage.setItem('clearline_image_quality', preset);
            }}
            onChangeTextScale={(pct) => setTextScalePct(pct)}
            onChangeAutoLockMinutes={(mins) => {
              setAutoLockMinutes(mins);
              localStorage.setItem('clearline_auto_lock_mins', String(mins));
            }}
            onChangeDefaultStatusHours={(hrs) => {
              setDefaultStatusHours(hrs);
              localStorage.setItem('clearline_default_status_hours', String(hrs));
            }}
            onSaveChatCustomization={(
              chatId: string,
              input: {
                patternId: ChatWallpaperPatternId;
                customImageDataUrl?: string | null;
                dimOpacity: number;
                bubbleStyle?: ChatBubbleStyle;
              }
            ) => saveChatCustomization(profile.uid, chatId, input)}
            onResetChatCustomization={(chatId: string) =>
              resetChatCustomization(profile.uid, chatId)
            }
            onOpenProfile={() => setShowProfileModal(true)}
            onOpenProfileViewer={() => setViewedProfileUid(profile.uid)}
            onOpenDiscover={() => {
              setDiscoverInitialQuery('');
              setShowDiscoverModal(true);
            }}
            onOpenPagesGroups={() => {
              setDeepLinkedPageId(null);
              setDeepLinkedGroupId(null);
              setPagesGroupsTab('pages');
              setShowPagesGroupsModal(true);
            }}
            onOpenAdmin={() => setShowAdminModal(true)}
            onOpenSupport={handleOpenSupport}
            onOpenDemoAiCall={openDemoAiCall}
            blockedCount={blockedUsers.length}
            hiddenCount={
              hiddenContentItems.filter((item) => isHiddenItemActive(item, statusNowMs)).length
            }
            onUpdateBiometric={async (enabled, credentialId) => {
              await updateUserPreferences(profile.uid, {
                biometricEnabled: enabled,
                ...(credentialId ? { biometricCredentialId: credentialId } : {}),
              });
              setProfile((prev) =>
                prev
                  ? {
                      ...prev,
                      biometricEnabled: enabled,
                      biometricCredentialId: credentialId || prev.biometricCredentialId,
                    }
                  : prev
              );
            }}
            onUpdatePush={async (enabled) => {
              await updateUserPreferences(profile.uid, { pushEnabled: enabled });
              setProfile((prev) => (prev ? { ...prev, pushEnabled: enabled } : prev));
              if (enabled) {
                const sub = await registerPushSubscription();
                if (sub) {
                  await savePushDeviceSubscription(profile.uid, sub);
                }
              }
            }}
            onLockNow={() => {
              setShowSettingsDrawer(false);
              setIsLocked(true);
            }}
            onSignOut={() => void handleSignOut()}
            pendingOutboxCount={outboxItems.length}
            onFlushOutbox={handleFlushOutbox}
            liveLocationDefaultMins={liveLocationDefaultMins}
            liveLocationPingSec={livePingIntervalSec}
            distanceUnit={distanceUnit}
            onChangeLiveLocationDefaultMins={(mins) => {
              setLiveLocationDefaultMins(mins);
              localStorage.setItem('clearline_live_loc_mins', String(mins));
            }}
            onChangeLiveLocationPingSec={(sec) => {
              setLivePingIntervalSec(sec);
              localStorage.setItem('clearline_live_loc_ping_sec', String(sec));
            }}
            onChangeDistanceUnit={(unit) => {
              setDistanceUnit(unit);
              localStorage.setItem('clearline_distance_unit', unit);
            }}
            onOpenUniversalSearch={() => {
              setShowSettingsDrawer(false);
              openUniversalSearch('', 'all');
            }}
            draftsCount={mediaDraftsCount}
            onOpenMediaEditor={() => openMediaEditorStudio({ destination: 'post' })}
            unresolvedIssuesCount={
              diagnosticsSnapshot.issues.filter((i) => !i.resolved).length
            }
            onOpenDiagnostics={() => setShowDiagnosticsModal(true)}
            autoDiagnosticsEnabled={diagnosticsSnapshot.enabled}
            onToggleAutoDiagnostics={(enabled) => setAutoDiagnosticsEnabled(enabled)}
            animatedReactionsEnabled={animatedReactionsEnabled}
            onToggleAnimatedReactions={(enabled) => {
              setAnimatedReactionsEnabled(enabled);
              localStorage.setItem('clearline_animated_reactions', String(enabled));
            }}
            hasKeyBackup={hasKeyBackup}
            onOpenKeyBackup={() => {
              setShowSettingsDrawer(false);
              setKeyBackupInitialTab('backup');
              setShowKeyBackupModal(true);
            }}
            privacyShieldEnabled={privacyShieldEnabled}
            onTogglePrivacyShield={(enabled) => {
              setPrivacyShieldEnabled(enabled);
              localStorage.setItem('clearline_privacy_shield', String(enabled));
              if (!enabled) setIsPrivacyShieldActive(false);
            }}
            lockOnTabSwitch={lockOnTabSwitch}
            onToggleLockOnTabSwitch={(enabled) => {
              setLockOnTabSwitch(enabled);
              localStorage.setItem('clearline_lock_on_tab_switch', String(enabled));
            }}
            onClearDeviceCache={handleClearTransientCaches}
            onSignOutAndWipeDevice={handleSignOutAndWipeDevice}
            voicePlaybackSpeed={voicePlaybackSpeed}
            onChangeVoicePlaybackSpeed={(speed) => {
              setVoicePlaybackSpeed(speed);
              localStorage.setItem('clearline_voice_speed', String(speed));
            }}
            voiceAutoPlayNext={voiceAutoPlayNext}
            onToggleVoiceAutoPlayNext={(enabled) => {
              setVoiceAutoPlayNext(enabled);
              localStorage.setItem('clearline_voice_autoplay_next', String(enabled));
            }}
            autoAdvanceStories={autoAdvanceStories}
            onToggleAutoAdvanceStories={(enabled) => {
              setAutoAdvanceStories(enabled);
              localStorage.setItem('clearline_auto_advance_stories', String(enabled));
            }}
            defaultCallDataSaver={defaultCallDataSaver || voiceCall.dataSaverMode}
            onToggleDefaultCallDataSaver={(enabled) => {
              setDefaultCallDataSaver(enabled);
              localStorage.setItem('clearline_call_data_saver', String(enabled));
              if (enabled !== voiceCall.dataSaverMode) {
                voiceCall.toggleDataSaverMode();
              }
            }}
            onUpdatePrivacyPrefs={handleUpdatePrivacyPrefs}
          />
        )}

        {showStatusModal && (
          <StatusStoriesModal
            isOpen={showStatusModal}
            initialMode={statusModalMode}
            initialComposeKind={statusComposeKind}
            initialAuthorId={statusAuthorId}
            onClose={() => setShowStatusModal(false)}
            profile={profile}
            peerDirectories={peerDirectories}
            savedContacts={contacts}
            phoneContacts={phoneContacts}
            isAdmin={isAdmin}
            locale={activeLocale}
            nowMs={expiryNowMs}
            statusPosts={activeStatusPosts}
            defaultDurationHours={defaultStatusHours}
            allowStatuses={workspaceSettings.allowStatuses !== false}
            autoAdvanceStories={autoAdvanceStories}
            onOpenUserProfile={(uid) => {
              setShowStatusModal(false);
              setViewedProfileUid(uid);
            }}
            onToggleReaction={(statusId, emoji) =>
              toggleStatusReaction(statusId, firebaseUser.uid, emoji)
            }
            onReplyToStatus={handleReplyToStatus}
            onForwardToChat={(payload) => {
              setShowStatusModal(false);
              handleForwardExternalToChat(payload);
            }}
            onHideStatus={(status, durationMode, customHours) =>
              void handleHideContent({
                targetType: 'status',
                targetId: status.id,
                authorId: status.authorId,
                authorName: status.authorName,
                previewText: status.text || `${status.kind} status`,
                durationMode,
                customHours,
              })
            }
            onBlockUser={(uid, name, username) =>
              void handleBlockUser({
                blockedUid: uid,
                blockedName: name,
                blockedUsername: username,
                reason: 'Blocked from Status Stories',
              })
            }
            onReportTarget={(target) => setReportTarget(target)}
            onOpenMediaEditor={(media, onApply) =>
              openMediaEditorStudio({
                media: media || null,
                destination: 'status',
                onApply: onApply || null,
              })
            }
          />
        )}

        {showGlobalFeedModal && (
          <GlobalFeedModal
            variant="modal"
            isOpen={showGlobalFeedModal}
            onClose={() => {
              setShowGlobalFeedModal(false);
              setGlobalFeedOpenComposer(false);
            }}
            profile={profile}
            locale={activeLocale}
            isAdmin={isAdmin}
            savedContacts={contacts}
            phoneContacts={phoneContacts}
            peerDirectories={peerDirectories}
            nowMs={expiryNowMs}
            sharedPosts={globalFeedPosts}
            initialOpenComposer={globalFeedOpenComposer}
            myFollowingEdges={myFollowingEdges}
            blockedUidSet={blockedUidSet}
            hiddenContentItems={hiddenContentItems}
            onCustomListsUpdated={(customContactLists) =>
              setProfile((prev) => (prev ? { ...prev, customContactLists } : prev))
            }
            onOpenProfileViewer={(uid) => {
              setShowGlobalFeedModal(false);
              setViewedProfileUid(uid);
            }}
            onStartDirectChat={handleStartDirectChat}
            onStartDirectCall={handleStartDirectCallFromProfile}
            onOpenQuickCall={() => {
              setShowGlobalFeedModal(false);
              setGlobalFeedOpenComposer(false);
              setMainTab('calls');
              setMobileView('list');
            }}
            onForwardToChat={(payload) => {
              setShowGlobalFeedModal(false);
              handleForwardExternalToChat(payload);
            }}
            onHideFeedPost={(post, durationMode, customHours) =>
              void handleHideContent({
                targetType: 'post',
                targetId: post.id,
                authorId: post.authorId,
                authorName: post.authorName,
                previewText: post.text || 'Photo update',
                durationMode,
                customHours,
              })
            }
            onUnhideContent={(itemId) => void handleUnhideContent(itemId)}
            onBlockAuthor={(uid, name, username) =>
              void handleBlockUser({
                blockedUid: uid,
                blockedName: name,
                blockedUsername: username,
                reason: 'Blocked from Global Feed',
              })
            }
            onReportTarget={(target) => setReportTarget(target)}
            onOpenSafetySettings={() => {
              setShowGlobalFeedModal(false);
              handleOpenSupport('safety');
            }}
            animatedReactionsEnabled={animatedReactionsEnabled}
            onOpenMediaEditor={(media, onApply) =>
              openMediaEditorStudio({
                media: media || null,
                destination: 'post',
                onApply: onApply || null,
              })
            }
          />
        )}

        {showScheduledModal && (
          <ScheduledMessagesModal
            isOpen={showScheduledModal}
            onClose={() => setShowScheduledModal(false)}
            locale={activeLocale}
            scheduledMessages={scheduledMessages}
            roomKeys={roomKeys}
            onOpenChat={(chatId) => {
              setActiveChatId(chatId);
              setMainTab('chats');
              setMobileView('chat');
            }}
          />
        )}

        {Boolean(viewedProfileUid) && (
          <ProfileViewerModal
            targetUid={viewedProfileUid}
            onClose={() => setViewedProfileUid(null)}
            viewerProfile={profile}
            viewerDirectoryFallback={ownDirectoryFallback}
            currentOwnPresence={currentPresence}
            statusPosts={activeStatusPosts}
            feedPosts={globalFeedPosts}
            locale={activeLocale}
            isAdmin={isAdmin}
            peerDirectories={peerDirectories}
            savedContactUidSet={savedContactUidSet}
            myProfileViews={myProfileViews}
            watchedPresenceUids={profile.watchedPresenceUids || []}
            nowMs={expiryNowMs}
            blockedUidSet={blockedUidSet}
            hiddenContentItems={hiddenContentItems}
            animatedReactionsEnabled={animatedReactionsEnabled}
            isBlocked={Boolean(viewedProfileUid && blockedUidSet.has(viewedProfileUid))}
            onStartDirectChat={handleStartDirectChat}
            onStartDirectCall={handleStartDirectCallFromProfile}
            onOpenStatusViewer={(authorId) => {
              setViewedProfileUid(null);
              setStatusComposeKind('text');
              setStatusModalMode('view');
              setStatusAuthorId(authorId);
              setShowStatusModal(true);
            }}
            onOpenEditOwnProfile={() => {
              setViewedProfileUid(null);
              setProfileModalInitialTab('identity');
              setShowProfileModal(true);
            }}
            onOpenProfileAlerts={() => {
              setViewedProfileUid(null);
              setProfileModalInitialTab('alerts');
              setShowProfileModal(true);
            }}
            onSwitchOwnPresence={handleQuickSwitchOwnPresence}
            onToggleWatchPeerPresence={handleToggleWatchPeerPresence}
            onDeleteProfileView={(viewerUid) => deleteProfileView(profile.uid, viewerUid)}
            onOpenGlobalFeedComposer={() => {
              setViewedProfileUid(null);
              setGlobalFeedOpenComposer(true);
              setShowGlobalFeedModal(true);
            }}
            onOpenProfileViewer={(uid) => setViewedProfileUid(uid)}
            onForwardToChat={(payload) => {
              setViewedProfileUid(null);
              handleForwardExternalToChat(payload);
            }}
            onBlockUser={(entry) =>
              handleBlockUser({
                blockedUid: entry.uid,
                blockedName: entry.displayName,
                blockedUsername: entry.username,
                reason: 'Blocked from profile',
              })
            }
            onUnblockUser={(uid, name) => handleUnblockUser(uid, name)}
            onReportUser={(target) => setReportTarget(target)}
            savedContacts={contacts}
            mySafetyFingerprint={myFingerprint}
            onOpenAddressBook={() => setShowContactsModal(true)}
          />
        )}

        {showSupportModal && (
          <SupportModal
            isOpen={showSupportModal}
            onClose={() => setShowSupportModal(false)}
            initialTab={supportInitialTab}
            currentUid={profile.uid}
            currentName={profile.displayName}
            currentEmail={profile.email}
            tickets={mySupportTickets}
            reports={myReports}
            blockedUsers={blockedUsers}
            hiddenItems={hiddenContentItems}
            onToast={(msg) => setPeerPermissionNotice(msg)}
            onOpenDemoAiCall={openDemoAiCall}
          />
        )}

        {Boolean(reportTarget) && (
          <ReportModal
            target={reportTarget}
            onClose={() => setReportTarget(null)}
            currentUid={profile.uid}
            currentName={profile.displayName}
            isOwnerAlreadyBlocked={Boolean(
              reportTarget?.targetOwnerId && blockedUidSet.has(reportTarget.targetOwnerId)
            )}
            onOpenSupport={() => handleOpenSupport('tickets')}
            onToast={(msg) => setPeerPermissionNotice(msg)}
          />
        )}
      </Suspense>

      {sidebarChatActionTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Manage Chat History"
          onClick={(e) => {
            if (!sidebarChatActionBusy && e.target === e.currentTarget) {
              setSidebarChatActionTarget(null);
              setSidebarChatActionError(null);
            }
          }}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl">
            <div>
              {(() => {
                const actionTitle = resolveChatDisplayTitle(
                  sidebarChatActionTarget.chat,
                  firebaseUser.uid,
                  {
                    peerDirectories,
                    participantNames: participantNamesMap[sidebarChatActionTarget.chat.id],
                    currentUserDisplayName: profile.displayName,
                  }
                );
                return (
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    {sidebarChatActionTarget.mode === 'clear'
                      ? `Clear history in "${actionTitle}"`
                      : sidebarChatActionTarget.chat.type === 'group' &&
                        sidebarChatActionTarget.chat.createdBy !== firebaseUser.uid &&
                        !isAdmin
                      ? `Leave "${actionTitle}"?`
                      : `Delete "${actionTitle}"?`}
                  </h3>
                );
              })()}
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {sidebarChatActionTarget.mode === 'clear'
                  ? 'Hides all prior messages in this conversation across your devices without deleting the room.'
                  : 'Removes queued messages, live location shares, and clears or deletes this chat.'}
              </p>
            </div>

            {sidebarChatActionTarget.mode === 'clear' && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={sidebarChatDeleteOwnMsgs}
                  onChange={(e) => setSidebarChatDeleteOwnMsgs(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-emerald-600"
                />
                <span className="text-slate-700 dark:text-slate-200">
                  Also permanently delete messages I sent from Firestore for all members
                </span>
              </label>
            )}

            {sidebarChatActionError && (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                {sidebarChatActionError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={sidebarChatActionBusy}
                onClick={() => {
                  setSidebarChatActionTarget(null);
                  setSidebarChatActionError(null);
                }}
                className="min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sidebarChatActionBusy}
                onClick={async () => {
                  setSidebarChatActionBusy(true);
                  setSidebarChatActionError(null);
                  try {
                    if (sidebarChatActionTarget.mode === 'clear') {
                      await handleClearChatHistoryForRoom(
                        sidebarChatActionTarget.chat.id,
                        sidebarChatDeleteOwnMsgs
                      );
                    } else {
                      await handlePurgeOrDeleteChatForRoom(sidebarChatActionTarget.chat);
                    }
                    setSidebarChatActionTarget(null);
                  } catch (err) {
                    setSidebarChatActionError(
                      err instanceof Error ? err.message : 'Unable to update chat history.'
                    );
                  } finally {
                    setSidebarChatActionBusy(false);
                  }
                }}
                className={`min-h-[38px] px-4 rounded-xl text-white text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                  sidebarChatActionTarget.mode === 'delete'
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-amber-600 hover:bg-amber-500'
                }`}
              >
                {sidebarChatActionBusy
                  ? 'Working...'
                  : sidebarChatActionTarget.mode === 'clear'
                  ? 'Clear History'
                  : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        {isAdmin && showAdminModal && (
          <AdminPanelModal
            isOpen={showAdminModal}
            onClose={() => setShowAdminModal(false)}
            profile={profile}
            isBootstrappedAdmin={isBootstrappedAdmin}
            myAdminRecord={myAdminRecord}
            workspaceSettings={workspaceSettings}
            announcements={announcements}
            locale={activeLocale}
            pendingOutboxCount={outboxItems.length}
            onFlushOutbox={handleFlushOutbox}
            onOpenUserProfile={(uid) => {
              setShowAdminModal(false);
              setViewedProfileUid(uid);
            }}
            onOpenDemoAiCall={openDemoAiCall}
          />
        )}

        {showPagesGroupsModal && (
          <PagesGroupsModal
            isOpen={showPagesGroupsModal}
            initialTab={pagesGroupsTab}
            initialCreateKind={pagesGroupsCreateKind}
            initialPageId={deepLinkedPageId}
            initialGroupId={deepLinkedGroupId}
            onClose={() => {
              setShowPagesGroupsModal(false);
              setDeepLinkedPageId(null);
              setDeepLinkedGroupId(null);
            }}
            profile={profile}
            locale={activeLocale}
            isAdmin={isAdmin}
            savedContacts={contacts}
            blockedUidSet={blockedUidSet}
            activeHiddenKeySet={activeHiddenKeySet}
            onCreateEncryptedGroupFromPeers={handleCreateGroupAndReturnId}
            onOpenChatRoom={(id) => {
              setActiveChatId(id);
              setMainTab('chats');
              setMobileView('chat');
            }}
            onOpenUserProfile={(uid) => {
              setShowPagesGroupsModal(false);
              setViewedProfileUid(uid);
            }}
            onForwardToChat={(payload) => {
              setShowPagesGroupsModal(false);
              handleForwardExternalToChat(payload);
            }}
            onHideCommunityItem={(input) => void handleHideContent(input)}
            onBlockUser={(uid, name) =>
              void handleBlockUser({
                blockedUid: uid,
                blockedName: name,
                reason: 'Blocked from Pages & Groups',
              })
            }
            onReportTarget={(target) => setReportTarget(target)}
            animatedReactionsEnabled={animatedReactionsEnabled}
          />
        )}


        {showDemoAiCallModal && (
          <DemoAiCallModal
            isOpen={showDemoAiCallModal}
            initialMode={demoCallInitialMode}
            onClose={() => setShowDemoAiCallModal(false)}
            callerName={profile.displayName}
            locale={activeLocale}
            isAdmin={isAdmin}
            onTestCompleted={(summary) =>
              setPeerPermissionNotice(`Demo AI Call QA check finished (${summary}).`)
            }
          />
        )}

        {showUniversalSearchModal && (
            <UniversalSearchModal
            isOpen={showUniversalSearchModal}
            initialQuery={universalSearchInitialQuery}
            initialTab={universalSearchInitialTab}
            onClose={() => setShowUniversalSearchModal(false)}
            profile={profile}
            locale={activeLocale}
            chats={chats}
            decryptedPreviews={decryptedPreviews}
            participantNamesMap={participantNamesMap}
            peerDirectories={peerDirectories}
            activeChatMessages={displayedMessages}
            activeChat={activeChat}
            savedContacts={contacts}
            statusPosts={activeStatusPosts}
            blockedUidSet={blockedUidSet}
            onSelectChat={(chatId) => {
              setActiveChatId(chatId);
              setMainTab('chats');
              setMobileView('chat');
            }}
            onOpenUserProfile={(uid) => setViewedProfileUid(uid)}
            onStartDirectChat={handleStartDirectChat}
            onOpenPage={(pageId) => {
              setDeepLinkedGroupId(null);
              setDeepLinkedPageId(pageId);
              setPagesGroupsTab('pages');
              setShowPagesGroupsModal(true);
            }}
            onOpenGroup={(groupId) => {
              setDeepLinkedPageId(null);
              setDeepLinkedGroupId(groupId);
              setPagesGroupsTab('groups');
              setShowPagesGroupsModal(true);
            }}
            onOpenGlobalFeed={() => {
              setGlobalFeedOpenComposer(false);
              setShowGlobalFeedModal(true);
            }}
            onOpenStatusViewer={(authorId) => {
              setStatusModalMode('view');
              setStatusAuthorId(authorId);
              setShowStatusModal(true);
            }}
            onSharePlaceToActiveChat={activeChat ? handleSharePlaceToActiveChat : undefined}
          />
        )}

        {showMediaEditorModal && (
          <MediaEditorModal
            isOpen={showMediaEditorModal}
            onClose={() => {
              setShowMediaEditorModal(false);
              setMediaEditorInitialMedia(null);
              mediaEditorApplyCbRef.current = null;
            }}
            initialMedia={mediaEditorInitialMedia}
            initialDestination={mediaEditorInitialDest}
            chats={chats}
            activeChatId={activeChatId}
            savedContactsCount={contacts.length}
            defaultStatusHours={defaultStatusHours}
            defaultImageQualityPreset={imageQualityPreset}
            onApplyToActiveComposer={mediaEditorApplyCbRef.current || undefined}
            onPublishToGlobalFeed={handlePublishStudioToFeed}
            onPublishToStatus={handlePublishStudioToStatus}
            onSendToChat={handleSendStudioToChat}
            onDraftsChanged={(count) => setMediaDraftsCount(count)}
          />
        )}

        {showDiagnosticsModal && (
          <DiagnosticsModal
            isOpen={showDiagnosticsModal}
            onClose={() => setShowDiagnosticsModal(false)}
            snapshot={diagnosticsSnapshot}
            onRunScan={async () => {
              await runAutoHealthScan({
                isOnline,
                firestoreOffline,
                pendingOutboxCount: outboxItems.length,
              });
            }}
            onExecuteFixAction={handleExecuteDiagnosticFix}
          />
        )}

        {showKeyBackupModal && (
          <KeyBackupModal
            isOpen={showKeyBackupModal}
            initialTab={keyBackupInitialTab}
            onClose={() => setShowKeyBackupModal(false)}
            currentUserId={firebaseUser.uid}
            myFingerprint={myFingerprint}
            onBackupStatusChange={(has) => setHasKeyBackup(has)}
            onIdentityRestored={(next) => {
              setMyPrivateKey(next.privateKey);
              setMyPublicKeyJwk(next.publicKeyJwk);
              setMyFingerprint(next.safetyFingerprint);
              roomKeysRef.current = {};
              setRoomKeys({});
              mediaChunkCacheRef.current = {};
              decryptedPayloadCacheRef.current.clear();
              setDecryptedChunkMedia({});
              setCloudBackupMismatch(false);
              setPeerPermissionNotice(
                'Encryption key identity restored. Previous chats and attachments are re-unlocking.'
              );
            }}
          />
        )}
      </Suspense>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ClearLineApp />
    </ErrorBoundary>
  );
}
