import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  AtSign,
  Ban,
  Bell,
  BellOff,
  BookmarkCheck,
  BookmarkPlus,
  Calendar,
  Check,
  ChevronRight,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Flag,
  Forward,
  Globe,
  Image as ImageIcon,
  Languages,
  Link2,
  Lock,
  MapPin,
  MessageCircle,
  MessageSquare,
  MoreVertical,
  Phone,
  Pin,
  Play,
  Plus,
  Share2,
  ShieldCheck,
  Smartphone,
  SmilePlus,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Video,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import {
  AnimatedEmojiPickerTray,
  AnimatedEmojiReactionsBar,
  DoubleTapHeartBurst,
} from './AnimatedEmojiReactions';
import { FeedPostCommentsDrawer } from './FeedPostCommentsDrawer';
import { AnimatedPresenceBadge, AnimatedPresenceStatus } from './PresenceIndicator';
import {
  formatFrameRemainingLabel,
  resolveActiveProfileFrame,
} from '../lib/profileFrames';
import { ProfileAvatar, ProfileCoverBanner } from './ProfileMediaVisuals';
import { VerifiedBadge } from './VerifiedBadge';
import { ActionMenu } from './ActionMenu';
import { SafetyNumberModal } from './SafetyNumberModal';
import {
  canViewerCallUser,
  canViewerSeeOnlineStatus,
  canViewerSeeProfile,
  deleteGlobalFeedPost,
  deleteProfileView,
  fetchProfileViews,
  fetchTargetProfileMetrics,
  followOrSubscribeUser,
  formatPeerLastSeenLabel,
  isHiddenItemActive,
  listUserFollowEdges,
  recordProfileView,
  resolveEffectivePresence,
  saveUserContact,
  toggleGlobalFeedReaction,
  unfollowUser,
  updateContactListTags,
  updateGlobalFeedPost,
  verifyDirectChatPermission,
} from '../lib/chatService';
import { db } from '../lib/firebase';
import { buildOsmMapUrl } from '../lib/geolocation';
import { useTranslation } from '../lib/i18n';
import { translateSingleText } from '../lib/translator';
import {
  MAX_PROFILE_BIO_WORDS,
  buildSocialHref,
  countWords,
  getSocialPlatformMeta,
} from '../lib/profileVisuals';
import { sanitizeSafeExternalUrl } from '../lib/urlSafety';
import type {
  FollowEdge,
  GlobalFeedPost,
  HiddenContentItem,
  ProfileViewRecord,
  ReportTargetInput,
  StatusPost,
  UserContact,
  UserDirectoryEntry,
  UserPresence,
  UserPrivateProfile,
} from '../types/chat';

interface ProfileViewerModalProps {
  targetUid: string | null;
  onClose: () => void;
  viewerProfile: UserPrivateProfile;
  viewerDirectoryFallback?: UserDirectoryEntry | null;
  currentOwnPresence?: UserPresence;
  statusPosts: StatusPost[];
  feedPosts?: GlobalFeedPost[];
  locale?: string;
  isAdmin?: boolean;
  peerDirectories?: Record<string, UserDirectoryEntry>;
  savedContactUidSet?: Set<string>;
  myProfileViews?: ProfileViewRecord[];
  watchedPresenceUids?: string[];
  nowMs?: number;
  blockedUidSet?: Set<string>;
  hiddenContentItems?: HiddenContentItem[];
  animatedReactionsEnabled?: boolean;
  isBlocked?: boolean;
  onStartDirectChat: (peer: UserDirectoryEntry) => Promise<void>;
  onStartDirectCall?: (peer: UserDirectoryEntry, mode: 'voice' | 'video') => Promise<void>;
  onOpenStatusViewer: (authorId: string) => void;
  onOpenEditOwnProfile: () => void;
  onOpenProfileAlerts?: () => void;
  onSwitchOwnPresence?: (presence: UserPresence) => Promise<void>;
  onToggleWatchPeerPresence?: (targetUid: string, targetName?: string) => Promise<void>;
  onDeleteProfileView?: (viewerUid: string) => Promise<void>;
  onOpenGlobalFeedComposer?: () => void;
  onOpenProfileViewer?: (uid: string) => void;
  onForwardToChat?: (payload: {
    senderName: string;
    kind: 'text' | 'image';
    text: string;
    mediaDataUrl?: string;
    mediaName?: string;
  }) => void;
  onFollowChanged?: () => void;
  onBlockUser?: (entry: UserDirectoryEntry) => Promise<void>;
  onUnblockUser?: (uid: string, name?: string) => Promise<void>;
  onReportUser?: (target: ReportTargetInput) => void;
  savedContacts?: UserContact[];
  mySafetyFingerprint?: string;
  onOpenAddressBook?: () => void;
}

type ProfileSectionTab = 'posts' | 'stories' | 'about';
type ProfileFeedFilter = 'all' | 'photos' | 'pinned';
type ConnectionsSheetMode = 'followers' | 'subscribers' | 'following' | 'views' | null;

export const ProfileViewerModal: React.FC<ProfileViewerModalProps> = ({
  targetUid,
  onClose,
  viewerProfile,
  viewerDirectoryFallback,
  currentOwnPresence,
  statusPosts,
  feedPosts = [],
  locale = 'en',
  isAdmin = false,
  peerDirectories = {},
  savedContactUidSet,
  myProfileViews,
  watchedPresenceUids,
  nowMs,
  blockedUidSet,
  hiddenContentItems = [],
  animatedReactionsEnabled = true,
  isBlocked = false,
  onStartDirectChat,
  onStartDirectCall,
  onOpenStatusViewer,
  onOpenEditOwnProfile,
  onOpenProfileAlerts,
  onSwitchOwnPresence,
  onToggleWatchPeerPresence,
  onDeleteProfileView,
  onOpenGlobalFeedComposer,
  onOpenProfileViewer,
  onForwardToChat,
  onFollowChanged,
  onBlockUser,
  onUnblockUser,
  onReportUser,
  savedContacts = [],
  mySafetyFingerprint = '',
  onOpenAddressBook,
}) => {
  const { t } = useTranslation(locale);
  const [rawEntry, setRawEntry] = useState<UserDirectoryEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const [metrics, setMetrics] = useState<{
    followersCount: number;
    subscribersCount: number;
    followingCount: number;
    myEdge: FollowEdge | null;
  }>({
    followersCount: 0,
    subscribersCount: 0,
    followingCount: 0,
    myEdge: null,
  });
  const [busyAction, setBusyAction] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedSafety, setCopiedSafety] = useState(false);
  const [copiedAbout, setCopiedAbout] = useState(false);
  const [copiedSocialId, setCopiedSocialId] = useState<string | null>(null);
  const [bioExpanded, setBioExpanded] = useState(false);
  const [savedToContacts, setSavedToContacts] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileSectionTab>('posts');
  const [feedFilter, setFeedFilter] = useState<ProfileFeedFilter>('all');
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [reactionPickerPostId, setReactionPickerPostId] = useState<string | null>(null);
  const [doubleTapPostId, setDoubleTapPostId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [translatedPosts, setTranslatedPosts] = useState<
    Record<string, { text: string; detectedLang: string; showOriginal?: boolean }>
  >({});
  const [translatingPostIds, setTranslatingPostIds] = useState<Record<string, boolean>>({});
  const [feedToast, setFeedToast] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [sheetMode, setSheetMode] = useState<ConnectionsSheetMode>(null);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [sheetEdges, setSheetEdges] = useState<FollowEdge[]>([]);
  const [loadedViews, setLoadedViews] = useState<ProfileViewRecord[]>([]);
  const [switchingPresence, setSwitchingPresence] = useState(false);
  const [editingContact, setEditingContact] = useState(false);
  const [verifyEncryptionOpen, setVerifyEncryptionOpen] = useState(false);
  const [editFirstName, setEditFirstName] = useState('');
  const [editLastName, setEditLastName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editSyncDevice, setEditSyncDevice] = useState(true);
  const [editListTags, setEditListTags] = useState<string[]>([]);
  const [savingContactEdit, setSavingContactEdit] = useState(false);
  const [editContactError, setEditContactError] = useState<string | null>(null);

  const showActionToast = (msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => {
      setActionToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  useEffect(() => {
    if (!targetUid) {
      setRawEntry(null);
      return;
    }
    let cancelled = false;
    const isSelfTarget = targetUid === viewerProfile.uid;
    const initialSeed = isSelfTarget
      ? viewerDirectoryFallback || peerDirectories[targetUid] || null
      : peerDirectories[targetUid] || null;

    setRawEntry(initialSeed);
    setLoading(!initialSeed);
    setError(null);
    setBioExpanded(false);
    setSheetMode(null);
    setSheetEdges([]);
    setEditingContact(false);
    setEditContactError(null);
    setVerifyEncryptionOpen(false);
    setActiveTab('posts');
    setFeedFilter('all');
    setExpandedComments({});
    setReactionPickerPostId(null);

    const dirRef = doc(db, 'userDirectory', targetUid);
    const unsubDir = onSnapshot(
      dirRef,
      (dirSnap) => {
        if (cancelled) return;
        const loadedEntry = dirSnap.exists()
          ? (dirSnap.data() as UserDirectoryEntry)
          : isSelfTarget && viewerDirectoryFallback
          ? viewerDirectoryFallback
          : null;
        setRawEntry(loadedEntry);
        setLoading(false);
      },
      (err) => {
        if (cancelled) return;
        if (!initialSeed) {
          setError(err instanceof Error ? err.message : 'Unable to load user profile.');
        }
        setLoading(false);
      }
    );

    const loadExtras = async () => {
      try {
        if (!isSelfTarget) {
          const dirData = initialSeed || (await getDoc(dirRef).then((s) => (s.exists() ? (s.data() as UserDirectoryEntry) : null)).catch(() => null));
          if (dirData) {
            void recordProfileView(dirData.uid, viewerProfile, dirData);
          }
        }
        const [m, contactSnap, ownViews] = await Promise.all([
          fetchTargetProfileMetrics(targetUid, viewerProfile.uid),
          !isSelfTarget
            ? getDoc(doc(db, 'users', viewerProfile.uid, 'contacts', targetUid)).catch(() => null)
            : Promise.resolve(null),
          isSelfTarget && !myProfileViews
            ? fetchProfileViews(viewerProfile.uid, 80).catch(() => ({
                totalViews: 0,
                viewers: [] as ProfileViewRecord[],
              }))
            : Promise.resolve(null),
        ]);
        if (!cancelled) {
          setMetrics(m);
          setSavedToContacts(Boolean(contactSnap && contactSnap.exists()));
          if (ownViews) setLoadedViews(ownViews.viewers);
        }
      } catch (err) {
        if (!cancelled && !initialSeed) {
          setError(err instanceof Error ? err.message : 'Unable to load user profile.');
        }
      }
    };

    void loadExtras();
    return () => {
      cancelled = true;
      unsubDir();
    };
  }, [targetUid, viewerProfile.uid]);

  const entry = useMemo<UserDirectoryEntry | null>(() => {
    if (!targetUid) return null;
    const isSelfTarget = targetUid === viewerProfile.uid;
    const base = rawEntry || (isSelfTarget ? viewerDirectoryFallback || null : peerDirectories[targetUid] || null);
    if (!base) return null;
    if (isSelfTarget && viewerDirectoryFallback) {
      return {
        ...base,
        ...viewerDirectoryFallback,
        presence: currentOwnPresence || viewerDirectoryFallback.presence || base.presence || 'online',
        verifiedBadge: viewerDirectoryFallback.verifiedBadge ?? base.verifiedBadge,
        accountStatus: base.accountStatus,
        moderationNote: base.moderationNote,
      };
    }
    return base;
  }, [targetUid, rawEntry, viewerProfile.uid, viewerDirectoryFallback, peerDirectories, currentOwnPresence]);

  const savedContactRecord = useMemo(
    () => (targetUid ? savedContacts.find((c) => c.contactUid === targetUid) || null : null),
    [savedContacts, targetUid]
  );

  const userStatuses = useMemo(
    () => (targetUid ? statusPosts.filter((s) => s.authorId === targetUid) : []),
    [statusPosts, targetUid]
  );

  const userFeedPosts = useMemo(() => {
    if (!targetUid || isBlocked || blockedUidSet?.has(targetUid)) return [];
    const nowMs = Date.now();
    const hiddenSet = new Set<string>();
    hiddenContentItems.forEach((item) => {
      if (item.targetType === 'post' && isHiddenItemActive(item, nowMs)) {
        hiddenSet.add(item.targetId);
      }
    });
    return feedPosts
      .filter((p) => {
        if (p.authorId !== targetUid) return false;
        if (hiddenSet.has(p.id)) return false;
        if (feedFilter === 'photos' && !p.imageDataUrl) return false;
        if (feedFilter === 'pinned' && !p.pinned) return false;
        return true;
      })
      .sort((a, b) => {
        const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
        if (pinDiff !== 0) return pinDiff;
        const aMs = a.createdAt?.toMillis?.() ?? 0;
        const bMs = b.createdAt?.toMillis?.() ?? 0;
        return bMs - aMs;
      });
  }, [targetUid, isBlocked, blockedUidSet, hiddenContentItems, feedPosts, feedFilter]);

  const mediaGalleryImages = useMemo(() => {
    if (!targetUid || isBlocked || blockedUidSet?.has(targetUid)) return [];
    const list: { id: string; url: string; kind: 'post' | 'story' }[] = [];
    feedPosts.forEach((p) => {
      if (p.authorId === targetUid && p.imageDataUrl) {
        list.push({ id: `p_${p.id}`, url: p.imageDataUrl, kind: 'post' });
      }
    });
    userStatuses.forEach((s) => {
      if (s.imageDataUrl) {
        list.push({ id: `s_${s.id}`, url: s.imageDataUrl, kind: 'story' });
      }
    });
    return list.slice(0, 12);
  }, [targetUid, isBlocked, blockedUidSet, feedPosts, userStatuses]);

  const totalUserPostsCount = useMemo(() => {
    if (!targetUid || isBlocked || blockedUidSet?.has(targetUid)) return 0;
    return feedPosts.filter((p) => p.authorId === targetUid).length;
  }, [targetUid, isBlocked, blockedUidSet, feedPosts]);

  useEffect(() => {
    if (!targetUid) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxImage) {
          setLightboxImage(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [targetUid, lightboxImage, onClose]);

  const profileCreatedMs =
    entry?.profileCreatedAtMs ??
    (targetUid === viewerProfile.uid
      ? viewerProfile.profileCreatedAtMs ?? viewerProfile.createdAt?.toMillis?.()
      : entry?.updatedAt?.toMillis?.()) ??
    null;

  const profileCreatedFormatted = useMemo(() => {
    if (!profileCreatedMs || !Number.isFinite(profileCreatedMs)) return 'Recently joined';
    try {
      return new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(profileCreatedMs));
    } catch {
      return new Date(profileCreatedMs).toLocaleString();
    }
  }, [profileCreatedMs, locale]);

  if (!targetUid) return null;

  const isOwnProfile = targetUid === viewerProfile.uid;
  const effectiveVisibility = entry?.profileVisibility || 'public';
  const canViewFull = entry ? canViewerSeeProfile(entry, viewerProfile.uid) : false;
  const isSavedContact =
    savedToContacts || Boolean(targetUid && savedContactUidSet?.has(targetUid));
  const effectiveNowMs = nowMs ?? Date.now();
  const showPresence = entry
    ? canViewerSeeOnlineStatus(entry, viewerProfile.uid, { isSavedContact })
    : false;
  const effectivePresence = showPresence
    ? resolveEffectivePresence(entry, effectiveNowMs)
    : undefined;
  const peerStatusLabel =
    showPresence && entry
      ? formatPeerLastSeenLabel(entry, viewerProfile.uid, locale, effectiveNowMs, {
          isSavedContact,
        })
      : undefined;
  const isFollowing = Boolean(metrics.myEdge);
  const isSubscribed = Boolean(metrics.myEdge?.subscribed);
  const activeWatchedList = watchedPresenceUids ?? viewerProfile.watchedPresenceUids ?? [];
  const isWatchingPeerPresence = Boolean(entry && activeWatchedList.includes(entry.uid));
  const resolvedProfileViews = myProfileViews ?? loadedViews;
  const profileViewsEnabled = viewerProfile.profileViewsEnabled !== false;

  const openConnectionsSheet = async (mode: Exclude<ConnectionsSheetMode, null>) => {
    if (!entry) return;
    setSheetMode(mode);
    if (mode === 'views') {
      if (!myProfileViews && isOwnProfile) {
        setSheetLoading(true);
        try {
          const v = await fetchProfileViews(viewerProfile.uid, 100);
          setLoadedViews(v.viewers);
        } finally {
          setSheetLoading(false);
        }
      }
      return;
    }
    setSheetLoading(true);
    try {
      const edges = await listUserFollowEdges(entry.uid, viewerProfile.uid, mode);
      setSheetEdges(edges);
    } finally {
      setSheetLoading(false);
    }
  };

  const profileBio = (entry?.bio || '').trim();
  const bioWordCount = countWords(profileBio);
  const isLongBio = profileBio.length > 260 || bioWordCount > 45;
  const displayedSocialLinks =
    entry?.socialLinks && entry.socialLinks.length > 0
      ? entry.socialLinks
      : isOwnProfile && viewerProfile.socialLinks
      ? viewerProfile.socialLinks
      : [];

  const usernameChangeCount =
    typeof entry?.usernameChangeCount === 'number'
      ? entry.usernameChangeCount
      : isOwnProfile && typeof viewerProfile.usernameChangeCount === 'number'
      ? viewerProfile.usernameChangeCount
      : 0;

  const renderLinkifiedText = (rawText: string) => {
    const parts = rawText.split(/(https?:\/\/[^\s<>"']+)/gi);
    return parts.map((part, idx) => {
      if (!part) return null;
      if (/^https?:\/\//i.test(part)) {
        const trailingMatch = part.match(/^(https?:\/\/[^\s<>"']*?)([.,!?;:)\]]+)$/);
        const candidateUrl = trailingMatch ? trailingMatch[1] : part;
        const trailingPunct = trailingMatch ? trailingMatch[2] : '';
        const safeHref = sanitizeSafeExternalUrl(candidateUrl);
        if (safeHref) {
          return (
            <React.Fragment key={`url-${idx}`}>
              <a
                href={safeHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#008069] dark:text-[#00A884] underline underline-offset-2 break-all hover:opacity-80"
              >
                {candidateUrl}
              </a>
              {trailingPunct}
            </React.Fragment>
          );
        }
      }
      return <React.Fragment key={`txt-${idx}`}>{part}</React.Fragment>;
    });
  };

  const handleCopySocialValue = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedSocialId(id);
      window.setTimeout(() => {
        setCopiedSocialId((curr) => (curr === id ? null : curr));
      }, 2000);
    } catch {
      setError('Could not copy link or username.');
    }
  };

  const handleCopyAbout = async () => {
    if (!profileBio) return;
    try {
      await navigator.clipboard.writeText(profileBio);
      setCopiedAbout(true);
      window.setTimeout(() => setCopiedAbout(false), 2000);
    } catch {
      setError('Could not copy About text.');
    }
  };

  const handleToggleFollow = async () => {
    if (!entry || isOwnProfile) return;
    const prevMetrics = metrics;
    const wasFollowing = isFollowing;
    setBusyAction(true);
    setError(null);
    if (wasFollowing) {
      setMetrics((prev) => ({
        ...prev,
        followersCount: Math.max(0, prev.followersCount - 1),
        subscribersCount: prev.myEdge?.subscribed
          ? Math.max(0, prev.subscribersCount - 1)
          : prev.subscribersCount,
        myEdge: null,
      }));
    } else {
      setMetrics((prev) => ({
        ...prev,
        followersCount: prev.followersCount + 1,
        myEdge: {
          id: `${viewerProfile.uid}_${entry.uid}`,
          followerUid: viewerProfile.uid,
          followerName: viewerProfile.displayName,
          targetUid: entry.uid,
          targetName: entry.displayName,
          subscribed: false,
          isPublic: true,
          createdAt: null,
          updatedAt: null,
        },
      }));
    }
    try {
      if (wasFollowing) {
        await unfollowUser(viewerProfile.uid, entry.uid);
        showActionToast(`Unfollowed ${entry.displayName}`);
      } else {
        await followOrSubscribeUser({
          followerUid: viewerProfile.uid,
          followerName: viewerProfile.displayName,
          targetEntry: entry,
          subscribed: false,
        });
        const refreshed = await fetchTargetProfileMetrics(entry.uid, viewerProfile.uid);
        setMetrics(refreshed);
        showActionToast(`Following ${entry.displayName}`);
      }
      onFollowChanged?.();
    } catch (err) {
      setMetrics(prevMetrics);
      setError(err instanceof Error ? err.message : 'Unable to update follow status.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleSubscribe = async () => {
    if (!entry || isOwnProfile) return;
    const prevMetrics = metrics;
    const nextSub = !isSubscribed;
    const wasFollowing = isFollowing;
    setBusyAction(true);
    setError(null);
    setMetrics((prev) => ({
      ...prev,
      followersCount: wasFollowing ? prev.followersCount : prev.followersCount + 1,
      subscribersCount: Math.max(0, prev.subscribersCount + (nextSub ? 1 : -1)),
      myEdge: {
        id: `${viewerProfile.uid}_${entry.uid}`,
        followerUid: viewerProfile.uid,
        followerName: viewerProfile.displayName,
        targetUid: entry.uid,
        targetName: entry.displayName,
        subscribed: nextSub,
        isPublic: prev.myEdge?.isPublic ?? true,
        createdAt: prev.myEdge?.createdAt ?? null,
        updatedAt: prev.myEdge?.updatedAt ?? null,
      },
    }));
    try {
      await followOrSubscribeUser({
        followerUid: viewerProfile.uid,
        followerName: viewerProfile.displayName,
        targetEntry: entry,
        subscribed: nextSub,
      });
      const refreshed = await fetchTargetProfileMetrics(entry.uid, viewerProfile.uid);
      setMetrics(refreshed);
      showActionToast(
        nextSub
          ? `Subscribed to ${entry.displayName}'s updates`
          : `Notifications muted for ${entry.displayName}`
      );
      onFollowChanged?.();
    } catch (err) {
      setMetrics(prevMetrics);
      setError(err instanceof Error ? err.message : 'Unable to update notifications.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveToContacts = async () => {
    if (!entry || savedToContacts || isOwnProfile) return;
    setBusyAction(true);
    setError(null);
    try {
      await saveUserContact(viewerProfile.uid, entry, false);
      setSavedToContacts(true);
      showActionToast(`${entry.displayName} saved to ClearLine Contacts`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save contact.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleMessage = async () => {
    if (!entry) return;
    setBusyAction(true);
    setError(null);
    try {
      const check = await verifyDirectChatPermission(
        viewerProfile.uid,
        entry,
        savedToContacts
      );
      if (!check.allowed) {
        setError(check.reason || 'Messaging is restricted by this user.');
        return;
      }
      await onStartDirectChat(entry);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open chat.');
    } finally {
      setBusyAction(false);
    }
  };

  const callCheck = entry
    ? canViewerCallUser(entry, viewerProfile.uid, { isSavedContact: savedToContacts })
    : { allowed: false };

  const handleCall = async (mode: 'voice' | 'video') => {
    if (!entry || !onStartDirectCall) return;
    if (!callCheck.allowed) {
      setError(callCheck.reason || 'Calls are restricted by this user.');
      return;
    }
    setBusyAction(true);
    setError(null);
    try {
      await onStartDirectCall(entry, mode);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start call.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCopyProfileLink = async () => {
    if (!entry) return;
    const url = `${window.location.origin}/?connect=${encodeURIComponent(entry.uid)}`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({
          title: `${entry.displayName} on ClearLine`,
          text: entry.bio || `Connect with ${entry.displayName} on ClearLine`,
          url,
        });
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      try {
        await navigator.clipboard.writeText(url);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
      } catch {
        setError('Could not share profile link.');
      }
    }
  };

  const showFeedNotice = (msg: string) => {
    setFeedToast(msg);
    window.setTimeout(() => {
      setFeedToast((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  const formatFeedTime = (post: GlobalFeedPost) => {
    const ms = post.createdAt?.toMillis?.();
    if (!ms) return 'Just now';
    try {
      return new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ms));
    } catch {
      return new Date(ms).toLocaleTimeString();
    }
  };

  const handleTranslatePost = async (post: GlobalFeedPost) => {
    if (!post.text.trim()) return;
    const existing = translatedPosts[post.id];
    if (existing) {
      setTranslatedPosts((prev) => ({
        ...prev,
        [post.id]: { ...existing, showOriginal: !existing.showOriginal },
      }));
      return;
    }
    setTranslatingPostIds((prev) => ({ ...prev, [post.id]: true }));
    try {
      const res = await translateSingleText({ text: post.text, targetLocale: locale });
      setTranslatedPosts((prev) => ({
        ...prev,
        [post.id]: {
          text: res.translatedText,
          detectedLang: res.detectedSourceLang,
          showOriginal: false,
        },
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to translate post.');
    } finally {
      setTranslatingPostIds((prev) => {
        const next = { ...prev };
        delete next[post.id];
        return next;
      });
    }
  };

  const handleShareFeedPost = async (post: GlobalFeedPost) => {
    const locSuffix = post.locationLabel ? `\n📍 ${post.locationLabel}` : '';
    const mapSuffix =
      typeof post.locationLat === 'number' && typeof post.locationLng === 'number'
        ? `\n${buildOsmMapUrl(post.locationLat, post.locationLng)}`
        : '';
    const shareBody = `${post.authorName}: ${post.text}${locSuffix}${mapSuffix}`;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `${post.authorName} on ClearLine`,
          text: shareBody,
        });
        showFeedNotice('Post shared');
      } else {
        await navigator.clipboard.writeText(shareBody);
        showFeedNotice('Post details copied');
      }
    } catch {
      try {
        await navigator.clipboard.writeText(shareBody);
        showFeedNotice('Post details copied');
      } catch {
        // Ignore cancelled share
      }
    }
  };

  const handleCopySafetyNumber = async () => {
    if (!entry?.safetyFingerprint) return;
    try {
      await navigator.clipboard.writeText(entry.safetyFingerprint);
      setCopiedSafety(true);
      window.setTimeout(() => setCopiedSafety(false), 2000);
      window.setTimeout(() => {
        void navigator.clipboard.writeText('').catch(() => {});
      }, 60_000);
    } catch {
      setError('Could not copy safety number.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#F0F2F5] dark:bg-[#0B141A] flex flex-col w-full h-[100dvh] overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Top Contact Info Header */}
        <header className="sticky top-0 z-30 px-2 sm:px-6 min-h-[58px] py-2 border-b border-[#E9EDEF] dark:border-[#222E35] bg-[#F0F2F5] dark:bg-[#202C33] shrink-0">
          <div className="max-w-3xl w-full mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Back to chats"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#54656F] hover:text-[#111B21] dark:text-[#AEBAC1] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <h2 className="text-base sm:text-lg font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                {isOwnProfile ? 'Profile' : 'Contact info'}
              </h2>
            </div>

            {entry && (
              <div className="flex items-center gap-1 shrink-0">
                {isOwnProfile ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleCopyProfileLink()}
                      aria-label="Share profile"
                      title="Share Profile"
                      className="min-h-[40px] px-3 rounded-full text-xs font-medium text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/5 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedLink ? (
                        <Check className="h-4 w-4 text-[#008069] dark:text-[#00A884]" />
                      ) : (
                        <Share2 className="h-4 w-4" />
                      )}
                      <span className="hidden sm:inline">{copiedLink ? 'Shared' : 'Share'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenEditOwnProfile();
                      }}
                      className="min-h-[38px] px-3.5 rounded-full bg-[#008069] hover:bg-[#017561] dark:bg-[#00A884] dark:hover:bg-[#06CF9C] text-white dark:text-[#111B21] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                  </>
                ) : (
                  <ActionMenu
                    ariaLabel="Contact info options"
                    title="More contact options"
                    triggerClassName="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full text-[#54656F] hover:text-[#111B21] dark:text-[#AEBAC1] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                    trigger={<MoreVertical className="h-5 w-5" />}
                    items={[
                      {
                        id: 'share_contact',
                        label: 'Share',
                        icon: <Share2 className="h-4 w-4" />,
                        onSelect: () => {
                          void handleCopyProfileLink();
                        },
                      },
                      {
                        id: 'edit_contact',
                        label: 'Edit',
                        icon: <Edit3 className="h-4 w-4" />,
                        onSelect: () => {
                          const existingContact = savedContacts.find(
                            (c) => c.contactUid === entry.uid
                          );
                          const currentName = (
                            existingContact?.displayName ||
                            entry.displayName ||
                            ''
                          ).trim();
                          const nameParts = currentName.split(/\s+/);
                          setEditFirstName(nameParts[0] || '');
                          setEditLastName(nameParts.slice(1).join(' '));
                          setEditPhone(
                            existingContact?.phoneNumber || ''
                          );
                          setEditListTags(existingContact?.listTags || []);
                          try {
                            const savedSync = localStorage.getItem(
                              `clearline_contact_sync_${entry.uid}`
                            );
                            setEditSyncDevice(savedSync !== 'false');
                          } catch {
                            setEditSyncDevice(true);
                          }
                          setEditingContact(true);
                        },
                      },
                      {
                        id: 'view_address_book',
                        label: 'View in address book',
                        icon: <Users className="h-4 w-4" />,
                        onSelect: () => {
                          if (onOpenAddressBook) {
                            onClose();
                            onOpenAddressBook();
                          } else {
                            showActionToast('Saved in your ClearLine Contacts book.');
                          }
                        },
                      },
                      {
                        id: 'verify_security_code',
                        label: 'Verify security code',
                        icon: <ShieldCheck className="h-4 w-4" />,
                        onSelect: () => setVerifyEncryptionOpen(true),
                      },
                    ]}
                  />
                )}
              </div>
            )}
          </div>
        </header>

        {loading && !entry ? (
          <div className="flex-1 flex items-center justify-center p-10 text-sm text-[#667781] dark:text-[#8696A0]">
            Loading contact info...
          </div>
        ) : !entry ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
              Profile unavailable
            </p>
            <p className="text-xs text-[#667781] dark:text-[#8696A0] max-w-sm">
              {error || 'This ClearLine profile has not initialized its directory key yet.'}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 rounded-full bg-[#008069] text-white text-xs font-semibold cursor-pointer"
            >
              Back
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-3xl w-full mx-auto space-y-2.5 pb-[max(2rem,env(safe-area-inset-bottom))]">
              {/* Centered Hero Section with Wall Cover */}
              <section className="bg-white dark:bg-[#111B21] border-b border-[#E9EDEF] dark:border-[#222E35] pb-5">
                <div className="relative h-36 sm:h-48 w-full overflow-hidden bg-slate-900">
                  <ProfileCoverBanner
                    coverDataUrl={canViewFull ? entry?.coverDataUrl : undefined}
                    alt={`${entry.displayName} wall cover`}
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/15" />

                  {canViewFull && userStatuses.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenStatusViewer(entry.uid);
                      }}
                      className="absolute top-3 left-3 min-h-[34px] px-3 inline-flex items-center gap-1.5 rounded-full bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21] text-xs font-semibold shadow-md hover:opacity-95 cursor-pointer"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Status ({userStatuses.length})</span>
                    </button>
                  )}
                </div>

                {/* Centered Avatar */}
                <div className="px-4 flex flex-col items-center text-center -mt-14 relative z-10">
                  <div className="relative h-28 w-28 sm:h-32 sm:w-32 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (canViewFull && userStatuses.length > 0) {
                          onClose();
                          onOpenStatusViewer(entry.uid);
                        } else if (entry.avatarDataUrl || entry.photoURL) {
                          const raw = entry.avatarDataUrl || entry.photoURL;
                          if (raw && (raw.startsWith('data:image/') || raw.startsWith('http'))) {
                            setLightboxImage(raw);
                          }
                        }
                      }}
                      className={`h-full w-full rounded-full p-1 bg-white dark:bg-[#111B21] shadow-md block cursor-pointer ${
                        canViewFull && userStatuses.length > 0
                          ? 'ring-[3px] ring-[#00A884]'
                          : ''
                      }`}
                    >
                      <ProfileAvatar
                        avatarDataUrl={entry.avatarDataUrl}
                        photoURL={entry.photoURL}
                        displayName={entry.displayName}
                        photoFrameId={entry.photoFrameId}
                        photoFrameExpiresAtMs={entry.photoFrameExpiresAtMs}
                        frameNowMs={effectiveNowMs}
                        className="h-full w-full rounded-full"
                        textClassName="text-3xl font-bold"
                        iconClassName="h-12 w-12"
                        emojiClassName="text-5xl leading-none"
                      />
                    </button>
                    {showPresence && effectivePresence && (
                      <AnimatedPresenceBadge
                        presence={effectivePresence}
                        size="lg"
                        showOffline
                        ringClassName="ring-white dark:ring-[#111B21]"
                        className="absolute bottom-1.5 right-1.5 pointer-events-none"
                      />
                    )}
                  </div>

                  {/* Name & @handle */}
                  <div className="mt-3 space-y-1 max-w-md">
                    <div className="flex items-center justify-center gap-1.5 flex-wrap">
                      <h1 className="text-xl sm:text-2xl font-bold text-[#111B21] dark:text-[#E9EDEF]">
                        {entry.displayName}
                      </h1>
                      {entry.verifiedBadge && <VerifiedBadge size="md" />}
                      {effectiveVisibility !== 'public' && (
                        <Lock className="h-4 w-4 text-[#667781] dark:text-[#8696A0]" />
                      )}
                    </div>
                    <div className="flex items-center justify-center gap-1.5 flex-wrap text-xs sm:text-sm text-[#667781] dark:text-[#8696A0] font-mono">
                      <span>{entry.username ? `@${entry.username}` : 'ClearLine member'}</span>
                      {peerStatusLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <AnimatedPresenceStatus
                            presence={effectivePresence}
                            statusLabel={peerStatusLabel}
                            className="font-sans"
                          />
                        </>
                      )}
                    </div>
                    {(() => {
                      const activeFrame = resolveActiveProfileFrame(
                        entry.photoFrameId,
                        entry.photoFrameExpiresAtMs,
                        effectiveNowMs
                      );
                      if (!activeFrame) return null;
                      return (
                        <div className="pt-1 flex justify-center">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] text-[#111B21] dark:text-[#E9EDEF]`}
                          >
                            <span aria-hidden="true">{activeFrame.emoji}</span>
                            <span>{activeFrame.label}</span>
                            <span className="text-[#667781] dark:text-[#8696A0] font-normal">
                              · {formatFrameRemainingLabel(entry.photoFrameExpiresAtMs, effectiveNowMs)}
                            </span>
                          </span>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Interactive Stats Row: Followers, Subscribers, Following & Views */}
                  {canViewFull && (
                    <div className="mt-4 flex items-center justify-center gap-3 sm:gap-7 text-center flex-wrap">
                      <button
                        type="button"
                        onClick={() => void openConnectionsSheet('followers')}
                        className="px-2.5 py-1 rounded-xl hover:bg-[#F0F2F5] dark:hover:bg-[#182229] transition-colors cursor-pointer"
                      >
                        <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#111B21] dark:text-[#E9EDEF]">
                          {metrics.followersCount}
                        </p>
                        <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">Followers</p>
                      </button>
                      <div className="h-6 w-px bg-[#E9EDEF] dark:bg-[#222E35]" />
                      <button
                        type="button"
                        onClick={() => void openConnectionsSheet('subscribers')}
                        className="px-2.5 py-1 rounded-xl hover:bg-[#F0F2F5] dark:hover:bg-[#182229] transition-colors cursor-pointer"
                      >
                        <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#111B21] dark:text-[#E9EDEF]">
                          {metrics.subscribersCount}
                        </p>
                        <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">Subscribers</p>
                      </button>
                      <div className="h-6 w-px bg-[#E9EDEF] dark:bg-[#222E35]" />
                      <button
                        type="button"
                        onClick={() => void openConnectionsSheet('following')}
                        className="px-2.5 py-1 rounded-xl hover:bg-[#F0F2F5] dark:hover:bg-[#182229] transition-colors cursor-pointer"
                      >
                        <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#111B21] dark:text-[#E9EDEF]">
                          {metrics.followingCount}
                        </p>
                        <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">Following</p>
                      </button>
                      {isOwnProfile && profileViewsEnabled && (
                        <>
                          <div className="h-6 w-px bg-[#E9EDEF] dark:bg-[#222E35]" />
                          <button
                            type="button"
                            onClick={() => void openConnectionsSheet('views')}
                            className="px-2.5 py-1 rounded-xl hover:bg-[#F0F2F5] dark:hover:bg-[#182229] transition-colors cursor-pointer"
                          >
                            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#008069] dark:text-[#00A884]">
                              {resolvedProfileViews.length}
                            </p>
                            <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">Views</p>
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {/* Quick 1-Tap Own Presence Switcher */}
                  {isOwnProfile && onSwitchOwnPresence && (
                    <div className="mt-3 inline-flex items-center gap-1 p-1 rounded-full border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229]">
                      {(['online', 'away', 'offline'] as UserPresence[]).map((mode) => {
                        const active = (entry.presence || 'online') === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            disabled={switchingPresence}
                            onClick={async () => {
                              setSwitchingPresence(true);
                              try {
                                await onSwitchOwnPresence(mode);
                                setRawEntry((curr) => (curr ? { ...curr, presence: mode } : curr));
                                showActionToast(`Status set to ${mode}`);
                              } finally {
                                setSwitchingPresence(false);
                              }
                            }}
                            className={`min-h-[30px] px-3 rounded-full text-[11px] font-semibold capitalize transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21]'
                                : 'text-[#54656F] dark:text-[#AEBAC1] hover:text-[#111B21] dark:hover:text-white'
                            }`}
                          >
                            {mode}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Quick Action Bar */}
                  {!isOwnProfile ? (
                    <div className="mt-5 w-full max-w-lg space-y-2">
                      <div className="grid grid-cols-4 gap-2">
                        <motion.button
                          whileTap={{ scale: 0.96 }}
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleMessage()}
                          className="min-h-[64px] px-1 py-2 rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] hover:bg-[#EFEFF0] dark:hover:bg-[#202C33] flex flex-col items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <MessageSquare className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />
                          <span className="text-[11px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                            Message
                          </span>
                        </motion.button>

                        <motion.button
                          whileTap={{ scale: 0.96 }}
                          type="button"
                          disabled={busyAction || !onStartDirectCall || !callCheck.allowed || isBlocked}
                          title={
                            isBlocked
                              ? 'Unblock to place calls'
                              : callCheck.allowed
                              ? 'Voice Call'
                              : callCheck.reason
                          }
                          onClick={() => void handleCall('voice')}
                          className="min-h-[64px] px-1 py-2 rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] hover:bg-[#EFEFF0] dark:hover:bg-[#202C33] flex flex-col items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Phone className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />
                          <span className="text-[11px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                            Audio
                          </span>
                        </motion.button>

                        <motion.button
                          whileTap={{ scale: 0.96 }}
                          type="button"
                          disabled={busyAction || !onStartDirectCall || !callCheck.allowed || isBlocked}
                          title={
                            isBlocked
                              ? 'Unblock to place video calls'
                              : callCheck.allowed
                              ? 'Video Call'
                              : callCheck.reason
                          }
                          onClick={() => void handleCall('video')}
                          className="min-h-[64px] px-1 py-2 rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] hover:bg-[#EFEFF0] dark:hover:bg-[#202C33] flex flex-col items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Video className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />
                          <span className="text-[11px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                            Video
                          </span>
                        </motion.button>

                        <motion.button
                          whileTap={{ scale: 0.96 }}
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleToggleFollow()}
                          className={`min-h-[64px] px-1 py-2 rounded-2xl border flex flex-col items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                            isFollowing
                              ? 'border-[#008069]/40 bg-[#008069]/10 dark:border-[#00A884]/40 dark:bg-[#00A884]/12'
                              : 'border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] hover:bg-[#EFEFF0] dark:hover:bg-[#202C33]'
                          }`}
                        >
                          {isFollowing ? (
                            <UserCheck className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />
                          ) : (
                            <UserPlus className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />
                          )}
                          <span className="text-[11px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                            {isFollowing ? 'Following' : 'Follow'}
                          </span>
                        </motion.button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleToggleSubscribe()}
                          className={`min-h-[42px] px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                            isSubscribed
                              ? 'border-[#008069]/45 bg-[#E7FCE3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                              : 'border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] text-[#111B21] dark:text-[#E9EDEF] hover:bg-[#EFEFF0] dark:hover:bg-[#202C33]'
                          }`}
                        >
                          {isSubscribed ? (
                            <Bell className="h-3.5 w-3.5 text-[#008069] dark:text-[#00A884]" />
                          ) : (
                            <BellOff className="h-3.5 w-3.5 text-[#667781] dark:text-[#8696A0]" />
                          )}
                          <span>{isSubscribed ? 'Subscribed' : 'Subscribe'}</span>
                        </button>

                        {onToggleWatchPeerPresence && (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={async () => {
                              setBusyAction(true);
                              try {
                                await onToggleWatchPeerPresence(entry.uid, entry.displayName);
                                showActionToast(
                                  isWatchingPeerPresence
                                    ? `Online/Offline alerts off for ${entry.displayName}`
                                    : `Online/Offline alerts on for ${entry.displayName}`
                                );
                              } finally {
                                setBusyAction(false);
                              }
                            }}
                            className={`min-h-[42px] px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                              isWatchingPeerPresence || isSubscribed
                                ? 'border-[#008069]/45 bg-[#E7FCE3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                                : 'border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] text-[#111B21] dark:text-[#E9EDEF] hover:bg-[#EFEFF0] dark:hover:bg-[#202C33]'
                            }`}
                          >
                            {isWatchingPeerPresence || isSubscribed ? (
                              <Wifi className="h-3.5 w-3.5 text-[#008069] dark:text-[#00A884]" />
                            ) : (
                              <WifiOff className="h-3.5 w-3.5 text-[#667781] dark:text-[#8696A0]" />
                            )}
                            <span>
                              {isWatchingPeerPresence || isSubscribed ? 'Alerts On' : 'Presence Alert'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={busyAction || savedToContacts}
                          onClick={() => void handleSaveToContacts()}
                          className={`min-h-[42px] px-3 rounded-xl border inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-default whitespace-nowrap ${
                            savedToContacts
                              ? 'border-[#008069]/45 bg-[#E7FCE3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                              : 'border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] text-[#111B21] dark:text-[#E9EDEF] hover:bg-[#EFEFF0] dark:hover:bg-[#202C33]'
                          }`}
                        >
                          {savedToContacts ? (
                            <BookmarkCheck className="h-3.5 w-3.5 text-[#008069] dark:text-[#00A884]" />
                          ) : (
                            <BookmarkPlus className="h-3.5 w-3.5 text-[#667781] dark:text-[#8696A0]" />
                          )}
                          <span>{savedToContacts ? 'Contact Saved' : 'Save Contact'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-5 w-full max-w-lg grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenEditOwnProfile();
                        }}
                        className="min-h-[60px] px-2 py-2 rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] hover:bg-[#EFEFF0] dark:hover:bg-[#202C33] flex flex-col items-center justify-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />
                        <span className="text-[11px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                          Edit Profile
                        </span>
                      </button>

                      {onOpenGlobalFeedComposer && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenGlobalFeedComposer();
                          }}
                          className="min-h-[60px] px-2 py-2 rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] hover:bg-[#EFEFF0] dark:hover:bg-[#202C33] flex flex-col items-center justify-center gap-1 cursor-pointer"
                        >
                          <Plus className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />
                          <span className="text-[11px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                            New Post
                          </span>
                        </button>
                      )}

                      {onOpenProfileAlerts && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenProfileAlerts();
                          }}
                          className="min-h-[60px] px-2 py-2 rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] hover:bg-[#EFEFF0] dark:hover:bg-[#202C33] flex flex-col items-center justify-center gap-1 cursor-pointer"
                        >
                          <Bell className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />
                          <span className="text-[11px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                            Alerts &amp; Views
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleCopyProfileLink()}
                        className="min-h-[60px] px-2 py-2 rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] hover:bg-[#EFEFF0] dark:hover:bg-[#202C33] flex flex-col items-center justify-center gap-1 cursor-pointer"
                      >
                        {copiedLink ? (
                          <Check className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />
                        ) : (
                          <Share2 className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />
                        )}
                        <span className="text-[11px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                          {copiedLink ? 'Copied' : 'Share Link'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </section>

              {actionToast && (
                <div
                  role="status"
                  className="px-4 py-2 bg-[#E7FCE3] dark:bg-[#0A332C] border-y border-[#008069]/25 text-xs font-semibold text-[#008069] dark:text-[#00A884] flex items-center justify-center gap-1.5"
                >
                  <Check className="h-3.5 w-3.5 shrink-0" />
                  <span>{actionToast}</span>
                </div>
              )}

              {error && (
                <div className="px-4 py-2.5 bg-rose-500/10 border-y border-rose-500/20 text-xs text-rose-600 dark:text-rose-400">
                  {error}
                </div>
              )}

              {/* Privacy Gate vs Full Profile Sections */}
              {!canViewFull ? (
                <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] p-6 text-center space-y-2">
                  <Lock className="h-6 w-6 text-[#667781] mx-auto" />
                  <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                    {effectiveVisibility === 'private'
                      ? 'This profile is private'
                      : 'Restricted profile view'}
                  </p>
                  <p className="text-xs text-[#667781] dark:text-[#8696A0] leading-relaxed max-w-sm mx-auto">
                    {entry.displayName} limits wall cover, about details, follower counts, and stories to{' '}
                    {effectiveVisibility === 'private'
                      ? 'themselves only.'
                      : 'selected trusted contacts.'}
                  </p>
                </section>
              ) : (
                <>
                  {/* About Section */}
                  <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
                    <div className="px-4 sm:px-5 py-3.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#667781] dark:text-[#8696A0]">
                          About
                        </span>
                        {profileBio && (
                          <button
                            type="button"
                            onClick={() => void handleCopyAbout()}
                            className="text-[11px] font-medium text-[#008069] dark:text-[#00A884] hover:underline inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedAbout ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                            <span>{copiedAbout ? 'Copied' : 'Copy'}</span>
                          </button>
                        )}
                      </div>

                      {entry.statusMessage && (
                        <p className="text-sm sm:text-base font-medium text-[#111B21] dark:text-[#E9EDEF]">
                          {entry.statusMessage}
                        </p>
                      )}

                      {profileBio && (
                        <div className="space-y-1">
                          <p
                            dir="auto"
                            className={`text-sm text-[#3B4A54] dark:text-[#D1D7DB] leading-relaxed whitespace-pre-wrap break-words ${
                              isLongBio && !bioExpanded ? 'line-clamp-4' : ''
                            }`}
                          >
                            {renderLinkifiedText(profileBio)}
                          </p>
                          {isLongBio && (
                            <button
                              type="button"
                              onClick={() => setBioExpanded((prev) => !prev)}
                              className="text-xs font-semibold text-[#008069] dark:text-[#00A884] hover:underline cursor-pointer"
                            >
                              {bioExpanded
                                ? 'Show less'
                                : `Read more (${bioWordCount.toLocaleString()} words)`}
                            </button>
                          )}
                        </div>
                      )}

                      {(isOwnProfile ? viewerProfile.phoneNumber || viewerProfile.email : savedContactRecord?.phoneNumber) && (
                        <div className="pt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#54656F] dark:text-[#AEBAC1]">
                          {(isOwnProfile ? viewerProfile.phoneNumber : savedContactRecord?.phoneNumber) && (
                            <span className="inline-flex items-center gap-1.5 font-mono">
                              <Phone className="h-3.5 w-3.5 text-[#008069] dark:text-[#00A884] shrink-0" />
                              <span>{isOwnProfile ? viewerProfile.phoneNumber : savedContactRecord?.phoneNumber}</span>
                            </span>
                          )}
                          {isOwnProfile && viewerProfile.email && (
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <AtSign className="h-3.5 w-3.5 text-[#008069] dark:text-[#00A884] shrink-0" />
                              <span className="truncate">{viewerProfile.email}</span>
                            </span>
                          )}
                        </div>
                      )}

                      <p className="text-[11px] text-[#667781] dark:text-[#8696A0] pt-1 font-mono tabular-nums">
                        Joined {profileCreatedFormatted} · @username changed {usernameChangeCount}x
                      </p>
                    </div>

                    {/* Social Media & Messenger Links Rows */}
                    {displayedSocialLinks.length > 0 && (
                      <div className="px-4 sm:px-5 py-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-[#667781] dark:text-[#8696A0]">
                            Links &amp; Messengers
                          </span>
                          <span className="text-[11px] font-mono text-[#667781] dark:text-[#8696A0]">
                            {displayedSocialLinks.length}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {displayedSocialLinks.map((link) => {
                            const meta = getSocialPlatformMeta(link.platform);
                            const href = buildSocialHref(link.platform, link.value);
                            if (href) {
                              return (
                                <a
                                  key={link.id}
                                  href={href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={`${meta.name}: ${link.value}`}
                                  className="min-h-[34px] px-3 py-1 inline-flex items-center gap-1.5 rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] text-xs font-medium text-[#111B21] dark:text-[#E9EDEF] hover:border-[#008069]/50"
                                >
                                  <span
                                    className={`h-4 px-1 rounded text-[9px] font-bold inline-flex items-center justify-center ${meta.badgeColor}`}
                                  >
                                    {meta.shortCode}
                                  </span>
                                  <span className="truncate max-w-[150px]">
                                    {link.label || meta.name}
                                  </span>
                                  <ExternalLink className="h-3 w-3 text-[#667781] shrink-0" />
                                </a>
                              );
                            }
                            return (
                              <button
                                key={link.id}
                                type="button"
                                onClick={() => void handleCopySocialValue(link.id, link.value)}
                                title={`Copy ${meta.name}: ${link.value}`}
                                className="min-h-[34px] px-3 py-1 inline-flex items-center gap-1.5 rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] text-xs font-medium text-[#111B21] dark:text-[#E9EDEF] hover:border-[#008069]/50 cursor-pointer"
                              >
                                <span
                                  className={`h-4 px-1 rounded text-[9px] font-bold inline-flex items-center justify-center ${meta.badgeColor}`}
                                >
                                  {meta.shortCode}
                                </span>
                                <span className="truncate max-w-[150px]">
                                  {link.label || link.value}
                                </span>
                                {copiedSocialId === link.id ? (
                                  <Check className="h-3 w-3 text-[#00A884] shrink-0" />
                                ) : (
                                  <Copy className="h-3 w-3 text-[#667781] shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </section>

                  {/* Media, links, and posts Strip */}
                  {mediaGalleryImages.length > 0 && !isBlocked && (
                    <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] px-4 sm:px-5 py-3.5 space-y-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('posts');
                          setFeedFilter('photos');
                        }}
                        className="w-full flex items-center justify-between text-xs cursor-pointer"
                      >
                        <span className="font-medium text-[#667781] dark:text-[#8696A0]">
                          Media, links, and posts
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-[#667781] dark:text-[#8696A0]">
                          <span>{mediaGalleryImages.length}</span>
                          <ChevronRight className="h-4 w-4" />
                        </span>
                      </button>
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {mediaGalleryImages.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setLightboxImage(item.url)}
                            className="h-16 w-16 rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 shrink-0 border border-[#E9EDEF] dark:border-[#222E35] cursor-pointer hover:opacity-90"
                          >
                            <img
                              src={item.url}
                              alt="Shared media"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Feed / Stories / About Tabs */}
                  {!isBlocked && (
                    <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35]">
                      <div className="flex items-center justify-between border-b border-[#E9EDEF] dark:border-[#222E35] px-2 sm:px-4">
                        <div className="flex flex-1">
                          {[
                            { id: 'posts', label: `Feed (${totalUserPostsCount})` },
                            { id: 'stories', label: `Stories (${userStatuses.length})` },
                            { id: 'about', label: 'Details & Keys' },
                          ].map((tab) => {
                            const active = activeTab === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id as ProfileSectionTab)}
                                className={`flex-1 min-h-[44px] px-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                                  active
                                    ? 'border-[#008069] dark:border-[#00A884] text-[#008069] dark:text-[#00A884]'
                                    : 'border-transparent text-[#667781] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-white'
                                }`}
                              >
                                {tab.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="p-4 sm:p-5 space-y-4">
                        {feedToast && (
                          <div className="rounded-xl border border-[#00A884]/30 bg-[#00A884]/10 px-3.5 py-2 text-xs font-medium text-[#008069] dark:text-[#00A884]">
                            {feedToast}
                          </div>
                        )}

                        {activeTab === 'posts' && (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5">
                                {(
                                  [
                                    { id: 'all', label: 'All Posts' },
                                    { id: 'photos', label: 'Photos' },
                                    { id: 'pinned', label: 'Pinned' },
                                  ] as { id: ProfileFeedFilter; label: string }[]
                                ).map((f) => (
                                  <button
                                    key={f.id}
                                    type="button"
                                    onClick={() => setFeedFilter(f.id)}
                                    className={`min-h-[32px] px-3 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                                      feedFilter === f.id
                                        ? 'bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21]'
                                        : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#54656F] dark:text-[#AEBAC1]'
                                    }`}
                                  >
                                    {f.label}
                                  </button>
                                ))}
                              </div>
                              <span className="text-[11px] font-mono tabular-nums text-[#667781] dark:text-[#8696A0]">
                                {userFeedPosts.length} post{userFeedPosts.length === 1 ? '' : 's'}
                              </span>
                            </div>

                            {userFeedPosts.length === 0 ? (
                              <div className="rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-8 text-center space-y-2.5">
                                <Globe className="h-8 w-8 text-[#667781] mx-auto" />
                                <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                                  {feedFilter !== 'all'
                                    ? 'No posts match this filter'
                                    : isOwnProfile
                                    ? 'Share your first post'
                                    : `No visible posts from ${entry.displayName} yet`}
                                </p>
                                {isOwnProfile && onOpenGlobalFeedComposer && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onClose();
                                      onOpenGlobalFeedComposer();
                                    }}
                                    className="mt-1 min-h-[40px] px-4 rounded-full bg-[#008069] dark:bg-[#00A884] text-xs font-semibold text-white dark:text-[#111B21] inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Plus className="h-4 w-4" />
                                    <span>Create First Post</span>
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-3.5">
                                {userFeedPosts.map((post) => {
                                  const canManage = isOwnProfile || isAdmin;
                                  const commentsOpen = Boolean(expandedComments[post.id]);
                                  const hasCoords =
                                    typeof post.locationLat === 'number' &&
                                    typeof post.locationLng === 'number';
                                  const mapUrl = hasCoords
                                    ? buildOsmMapUrl(post.locationLat as number, post.locationLng as number)
                                    : null;
                                  const tx = translatedPosts[post.id];
                                  const showTx = Boolean(tx && !tx.showOriginal);
                                  const reactionCount = Object.values(post.reactions || {}).reduce(
                                    (sum, uids) => sum + (Array.isArray(uids) ? uids.length : 0),
                                    0
                                  );

                                  return (
                                    <article
                                      key={post.id}
                                      className={`rounded-2xl border p-4 space-y-3 ${
                                        post.pinned
                                          ? 'border-[#00A884]/40 bg-[#00A884]/[0.04]'
                                          : 'border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229]'
                                      }`}
                                    >
                                      <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                          <ProfileAvatar
                                            avatarDataUrl={entry.avatarDataUrl}
                                            photoURL={entry.photoURL}
                                            displayName={entry.displayName}
                                            photoFrameId={entry.photoFrameId}
                                            photoFrameExpiresAtMs={entry.photoFrameExpiresAtMs}
                                            frameNowMs={effectiveNowMs}
                                            className="h-9 w-9 rounded-full shrink-0"
                                            textClassName="text-xs font-bold"
                                            iconClassName="h-4 w-4"
                                            emojiClassName="text-base leading-none"
                                          />
                                          <div className="min-w-0">
                                            <p className="text-sm font-bold text-[#111B21] dark:text-[#E9EDEF] truncate inline-flex items-center gap-1 max-w-full">
                                              <span className="truncate">{entry.displayName}</span>
                                              {entry.verifiedBadge && <VerifiedBadge size="xs" />}
                                            </p>
                                            <p className="text-[11px] text-[#667781] dark:text-[#8696A0] flex flex-wrap items-center gap-x-1.5">
                                              {post.pinned && (
                                                <>
                                                  <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600 dark:text-amber-400">
                                                    <Pin className="h-3 w-3" />
                                                    Pinned
                                                  </span>
                                                  <span aria-hidden="true">·</span>
                                                </>
                                              )}
                                              <span className="capitalize font-medium text-[#008069] dark:text-[#00A884]">
                                                {post.audienceType.replace('_', ' ')}
                                              </span>
                                              {post.category && post.category !== 'General' && (
                                                <>
                                                  <span aria-hidden="true">·</span>
                                                  <span className="text-sky-600 dark:text-sky-400">
                                                    {post.category}
                                                  </span>
                                                </>
                                              )}
                                              {post.locationLabel && (
                                                <>
                                                  <span aria-hidden="true">·</span>
                                                  <span className="inline-flex items-center gap-0.5">
                                                    <MapPin className="h-3 w-3 text-[#00A884]" />
                                                    <span>{post.locationLabel}</span>
                                                  </span>
                                                </>
                                              )}
                                              <span aria-hidden="true">·</span>
                                              <span className="font-mono tabular-nums">
                                                {formatFeedTime(post)}
                                              </span>
                                            </p>
                                          </div>
                                        </div>

                                        <div className="flex items-center gap-1 shrink-0">
                                          {mapUrl && (
                                            <a
                                              href={mapUrl}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              title="View location on OpenStreetMap"
                                              className="min-h-[32px] px-2.5 rounded-xl border border-[#E9EDEF] dark:border-[#222E35] text-[11px] font-semibold text-[#111B21] dark:text-[#E9EDEF] inline-flex items-center gap-1"
                                            >
                                              <ExternalLink className="h-3 w-3 text-[#00A884]" />
                                              <span>Map</span>
                                            </a>
                                          )}
                                          {canManage && (
                                            <>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  void updateGlobalFeedPost(post.id, {
                                                    pinned: !post.pinned,
                                                    recordEdit: false,
                                                  })
                                                }
                                                title={post.pinned ? 'Unpin' : 'Pin'}
                                                className={`min-h-[32px] min-w-[32px] rounded-xl border flex items-center justify-center cursor-pointer ${
                                                  post.pinned
                                                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-600'
                                                    : 'border-[#E9EDEF] dark:border-[#222E35] text-[#667781]'
                                                }`}
                                              >
                                                <Pin className="h-3.5 w-3.5" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() => void deleteGlobalFeedPost(post.id)}
                                                title="Delete post"
                                                className="min-h-[32px] min-w-[32px] rounded-xl border border-[#E9EDEF] dark:border-[#222E35] text-[#667781] hover:text-rose-500 flex items-center justify-center cursor-pointer"
                                              >
                                                <Trash2 className="h-3.5 w-3.5" />
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      </div>

                                      {post.text && (
                                        <div className="space-y-1">
                                          <p
                                            dir="auto"
                                            className="text-sm text-[#111B21] dark:text-[#E9EDEF] whitespace-pre-wrap break-words leading-relaxed"
                                          >
                                            {showTx ? tx!.text : post.text}
                                          </p>
                                          {tx && (
                                            <p className="text-[11px] text-[#008069] dark:text-[#00A884] flex items-center gap-1.5">
                                              <Languages className="h-3 w-3 shrink-0" />
                                              <span>
                                                {showTx
                                                  ? `${t('translatedFrom')} ${tx.detectedLang}`
                                                  : tx.detectedLang}
                                              </span>
                                              <button
                                                type="button"
                                                onClick={() => void handleTranslatePost(post)}
                                                className="font-semibold underline cursor-pointer"
                                              >
                                                {showTx ? t('showOriginal') : t('translate')}
                                              </button>
                                            </p>
                                          )}
                                        </div>
                                      )}

                                      {post.imageDataUrl && (
                                        <div
                                          onDoubleClick={() => {
                                            if (!post.allowReactions) return;
                                            if (animatedReactionsEnabled) {
                                              setDoubleTapPostId(post.id);
                                              window.setTimeout(
                                                () =>
                                                  setDoubleTapPostId((curr) =>
                                                    curr === post.id ? null : curr
                                                  ),
                                                720
                                              );
                                            }
                                            void toggleGlobalFeedReaction(post.id, viewerProfile.uid, '❤️');
                                          }}
                                          className="relative w-full rounded-xl overflow-hidden bg-slate-900"
                                        >
                                          <DoubleTapHeartBurst visible={doubleTapPostId === post.id} />
                                          <button
                                            type="button"
                                            onClick={() => setLightboxImage(post.imageDataUrl || null)}
                                            className="block w-full cursor-pointer"
                                          >
                                            <img
                                              src={post.imageDataUrl}
                                              alt="Profile feed media"
                                              referrerPolicy="no-referrer"
                                              className="w-full max-h-[340px] object-cover"
                                            />
                                          </button>
                                        </div>
                                      )}

                                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                        {post.allowReactions ? (
                                          <div className="flex flex-col gap-1.5">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                              <AnimatedEmojiReactionsBar
                                                reactions={post.reactions}
                                                currentUserId={viewerProfile.uid}
                                                animationsEnabled={animatedReactionsEnabled}
                                                onToggleReaction={(emoji) =>
                                                  toggleGlobalFeedReaction(
                                                    post.id,
                                                    viewerProfile.uid,
                                                    emoji
                                                  )
                                                }
                                              />
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setReactionPickerPostId((curr) =>
                                                    curr === post.id ? null : post.id
                                                  )
                                                }
                                                className="min-h-[30px] px-2.5 rounded-full border border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#202C33] text-xs font-medium text-[#54656F] dark:text-[#AEBAC1] inline-flex items-center gap-1 cursor-pointer"
                                              >
                                                <SmilePlus className="h-3.5 w-3.5 text-[#00A884]" />
                                                <span>React</span>
                                              </button>
                                            </div>
                                            <AnimatePresence>
                                              {reactionPickerPostId === post.id && (
                                                <AnimatedEmojiPickerTray
                                                  reactions={post.reactions}
                                                  currentUserId={viewerProfile.uid}
                                                  animationsEnabled={animatedReactionsEnabled}
                                                  onSelectEmoji={async (emoji) => {
                                                    setReactionPickerPostId(null);
                                                    await toggleGlobalFeedReaction(
                                                      post.id,
                                                      viewerProfile.uid,
                                                      emoji
                                                    );
                                                  }}
                                                />
                                              )}
                                            </AnimatePresence>
                                          </div>
                                        ) : (
                                          <span className="text-[11px] text-[#667781]">Reactions off</span>
                                        )}

                                        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                                          {reactionCount > 0 && (
                                            <span className="text-[11px] font-mono tabular-nums text-[#667781] mr-1">
                                              {reactionCount}
                                            </span>
                                          )}
                                          {post.text && (
                                            <button
                                              type="button"
                                              disabled={Boolean(translatingPostIds[post.id])}
                                              onClick={() => void handleTranslatePost(post)}
                                              className="min-h-[34px] px-2.5 rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#202C33] text-xs font-medium text-[#54656F] dark:text-[#AEBAC1] inline-flex items-center gap-1 cursor-pointer"
                                            >
                                              <Languages className="h-3.5 w-3.5" />
                                              <span className="hidden sm:inline">
                                                {translatingPostIds[post.id]
                                                  ? t('translating')
                                                  : showTx
                                                  ? t('showOriginal')
                                                  : t('translate')}
                                              </span>
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => void handleShareFeedPost(post)}
                                            className="min-h-[34px] px-2.5 rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#202C33] text-xs font-medium text-[#54656F] dark:text-[#AEBAC1] inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            <Share2 className="h-3.5 w-3.5" />
                                          </button>
                                          {onForwardToChat && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                onClose();
                                                onForwardToChat({
                                                  senderName: post.authorName,
                                                  kind: post.imageDataUrl ? 'image' : 'text',
                                                  text: `[Profile Feed · ${post.category || 'General'}]\n${post.text}`,
                                                  mediaDataUrl: post.imageDataUrl,
                                                  mediaName: post.imageDataUrl
                                                    ? `feed-${post.id.slice(0, 8)}.jpg`
                                                    : undefined,
                                                });
                                              }}
                                              className="min-h-[34px] px-2.5 rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#202C33] text-xs font-medium text-[#54656F] dark:text-[#AEBAC1] inline-flex items-center gap-1 cursor-pointer"
                                            >
                                              <Forward className="h-3.5 w-3.5" />
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setExpandedComments((prev) => ({
                                                ...prev,
                                                [post.id]: !prev[post.id],
                                              }))
                                            }
                                            className="min-h-[34px] px-2.5 rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#202C33] text-xs font-medium text-[#54656F] dark:text-[#AEBAC1] inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            <MessageCircle className="h-3.5 w-3.5" />
                                            <span>{commentsOpen ? 'Hide' : 'Reply'}</span>
                                          </button>
                                        </div>
                                      </div>

                                      {commentsOpen && (
                                        <FeedPostCommentsDrawer
                                          post={post}
                                          profile={viewerProfile}
                                          isAdmin={isAdmin}
                                          locale={locale}
                                          peerDirectories={peerDirectories}
                                          blockedUidSet={blockedUidSet}
                                          onOpenProfile={(uid) => onOpenProfileViewer?.(uid)}
                                        />
                                      )}
                                    </article>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}

                        {activeTab === 'stories' && (
                          <div className="space-y-3">
                            {userStatuses.length === 0 ? (
                              <div className="rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-8 text-center space-y-2">
                                <Eye className="h-8 w-8 text-[#667781] mx-auto" />
                                <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                                  No active stories right now
                                </p>
                              </div>
                            ) : (
                              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                {userStatuses.map((post) => (
                                  <button
                                    key={post.id}
                                    type="button"
                                    onClick={() => {
                                      onClose();
                                      onOpenStatusViewer(entry.uid);
                                    }}
                                    className="relative h-36 rounded-2xl overflow-hidden bg-slate-900 text-left p-3 flex items-end cursor-pointer hover:ring-2 hover:ring-[#00A884]"
                                  >
                                    {post.kind === 'image' && post.imageDataUrl && (
                                      <img
                                        src={post.imageDataUrl}
                                        alt="Status thumbnail"
                                        referrerPolicy="no-referrer"
                                        className="absolute inset-0 h-full w-full object-cover"
                                      />
                                    )}
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
                                    <div className="relative z-10 space-y-1">
                                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase text-[#25D366]">
                                        {post.kind === 'video' ? (
                                          <Video className="h-3 w-3" />
                                        ) : post.kind === 'image' ? (
                                          <ImageIcon className="h-3 w-3" />
                                        ) : (
                                          <MessageSquare className="h-3 w-3" />
                                        )}
                                        <span>{post.kind}</span>
                                      </span>
                                      <p className="text-xs font-medium text-white line-clamp-2">
                                        {post.text ||
                                          (post.kind === 'video' ? 'Video status' : 'Photo status')}
                                      </p>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {activeTab === 'about' && (
                          <div className="space-y-4 text-xs">
                            <div className="rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-3.5 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-[#111B21] dark:text-[#E9EDEF] inline-flex items-center gap-1.5">
                                  <FileText className="h-4 w-4 text-[#00A884]" />
                                  Full About ({bioWordCount.toLocaleString()} / {MAX_PROFILE_BIO_WORDS.toLocaleString()} words)
                                </span>
                                {profileBio && (
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyAbout()}
                                    className="font-semibold text-[#008069] dark:text-[#00A884] hover:underline cursor-pointer"
                                  >
                                    {copiedAbout ? 'Copied' : 'Copy'}
                                  </button>
                                )}
                              </div>
                              <p
                                dir="auto"
                                className="text-sm text-[#3B4A54] dark:text-[#D1D7DB] whitespace-pre-wrap break-words leading-relaxed"
                              >
                                {profileBio ? renderLinkifiedText(profileBio) : 'No detailed bio added.'}
                              </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div className="rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-3">
                                <p className="text-[11px] text-[#667781] flex items-center gap-1">
                                  <Calendar className="h-3.5 w-3.5 text-[#00A884]" />
                                  Profile Created
                                </p>
                                <p className="font-semibold text-[#111B21] dark:text-[#E9EDEF] mt-1">
                                  {profileCreatedFormatted}
                                </p>
                              </div>
                              <div className="rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-3">
                                <p className="text-[11px] text-[#667781] flex items-center gap-1">
                                  <AtSign className="h-3.5 w-3.5 text-[#00A884]" />
                                  Username Activity
                                </p>
                                <p className="font-semibold text-[#111B21] dark:text-[#E9EDEF] mt-1">
                                  Changed {usernameChangeCount} {usernameChangeCount === 1 ? 'time' : 'times'}
                                </p>
                              </div>
                              <div className="rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-3">
                                <p className="text-[11px] text-[#667781] flex items-center gap-1">
                                  <Users className="h-3.5 w-3.5 text-[#00A884]" />
                                  Visibility &amp; Calls
                                </p>
                                <p className="font-semibold text-[#111B21] dark:text-[#E9EDEF] mt-1">
                                  {callCheck.allowed ? 'Available for Voice & Video' : callCheck.reason}
                                </p>
                              </div>
                              <div className="rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-3">
                                <p className="text-[11px] text-[#667781] flex items-center gap-1">
                                  <Link2 className="h-3.5 w-3.5 text-[#00A884]" />
                                  Online Status
                                </p>
                                <div className="font-semibold text-[#111B21] dark:text-[#E9EDEF] mt-1">
                                  {peerStatusLabel ? (
                                    <AnimatedPresenceStatus
                                      presence={effectivePresence}
                                      statusLabel={peerStatusLabel}
                                    />
                                  ) : (
                                    <span>Hidden by privacy</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </section>
                  )}
                </>
              )}

              {/* Bottom Settings & Safety Rows */}
              <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
                {/* Encryption Safety Row */}
                <div className="px-4 sm:px-5 py-3.5 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <Lock className="h-5 w-5 text-[#667781] dark:text-[#8696A0] mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#111B21] dark:text-[#E9EDEF]">
                        Encryption
                      </p>
                      <p className="text-xs text-[#667781] dark:text-[#8696A0] leading-relaxed">
                        Messages and calls are end-to-end encrypted.
                        {(isOwnProfile || entry.showSafetyNumberPublicly !== false) && entry.safetyFingerprint
                          ? ` Key: ${entry.safetyFingerprint.slice(0, 22)}...`
                          : ''}
                      </p>
                    </div>
                  </div>
                  {(isOwnProfile || entry.showSafetyNumberPublicly !== false) && entry.safetyFingerprint && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopySafetyNumber()}
                        aria-label="Copy safety number"
                        title="Copy safety number"
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full text-[#667781] dark:text-[#8696A0] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                      >
                        {copiedSafety ? (
                          <Check className="h-3.5 w-3.5 text-[#008069] dark:text-[#00A884]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setVerifyEncryptionOpen(true)}
                        className="min-h-[34px] px-3 rounded-full text-xs font-semibold text-[#008069] dark:text-[#00A884] hover:bg-[#00A884]/10 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>Verify</span>
                      </button>
                    </div>
                  )}
                </div>

                {!isOwnProfile && (
                  <>
                    {/* Notifications / Subscribe Row */}
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleToggleSubscribe()}
                      className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#182229] cursor-pointer disabled:opacity-50"
                    >
                      <div className="flex items-center gap-3.5">
                        {isSubscribed ? (
                          <Bell className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />
                        ) : (
                          <BellOff className="h-5 w-5 text-[#667781] dark:text-[#8696A0]" />
                        )}
                        <div>
                          <p className="text-sm font-medium text-[#111B21] dark:text-[#E9EDEF]">
                            Notifications &amp; Story Alerts
                          </p>
                          <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                            {isSubscribed
                              ? 'Subscribed to posts, stories & presence alerts'
                              : 'Tap to subscribe'}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-[#008069] dark:text-[#00A884]">
                        {isSubscribed ? 'On' : 'Off'}
                      </span>
                    </button>

                    {onToggleWatchPeerPresence && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={async () => {
                          setBusyAction(true);
                          try {
                            await onToggleWatchPeerPresence(entry.uid, entry.displayName);
                          } finally {
                            setBusyAction(false);
                          }
                        }}
                        className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#182229] cursor-pointer disabled:opacity-50"
                      >
                        <div className="flex items-center gap-3.5">
                          {isWatchingPeerPresence || isSubscribed ? (
                            <Wifi className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />
                          ) : (
                            <WifiOff className="h-5 w-5 text-[#667781] dark:text-[#8696A0]" />
                          )}
                          <div>
                            <p className="text-sm font-medium text-[#111B21] dark:text-[#E9EDEF]">
                              Online &amp; Offline Alerts
                            </p>
                            <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                              {isWatchingPeerPresence
                                ? 'Live alert whenever this person comes online or goes offline'
                                : isSubscribed
                                ? 'Active via Subscription (tap to also pin separately)'
                                : 'Get notified when they come online or go offline'}
                            </p>
                          </div>
                        </div>
                        <span className="text-xs font-semibold text-[#008069] dark:text-[#00A884]">
                          {isWatchingPeerPresence || isSubscribed ? 'On' : 'Off'}
                        </span>
                      </button>
                    )}

                    {/* Save to Contacts Row */}
                    <button
                      type="button"
                      disabled={busyAction || savedToContacts}
                      onClick={() => void handleSaveToContacts()}
                      className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#182229] cursor-pointer disabled:cursor-default"
                    >
                      <div className="flex items-center gap-3.5">
                        {savedToContacts ? (
                          <BookmarkCheck className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />
                        ) : (
                          <BookmarkPlus className="h-5 w-5 text-[#667781] dark:text-[#8696A0]" />
                        )}
                        <span className="text-sm font-medium text-[#111B21] dark:text-[#E9EDEF]">
                          {savedToContacts ? 'Saved to ClearLine Contacts' : 'Save to Contacts'}
                        </span>
                      </div>
                    </button>

                    {/* Block & Report Rows */}
                    {(onBlockUser || onUnblockUser) && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => {
                          setBusyAction(true);
                          const fn = isBlocked
                            ? onUnblockUser?.(entry.uid, entry.displayName)
                            : onBlockUser?.(entry);
                          void Promise.resolve(fn).finally(() => setBusyAction(false));
                        }}
                        className="w-full px-4 sm:px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-rose-500/5 cursor-pointer disabled:opacity-50"
                      >
                        <Ban className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0" />
                        <span className="text-sm font-medium text-rose-600 dark:text-rose-400">
                          {isBlocked ? `Unblock ${entry.displayName}` : `Block ${entry.displayName}`}
                        </span>
                      </button>
                    )}

                    {onReportUser && (
                      <button
                        type="button"
                        onClick={() =>
                          onReportUser({
                            targetType: 'user',
                            targetId: entry.uid,
                            targetTitle: entry.username
                              ? `${entry.displayName} (@${entry.username})`
                              : entry.displayName,
                            targetOwnerId: entry.uid,
                            targetOwnerName: entry.displayName,
                          })
                        }
                        className="w-full px-4 sm:px-5 py-3.5 flex items-center gap-3.5 text-left hover:bg-rose-500/5 cursor-pointer"
                      >
                        <Flag className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0" />
                        <span className="text-sm font-medium text-rose-600 dark:text-rose-400">
                          Report {entry.displayName}
                        </span>
                      </button>
                    )}
                  </>
                )}
              </section>
            </div>
          </div>
        )}
      </div>

      {/* Interactive Connections / Profile Views Modal */}
      {sheetMode && (
        <div
          onClick={() => setSheetMode(null)}
          className="fixed inset-0 z-[58] bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[80dvh] rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#111B21] border border-[#E9EDEF] dark:border-[#222E35] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[#E9EDEF] dark:border-[#222E35] flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#111B21] dark:text-[#E9EDEF]">
                  {sheetMode === 'followers'
                    ? 'Followers'
                    : sheetMode === 'subscribers'
                    ? 'Subscribers'
                    : sheetMode === 'following'
                    ? 'Following'
                    : 'Profile Views'}
                </h3>
                <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                  {sheetMode === 'views'
                    ? `${resolvedProfileViews.length} recent visitor${resolvedProfileViews.length === 1 ? '' : 's'}`
                    : `${sheetEdges.length} connection${sheetEdges.length === 1 ? '' : 's'}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSheetMode(null)}
                aria-label="Close list"
                className="min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
              {sheetLoading ? (
                <p className="p-8 text-center text-xs text-[#667781] dark:text-[#8696A0]">
                  Loading list...
                </p>
              ) : sheetMode === 'views' ? (
                resolvedProfileViews.length === 0 ? (
                  <p className="p-8 text-center text-xs text-[#667781] dark:text-[#8696A0]">
                    No recorded profile views yet.
                  </p>
                ) : (
                  resolvedProfileViews.map((v) => {
                    const peer = peerDirectories[v.viewerUid];
                    const isSaved = Boolean(savedContactUidSet?.has(v.viewerUid));
                    const canSee =
                      peer &&
                      canViewerSeeOnlineStatus(peer, viewerProfile.uid, {
                        isSavedContact: isSaved,
                      });
                    const pres = canSee ? resolveEffectivePresence(peer, effectiveNowMs) : undefined;
                    const seenLbl = canSee && peer
                      ? formatPeerLastSeenLabel(peer, viewerProfile.uid, locale, effectiveNowMs, {
                          isSavedContact: isSaved,
                        })
                      : '';
                    return (
                      <div
                        key={v.id}
                        className="px-4 py-3 flex items-center justify-between gap-2 hover:bg-[#F7F8FA] dark:hover:bg-[#182229]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSheetMode(null);
                            onOpenProfileViewer?.(v.viewerUid);
                          }}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="relative h-10 w-10 shrink-0">
                            <ProfileAvatar
                              avatarDataUrl={peer?.avatarDataUrl || v.viewerPhotoRef}
                              photoURL={peer?.photoURL || v.viewerPhotoRef}
                              displayName={peer?.displayName || v.viewerName}
                              photoFrameId={peer?.photoFrameId}
                              photoFrameExpiresAtMs={peer?.photoFrameExpiresAtMs}
                              frameNowMs={effectiveNowMs}
                              className="h-10 w-10 rounded-full"
                              textClassName="text-xs font-bold"
                            />
                            {pres && (
                              <AnimatedPresenceBadge
                                presence={pres}
                                size="xs"
                                showOffline
                                ringClassName="ring-white dark:ring-[#111B21]"
                                className="absolute -bottom-0.5 -right-0.5"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate inline-flex items-center gap-1 max-w-full">
                              <span className="truncate">{peer?.displayName || v.viewerName}</span>
                              {peer?.verifiedBadge && <VerifiedBadge size="xs" />}
                            </p>
                            <p className="text-[11px] text-[#667781] dark:text-[#8696A0] truncate">
                              {v.viewCount > 1 ? `${v.viewCount} views` : '1 view'}
                              {seenLbl ? ` · ${seenLbl}` : v.viewerUsername ? ` · @${v.viewerUsername}` : ''}
                            </p>
                          </div>
                        </button>
                        {isOwnProfile && (
                          <button
                            type="button"
                            aria-label="Remove view record"
                            onClick={async () => {
                              if (onDeleteProfileView) {
                                await onDeleteProfileView(v.viewerUid);
                              } else {
                                await deleteProfileView(viewerProfile.uid, v.viewerUid);
                                setLoadedViews((prev) =>
                                  prev.filter((item) => item.viewerUid !== v.viewerUid)
                                );
                              }
                            }}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full text-[#667781] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )
              ) : sheetEdges.length === 0 ? (
                <p className="p-8 text-center text-xs text-[#667781] dark:text-[#8696A0]">
                  No {sheetMode} yet.
                </p>
              ) : (
                sheetEdges.map((edge) => {
                  const otherUid = sheetMode === 'following' ? edge.targetUid : edge.followerUid;
                  const fallbackName =
                    sheetMode === 'following' ? edge.targetName : edge.followerName;
                  const peer = peerDirectories[otherUid];
                  const isSaved = Boolean(savedContactUidSet?.has(otherUid));
                  const canSee =
                    peer &&
                    canViewerSeeOnlineStatus(peer, viewerProfile.uid, {
                      isSavedContact: isSaved,
                    });
                  const pres = canSee ? resolveEffectivePresence(peer, effectiveNowMs) : undefined;
                  const seenLbl = canSee && peer
                    ? formatPeerLastSeenLabel(peer, viewerProfile.uid, locale, effectiveNowMs, {
                        isSavedContact: isSaved,
                      })
                    : '';
                  return (
                    <button
                      key={edge.id}
                      type="button"
                      onClick={() => {
                        setSheetMode(null);
                        onOpenProfileViewer?.(otherUid);
                      }}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F7F8FA] dark:hover:bg-[#182229] cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="relative h-10 w-10 shrink-0">
                          <ProfileAvatar
                            avatarDataUrl={peer?.avatarDataUrl}
                            photoURL={peer?.photoURL}
                            displayName={peer?.displayName || fallbackName}
                            photoFrameId={peer?.photoFrameId}
                            photoFrameExpiresAtMs={peer?.photoFrameExpiresAtMs}
                            frameNowMs={effectiveNowMs}
                            className="h-10 w-10 rounded-full"
                            textClassName="text-xs font-bold"
                          />
                          {pres && (
                            <AnimatedPresenceBadge
                              presence={pres}
                              size="xs"
                              showOffline
                              ringClassName="ring-white dark:ring-[#111B21]"
                              className="absolute -bottom-0.5 -right-0.5"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate inline-flex items-center gap-1 max-w-full">
                            <span className="truncate">{peer?.displayName || fallbackName}</span>
                            {peer?.verifiedBadge && <VerifiedBadge size="xs" />}
                          </p>
                          <p className="text-[11px] text-[#667781] dark:text-[#8696A0] truncate">
                            {seenLbl ||
                              (peer?.username ? `@${peer.username}` : edge.subscribed ? 'Subscribed' : 'Follower')}
                          </p>
                        </div>
                      </div>
                      {edge.subscribed && (
                        <span className="px-2 py-0.5 rounded-full bg-[#E7FCE3] dark:bg-[#0A332C] text-[10px] font-bold text-[#008069] dark:text-[#00A884] shrink-0">
                          Subscribed
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp-Style Profile Photo Lightbox */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-[60] bg-[#0B141A]/96 flex flex-col"
        >
          <header
            onClick={(e) => e.stopPropagation()}
            className="px-3 sm:px-6 min-h-[58px] py-2 flex items-center justify-between gap-3 bg-black/40 border-b border-white/10 shrink-0"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Close photo preview"
                className="min-h-[44px] min-w-[44px] rounded-full text-[#E9EDEF] flex items-center justify-center hover:bg-white/10 cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <span className="text-base font-semibold text-[#E9EDEF] truncate">
                {entry?.displayName || 'Profile photo'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Dismiss photo viewer"
              className="min-h-[42px] min-w-[42px] rounded-full text-[#AEBAC1] hover:text-white flex items-center justify-center hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="h-5 w-5" />
            </button>
          </header>
          <div className="flex-1 flex items-center justify-center p-4 overflow-hidden">
            <img
              src={lightboxImage}
              alt={entry ? `${entry.displayName} profile photo` : 'Media preview'}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[82dvh] max-w-[92vw] aspect-square object-cover object-center rounded-2xl shadow-2xl ring-1 ring-white/10"
            />
          </div>
        </div>
      )}

      {/* Edit Contact Subview (Video 2 Style) */}
      {editingContact && entry && (
        <div className="fixed inset-0 z-[65] bg-[#F0F2F5] dark:bg-[#0B141A] flex flex-col">
          <header className="px-3 sm:px-6 min-h-[58px] py-2 border-b border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#202C33] flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setEditingContact(false)}
              aria-label="Back to contact info"
              className="min-h-[42px] min-w-[42px] rounded-full flex items-center justify-center text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h3 className="text-base sm:text-lg font-semibold text-[#111B21] dark:text-[#E9EDEF]">
              Edit contact
            </h3>
          </header>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingContactEdit) return;
              const combinedName = `${editFirstName.trim()} ${editLastName.trim()}`.trim() || entry.displayName;
              setSavingContactEdit(true);
              setEditContactError(null);
              try {
                await saveUserContact(
                  viewerProfile.uid,
                  {
                    ...entry,
                    displayName: combinedName,
                  },
                  savedContacts.find((c) => c.contactUid === entry.uid)?.verified ?? false,
                  {
                    phoneNumber: editPhone.trim(),
                    listTags: editListTags,
                  }
                );
                await updateContactListTags(viewerProfile.uid, entry.uid, editListTags);
                try {
                  localStorage.setItem(
                    `clearline_contact_sync_${entry.uid}`,
                    String(editSyncDevice)
                  );
                } catch {
                  // Ignore storage quota errors
                }
                setSavedToContacts(true);
                setEditingContact(false);
                showActionToast(`Contact "${combinedName}" updated.`);
              } catch (err) {
                setEditContactError(
                  err instanceof Error ? err.message : 'Unable to save contact changes.'
                );
              } finally {
                setSavingContactEdit(false);
              }
            }}
            className="flex-1 overflow-y-auto px-4 sm:px-6 py-6"
          >
            <div className="max-w-lg mx-auto space-y-5">
              {editContactError && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-400">
                  {editContactError}
                </div>
              )}
              <div className="rounded-2xl bg-white dark:bg-[#111B21] border border-[#E9EDEF] dark:border-[#222E35] p-4 space-y-4">
                <div className="flex items-start gap-3">
                  <UserPlus className="h-5 w-5 text-[#667781] dark:text-[#8696A0] mt-2.5 shrink-0" />
                  <div className="flex-1 space-y-3">
                    <div>
                      <label className="text-[11px] font-semibold text-[#667781] dark:text-[#8696A0]">
                        First name
                      </label>
                      <input
                        type="text"
                        value={editFirstName}
                        onChange={(e) => setEditFirstName(e.target.value)}
                        placeholder="First name"
                        className="mt-1 w-full min-h-[42px] px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] border border-[#E9EDEF] dark:border-[#2A3942] text-sm text-[#111B21] dark:text-[#E9EDEF] outline-none focus:border-[#00A884]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-[#667781] dark:text-[#8696A0]">
                        Last name
                      </label>
                      <input
                        type="text"
                        value={editLastName}
                        onChange={(e) => setEditLastName(e.target.value)}
                        placeholder="Last name"
                        className="mt-1 w-full min-h-[42px] px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] border border-[#E9EDEF] dark:border-[#2A3942] text-sm text-[#111B21] dark:text-[#E9EDEF] outline-none focus:border-[#00A884]"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Phone className="h-5 w-5 text-[#667781] dark:text-[#8696A0] mt-2.5 shrink-0" />
                  <div className="flex-1">
                    <label className="text-[11px] font-semibold text-[#667781] dark:text-[#8696A0]">
                      Phone
                    </label>
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="+1 555 012 3456"
                      className="mt-1 w-full min-h-[42px] px-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] border border-[#E9EDEF] dark:border-[#2A3942] text-sm text-[#111B21] dark:text-[#E9EDEF] outline-none focus:border-[#00A884]"
                    />
                  </div>
                </div>

                <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
                  <span className="flex items-center gap-2.5 text-sm text-[#111B21] dark:text-[#E9EDEF]">
                    <Smartphone className="h-4 w-4 text-[#667781] dark:text-[#8696A0]" />
                    <span>Sync number to device</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={editSyncDevice}
                    onChange={(e) => setEditSyncDevice(e.target.checked)}
                    className="h-4 w-4 accent-[#00A884]"
                  />
                </label>
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#111B21] border border-[#E9EDEF] dark:border-[#222E35] p-4 space-y-2.5">
                <p className="text-xs font-semibold text-[#667781] dark:text-[#8696A0]">
                  Contact lists
                </p>
                <div className="flex flex-wrap gap-2">
                  {['Family', 'Friends', 'Business', 'Relatives', 'Neighborhood'].map((tag) => {
                    const active = editListTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() =>
                          setEditListTags((prev) =>
                            prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
                          )
                        }
                        className={`min-h-[36px] px-3 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#00A884] text-white'
                            : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#54656F] dark:text-[#AEBAC1]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={savingContactEdit}
                className="w-full min-h-[48px] rounded-full bg-[#00A884] hover:bg-[#029273] text-sm font-bold text-white shadow-md cursor-pointer disabled:opacity-50"
              >
                {savingContactEdit ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Verify Encryption Modal (Video 2 Style) */}
      {entry && (
        <SafetyNumberModal
          isOpen={verifyEncryptionOpen}
          onClose={() => setVerifyEncryptionOpen(false)}
          currentUserId={viewerProfile.uid}
          myFingerprint={
            mySafetyFingerprint || viewerDirectoryFallback?.safetyFingerprint || 'CLEARLINE-ECDH'
          }
          activeChat={null}
          targetPeer={entry}
        />
      )}
    </div>
  );
};
