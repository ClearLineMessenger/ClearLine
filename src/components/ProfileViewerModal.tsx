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
  Phone,
  Pin,
  Play,
  Plus,
  Share2,
  ShieldCheck,
  SmilePlus,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AnimatedEmojiPickerTray,
  AnimatedEmojiReactionsBar,
  DoubleTapHeartBurst,
} from './AnimatedEmojiReactions';
import { FeedPostCommentsDrawer } from './FeedPostCommentsDrawer';
import { ProfileAvatar, ProfileCoverBanner } from './ProfileMediaVisuals';
import {
  canViewerCallUser,
  canViewerSeeOnlineStatus,
  canViewerSeeProfile,
  deleteGlobalFeedPost,
  fetchTargetProfileMetrics,
  followOrSubscribeUser,
  isHiddenItemActive,
  saveUserContact,
  toggleGlobalFeedReaction,
  unfollowUser,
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
  ReportTargetInput,
  StatusPost,
  UserDirectoryEntry,
  UserPrivateProfile,
} from '../types/chat';

interface ProfileViewerModalProps {
  targetUid: string | null;
  onClose: () => void;
  viewerProfile: UserPrivateProfile;
  viewerDirectoryFallback?: UserDirectoryEntry | null;
  statusPosts: StatusPost[];
  feedPosts?: GlobalFeedPost[];
  locale?: string;
  isAdmin?: boolean;
  peerDirectories?: Record<string, UserDirectoryEntry>;
  blockedUidSet?: Set<string>;
  hiddenContentItems?: HiddenContentItem[];
  animatedReactionsEnabled?: boolean;
  isBlocked?: boolean;
  onStartDirectChat: (peer: UserDirectoryEntry) => Promise<void>;
  onStartDirectCall?: (peer: UserDirectoryEntry, mode: 'voice' | 'video') => Promise<void>;
  onOpenStatusViewer: (authorId: string) => void;
  onOpenEditOwnProfile: () => void;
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
}

type ProfileSectionTab = 'posts' | 'stories' | 'about';
type ProfileFeedFilter = 'all' | 'photos' | 'pinned';

export const ProfileViewerModal: React.FC<ProfileViewerModalProps> = ({
  targetUid,
  onClose,
  viewerProfile,
  viewerDirectoryFallback,
  statusPosts,
  feedPosts = [],
  locale = 'en',
  isAdmin = false,
  peerDirectories = {},
  blockedUidSet,
  hiddenContentItems = [],
  animatedReactionsEnabled = true,
  isBlocked = false,
  onStartDirectChat,
  onStartDirectCall,
  onOpenStatusViewer,
  onOpenEditOwnProfile,
  onOpenGlobalFeedComposer,
  onOpenProfileViewer,
  onForwardToChat,
  onFollowChanged,
  onBlockUser,
  onUnblockUser,
  onReportUser,
}) => {
  const { t } = useTranslation(locale);
  const [entry, setEntry] = useState<UserDirectoryEntry | null>(null);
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

  useEffect(() => {
    if (!targetUid) {
      setEntry(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    setBioExpanded(false);

    const load = async () => {
      try {
        const dirSnap = await getDoc(doc(db, 'userDirectory', targetUid));
        const loadedEntry = dirSnap.exists()
          ? (dirSnap.data() as UserDirectoryEntry)
          : targetUid === viewerProfile.uid && viewerDirectoryFallback
          ? viewerDirectoryFallback
          : null;

        if (!cancelled) setEntry(loadedEntry);

        if (loadedEntry) {
          const [m, contactSnap] = await Promise.all([
            fetchTargetProfileMetrics(targetUid, viewerProfile.uid),
            targetUid !== viewerProfile.uid
              ? getDoc(doc(db, 'users', viewerProfile.uid, 'contacts', targetUid)).catch(() => null)
              : Promise.resolve(null),
          ]);
          if (!cancelled) {
            setMetrics(m);
            setSavedToContacts(Boolean(contactSnap && contactSnap.exists()));
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load user profile.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    setActiveTab('posts');
    setFeedFilter('all');
    setExpandedComments({});
    setReactionPickerPostId(null);

    void load();
    return () => {
      cancelled = true;
    };
  }, [targetUid, viewerProfile.uid, viewerDirectoryFallback]);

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

  if (!targetUid) return null;

  const isOwnProfile = targetUid === viewerProfile.uid;
  const effectiveVisibility = entry?.profileVisibility || 'public';
  const canViewFull = entry ? canViewerSeeProfile(entry, viewerProfile.uid) : false;
  const showPresence = entry ? canViewerSeeOnlineStatus(entry, viewerProfile.uid) : false;
  const isFollowing = Boolean(metrics.myEdge);
  const isSubscribed = Boolean(metrics.myEdge?.subscribed);

  const profileBio = (entry?.bio || '').trim();
  const bioWordCount = countWords(profileBio);
  const isLongBio = profileBio.length > 340 || bioWordCount > 55;
  const displayedSocialLinks =
    entry?.socialLinks && entry.socialLinks.length > 0
      ? entry.socialLinks
      : isOwnProfile && viewerProfile.socialLinks
      ? viewerProfile.socialLinks
      : [];

  const profileCreatedMs =
    entry?.profileCreatedAtMs ??
    (isOwnProfile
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
                className="text-emerald-600 dark:text-emerald-400 underline underline-offset-2 break-all hover:opacity-80"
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
    setBusyAction(true);
    setError(null);
    try {
      if (isFollowing) {
        await unfollowUser(viewerProfile.uid, entry.uid);
        setMetrics((prev) => ({
          ...prev,
          followersCount: Math.max(0, prev.followersCount - 1),
          subscribersCount: prev.myEdge?.subscribed
            ? Math.max(0, prev.subscribersCount - 1)
            : prev.subscribersCount,
          myEdge: null,
        }));
      } else {
        await followOrSubscribeUser({
          followerUid: viewerProfile.uid,
          followerName: viewerProfile.displayName,
          targetEntry: entry,
          subscribed: false,
        });
        const refreshed = await fetchTargetProfileMetrics(entry.uid, viewerProfile.uid);
        setMetrics(refreshed);
      }
      onFollowChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update follow status.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleSubscribe = async () => {
    if (!entry || isOwnProfile) return;
    setBusyAction(true);
    setError(null);
    try {
      const nextSub = !isSubscribed;
      await followOrSubscribeUser({
        followerUid: viewerProfile.uid,
        followerName: viewerProfile.displayName,
        targetEntry: entry,
        subscribed: nextSub,
      });
      const refreshed = await fetchTargetProfileMetrics(entry.uid, viewerProfile.uid);
      setMetrics(refreshed);
      onFollowChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update subscription.');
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
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        <header className="sticky top-0 z-30 px-3 sm:px-6 min-h-[56px] py-2 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md shrink-0">
          <div className="max-w-3xl w-full mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Back to chats"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                  {entry ? entry.displayName : 'Profile'}
                </h2>
                {entry?.username && (
                  <p className="text-xs font-mono text-emerald-600 dark:text-emerald-400 truncate">
                    @{entry.username}
                  </p>
                )}
              </div>
            </div>
          </div>
        </header>

        {loading && !entry ? (
          <div className="flex-1 flex items-center justify-center p-10 text-sm text-slate-500 dark:text-slate-400">
            Loading profile...
          </div>
        ) : !entry ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Profile unavailable
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
              {error || 'This ClearLine profile has not initialized its directory key yet.'}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold cursor-pointer"
            >
              Back
            </button>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto">
            <div className="max-w-3xl w-full mx-auto pb-[max(2rem,env(safe-area-inset-bottom))]">
            {/* Wall Cover Banner */}
            <div className="relative h-44 sm:h-56 w-full sm:rounded-b-2xl overflow-hidden bg-slate-900">
              <ProfileCoverBanner
                coverDataUrl={canViewFull ? entry?.coverDataUrl : undefined}
                alt={`${entry.displayName} wall cover`}
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-black/25" />

              {canViewFull && userStatuses.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenStatusViewer(entry.uid);
                  }}
                  className="absolute top-3 left-3 min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-600/95 text-white text-xs font-semibold shadow-md hover:bg-emerald-500 transition-colors cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Watch Status ({userStatuses.length})</span>
                </button>
              )}
            </div>

            {/* Avatar + Header Section */}
            <div className="px-5 pb-5">
              <div className="-mt-11 flex flex-wrap items-end justify-between gap-3 relative z-10">
                <button
                  type="button"
                  onClick={() => {
                    if (canViewFull && userStatuses.length > 0) {
                      onClose();
                      onOpenStatusViewer(entry.uid);
                    }
                  }}
                  className={`relative rounded-full p-1 bg-white dark:bg-[#111720] ${
                    canViewFull && userStatuses.length > 0
                      ? 'ring-2 ring-emerald-500 cursor-pointer'
                      : 'cursor-default'
                  }`}
                >
                  <ProfileAvatar
                    avatarDataUrl={entry.avatarDataUrl}
                    photoURL={entry.photoURL}
                    displayName={entry.displayName}
                    className="h-20 w-20 rounded-full border border-slate-200 dark:border-slate-800"
                    textClassName="text-2xl font-bold"
                    iconClassName="h-9 w-9"
                    emojiClassName="text-3xl leading-none"
                  />
                  {showPresence && entry.presence === 'online' && (
                    <span
                      aria-label="Online"
                      className="absolute bottom-2 right-2 h-4 w-4 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#111720]"
                    />
                  )}
                  {showPresence && entry.presence === 'away' && (
                    <span
                      aria-label="Away"
                      className="absolute bottom-2 right-2 h-4 w-4 rounded-full bg-amber-400 ring-2 ring-white dark:ring-[#111720]"
                    />
                  )}
                </button>

                <div className="flex flex-wrap items-center gap-2 pb-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyProfileLink()}
                    aria-label="Copy profile connect link"
                    title="Copy Profile Link"
                    className="min-h-[42px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedLink ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Share2 className="h-3.5 w-3.5" />
                    )}
                    <span>{copiedLink ? 'Shared' : 'Share'}</span>
                  </button>

                  {!isOwnProfile && (
                    <button
                      type="button"
                      disabled={busyAction || savedToContacts}
                      onClick={async () => {
                        if (!entry || savedToContacts) return;
                        setBusyAction(true);
                        try {
                          await saveUserContact(viewerProfile.uid, entry, false);
                          setSavedToContacts(true);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Unable to save contact.');
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      title={savedToContacts ? 'Saved in Contacts' : 'Save to Contacts'}
                      className={`min-h-[42px] px-3 inline-flex items-center gap-1.5 rounded-xl border text-xs font-semibold cursor-pointer disabled:cursor-default ${
                        savedToContacts
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {savedToContacts ? (
                        <BookmarkCheck className="h-3.5 w-3.5" />
                      ) : (
                        <BookmarkPlus className="h-3.5 w-3.5" />
                      )}
                      <span>{savedToContacts ? 'Saved' : 'Save'}</span>
                    </button>
                  )}

                  {isOwnProfile && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenEditOwnProfile();
                      }}
                      className="min-h-[42px] px-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>
                        {!entry.coverDataUrl && !entry.avatarDataUrl
                          ? 'Add Photo & Cover'
                          : 'Edit Profile'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Name & @username */}
              <div className="mt-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    {entry.displayName}
                  </h2>
                  {effectiveVisibility !== 'public' && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <Lock className="h-3.5 w-3.5" />
                      {effectiveVisibility === 'private' ? 'Private' : 'Specific Viewers'}
                    </span>
                  )}
                </div>

                <p className="mt-0.5 text-xs font-mono text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                  {entry.username ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                      @{entry.username}
                    </span>
                  ) : (
                    <span>No username set</span>
                  )}
                  {showPresence && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize text-slate-700 dark:text-slate-300">
                        {entry.presence}
                      </span>
                    </>
                  )}
                </p>
              </div>

              {/* Privacy Gate vs Full Profile Content */}
              {!canViewFull ? (
                <div className="mt-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-5 text-center space-y-2">
                  <Lock className="h-6 w-6 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {effectiveVisibility === 'private'
                      ? 'This profile is private'
                      : 'Restricted profile view'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
                    {entry.displayName} limits wall cover, bio, follower stats, and status updates
                    to{' '}
                    {effectiveVisibility === 'private'
                      ? 'themselves only.'
                      : 'selected trusted contacts.'}
                  </p>
                </div>
              ) : (
                <>
                  {/* Bio, Quick Social Links & Status */}
                  {(profileBio || entry.statusMessage || displayedSocialLinks.length > 0) && (
                    <div className="mt-3 space-y-2.5">
                      {profileBio && (
                        <div className="space-y-1">
                          <p
                            dir="auto"
                            className={`text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words ${
                              isLongBio && !bioExpanded ? 'line-clamp-4' : ''
                            }`}
                          >
                            {renderLinkifiedText(profileBio)}
                          </p>
                          {isLongBio && (
                            <div className="flex flex-wrap items-center gap-3 pt-0.5">
                              <button
                                type="button"
                                onClick={() => setBioExpanded((prev) => !prev)}
                                className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                {bioExpanded
                                  ? 'Show less'
                                  : `Read full About (${bioWordCount.toLocaleString()} words)`}
                              </button>
                              <button
                                type="button"
                                onClick={() => setActiveTab('about')}
                                className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                              >
                                Open About &amp; Links tab
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {entry.statusMessage && (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Status: {entry.statusMessage}
                        </p>
                      )}

                      {displayedSocialLinks.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {displayedSocialLinks.slice(0, 5).map((link) => {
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
                                  className="min-h-[32px] px-2.5 py-1 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#171F2B] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/50"
                                >
                                  <span
                                    className={`h-4 px-1 rounded text-[9px] font-bold inline-flex items-center justify-center ${meta.badgeColor}`}
                                  >
                                    {meta.shortCode}
                                  </span>
                                  <span className="truncate max-w-[140px]">
                                    {link.label || meta.name}
                                  </span>
                                  <ExternalLink className="h-3 w-3 text-slate-400 shrink-0" />
                                </a>
                              );
                            }
                            return (
                              <button
                                key={link.id}
                                type="button"
                                onClick={() => void handleCopySocialValue(link.id, link.value)}
                                title={`Copy ${meta.name}: ${link.value}`}
                                className="min-h-[32px] px-2.5 py-1 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#171F2B] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 cursor-pointer"
                              >
                                <span
                                  className={`h-4 px-1 rounded text-[9px] font-bold inline-flex items-center justify-center ${meta.badgeColor}`}
                                >
                                  {meta.shortCode}
                                </span>
                                <span className="truncate max-w-[140px]">
                                  {link.label || link.value}
                                </span>
                                {copiedSocialId === link.id ? (
                                  <Check className="h-3 w-3 text-emerald-500 shrink-0" />
                                ) : (
                                  <Copy className="h-3 w-3 text-slate-400 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                          {displayedSocialLinks.length > 5 && (
                            <button
                              type="button"
                              onClick={() => setActiveTab('about')}
                              className="min-h-[32px] px-2.5 rounded-xl text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                            >
                              +{displayedSocialLinks.length - 5} more
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Stats Row (Zero-pill clean metrics) */}
                  <div className="mt-4 pt-3.5 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-3 text-center">
                    <div>
                      <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {metrics.followersCount}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">Followers</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {metrics.subscribersCount}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">Subscribers</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                        {metrics.followingCount}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">Following</p>
                    </div>
                  </div>
                </>
              )}

              {/* Follow, Subscribe & Message Action Bar */}
              {!isOwnProfile && (
                <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleToggleFollow()}
                    className={`min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                      isFollowing
                        ? 'border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#171F2B] text-slate-900 dark:text-white hover:bg-slate-200 dark:hover:bg-slate-800'
                        : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90'
                    }`}
                  >
                    {isFollowing ? (
                      <UserCheck className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <UserPlus className="h-4 w-4" />
                    )}
                    <span>{isFollowing ? 'Following' : 'Follow'}</span>
                  </motion.button>

                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleToggleSubscribe()}
                    className={`min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl text-xs sm:text-sm font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                      isSubscribed
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isSubscribed ? (
                      <Bell className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <BellOff className="h-4 w-4" />
                    )}
                    <span>{isSubscribed ? 'Subscribed' : 'Subscribe'}</span>
                  </motion.button>

                  <motion.button
                    whileTap={{ scale: 0.96 }}
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleMessage()}
                    className="col-span-2 sm:col-span-1 min-h-[44px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-500 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <MessageSquare className="h-4 w-4" />
                    <span>Message</span>
                  </motion.button>
                </div>
              )}

              {/* Voice / Video Call & Privacy Status Row */}
              {!isOwnProfile && onStartDirectCall && (
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyAction || !callCheck.allowed || isBlocked}
                    title={
                      isBlocked
                        ? 'Unblock this user to place calls'
                        : callCheck.allowed
                        ? 'Voice Call'
                        : callCheck.reason
                    }
                    onClick={() => void handleCall('voice')}
                    className="min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Phone className="h-3.5 w-3.5 text-emerald-500" />
                    <span>Voice Call</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction || !callCheck.allowed || isBlocked}
                    title={
                      isBlocked
                        ? 'Unblock this user to place video calls'
                        : callCheck.allowed
                        ? 'Video Call'
                        : callCheck.reason
                    }
                    onClick={() => void handleCall('video')}
                    className="min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Video className="h-3.5 w-3.5 text-sky-500" />
                    <span>Video Call</span>
                  </button>
                </div>
              )}

              {/* Safety Controls: Block / Unblock + Report Profile */}
              {!isOwnProfile && (onBlockUser || onUnblockUser || onReportUser) && (
                <div className="mt-2.5 grid grid-cols-2 gap-2">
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
                      className={`min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                        isBlocked
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20'
                      }`}
                    >
                      <Ban className="h-3.5 w-3.5" />
                      <span>{isBlocked ? 'Unblock User' : 'Block User'}</span>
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
                      className="min-h-[40px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      <span>Report Profile</span>
                    </button>
                  )}
                </div>
              )}

              {/* Profile Feed & Section Tabs */}
              {canViewFull && !isBlocked && (
                <div className="mt-6 border-t border-slate-200 dark:border-slate-800 pt-4 space-y-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#151D28] flex-1 sm:flex-none sm:min-w-[320px]">
                      <button
                        type="button"
                        onClick={() => setActiveTab('posts')}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          activeTab === 'posts'
                            ? 'bg-white dark:bg-[#202B3A] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Feed ({totalUserPostsCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('stories')}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          activeTab === 'stories'
                            ? 'bg-white dark:bg-[#202B3A] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        Stories ({userStatuses.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('about')}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          activeTab === 'about'
                            ? 'bg-white dark:bg-[#202B3A] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        About &amp; Keys
                      </button>
                    </div>

                    {isOwnProfile && onOpenGlobalFeedComposer && activeTab === 'posts' && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenGlobalFeedComposer();
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>New Post</span>
                      </button>
                    )}
                  </div>

                  {feedToast && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      {feedToast}
                    </div>
                  )}

                  {/* TAB 1: User Profile Feed */}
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
                              className={`min-h-[32px] px-3 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                                feedFilter === f.id
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-100 dark:bg-[#151D28] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                        <span className="text-[11px] font-mono tabular-nums text-slate-400">
                          {userFeedPosts.length} post{userFeedPosts.length === 1 ? '' : 's'}
                        </span>
                      </div>

                      {userFeedPosts.length === 0 ? (
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E131B] p-8 text-center space-y-2.5">
                          <Globe className="h-8 w-8 text-slate-400 mx-auto" />
                          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                            {feedFilter !== 'all'
                              ? 'No posts match this filter'
                              : isOwnProfile
                              ? 'Share your first post to your profile feed'
                              : `No visible posts from ${entry.displayName} yet`}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                            {isOwnProfile
                              ? 'Posts you publish to Global Feed appear right here for your followers, friends, or everyone.'
                              : 'Only public posts and posts shared with your audience list appear here.'}
                          </p>
                          {isOwnProfile && onOpenGlobalFeedComposer && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenGlobalFeedComposer();
                              }}
                              className="mt-1 min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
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
                                    ? 'border-emerald-500/40 bg-emerald-500/[0.03] dark:bg-emerald-500/[0.04]'
                                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E131B]'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <ProfileAvatar
                                      avatarDataUrl={entry.avatarDataUrl}
                                      photoURL={entry.photoURL}
                                      displayName={entry.displayName}
                                      className="h-9 w-9 rounded-full border border-slate-200 dark:border-slate-700 shrink-0"
                                      textClassName="text-xs font-bold"
                                      iconClassName="h-4 w-4"
                                      emojiClassName="text-base leading-none"
                                    />
                                    <div className="min-w-0">
                                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                        {entry.displayName}
                                      </p>
                                      <p className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-1.5">
                                        {post.pinned && (
                                          <>
                                            <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600 dark:text-amber-400">
                                              <Pin className="h-3 w-3" />
                                              Pinned
                                            </span>
                                            <span aria-hidden="true">·</span>
                                          </>
                                        )}
                                        <span className="capitalize font-medium text-emerald-600 dark:text-emerald-400">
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
                                              <MapPin className="h-3 w-3 text-emerald-500" />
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
                                        className="min-h-[32px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 inline-flex items-center gap-1"
                                      >
                                        <ExternalLink className="h-3 w-3 text-emerald-500" />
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
                                          title={post.pinned ? 'Unpin from top' : 'Pin to top'}
                                          aria-label={post.pinned ? 'Unpin post' : 'Pin post'}
                                          className={`min-h-[32px] min-w-[32px] rounded-xl border flex items-center justify-center cursor-pointer ${
                                            post.pinned
                                              ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                              : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-amber-500'
                                          }`}
                                        >
                                          <Pin className="h-3.5 w-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => void deleteGlobalFeedPost(post.id)}
                                          title="Delete post"
                                          aria-label="Delete post"
                                          className="min-h-[32px] min-w-[32px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-500 flex items-center justify-center cursor-pointer"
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
                                      className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words leading-relaxed"
                                    >
                                      {showTx ? tx!.text : post.text}
                                    </p>
                                    {tx && (
                                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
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
                                    className="relative w-full rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900"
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
                                        className="w-full max-h-[340px] object-cover"
                                      />
                                    </button>
                                  </div>
                                )}

                                {/* Reactions & Actions */}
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
                                          aria-label="React to post"
                                          className={`min-h-[30px] px-2.5 rounded-full border text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                                            reactionPickerPostId === post.id
                                              ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] text-slate-600 dark:text-slate-300'
                                          }`}
                                        >
                                          <SmilePlus className="h-3.5 w-3.5 text-emerald-500" />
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
                                    <span className="text-[11px] text-slate-400">Reactions off</span>
                                  )}

                                  <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                                    {reactionCount > 0 && (
                                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mr-1">
                                        {reactionCount}
                                      </span>
                                    )}
                                    {post.text && (
                                      <button
                                        type="button"
                                        disabled={Boolean(translatingPostIds[post.id])}
                                        onClick={() => void handleTranslatePost(post)}
                                        className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-emerald-500/40 inline-flex items-center gap-1 cursor-pointer"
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
                                      className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-sky-500/40 inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Share2 className="h-3.5 w-3.5" />
                                      <span className="hidden sm:inline">Share</span>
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
                                        className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-emerald-500/40 inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <Forward className="h-3.5 w-3.5" />
                                        <span className="hidden sm:inline">Forward</span>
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
                                      className={`min-h-[34px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                                        commentsOpen
                                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] text-slate-600 dark:text-slate-300 hover:border-emerald-500/40'
                                      }`}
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
                                    onOpenProfile={(uid) => {
                                      if (onOpenProfileViewer) {
                                        onOpenProfileViewer(uid);
                                      }
                                    }}
                                  />
                                )}
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* TAB 2: Active Status Stories */}
                  {activeTab === 'stories' && (
                    <div className="space-y-3">
                      {userStatuses.length === 0 ? (
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E131B] p-8 text-center space-y-2">
                          <Eye className="h-8 w-8 text-slate-400 mx-auto" />
                          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                            No active stories right now
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Temporary text, photo, and video stories appear here while active.
                          </p>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                              <Eye className="h-4 w-4 text-emerald-500" />
                              Active Status Updates
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenStatusViewer(entry.uid);
                              }}
                              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                            >
                              Watch Full Screen ({userStatuses.length})
                            </button>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                            {userStatuses.map((post) => (
                              <button
                                key={post.id}
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenStatusViewer(entry.uid);
                                }}
                                className="relative h-36 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 text-left p-3 flex items-end cursor-pointer hover:ring-2 hover:ring-emerald-500 transition-all"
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
                                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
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
                        </>
                      )}
                    </div>
                  )}

                  {/* TAB 3: About, History, Social Links, Privacy & Safety Key */}
                  {activeTab === 'about' && (
                    <div className="space-y-4">
                      {/* Full About & Bio (up to 5,000 words) */}
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E131B] p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                            <FileText className="h-4 w-4 text-emerald-500" />
                            <span>About &amp; Bio</span>
                          </span>
                          <div className="flex items-center gap-3">
                            <span className="text-[11px] font-mono tabular-nums text-slate-400">
                              {bioWordCount.toLocaleString()} / {MAX_PROFILE_BIO_WORDS.toLocaleString()} words
                            </span>
                            {profileBio && (
                              <button
                                type="button"
                                onClick={() => void handleCopyAbout()}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                {copiedAbout ? (
                                  <Check className="h-3 w-3" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                                <span>{copiedAbout ? 'Copied' : 'Copy'}</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {profileBio ? (
                          <div
                            dir="auto"
                            className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words max-h-[420px] overflow-y-auto pr-1"
                          >
                            {renderLinkifiedText(profileBio)}
                          </div>
                        ) : (
                          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
                            <span>No About details added yet.</span>
                            {isOwnProfile && (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenEditOwnProfile();
                                }}
                                className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                Add About &amp; Links
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Social Media & Messenger Links / Usernames */}
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E131B] p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100">
                            <Link2 className="h-4 w-4 text-emerald-500" />
                            <span>Social Media &amp; Messenger Links</span>
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-400">
                            {displayedSocialLinks.length} linked
                          </span>
                        </div>

                        {displayedSocialLinks.length === 0 ? (
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            No external social or messenger links added yet.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {displayedSocialLinks.map((link) => {
                              const meta = getSocialPlatformMeta(link.platform);
                              const href = buildSocialHref(link.platform, link.value);
                              return (
                                <div
                                  key={link.id}
                                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 py-2.5 flex items-center justify-between gap-2 min-w-0"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span
                                      className={`h-7 min-w-[28px] px-1.5 rounded-lg text-[10px] font-bold inline-flex items-center justify-center shrink-0 ${meta.badgeColor}`}
                                    >
                                      {meta.shortCode}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate">
                                        {link.label ? `${meta.name} · ${link.label}` : meta.name}
                                      </p>
                                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                                        {link.value}
                                      </p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => void handleCopySocialValue(link.id, link.value)}
                                      title="Copy handle or link"
                                      aria-label={`Copy ${meta.name}`}
                                      className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-500/40 flex items-center justify-center cursor-pointer"
                                    >
                                      {copiedSocialId === link.id ? (
                                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                                      ) : (
                                        <Copy className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                    {href && (
                                      <a
                                        href={href}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        title={`Open ${meta.name}`}
                                        aria-label={`Open ${meta.name}`}
                                        className="min-h-[34px] min-w-[34px] rounded-lg bg-emerald-600/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600/20 flex items-center justify-center"
                                      >
                                        <ExternalLink className="h-3.5 w-3.5" />
                                      </a>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Profile Creation Date/Time & Username History */}
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E131B] p-4 space-y-2.5 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                          <Calendar className="h-4 w-4 text-emerald-500" />
                          <span>Profile History &amp; Username Activity</span>
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5 text-slate-600 dark:text-slate-300">
                          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 py-2.5">
                            <p className="text-[11px] text-slate-400">Profile Created</p>
                            <p className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5">
                              {profileCreatedFormatted}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 py-2.5">
                            <p className="text-[11px] text-slate-400">Username Changes</p>
                            <p className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5 flex items-center gap-1.5">
                              <AtSign className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                              <span>
                                Changed {usernameChangeCount} time
                                {usernameChangeCount === 1 ? '' : 's'}
                              </span>
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Visibility & Call Permissions */}
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E131B] p-4 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            Profile Visibility &amp; Permissions
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            <Users className="h-3 w-3" />
                            {effectiveVisibility === 'public'
                              ? 'Public Profile'
                              : effectiveVisibility === 'private'
                              ? 'Private Profile'
                              : 'Selected Contacts'}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-slate-600 dark:text-slate-300">
                          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 py-2">
                            <p className="text-[11px] text-slate-400">Incoming Calls</p>
                            <p className="font-medium mt-0.5">
                              {callCheck.allowed ? 'Available for Voice & Video' : callCheck.reason}
                            </p>
                          </div>
                          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 py-2">
                            <p className="text-[11px] text-slate-400">Online Status</p>
                            <p className="font-medium capitalize mt-0.5">
                              {showPresence ? entry.presence || 'Visible' : 'Hidden by privacy'}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E131B] p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                          <span className="inline-flex items-center gap-1.5">
                            <ShieldCheck className="h-4 w-4 text-emerald-500" />
                            <span>Encryption Safety Number</span>
                          </span>
                          {(isOwnProfile || entry.showSafetyNumberPublicly !== false) && (
                            <button
                              type="button"
                              onClick={() => void handleCopySafetyNumber()}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                            >
                              {copiedSafety ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              <span>{copiedSafety ? 'Copied' : 'Copy'}</span>
                            </button>
                          )}
                        </div>
                        {isOwnProfile || entry.showSafetyNumberPublicly !== false ? (
                          <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 break-all tabular-nums leading-relaxed">
                            {entry.safetyFingerprint}
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Hidden on public profile by user privacy settings. Verify inside your
                            direct E2EE chat.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {error && (
                <p role="alert" className="mt-3 text-xs text-rose-600 dark:text-rose-400">
                  {error}
                </p>
              )}
            </div>
            </div>
          </div>
        )}
      </div>

      {/* Photo Lightbox */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxImage(null)}
            aria-label="Close photo preview"
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxImage}
            alt="Profile post photo"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] max-w-[94vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
