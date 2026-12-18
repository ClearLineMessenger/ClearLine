import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Ban,
  Bookmark,
  Check,
  Clock,
  Compass,
  Copy,
  ExternalLink,
  EyeOff,
  Flag,
  Forward,
  Globe,
  History,
  Image as ImageIcon,
  Languages,
  ListPlus,
  LocateFixed,
  Lock,
  MapPin,
  MessageCircle,
  MessageSquare,
  MoreVertical,
  Pencil,
  Phone,
  Pin,
  Plus,
  RotateCcw,
  Search,
  Send,
  Share2,
  ShieldAlert,
  SlidersHorizontal,
  SmilePlus,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { ActionMenu, type ActionMenuItem } from './ActionMenu';
import {
  AnimatedEmojiPickerTray,
  AnimatedEmojiReactionsBar,
  DoubleTapHeartBurst,
} from './AnimatedEmojiReactions';
import { FeedPostCommentsDrawer } from './FeedPostCommentsDrawer';
import { VerifiedBadge } from './VerifiedBadge';
import { db } from '../lib/firebase';
import { compressImageToFit } from '../lib/crypto';
import { translateSingleText } from '../lib/translator';
import { useTranslation } from '../lib/i18n';
import {
  buildOsmMapUrl,
  computeHaversineKm,
  detectDeviceGpsLocation,
  formatDistanceKm,
  searchWorldwidePlaces,
  type GeoLocationResult,
  type WorldwidePlaceSuggestion,
} from '../lib/geolocation';
import {
  canViewerCallUser,
  canViewerSeeOnlineStatus,
  createGlobalFeedPost,
  deleteGlobalFeedPost,
  followOrSubscribeUser,
  isHiddenItemActive,
  resolveEffectivePresence,
  resolveGlobalFeedAudienceUids,
  saveCustomContactLists,
  toggleGlobalFeedReaction,
  unfollowUser,
  updateContactListTags,
  updateGlobalFeedPost,
} from '../lib/chatService';
import { resolveCompactAuthorPhotoRef } from '../lib/profileVisuals';
import { AnimatedPresenceBadge, AnimatedPresenceStatus } from './PresenceIndicator';
import { ProfileAvatar } from './ProfileMediaVisuals';
import type {
  CallMode,
  FollowEdge,
  GlobalFeedAudience,
  GlobalFeedCategory,
  GlobalFeedPost,
  HiddenContentItem,
  HideDurationMode,
  PhoneContact,
  ReportTargetInput,
  UserContact,
  UserDirectoryEntry,
  UserPrivateProfile,
} from '../types/chat';

interface GlobalFeedModalProps {
  isOpen: boolean;
  variant?: 'modal' | 'embedded';
  onClose: () => void;
  profile: UserPrivateProfile;
  locale: string;
  isAdmin: boolean;
  savedContacts: UserContact[];
  phoneContacts: PhoneContact[];
  peerDirectories: Record<string, UserDirectoryEntry>;
  nowMs?: number;
  sharedPosts?: GlobalFeedPost[];
  initialOpenComposer?: boolean;
  myFollowingEdges?: FollowEdge[];
  onCustomListsUpdated: (lists: string[]) => void;
  onOpenProfileViewer: (uid: string) => void;
  onStartDirectChat: (peer: UserDirectoryEntry) => Promise<void>;
  onStartDirectCall?: (peer: UserDirectoryEntry, mode: CallMode) => Promise<void>;
  onOpenQuickCall?: () => void;
  onForwardToChat?: (payload: {
    senderName: string;
    kind: 'text' | 'image';
    text: string;
    mediaDataUrl?: string;
    mediaName?: string;
  }) => void;
  blockedUidSet?: Set<string>;
  hiddenContentItems?: HiddenContentItem[];
  onHideFeedPost?: (
    post: GlobalFeedPost,
    durationMode: HideDurationMode,
    customHours?: number
  ) => void;
  onUnhideContent?: (itemId: string) => void;
  onBlockAuthor?: (uid: string, name: string, username?: string) => void;
  onReportTarget?: (target: ReportTargetInput) => void;
  onOpenSafetySettings?: () => void;
  animatedReactionsEnabled?: boolean;
  onOpenMediaEditor?: (
    media?: {
      kind: 'image' | 'video';
      dataUrl: string;
      mimeType: string;
      name?: string;
      caption?: string;
    } | null,
    onApply?: (res: { kind: 'image' | 'video'; dataUrl: string; caption?: string }) => void
  ) => void;
}

const FEED_CATEGORIES: GlobalFeedCategory[] = [
  'General',
  'Local Update',
  'Event',
  'Question',
  'Marketplace',
  'Safety Alert',
];

type FeedSortMode = 'newest' | 'pinned_first' | 'nearest' | 'most_reacted';
type FeedTimeframe = 'all' | '24h' | '7d' | '30d';

type FeedFilterMode =
  | 'all'
  | 'following_stream'
  | 'nearby'
  | 'pinned'
  | 'saved'
  | 'public'
  | 'followers'
  | 'subscribers'
  | 'friends'
  | 'family'
  | 'specific'
  | `list:${string}`;

interface FeedUserPrefs {
  sortBy: FeedSortMode;
  categoryFilter: 'all' | GlobalFeedCategory;
  timeframe: FeedTimeframe;
  radiusKm: number;
  limitByRadius: boolean;
  showDistanceTags: boolean;
  autoDetectGps: boolean;
  coarsenGpsPrivacy: boolean;
  compactMode: boolean;
  photosOnly: boolean;
  hideMuted: boolean;
  textSizePx: number;
  photoHeightPx: number;
  savedPostIds: string[];
  hiddenPostIds: string[];
  mutedAuthorIds: string[];
}

const DEFAULT_FEED_PREFS: FeedUserPrefs = {
  sortBy: 'pinned_first',
  categoryFilter: 'all',
  timeframe: 'all',
  radiusKm: 50,
  limitByRadius: false,
  showDistanceTags: true,
  autoDetectGps: false,
  coarsenGpsPrivacy: false,
  compactMode: false,
  photosOnly: false,
  hideMuted: true,
  textSizePx: 14,
  photoHeightPx: 300,
  savedPostIds: [],
  hiddenPostIds: [],
  mutedAuthorIds: [],
};

function loadFeedPrefs(uid: string): FeedUserPrefs {
  try {
    const raw = localStorage.getItem(`clearline_feed_prefs_${uid}`);
    if (!raw) return DEFAULT_FEED_PREFS;
    return { ...DEFAULT_FEED_PREFS, ...(JSON.parse(raw) as Partial<FeedUserPrefs>) };
  } catch {
    return DEFAULT_FEED_PREFS;
  }
}

function formatAudienceLabel(post: GlobalFeedPost): string {
  switch (post.audienceType) {
    case 'public':
      return 'Public';
    case 'followers':
      return 'Followers';
    case 'subscribers':
      return 'Subscribers';
    case 'friends':
      return 'Friends';
    case 'family':
      return 'Family';
    case 'custom_list':
      return post.customListName ? `List: ${post.customListName}` : 'Custom List';
    case 'specific':
      return 'Selected People';
  }
}

function getTotalReactions(post: GlobalFeedPost): number {
  return Object.values(post.reactions || {}).reduce(
    (sum, uids) => sum + (Array.isArray(uids) ? uids.length : 0),
    0
  );
}

export const GlobalFeedModal: React.FC<GlobalFeedModalProps> = ({
  isOpen,
  variant = 'modal',
  onClose,
  profile,
  locale,
  isAdmin,
  savedContacts,
  phoneContacts,
  peerDirectories,
  nowMs,
  sharedPosts,
  initialOpenComposer = false,
  myFollowingEdges = [],
  onCustomListsUpdated,
  onOpenProfileViewer,
  onStartDirectChat,
  onStartDirectCall,
  onOpenQuickCall,
  onForwardToChat,
  blockedUidSet,
  hiddenContentItems,
  onHideFeedPost,
  onUnhideContent: _onUnhideContent,
  onBlockAuthor,
  onReportTarget,
  onOpenSafetySettings,
  animatedReactionsEnabled = true,
  onOpenMediaEditor,
}) => {
  const [localPublicPosts, setLocalPublicPosts] = useState<GlobalFeedPost[]>([]);
  const [localOwnPosts, setLocalOwnPosts] = useState<GlobalFeedPost[]>([]);
  const [localTargetedPosts, setLocalTargetedPosts] = useState<GlobalFeedPost[]>([]);
  const [followingBusyUids, setFollowingBusyUids] = useState<Record<string, boolean>>({});
  const [localFollowOverrides, setLocalFollowOverrides] = useState<Record<string, boolean>>({});

  const [prefs, setPrefs] = useState<FeedUserPrefs>(() => loadFeedPrefs(profile.uid));
  const [viewerGps, setViewerGps] = useState<GeoLocationResult | null>(null);
  const [detectingViewerGps, setDetectingViewerGps] = useState(false);

  const [filterMode, setFilterMode] = useState<FeedFilterMode>('all');
  const [locationQuery, setLocationQuery] = useState('');
  const [showComposer, setShowComposer] = useState(initialOpenComposer);
  const [showComposerOptions, setShowComposerOptions] = useState(false);
  const [showLocationBar, setShowLocationBar] = useState(false);
  const [showControlsPanel, setShowControlsPanel] = useState(false);
  const composerTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Composer state
  const [text, setText] = useState('');
  const [category, setCategory] = useState<GlobalFeedCategory>('General');
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [imageQualityPct, setImageQualityPct] = useState(80);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [locationLabel, setLocationLabel] = useState('');
  const [locationCoords, setLocationCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [audienceType, setAudienceType] = useState<GlobalFeedAudience>('public');
  const [selectedCustomList, setSelectedCustomList] = useState('');
  const [specificUids, setSpecificUids] = useState<string[]>([]);
  const [allowReactions, setAllowReactions] = useState(true);
  const [allowComments, setAllowComments] = useState(true);
  const [pinOnPublish, setPinOnPublish] = useState(false);

  // Edit existing post inline state
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editCategory, setEditCategory] = useState<GlobalFeedCategory>('General');
  const [editLocationLabel, setEditLocationLabel] = useState('');
  const [editLocationCoords, setEditLocationCoords] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [editImageDataUrl, setEditImageDataUrl] = useState<string | null>(null);
  const [editAllowReactions, setEditAllowReactions] = useState(true);
  const [editAllowComments, setEditAllowComments] = useState(true);
  const [editPinned, setEditPinned] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [expandedEditHistoryIds, setExpandedEditHistoryIds] = useState<Record<string, boolean>>({});
  const editImageInputRef = useRef<HTMLInputElement | null>(null);

  // Expanded comments, inline hide timer & lightbox
  const [expandedComments, setExpandedComments] = useState<Record<string, boolean>>({});
  const [hideBarPostId, setHideBarPostId] = useState<string | null>(null);
  const [customHideHours, setCustomHideHours] = useState<number>(12);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [toastNotice, setToastNotice] = useState<string | null>(null);

  // Inline custom list creator
  const [showNewListForm, setShowNewListForm] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [newListMemberUids, setNewListMemberUids] = useState<string[]>([]);

  // Worldwide place autocomplete for composer
  const [composerPlaceResults, setComposerPlaceResults] = useState<WorldwidePlaceSuggestion[]>([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);

  const { t } = useTranslation(locale);
  const [posting, setPosting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reactionPickerPostId, setReactionPickerPostId] = useState<string | null>(null);
  const [doubleTapPostId, setDoubleTapPostId] = useState<string | null>(null);
  const [translatedPosts, setTranslatedPosts] = useState<
    Record<string, { text: string; detectedLang: string; showOriginal?: boolean }>
  >({});
  const [translatingPostIds, setTranslatingPostIds] = useState<Record<string, boolean>>({});
  const [feedLimit, setFeedLimit] = useState(35);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFeedLimit(35);
  }, [
    filterMode,
    locationQuery,
    prefs.sortBy,
    prefs.categoryFilter,
    prefs.timeframe,
    prefs.photosOnly,
    prefs.limitByRadius,
  ]);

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
      setErrorMsg(err instanceof Error ? err.message : 'Unable to translate post.');
    } finally {
      setTranslatingPostIds((prev) => {
        const next = { ...prev };
        delete next[post.id];
        return next;
      });
    }
  };

  useEffect(() => {
    setPrefs(loadFeedPrefs(profile.uid));
  }, [profile.uid]);

  useEffect(() => {
    try {
      localStorage.setItem(`clearline_feed_prefs_${profile.uid}`, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota issues
    }
  }, [prefs, profile.uid]);

  const showNotice = (msg: string) => {
    setToastNotice(msg);
    window.setTimeout(() => {
      setToastNotice((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const customLists = useMemo(() => {
    const set = new Set<string>(profile.customContactLists || []);
    savedContacts.forEach((c) => {
      (c.listTags || []).forEach((tag) => {
        if (tag && tag !== 'Friends' && tag !== 'Family') set.add(tag);
      });
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [profile.customContactLists, savedContacts]);

  useEffect(() => {
    if (isOpen && initialOpenComposer) {
      setShowComposer(true);
    }
  }, [isOpen, initialOpenComposer]);

  useEffect(() => {
    if (!isOpen || sharedPosts) return;

    const unsubPublic = onSnapshot(
      query(collection(db, 'globalFeedPosts'), where('audienceType', '==', 'public'), limit(60)),
      (snap) => {
        setLocalPublicPosts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GlobalFeedPost, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubOwn = onSnapshot(
      query(collection(db, 'globalFeedPosts'), where('authorId', '==', profile.uid), limit(60)),
      (snap) => {
        setLocalOwnPosts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GlobalFeedPost, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubTargeted = onSnapshot(
      query(
        collection(db, 'globalFeedPosts'),
        where('allowedUids', 'array-contains', profile.uid),
        limit(60)
      ),
      (snap) => {
        setLocalTargetedPosts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GlobalFeedPost, 'id'>) }))
        );
      },
      () => {}
    );

    return () => {
      unsubPublic();
      unsubOwn();
      unsubTargeted();
    };
  }, [isOpen, profile.uid, sharedPosts]);

  useEffect(() => {
    if (!isOpen) return;
    if (initialOpenComposer) {
      window.setTimeout(() => composerTextareaRef.current?.focus(), 60);
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxImage) {
          setLightboxImage(null);
        } else if (showControlsPanel) {
          setShowControlsPanel(false);
        } else if (showNewListForm) {
          setShowNewListForm(false);
        } else if (variant !== 'embedded') {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, variant, initialOpenComposer, lightboxImage, showControlsPanel, showNewListForm, onClose]);

  const handleDetectViewerGps = async () => {
    setDetectingViewerGps(true);
    setErrorMsg(null);
    try {
      const geo = await detectDeviceGpsLocation({
        highAccuracy: !prefs.coarsenGpsPrivacy,
        coarsenForPrivacy: prefs.coarsenGpsPrivacy,
        resolveAddress: true,
      });
      setViewerGps(geo);
      if (showComposer && !locationLabel.trim()) {
        setLocationLabel(geo.label);
        setLocationCoords({ lat: geo.lat, lng: geo.lng });
      }
      showNotice(`GPS locked: ${geo.label}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to detect your GPS location.');
    } finally {
      setDetectingViewerGps(false);
    }
  };

  // Auto-detect GPS when opening composer if user toggled it on
  useEffect(() => {
    if (!isOpen || !showComposer || !prefs.autoDetectGps) return;
    if (locationCoords) return;
    if (viewerGps) {
      setLocationCoords({ lat: viewerGps.lat, lng: viewerGps.lng });
      if (!locationLabel.trim()) setLocationLabel(viewerGps.label);
      return;
    }
    let cancelled = false;
    setLocating(true);
    void detectDeviceGpsLocation({
      highAccuracy: !prefs.coarsenGpsPrivacy,
      coarsenForPrivacy: prefs.coarsenGpsPrivacy,
      resolveAddress: true,
    })
      .then((geo) => {
        if (cancelled) return;
        setViewerGps(geo);
        setLocationCoords({ lat: geo.lat, lng: geo.lng });
        setLocationLabel((prev) => prev.trim() || geo.label);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLocating(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, showComposer, prefs.autoDetectGps, prefs.coarsenGpsPrivacy, viewerGps, locationCoords, locationLabel]);

  const followingUidSet = useMemo(() => {
    const set = new Set<string>(
      myFollowingEdges.filter((e) => e.followerUid === profile.uid).map((e) => e.targetUid)
    );
    Object.entries(localFollowOverrides).forEach(([uid, val]) => {
      if (val) set.add(uid);
      else set.delete(uid);
    });
    return set;
  }, [myFollowingEdges, profile.uid, localFollowOverrides]);

  const savedContactUidSet = useMemo(
    () => new Set(savedContacts.map((c) => c.contactUid)),
    [savedContacts]
  );

  const mergedPosts = useMemo(() => {
    if (sharedPosts) return sharedPosts;
    const map = new Map<string, GlobalFeedPost>();
    [...localPublicPosts, ...localOwnPosts, ...localTargetedPosts].forEach((post) => {
      map.set(post.id, post);
    });
    return Array.from(map.values());
  }, [sharedPosts, localPublicPosts, localOwnPosts, localTargetedPosts]);

  const trendingPlacesAndCategories = useMemo(() => {
    const placesMap = new Map<string, number>();
    const catsMap = new Map<string, number>();
    mergedPosts.forEach((p) => {
      if (blockedUidSet?.has(p.authorId)) return;
      if (p.locationLabel) {
        const key = p.locationLabel.trim();
        if (key) placesMap.set(key, (placesMap.get(key) || 0) + 1);
      }
      const cat = p.category || 'General';
      catsMap.set(cat, (catsMap.get(cat) || 0) + 1);
    });
    return {
      places: Array.from(placesMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6),
      categories: Array.from(catsMap.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [mergedPosts, blockedUidSet]);

  const effectiveNowMs = nowMs ?? Date.now();
  const quickConnectPeers = useMemo(() => {
    const list = Object.values(peerDirectories).filter(
      (p) => p.uid !== profile.uid && !blockedUidSet?.has(p.uid)
    );
    return list
      .sort((a, b) => {
        const aContact = savedContactUidSet.has(a.uid);
        const bContact = savedContactUidSet.has(b.uid);
        const aOnline =
          canViewerSeeOnlineStatus(a, profile.uid, { isSavedContact: aContact }) &&
          resolveEffectivePresence(a, effectiveNowMs) === 'online';
        const bOnline =
          canViewerSeeOnlineStatus(b, profile.uid, { isSavedContact: bContact }) &&
          resolveEffectivePresence(b, effectiveNowMs) === 'online';
        if (aOnline !== bOnline) return aOnline ? -1 : 1;
        if (aContact !== bContact) return aContact ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      })
      .slice(0, 5);
  }, [peerDirectories, profile.uid, blockedUidSet, savedContactUidSet, effectiveNowMs]);

  const handleToggleFollowAuthor = async (authorPeer: UserDirectoryEntry) => {
    const uid = authorPeer.uid;
    if (uid === profile.uid || followingBusyUids[uid]) return;
    const currentlyFollowing = followingUidSet.has(uid);
    setFollowingBusyUids((prev) => ({ ...prev, [uid]: true }));
    try {
      if (currentlyFollowing) {
        await unfollowUser(profile.uid, uid);
        setLocalFollowOverrides((prev) => ({ ...prev, [uid]: false }));
        showNotice(`Unfollowed ${authorPeer.displayName}`);
      } else {
        await followOrSubscribeUser({
          followerUid: profile.uid,
          followerName: profile.displayName,
          targetEntry: {
            uid,
            displayName: authorPeer.displayName,
            profileVisibility: authorPeer.profileVisibility,
          },
          subscribed: false,
        });
        setLocalFollowOverrides((prev) => ({ ...prev, [uid]: true }));
        showNotice(`Following ${authorPeer.displayName}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update follow status.');
    } finally {
      setFollowingBusyUids((prev) => {
        const next = { ...prev };
        delete next[uid];
        return next;
      });
    }
  };

  const filteredPosts = useMemo(() => {
    const locQ = locationQuery.trim().toLowerCase();
    const nowMs = Date.now();
    const cutoffMs =
      prefs.timeframe === '24h'
        ? nowMs - 24 * 60 * 60 * 1000
        : prefs.timeframe === '7d'
        ? nowMs - 7 * 24 * 60 * 60 * 1000
        : prefs.timeframe === '30d'
        ? nowMs - 30 * 24 * 60 * 60 * 1000
        : 0;

    const activeHiddenPostIds = new Set<string>();
    (hiddenContentItems || []).forEach((item) => {
      if (item.targetType === 'post' && isHiddenItemActive(item, nowMs)) {
        activeHiddenPostIds.add(item.targetId);
      }
    });

    const matching = mergedPosts
      .map((post) => {
        const distanceKm =
          viewerGps &&
          typeof post.locationLat === 'number' &&
          typeof post.locationLng === 'number'
            ? computeHaversineKm(viewerGps.lat, viewerGps.lng, post.locationLat, post.locationLng)
            : null;
        return { post, distanceKm };
      })
      .filter(({ post, distanceKm }) => {
        if (blockedUidSet?.has(post.authorId)) return false;
        if (activeHiddenPostIds.has(post.id)) return false;
        if (prefs.hiddenPostIds.includes(post.id)) return false;
        if (prefs.hideMuted && prefs.mutedAuthorIds.includes(post.authorId)) return false;
        if (prefs.photosOnly && !post.imageDataUrl) return false;
        if (prefs.categoryFilter !== 'all' && (post.category || 'General') !== prefs.categoryFilter) {
          return false;
        }
        if (cutoffMs > 0) {
          const createdMs = post.createdAt?.toMillis?.() ?? nowMs;
          if (createdMs < cutoffMs) return false;
        }
        if (prefs.limitByRadius && viewerGps) {
          if (distanceKm === null || distanceKm > prefs.radiusKm) return false;
        }

        if (
          filterMode === 'following_stream' &&
          post.authorId !== profile.uid &&
          !followingUidSet.has(post.authorId)
        ) {
          return false;
        }
        if (filterMode === 'saved' && !prefs.savedPostIds.includes(post.id)) return false;
        if (filterMode === 'pinned' && !post.pinned) return false;
        if (filterMode === 'public' && post.audienceType !== 'public') return false;
        if (
          filterMode === 'nearby' &&
          !post.locationLabel &&
          typeof post.locationLat !== 'number'
        ) {
          return false;
        }
        if (filterMode === 'followers' && post.audienceType !== 'followers') return false;
        if (filterMode === 'subscribers' && post.audienceType !== 'subscribers') return false;
        if (filterMode === 'friends' && post.audienceType !== 'friends') return false;
        if (filterMode === 'family' && post.audienceType !== 'family') return false;
        if (filterMode === 'specific' && post.audienceType !== 'specific') return false;
        if (filterMode.startsWith('list:')) {
          const listTarget = filterMode.slice(5).toLowerCase();
          if (
            post.audienceType !== 'custom_list' ||
            (post.customListName || '').toLowerCase() !== listTarget
          ) {
            return false;
          }
        }
        if (locQ) {
          const matchLoc = (post.locationLabel || '').toLowerCase().includes(locQ);
          const matchAuthor = post.authorName.toLowerCase().includes(locQ);
          const matchUser = (post.authorUsername || '').toLowerCase().includes(locQ);
          const matchText = post.text.toLowerCase().includes(locQ);
          const matchCat = (post.category || '').toLowerCase().includes(locQ);
          if (!matchLoc && !matchAuthor && !matchUser && !matchText && !matchCat) return false;
        }
        return true;
      });

    matching.sort((a, b) => {
      if (prefs.sortBy === 'pinned_first') {
        const pinDiff = Number(Boolean(b.post.pinned)) - Number(Boolean(a.post.pinned));
        if (pinDiff !== 0) return pinDiff;
      } else if (prefs.sortBy === 'nearest') {
        const dA = a.distanceKm ?? Number.POSITIVE_INFINITY;
        const dB = b.distanceKm ?? Number.POSITIVE_INFINITY;
        if (dA !== dB) return dA - dB;
      } else if (prefs.sortBy === 'most_reacted') {
        const rDiff = getTotalReactions(b.post) - getTotalReactions(a.post);
        if (rDiff !== 0) return rDiff;
      }
      return (
        (b.post.createdAt?.toMillis?.() ?? nowMs) - (a.post.createdAt?.toMillis?.() ?? nowMs)
      );
    });

    return matching;
  }, [
    mergedPosts,
    viewerGps,
    prefs,
    filterMode,
    locationQuery,
    blockedUidSet,
    hiddenContentItems,
    followingUidSet,
    profile.uid,
  ]);

  if (!isOpen) return null;

  const handleDetectComposerLocation = async () => {
    setLocating(true);
    setErrorMsg(null);
    try {
      const geo = await detectDeviceGpsLocation({
        highAccuracy: !prefs.coarsenGpsPrivacy,
        coarsenForPrivacy: prefs.coarsenGpsPrivacy,
        resolveAddress: true,
      });
      setViewerGps(geo);
      setLocationCoords({ lat: geo.lat, lng: geo.lng });
      setLocationLabel(geo.label);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to detect GPS location.');
    } finally {
      setLocating(false);
    }
  };

  const recompressWithQuality = async (file: File, qualityPct: number) => {
    setErrorMsg(null);
    try {
      const compressed = await compressImageToFit(file, {
        maxDataUrlLength: 440000,
        maxDim: 1280,
        minDim: 380,
        initialQuality: Math.max(0.42, Math.min(0.95, qualityPct / 100)),
        minQuality: 0.35,
      });
      setImageDataUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to attach image.');
    }
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSelectedImageFile(file);
    await recompressWithQuality(file, imageQualityPct);
  };

  const handleCreateCustomList = async () => {
    const cleaned = newListName.trim().slice(0, 40);
    if (!cleaned) {
      setErrorMsg('Enter a name for your custom list.');
      return;
    }
    setErrorMsg(null);
    const updatedLists = Array.from(new Set([...(profile.customContactLists || []), cleaned])).slice(
      0,
      30
    );
    try {
      await saveCustomContactLists(profile.uid, updatedLists);
      onCustomListsUpdated(updatedLists);
      if (newListMemberUids.length > 0) {
        await Promise.all(
          newListMemberUids.map(async (uid) => {
            const existingContact = savedContacts.find((c) => c.contactUid === uid);
            if (!existingContact) return;
            const nextTags = Array.from(new Set([...(existingContact.listTags || []), cleaned]));
            await updateContactListTags(profile.uid, uid, nextTags);
          })
        );
      }
      setAudienceType('custom_list');
      setSelectedCustomList(cleaned);
      setNewListName('');
      setNewListMemberUids([]);
      setShowNewListForm(false);
      showNotice(`Saved list "${cleaned}"`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save custom list.');
    }
  };

  const handlePublishPost = async () => {
    if (!text.trim() && !imageDataUrl) {
      setErrorMsg('Write an update or attach a photo before posting.');
      return;
    }
    if (audienceType === 'custom_list' && !selectedCustomList.trim()) {
      setErrorMsg('Select or create a custom list for this post.');
      return;
    }
    if (audienceType === 'specific' && specificUids.length === 0) {
      setErrorMsg('Select at least one person for a Specific Users post.');
      return;
    }

    setPosting(true);
    setErrorMsg(null);
    try {
      const allowedUids = await resolveGlobalFeedAudienceUids({
        authorId: profile.uid,
        audienceType,
        customListName: audienceType === 'custom_list' ? selectedCustomList : undefined,
        specificUids: audienceType === 'specific' ? specificUids : undefined,
        savedContacts,
        phoneContacts,
      });

      await createGlobalFeedPost({
        authorId: profile.uid,
        authorName: profile.displayName,
        authorUsername: profile.username,
        authorPhotoURL: resolveCompactAuthorPhotoRef(profile),
        text: text.trim() || (imageDataUrl ? 'Shared a photo update' : ''),
        imageDataUrl: imageDataUrl || undefined,
        locationLabel: locationLabel.trim() || undefined,
        locationLat: locationCoords?.lat,
        locationLng: locationCoords?.lng,
        category,
        audienceType,
        customListName: audienceType === 'custom_list' ? selectedCustomList : undefined,
        allowedUids,
        allowReactions,
        allowComments,
        pinned: pinOnPublish,
      });

      setText('');
      setSelectedImageFile(null);
      setImageDataUrl(null);
      setLocationLabel('');
      setLocationCoords(null);
      setPinOnPublish(false);
      setShowComposer(false);
      showNotice('Posted to Global Feed');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to publish to Global Feed.');
    } finally {
      setPosting(false);
    }
  };

  const startEditPost = (post: GlobalFeedPost) => {
    setEditingPostId(post.id);
    setEditText(post.text);
    setEditCategory((FEED_CATEGORIES.includes(post.category as GlobalFeedCategory)
      ? post.category
      : 'General') as GlobalFeedCategory);
    setEditLocationLabel(post.locationLabel || '');
    setEditLocationCoords(
      typeof post.locationLat === 'number' && typeof post.locationLng === 'number'
        ? { lat: post.locationLat, lng: post.locationLng }
        : null
    );
    setEditImageDataUrl(post.imageDataUrl || null);
    setEditAllowReactions(post.allowReactions !== false);
    setEditAllowComments(post.allowComments !== false);
    setEditPinned(Boolean(post.pinned));
  };

  const handleEditImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressImageToFit(file, {
        maxDataUrlLength: 440000,
        maxDim: 1280,
        minDim: 380,
        initialQuality: 0.82,
        minQuality: 0.35,
      });
      setEditImageDataUrl(compressed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to attach image.');
    }
  };

  const handleSaveEditPost = async (postId: string) => {
    if (!editText.trim() && !editImageDataUrl) {
      setErrorMsg('Post text or photo cannot be empty.');
      return;
    }
    setSavingEdit(true);
    setErrorMsg(null);
    try {
      await updateGlobalFeedPost(postId, {
        text: editText.trim() || 'Shared a photo update',
        imageDataUrl: editImageDataUrl,
        category: editCategory,
        locationLabel: editLocationLabel.trim() || null,
        locationLat: editLocationCoords ? editLocationCoords.lat : null,
        locationLng: editLocationCoords ? editLocationCoords.lng : null,
        allowReactions: editAllowReactions,
        allowComments: editAllowComments,
        pinned: editPinned,
      });
      setEditingPostId(null);
      showNotice('Post updated');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update post.');
    } finally {
      setSavingEdit(false);
    }
  };

  const formatPostTime = (post: GlobalFeedPost) => {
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

  const toggleSavedBookmark = (postId: string) => {
    setPrefs((prev) => {
      const exists = prev.savedPostIds.includes(postId);
      const savedPostIds = exists
        ? prev.savedPostIds.filter((id) => id !== postId)
        : [...prev.savedPostIds, postId];
      return { ...prev, savedPostIds };
    });
  };

  const hidePostLocally = (postId: string) => {
    setPrefs((prev) => ({
      ...prev,
      hiddenPostIds: prev.hiddenPostIds.includes(postId)
        ? prev.hiddenPostIds
        : [...prev.hiddenPostIds, postId],
    }));
    showNotice('Post hidden from your feed');
  };

  const muteAuthorLocally = (authorId: string, authorName: string) => {
    setPrefs((prev) => ({
      ...prev,
      mutedAuthorIds: prev.mutedAuthorIds.includes(authorId)
        ? prev.mutedAuthorIds
        : [...prev.mutedAuthorIds, authorId],
    }));
    showNotice(`Muted posts from ${authorName}`);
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
          title: `ClearLine Global Feed — ${post.authorName}`,
          text: shareBody,
        });
        showNotice('Post shared');
      } else {
        await navigator.clipboard.writeText(shareBody);
        showNotice('Post details copied to share');
      }
    } catch {
      try {
        await navigator.clipboard.writeText(shareBody);
        showNotice('Post details copied to share');
      } catch {
        // Ignore cancelled native share
      }
    }
  };

  const handleForwardFeedPost = (post: GlobalFeedPost) => {
    if (!onForwardToChat) return;
    const locSuffix = post.locationLabel ? `\n📍 ${post.locationLabel}` : '';
    const mapSuffix =
      typeof post.locationLat === 'number' && typeof post.locationLng === 'number'
        ? `\n${buildOsmMapUrl(post.locationLat, post.locationLng)}`
        : '';
    onForwardToChat({
      senderName: post.authorName,
      kind: post.imageDataUrl ? 'image' : 'text',
      text: `[Global Feed · ${post.category || 'General'}]\n${post.text}${locSuffix}${mapSuffix}`,
      mediaDataUrl: post.imageDataUrl,
      mediaName: post.imageDataUrl ? `feed-${post.id.slice(0, 8)}.jpg` : undefined,
    });
  };

  return (
    <div
      className={
        variant === 'embedded'
          ? 'bg-white dark:bg-[#0B0F14] flex flex-col w-full h-full overflow-hidden'
          : 'fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden'
      }
      role={variant === 'embedded' ? undefined : 'dialog'}
      aria-modal={variant === 'embedded' ? undefined : 'true'}
      aria-label="Global Feed"
    >
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-6 min-h-[56px] py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {variant !== 'embedded' && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Back to chats"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
            )}
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Globe className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Global Feed
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {viewerGps
                  ? `Near ${viewerGps.label} · ${filteredPosts.length} updates`
                  : `Updates, photos & local news · ${filteredPosts.length} posts`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenQuickCall && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenQuickCall();
                }}
                title="Instant Voice or Video Call anyone"
                className="min-h-[40px] px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Phone className="h-4 w-4 text-emerald-500" />
                <span className="hidden sm:inline">Call</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleDetectViewerGps()}
              disabled={detectingViewerGps}
              title={viewerGps ? `GPS Active: ${viewerGps.label}` : 'Detect live GPS location'}
              className={`min-h-[40px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                viewerGps
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] text-slate-700 dark:text-slate-200 hover:border-emerald-500/40'
              }`}
            >
              <LocateFixed className={`h-4 w-4 ${detectingViewerGps ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">
                {detectingViewerGps ? 'Locating...' : viewerGps ? 'Location On' : 'Near Me'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowControlsPanel((v) => !v)}
              aria-expanded={showControlsPanel}
              title="Feed filters, audience, category & GPS sliders"
              className={`min-h-[40px] px-2.5 sm:px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                showControlsPanel ||
                prefs.categoryFilter !== 'all' ||
                prefs.timeframe !== 'all' ||
                prefs.limitByRadius ||
                prefs.photosOnly ||
                !['all', 'following_stream', 'nearby', 'saved'].includes(filterMode)
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] text-slate-700 dark:text-slate-200 hover:border-emerald-500/40'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span className="hidden sm:inline">Filters</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowComposer(true);
                window.setTimeout(() => composerTextareaRef.current?.focus(), 40);
              }}
              className="min-h-[40px] px-3 sm:px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden xs:inline sm:inline">Post</span>
            </button>

            <ActionMenu
              ariaLabel="Feed menu options"
              title="Feed options & quick toggles"
              items={[
                {
                  id: 'toggle-gps-tools',
                  label: showControlsPanel ? 'Hide Filters & Sliders' : 'Show Filters & Sliders',
                  sublabel: 'Category, audience, radius & text scale',
                  icon: <SlidersHorizontal className="h-4 w-4 text-emerald-500" />,
                  onSelect: () => setShowControlsPanel((v) => !v),
                },
                {
                  id: 'refresh-gps',
                  label: viewerGps ? 'Refresh My GPS' : 'Detect My GPS Location',
                  sublabel: viewerGps ? viewerGps.label : 'Calculate nearby distances',
                  icon: <LocateFixed className="h-4 w-4 text-emerald-500" />,
                  onSelect: () => void handleDetectViewerGps(),
                },
                {
                  id: 'toggle-distance',
                  label: 'Show GPS Distance Tags',
                  sublabel: 'Display km/m from your location',
                  icon: <MapPin className="h-4 w-4 text-emerald-500" />,
                  toggleValue: prefs.showDistanceTags,
                  onSelect: () =>
                    setPrefs((p) => ({ ...p, showDistanceTags: !p.showDistanceTags })),
                },
                {
                  id: 'toggle-compact',
                  label: 'Compact Feed Cards',
                  sublabel: 'Tighter spacing & smaller padding',
                  icon: <Compass className="h-4 w-4 text-sky-500" />,
                  toggleValue: prefs.compactMode,
                  onSelect: () => setPrefs((p) => ({ ...p, compactMode: !p.compactMode })),
                },
                {
                  id: 'toggle-auto-gps',
                  label: 'Auto-Tag GPS on New Posts',
                  sublabel: 'Automatically attach GPS when posting',
                  icon: <LocateFixed className="h-4 w-4 text-sky-500" />,
                  toggleValue: prefs.autoDetectGps,
                  onSelect: () => setPrefs((p) => ({ ...p, autoDetectGps: !p.autoDetectGps })),
                },
                {
                  id: 'toggle-saved',
                  label: 'View Saved Bookmarks',
                  sublabel: `${prefs.savedPostIds.length} saved post${
                    prefs.savedPostIds.length === 1 ? '' : 's'
                  }`,
                  icon: <Bookmark className="h-4 w-4 text-amber-500" />,
                  onSelect: () => setFilterMode(filterMode === 'saved' ? 'all' : 'saved'),
                },
                {
                  id: 'manage-lists',
                  label: 'Create Custom Audience List',
                  sublabel: 'Group friends, neighbors, VIPs',
                  icon: <ListPlus className="h-4 w-4 text-emerald-500" />,
                  onSelect: () => setShowNewListForm((v) => !v),
                },
                ...(onOpenSafetySettings
                  ? [
                      {
                        id: 'safety-settings',
                        label: 'Manage Blocked & Hidden',
                        sublabel: 'Review blocked users & timed hidden posts',
                        icon: <ShieldAlert className="h-4 w-4 text-emerald-500" />,
                        onSelect: () => {
                          if (variant !== 'embedded') onClose();
                          onOpenSafetySettings();
                        },
                      } as ActionMenuItem,
                    ]
                  : []),
                {
                  id: 'reset-feed',
                  label: 'Reset Filters & Hidden Posts',
                  sublabel: 'Clear search, hidden & muted items',
                  icon: <RotateCcw className="h-4 w-4 text-rose-500" />,
                  danger: true,
                  onSelect: () => {
                    setFilterMode('all');
                    setLocationQuery('');
                    setPrefs((p) => ({
                      ...DEFAULT_FEED_PREFS,
                      savedPostIds: p.savedPostIds,
                    }));
                    showNotice('Feed filters and muted list reset');
                  },
                },
              ]}
              trigger={<MoreVertical className="h-4 w-4" />}
              triggerClassName="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            />
          </div>
        </header>

        {/* Calm Search + 4 Primary Feed Tabs */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#111720]/70 shrink-0">
          <div className="max-w-6xl w-full mx-auto space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={locationQuery}
                  onChange={(e) => setLocationQuery(e.target.value)}
                  placeholder="Search updates, places, or @users..."
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] pl-9 pr-8 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                />
                {locationQuery && (
                  <button
                    type="button"
                    onClick={() => setLocationQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <select
                aria-label="Sort feed posts"
                value={prefs.sortBy}
                onChange={(e) => {
                  const next = e.target.value as FeedSortMode;
                  setPrefs((p) => ({ ...p, sortBy: next }));
                  if (next === 'nearest' && !viewerGps) {
                    void handleDetectViewerGps();
                  }
                }}
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/60 shrink-0"
              >
                <option value="pinned_first">Pinned &amp; New</option>
                <option value="newest">Newest</option>
                <option value="nearest">Nearest GPS</option>
                <option value="most_reacted">Top Reacted</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'all', label: 'All Feed' },
                  { id: 'following_stream', label: 'Following' },
                  { id: 'nearby', label: 'Nearby' },
                  { id: 'saved', label: `Saved (${prefs.savedPostIds.length})` },
                ] as { id: FeedFilterMode; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    filterMode === tab.id
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-white dark:bg-[#131922] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-emerald-500/40'
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              {customLists.length > 0 && (
                <select
                  aria-label="Filter by custom list"
                  value={filterMode.startsWith('list:') ? filterMode : ''}
                  onChange={(e) =>
                    setFilterMode((e.target.value || 'all') as FeedFilterMode)
                  }
                  className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 shrink-0"
                >
                  <option value="">Lists ({customLists.length})</option>
                  {customLists.map((name) => (
                    <option key={name} value={`list:${name}`}>
                      List: {name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>

        {/* Expandable Filters, Audience Sub-filters & GPS Sliders */}
        <AnimatePresence>
          {showControlsPanel && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D121A] shrink-0"
            >
              <div className="p-4 sm:px-6 space-y-3.5 max-w-6xl mx-auto max-h-[46dvh] overflow-y-auto">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-500" />
                    Category, Audience &amp; GPS Controls
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Filter by category"
                      value={prefs.categoryFilter}
                      onChange={(e) =>
                        setPrefs((p) => ({
                          ...p,
                          categoryFilter: e.target.value as 'all' | GlobalFeedCategory,
                        }))
                      }
                      className="min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-2.5 text-xs text-slate-800 dark:text-slate-200"
                    >
                      <option value="all">Category: All</option>
                      {FEED_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Timeframe filter"
                      value={prefs.timeframe}
                      onChange={(e) =>
                        setPrefs((p) => ({ ...p, timeframe: e.target.value as FeedTimeframe }))
                      }
                      className="min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-2.5 text-xs text-slate-800 dark:text-slate-200"
                    >
                      <option value="all">All Time</option>
                      <option value="24h">Last 24 Hours</option>
                      <option value="7d">Last 7 Days</option>
                      <option value="30d">Last 30 Days</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setShowNewListForm((v) => !v)}
                      className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ListPlus className="h-3.5 w-3.5" />
                      <span>New List</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'pinned', label: 'Pinned' },
                      { id: 'public', label: 'Public' },
                      { id: 'followers', label: 'Followers' },
                      { id: 'subscribers', label: 'Subscribers' },
                      { id: 'friends', label: 'Friends' },
                      { id: 'family', label: 'Family' },
                      { id: 'specific', label: 'Selected People' },
                    ] as { id: FeedFilterMode; label: string }[]
                  ).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => setFilterMode(filterMode === sub.id ? 'all' : sub.id)}
                      className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium border cursor-pointer ${
                        filterMode === sub.id
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white dark:bg-[#131922] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>

                {/* Sliders Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        GPS Radius
                      </span>
                      <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {prefs.radiusKm} km
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={500}
                      step={5}
                      value={prefs.radiusKm}
                      onChange={(e) =>
                        setPrefs((p) => ({ ...p, radiusKm: Number(e.target.value) }))
                      }
                      className="w-full accent-emerald-600 cursor-pointer"
                    />
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Text Size
                      </span>
                      <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {prefs.textSizePx} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={13}
                      max={18}
                      step={1}
                      value={prefs.textSizePx}
                      onChange={(e) =>
                        setPrefs((p) => ({ ...p, textSizePx: Number(e.target.value) }))
                      }
                      className="w-full accent-emerald-600 cursor-pointer"
                    />
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Photo Height
                      </span>
                      <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {prefs.photoHeightPx} px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={180}
                      max={420}
                      step={20}
                      value={prefs.photoHeightPx}
                      onChange={(e) =>
                        setPrefs((p) => ({ ...p, photoHeightPx: Number(e.target.value) }))
                      }
                      className="w-full accent-emerald-600 cursor-pointer"
                    />
                  </div>
                </div>

                {/* Toggles Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {[
                    {
                      label: 'Limit to GPS Radius',
                      checked: prefs.limitByRadius,
                      onToggle: () => {
                        const next = !prefs.limitByRadius;
                        setPrefs((p) => ({ ...p, limitByRadius: next }));
                        if (next && !viewerGps) void handleDetectViewerGps();
                      },
                    },
                    {
                      label: 'City-Level GPS Privacy',
                      checked: prefs.coarsenGpsPrivacy,
                      onToggle: () =>
                        setPrefs((p) => ({ ...p, coarsenGpsPrivacy: !p.coarsenGpsPrivacy })),
                    },
                    {
                      label: 'Photos Only',
                      checked: prefs.photosOnly,
                      onToggle: () => setPrefs((p) => ({ ...p, photosOnly: !p.photosOnly })),
                    },
                    {
                      label: 'Compact Cards',
                      checked: prefs.compactMode,
                      onToggle: () => setPrefs((p) => ({ ...p, compactMode: !p.compactMode })),
                    },
                    {
                      label: 'Show Distance Badges',
                      checked: prefs.showDistanceTags,
                      onToggle: () =>
                        setPrefs((p) => ({ ...p, showDistanceTags: !p.showDistanceTags })),
                    },
                    {
                      label: 'Hide Muted Authors',
                      checked: prefs.hideMuted,
                      onToggle: () => setPrefs((p) => ({ ...p, hideMuted: !p.hideMuted })),
                    },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      role="switch"
                      aria-checked={item.checked}
                      onClick={item.onToggle}
                      className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] flex items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <span className="truncate">{item.label}</span>
                      <span
                        aria-hidden="true"
                        className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                          item.checked ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                            item.checked ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </span>
                    </button>
                  ))}
                </div>

                {prefs.mutedAuthorIds.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>{prefs.mutedAuthorIds.length} muted author(s) hidden</span>
                    <button
                      type="button"
                      onClick={() => setPrefs((p) => ({ ...p, mutedAuthorIds: [] }))}
                      className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Unmute all authors
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Inline Custom List Creator */}
        {showNewListForm && (
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-emerald-500/5 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                Create Custom Audience List
              </p>
              <button
                type="button"
                onClick={() => setShowNewListForm(false)}
                className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                maxLength={40}
                placeholder="e.g. College Crew, VIP Clients, Local Neighbors"
                className="flex-1 min-w-[200px] min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-3 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => void handleCreateCustomList()}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
              >
                Save List
              </button>
            </div>
            {savedContacts.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pt-1">
                {savedContacts.map((c) => {
                  const selected = newListMemberUids.includes(c.contactUid);
                  return (
                    <button
                      key={c.contactUid}
                      type="button"
                      onClick={() =>
                        setNewListMemberUids((prev) =>
                          prev.includes(c.contactUid)
                            ? prev.filter((id) => id !== c.contactUid)
                            : [...prev, c.contactUid]
                        )
                      }
                      className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-medium border inline-flex items-center gap-1 cursor-pointer ${
                        selected
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white dark:bg-[#131922] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" />}
                      <span>{c.displayName}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {toastNotice && (
          <div className="mx-4 sm:mx-5 mt-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
            {toastNotice}
          </div>
        )}

        {errorMsg && (
          <div className="mx-4 sm:mx-5 mt-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-600 dark:text-rose-300 shrink-0">
            {errorMsg}
          </div>
        )}

        {/* Feed Stream + Sticky Desktop Discovery Sidebar */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_310px] gap-6 items-start">
            <div className={prefs.compactMode ? 'space-y-2.5' : 'space-y-4'}>
              {/* Instant 1-Tap Inline Quick Post Composer */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/85 dark:bg-[#111720] p-3.5 sm:p-4 space-y-3">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleImagePick(e)}
                  className="hidden"
                />

                <div className="flex items-start gap-3">
                  <ProfileAvatar
                    avatarDataUrl={profile.avatarDataUrl}
                    photoURL={profile.photoURL}
                    displayName={profile.displayName}
                    photoFrameId={profile.photoFrameId}
                    photoFrameExpiresAtMs={profile.photoFrameExpiresAtMs}
                    frameNowMs={effectiveNowMs}
                    className="h-10 w-10 rounded-full border border-slate-200 dark:border-slate-700 shrink-0"
                    textClassName="text-xs font-bold"
                    iconClassName="h-5 w-5"
                    emojiClassName="text-lg leading-none"
                  />

                  <textarea
                    ref={composerTextareaRef}
                    value={text}
                    onFocus={() => setShowComposer(true)}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                        e.preventDefault();
                        void handlePublishPost();
                      }
                    }}
                    rows={text.length > 90 || showComposerOptions || imageDataUrl ? 3 : 2}
                    maxLength={2000}
                    dir="auto"
                    placeholder={`Share an update, photo, or local news, ${profile.displayName.split(' ')[0]}...`}
                    className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151D28] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/60 resize-none"
                  />
                </div>

                {imageDataUrl && (
                  <div className="space-y-2">
                    <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700 max-h-52 bg-slate-900">
                      <img
                        src={imageDataUrl}
                        alt="Attached feed preview"
                        className="w-full h-full max-h-52 object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setImageDataUrl(null);
                          setSelectedImageFile(null);
                        }}
                        aria-label="Remove attached photo"
                        className="absolute top-2 right-2 h-8 w-8 rounded-full bg-slate-950/75 text-white flex items-center justify-center hover:bg-rose-600 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    {selectedImageFile && showComposerOptions && (
                      <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 py-2 text-xs">
                        <span className="font-medium text-slate-600 dark:text-slate-300 shrink-0">
                          Photo Quality: <span className="font-mono">{imageQualityPct}%</span>
                        </span>
                        <input
                          type="range"
                          min={45}
                          max={92}
                          step={5}
                          value={imageQualityPct}
                          onChange={(e) => {
                            const q = Number(e.target.value);
                            setImageQualityPct(q);
                            void recompressWithQuality(selectedImageFile, q);
                          }}
                          className="flex-1 accent-emerald-600 cursor-pointer"
                        />
                      </div>
                    )}
                  </div>
                )}

                {(showLocationBar || locationLabel || locationCoords) && (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5">
                      <div className="relative flex-1">
                        <MapPin className="h-4 w-4 text-emerald-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={locationLabel}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLocationLabel(val);
                            if (val.trim().length >= 2) {
                              setSearchingPlaces(true);
                              void searchWorldwidePlaces(val, 5)
                                .then((res) => setComposerPlaceResults(res))
                                .finally(() => setSearchingPlaces(false));
                            } else {
                              setComposerPlaceResults([]);
                            }
                          }}
                          maxLength={96}
                          placeholder="Tag a city, village, country, or place..."
                          className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] pl-9 pr-7 text-xs text-slate-900 dark:text-white"
                        />
                        {(locationLabel || locationCoords || showLocationBar) && (
                          <button
                            type="button"
                            onClick={() => {
                              setLocationLabel('');
                              setLocationCoords(null);
                              setComposerPlaceResults([]);
                              setShowLocationBar(false);
                            }}
                            aria-label="Clear location"
                            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDetectComposerLocation()}
                        disabled={locating}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <LocateFixed className={`h-4 w-4 text-emerald-500 ${locating ? 'animate-spin' : ''}`} />
                        <span>{locating ? 'Locating...' : locationCoords ? 'GPS Ready' : 'My GPS'}</span>
                      </button>
                    </div>

                    {(searchingPlaces || composerPlaceResults.length > 0) && (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] divide-y divide-slate-200 dark:divide-slate-800 max-h-36 overflow-y-auto">
                        {searchingPlaces && (
                          <p className="px-3 py-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            Searching places...
                          </p>
                        )}
                        {composerPlaceResults.map((place) => (
                          <button
                            key={place.id}
                            type="button"
                            onClick={() => {
                              setLocationLabel(place.label);
                              setLocationCoords({ lat: place.lat, lng: place.lng });
                              setComposerPlaceResults([]);
                            }}
                            className="w-full px-3 py-1.5 text-left hover:bg-emerald-500/10 flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {place.label}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {place.detail}
                              </p>
                            </div>
                            <MapPin className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {showComposerOptions && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-3 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Post category"
                        value={category}
                        onChange={(e) => setCategory(e.target.value as GlobalFeedCategory)}
                        className="min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] px-2.5 text-xs font-medium text-slate-800 dark:text-slate-100"
                      >
                        {FEED_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            Category: {cat}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={prefs.coarsenGpsPrivacy}
                        onClick={() =>
                          setPrefs((p) => ({ ...p, coarsenGpsPrivacy: !p.coarsenGpsPrivacy }))
                        }
                        className={`min-h-[34px] px-2.5 rounded-xl border text-xs font-medium cursor-pointer ${
                          prefs.coarsenGpsPrivacy
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {prefs.coarsenGpsPrivacy ? 'City Area (~10km)' : 'Exact Pin'}
                      </button>

                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={allowReactions}
                          onChange={(e) => setAllowReactions(e.target.checked)}
                          className="accent-emerald-600 rounded"
                        />
                        <span>Reactions</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={allowComments}
                          onChange={(e) => setAllowComments(e.target.checked)}
                          className="accent-emerald-600 rounded"
                        />
                        <span>Replies</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={pinOnPublish}
                          onChange={(e) => setPinOnPublish(e.target.checked)}
                          className="accent-emerald-600 rounded"
                        />
                        <span>Pin Post</span>
                      </label>
                    </div>

                    {audienceType === 'custom_list' && (
                      <div className="flex flex-wrap items-center gap-2">
                        {customLists.length === 0 ? (
                          <button
                            type="button"
                            onClick={() => setShowNewListForm(true)}
                            className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 underline cursor-pointer"
                          >
                            + Create custom list
                          </button>
                        ) : (
                          <select
                            aria-label="Select custom audience list"
                            value={selectedCustomList}
                            onChange={(e) => setSelectedCustomList(e.target.value)}
                            className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] px-3 text-xs font-semibold text-slate-800 dark:text-white"
                          >
                            <option value="">Choose a custom list...</option>
                            {customLists.map((name) => (
                              <option key={name} value={name}>
                                {name}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    )}

                    {audienceType === 'specific' && (
                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                        {savedContacts.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            Save contacts first to pick specific people.
                          </p>
                        ) : (
                          savedContacts.map((c) => {
                            const picked = specificUids.includes(c.contactUid);
                            return (
                              <button
                                key={c.contactUid}
                                type="button"
                                onClick={() =>
                                  setSpecificUids((prev) =>
                                    prev.includes(c.contactUid)
                                      ? prev.filter((id) => id !== c.contactUid)
                                      : [...prev, c.contactUid]
                                  )
                                }
                                className={`min-h-[32px] px-2.5 rounded-lg text-xs border inline-flex items-center gap-1 cursor-pointer ${
                                  picked
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'bg-slate-50 dark:bg-[#171F2B] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {picked && <Check className="h-3 w-3" />}
                                <span>{c.displayName}</span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-800/80">
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      className="min-h-[36px] px-2.5 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ImageIcon className="h-4 w-4 text-emerald-500" />
                      <span>{imageDataUrl ? 'Change Photo' : 'Photo'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!showLocationBar && !locationCoords) {
                          setShowLocationBar(true);
                          void handleDetectComposerLocation();
                        } else {
                          setShowLocationBar((v) => !v);
                        }
                      }}
                      className={`min-h-[36px] px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                        showLocationBar || locationLabel || locationCoords
                          ? 'bg-sky-500/10 text-sky-700 dark:text-sky-300'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      <MapPin className="h-4 w-4 text-sky-500" />
                      <span>{locationLabel ? 'Location Set' : 'Location'}</span>
                    </button>

                    {onOpenMediaEditor && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenMediaEditor(
                            imageDataUrl
                              ? {
                                  kind: 'image',
                                  dataUrl: imageDataUrl,
                                  mimeType: 'image/jpeg',
                                  name: 'feed-photo.jpg',
                                  caption: text,
                                }
                              : null,
                            (res) => {
                              if (res.kind === 'image') {
                                setImageDataUrl(res.dataUrl);
                                if (res.caption) setText(res.caption);
                              }
                            }
                          )
                        }
                        className="min-h-[36px] px-2.5 rounded-xl text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="h-4 w-4" />
                        <span className="hidden sm:inline">Studio</span>
                      </button>
                    )}

                    <select
                      aria-label="Choose feed audience"
                      value={audienceType}
                      onChange={(e) => {
                        const nextAud = e.target.value as GlobalFeedAudience;
                        setAudienceType(nextAud);
                        if (nextAud === 'custom_list' || nextAud === 'specific') {
                          setShowComposerOptions(true);
                        }
                      }}
                      className="min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-2 text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      <option value="public">Public</option>
                      <option value="followers">Followers</option>
                      <option value="subscribers">Subscribers</option>
                      <option value="friends">Friends</option>
                      <option value="family">Family</option>
                      <option value="custom_list">Custom List</option>
                      <option value="specific">Selected</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => setShowComposerOptions((v) => !v)}
                      aria-expanded={showComposerOptions}
                      className={`min-h-[36px] px-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                        showComposerOptions
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Options</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={posting || (!text.trim() && !imageDataUrl)}
                    onClick={() => void handlePublishPost()}
                    className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer shrink-0 ml-auto"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{posting ? 'Posting...' : 'Post Update'}</span>
                  </button>
                </div>
              </div>
          {filteredPosts.length === 0 ? (
            <div className="py-16 text-center space-y-2.5">
              <Compass className="h-9 w-9 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No Global Feed updates match these filters
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Adjust the category, GPS radius slider, timeframe, or audience filters, or publish a
                new update.
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('all');
                    setLocationQuery('');
                    setPrefs((p) => ({
                      ...p,
                      categoryFilter: 'all',
                      timeframe: 'all',
                      limitByRadius: false,
                      photosOnly: false,
                    }));
                  }}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Clear Filters
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowComposer(true);
                    window.setTimeout(() => composerTextareaRef.current?.focus(), 40);
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Create Post
                </button>
              </div>
            </div>
          ) : (
            filteredPosts.slice(0, feedLimit).map(({ post, distanceKm }) => {
              const authorPeer = peerDirectories[post.authorId];
              const isOwn = post.authorId === profile.uid;
              const canManage = isOwn || isAdmin;
              const isBookmarked = prefs.savedPostIds.includes(post.id);
              const isEditing = editingPostId === post.id;
              const commentsOpen = Boolean(expandedComments[post.id]);
              const reactionEntries = Object.entries(post.reactions || {}).filter(
                ([, uids]) => Array.isArray(uids) && uids.length > 0
              );
              const hasCoords =
                typeof post.locationLat === 'number' && typeof post.locationLng === 'number';
              const mapUrl = hasCoords
                ? buildOsmMapUrl(post.locationLat as number, post.locationLng as number)
                : null;

              const postMenuItems: ActionMenuItem[] = [
                {
                  id: 'bookmark',
                  label: isBookmarked ? 'Saved (Remove)' : 'Save Post',
                  sublabel: isBookmarked ? 'Saved to feed bookmarks' : 'Bookmark for quick access',
                  icon: <Bookmark className="h-4 w-4 text-amber-500" />,
                  onSelect: () => toggleSavedBookmark(post.id),
                },
                {
                  id: 'share-post',
                  label: 'Share Post',
                  sublabel: 'Share or copy link & text',
                  icon: <Share2 className="h-4 w-4 text-sky-500" />,
                  onSelect: () => void handleShareFeedPost(post),
                },
                ...(onForwardToChat
                  ? [
                      {
                        id: 'forward-post',
                        label: 'Forward to Encrypted Chat',
                        sublabel: 'Re-encrypt & send to any contact or group',
                        icon: <Forward className="h-4 w-4 text-emerald-500" />,
                        onSelect: () => handleForwardFeedPost(post),
                      } as ActionMenuItem,
                    ]
                  : []),
                {
                  id: 'copy-text',
                  label: 'Copy Post Text',
                  icon: <Copy className="h-4 w-4 text-slate-500" />,
                  onSelect: () => {
                    void navigator.clipboard.writeText(post.text);
                    showNotice('Post text copied');
                  },
                },
                ...(hasCoords
                  ? [
                      {
                        id: 'copy-coords',
                        label: 'Copy GPS Coordinates',
                        sublabel: `${post.locationLat}, ${post.locationLng}`,
                        icon: <LocateFixed className="h-4 w-4 text-emerald-500" />,
                        onSelect: () => {
                          void navigator.clipboard.writeText(
                            `${post.locationLat}, ${post.locationLng}`
                          );
                          showNotice('GPS coordinates copied');
                        },
                      } as ActionMenuItem,
                    ]
                  : []),
                ...(post.locationLabel
                  ? [
                      {
                        id: 'filter-location',
                        label: `Filter "${post.locationLabel}"`,
                        sublabel: 'Show posts from this area',
                        icon: <MapPin className="h-4 w-4 text-emerald-500" />,
                        onSelect: () => setLocationQuery(post.locationLabel || ''),
                      } as ActionMenuItem,
                    ]
                  : []),
                ...(!isOwn && authorPeer
                  ? [
                      {
                        id: 'message-author',
                        label: `Message ${post.authorName}`,
                        sublabel: 'Start encrypted 1:1 chat',
                        icon: <MessageSquare className="h-4 w-4 text-emerald-500" />,
                        onSelect: () => {
                          onClose();
                          void onStartDirectChat(authorPeer);
                        },
                      } as ActionMenuItem,
                    ]
                  : []),
                {
                  id: 'view-profile',
                  label: 'View Author Profile',
                  icon: <Users className="h-4 w-4 text-sky-500" />,
                  onSelect: () => {
                    if (variant !== 'embedded') onClose();
                    onOpenProfileViewer(post.authorId);
                  },
                },
                ...(canManage
                  ? [
                      {
                        id: 'edit-post',
                        label: 'Edit Post',
                        sublabel: 'Update text, category, or GPS',
                        icon: <Pencil className="h-4 w-4 text-emerald-500" />,
                        onSelect: () => startEditPost(post),
                      } as ActionMenuItem,
                      {
                        id: 'pin-post',
                        label: post.pinned ? 'Unpin Post' : 'Pin Post to Top',
                        icon: <Pin className="h-4 w-4 text-amber-500" />,
                        toggleValue: Boolean(post.pinned),
                        onSelect: () =>
                          void updateGlobalFeedPost(post.id, {
                            pinned: !post.pinned,
                            recordEdit: false,
                          }),
                      } as ActionMenuItem,
                      {
                        id: 'delete-post',
                        label: 'Delete Post',
                        icon: <Trash2 className="h-4 w-4 text-rose-500" />,
                        danger: true,
                        onSelect: () => void deleteGlobalFeedPost(post.id),
                      } as ActionMenuItem,
                    ]
                  : []),
                ...(!isOwn
                  ? [
                      {
                        id: 'hide-post-timed',
                        label: 'Hide Post (Choose Time)',
                        sublabel: 'Hide for 1h, 24h, 7d, 30d, or custom hours',
                        icon: <Clock className="h-4 w-4 text-amber-500" />,
                        onSelect: () =>
                          setHideBarPostId((prev) => (prev === post.id ? null : post.id)),
                      } as ActionMenuItem,
                      {
                        id: 'hide-post-forever',
                        label: 'Hide Post Forever',
                        sublabel: 'Never show this post again (undo in Support)',
                        icon: <EyeOff className="h-4 w-4 text-slate-500" />,
                        onSelect: () => {
                          if (onHideFeedPost) {
                            onHideFeedPost(post, 'forever');
                            showNotice('Post hidden forever');
                          } else {
                            hidePostLocally(post.id);
                          }
                        },
                      } as ActionMenuItem,
                      ...(onReportTarget
                        ? [
                            {
                              id: 'report-post',
                              label: 'Report Post',
                              sublabel: 'Flag spam, abuse, scam, or harmful content',
                              icon: <Flag className="h-4 w-4 text-rose-500" />,
                              danger: true,
                              onSelect: () =>
                                onReportTarget({
                                  targetType: 'post',
                                  targetId: post.id,
                                  targetTitle: post.text || 'Global Feed photo',
                                  targetOwnerId: post.authorId,
                                  targetOwnerName: post.authorName,
                                  hideTargetType: 'post',
                                }),
                            } as ActionMenuItem,
                          ]
                        : []),
                      {
                        id: 'block-author',
                        label: `Block ${post.authorName}`,
                        sublabel: 'Hide all posts & prevent direct contact',
                        icon: <Ban className="h-4 w-4 text-rose-500" />,
                        danger: true,
                        onSelect: () => {
                          if (onBlockAuthor) {
                            onBlockAuthor(post.authorId, post.authorName, post.authorUsername);
                            showNotice(`Blocked ${post.authorName}`);
                          } else {
                            muteAuthorLocally(post.authorId, post.authorName);
                          }
                        },
                      } as ActionMenuItem,
                    ]
                  : []),
              ];

              return (
                <article
                  key={post.id}
                  className={`rounded-2xl border ${
                    post.pinned
                      ? 'border-emerald-500/40 bg-emerald-500/[0.03] dark:bg-emerald-500/[0.04]'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]'
                  } ${prefs.compactMode ? 'p-3 space-y-2' : 'p-4 space-y-3'}`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (variant !== 'embedded') onClose();
                          onOpenProfileViewer(post.authorId);
                        }}
                        aria-label={`View ${post.authorName}'s profile`}
                        className="relative shrink-0 rounded-full cursor-pointer"
                      >
                        <ProfileAvatar
                          avatarDataUrl={
                            isOwn
                              ? profile.avatarDataUrl
                              : authorPeer?.avatarDataUrl || post.authorPhotoURL
                          }
                          photoURL={
                            isOwn ? profile.photoURL : authorPeer?.photoURL || post.authorPhotoURL
                          }
                          displayName={post.authorName}
                          photoFrameId={isOwn ? profile.photoFrameId : authorPeer?.photoFrameId}
                          photoFrameExpiresAtMs={
                            isOwn
                              ? profile.photoFrameExpiresAtMs
                              : authorPeer?.photoFrameExpiresAtMs
                          }
                          frameNowMs={effectiveNowMs}
                          className="h-10 w-10 rounded-full border border-slate-200 dark:border-slate-700"
                          textClassName="text-xs font-bold"
                          iconClassName="h-5 w-5"
                          emojiClassName="text-lg leading-none"
                        />
                        {!isOwn &&
                          authorPeer &&
                          canViewerSeeOnlineStatus(authorPeer, profile.uid, {
                            isSavedContact: savedContactUidSet.has(authorPeer.uid),
                          }) && (
                            <AnimatedPresenceBadge
                              presence={resolveEffectivePresence(authorPeer, effectiveNowMs)}
                              size="xs"
                              showOffline
                              ringClassName="ring-white dark:ring-[#0B0F14]"
                              className="absolute -bottom-0.5 -right-0.5"
                            />
                          )}
                      </button>
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (variant !== 'embedded') onClose();
                            onOpenProfileViewer(post.authorId);
                          }}
                          className="text-left group cursor-pointer block max-w-full"
                        >
                          <p className="text-sm font-bold text-slate-900 dark:text-white group-hover:text-emerald-500 transition-colors truncate inline-flex items-center gap-1 max-w-full">
                            <span className="truncate">{post.authorName}</span>
                            {authorPeer?.verifiedBadge && <VerifiedBadge size="xs" />}
                            {post.authorUsername ? (
                              <span className="font-normal text-slate-500 dark:text-slate-400 truncate">
                                · @{post.authorUsername}
                              </span>
                            ) : null}
                          </p>
                        </button>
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
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {formatAudienceLabel(post)}
                          </span>
                          {post.category && post.category !== 'General' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-sky-600 dark:text-sky-400 font-medium">
                                {post.category}
                              </span>
                            </>
                          )}
                          {(post.locationLabel || mapUrl) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 text-emerald-500 shrink-0" />
                                <span>{post.locationLabel || 'Pinned GPS'}</span>
                                {prefs.showDistanceTags && distanceKm !== null && (
                                  <span className="font-mono text-emerald-600 dark:text-emerald-400">
                                    ({formatDistanceKm(distanceKm)})
                                  </span>
                                )}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatPostTime(post)}</span>
                          {(post.editCount || 0) > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedEditHistoryIds((prev) => ({
                                    ...prev,
                                    [post.id]: !prev[post.id],
                                  }))
                                }
                                title="View edit count & revision history"
                                className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                              >
                                <History className="h-2.5 w-2.5" />
                                <span>
                                  Edited {post.editCount}×
                                </span>
                              </button>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {!isOwn && authorPeer && (
                        <button
                          type="button"
                          disabled={Boolean(followingBusyUids[authorPeer.uid])}
                          onClick={() => void handleToggleFollowAuthor(authorPeer)}
                          className={`min-h-[34px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                            followingUidSet.has(authorPeer.uid)
                              ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-slate-700 dark:text-slate-200'
                              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                          }`}
                        >
                          {followingUidSet.has(authorPeer.uid) ? (
                            <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <UserPlus className="h-3.5 w-3.5" />
                          )}
                          <span className="hidden sm:inline">
                            {followingUidSet.has(authorPeer.uid) ? 'Following' : 'Follow'}
                          </span>
                        </button>
                      )}
                      {mapUrl && (
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Open location on OpenStreetMap"
                          className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 inline-flex items-center gap-1"
                        >
                          <ExternalLink className="h-3 w-3 text-emerald-500" />
                          <span className="hidden sm:inline">Map</span>
                        </a>
                      )}
                      {!isOwn &&
                        authorPeer &&
                        onStartDirectCall &&
                        canViewerCallUser(authorPeer, profile.uid, {
                          isSavedContact: savedContactUidSet.has(authorPeer.uid),
                        }).allowed && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              void onStartDirectCall(authorPeer, 'voice');
                            }}
                            title={`Voice call ${post.authorName}`}
                            aria-label={`Voice call ${post.authorName}`}
                            className="min-h-[34px] min-w-[34px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:border-emerald-500/50 inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Phone className="h-3.5 w-3.5" />
                          </button>
                        )}
                      {!isOwn && authorPeer && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            void onStartDirectChat(authorPeer);
                          }}
                          title="Send encrypted direct message"
                          className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <MessageSquare className="h-3.5 w-3.5 text-emerald-500" />
                          <span className="hidden sm:inline">Chat</span>
                        </button>
                      )}
                      <ActionMenu
                        ariaLabel="Post options"
                        title="Edit, bookmark, GPS map & moderation actions"
                        items={postMenuItems}
                        trigger={<MoreVertical className="h-4 w-4" />}
                        triggerClassName="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                      />
                    </div>
                  </div>

                  {hideBarPostId === post.id && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5" />
                          Hide this post for how long?
                        </p>
                        <button
                          type="button"
                          onClick={() => setHideBarPostId(null)}
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { mode: '1h', label: '1 Hour' },
                            { mode: '24h', label: '24 Hours' },
                            { mode: '7d', label: '7 Days' },
                            { mode: '30d', label: '30 Days' },
                            { mode: 'forever', label: 'Forever' },
                          ] as { mode: HideDurationMode; label: string }[]
                        ).map((opt) => (
                          <button
                            key={opt.mode}
                            type="button"
                            onClick={() => {
                              if (onHideFeedPost) {
                                onHideFeedPost(post, opt.mode);
                              } else {
                                hidePostLocally(post.id);
                              }
                              setHideBarPostId(null);
                              showNotice(`Post hidden (${opt.label})`);
                            }}
                            className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                              opt.mode === 'forever'
                                ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                : 'border-amber-500/30 bg-white dark:bg-[#131922] text-slate-800 dark:text-slate-200 hover:border-amber-500'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                        <div className="inline-flex items-center gap-1 ml-auto">
                          <input
                            type="number"
                            min={1}
                            max={8760}
                            value={customHideHours}
                            onChange={(e) =>
                              setCustomHideHours(
                                Math.max(1, Math.min(8760, Number(e.target.value) || 1))
                              )
                            }
                            aria-label="Custom hide duration in hours"
                            className="w-16 min-h-[32px] rounded-lg border border-amber-500/30 bg-white dark:bg-[#131922] px-2 text-[11px] font-mono text-slate-800 dark:text-slate-200"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (onHideFeedPost) {
                                onHideFeedPost(post, 'custom', customHideHours);
                              } else {
                                hidePostLocally(post.id);
                              }
                              setHideBarPostId(null);
                              showNotice(`Post hidden for ${customHideHours}h`);
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg bg-amber-600 text-[11px] font-semibold text-white hover:bg-amber-500 cursor-pointer"
                          >
                            h Hide
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {expandedEditHistoryIds[post.id] && (post.editCount || 0) > 0 && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-amber-800 dark:text-amber-200 inline-flex items-center gap-1.5">
                          <History className="h-3.5 w-3.5" />
                          <span>
                            Edited {post.editCount} time{post.editCount === 1 ? '' : 's'}
                            {post.lastEditedAtMs
                              ? ` · Last edited ${new Date(post.lastEditedAtMs).toLocaleString(locale)}`
                              : ''}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedEditHistoryIds((prev) => ({ ...prev, [post.id]: false }))
                          }
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                        >
                          Hide
                        </button>
                      </div>
                      {post.editHistory && post.editHistory.length > 0 ? (
                        <div className="space-y-1 pt-1 border-t border-amber-500/20">
                          {post.editHistory
                            .slice()
                            .reverse()
                            .map((rev, idx) => (
                              <div
                                key={`${rev.editedAtMs}-${idx}`}
                                className="rounded-lg bg-white/70 dark:bg-[#131922]/80 px-2.5 py-1.5 text-[11px]"
                              >
                                <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                  Previous version ({new Date(rev.editedAtMs).toLocaleString(locale)})
                                </p>
                                <p dir="auto" className="text-slate-700 dark:text-slate-200 mt-0.5">
                                  {rev.text}
                                </p>
                              </div>
                            ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Previous revision snapshot recorded.
                        </p>
                      )}
                    </div>
                  )}

                  {isEditing ? (
                    <div className="rounded-xl border border-emerald-500/30 bg-white dark:bg-[#131922] p-3 space-y-2.5">
                      <input
                        ref={editImageInputRef}
                        type="file"
                        accept="image/*"
                        onChange={(e) => void handleEditImagePick(e)}
                        className="hidden"
                      />
                      <textarea
                        rows={3}
                        maxLength={2000}
                        dir="auto"
                        value={editText}
                        onChange={(e) => setEditText(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white"
                      />
                      {editImageDataUrl && (
                        <div className="relative inline-block rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700">
                          <img
                            src={editImageDataUrl}
                            alt="Edited attachment preview"
                            className="max-h-40 w-auto object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => setEditImageDataUrl(null)}
                            aria-label="Remove photo"
                            className="absolute top-1.5 right-1.5 h-7 w-7 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-rose-600 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={editCategory}
                          onChange={(e) => setEditCategory(e.target.value as GlobalFeedCategory)}
                          className="min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-2.5 text-xs text-slate-800 dark:text-white"
                        >
                          {FEED_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={80}
                            value={editLocationLabel}
                            onChange={(e) => setEditLocationLabel(e.target.value)}
                            placeholder="City or location label"
                            className="flex-1 min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-2.5 text-xs text-slate-800 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const geo = await detectDeviceGpsLocation({
                                  highAccuracy: !prefs.coarsenGpsPrivacy,
                                  coarsenForPrivacy: prefs.coarsenGpsPrivacy,
                                });
                                setEditLocationLabel(geo.label);
                                setEditLocationCoords({ lat: geo.lat, lng: geo.lng });
                              } catch (err) {
                                setErrorMsg(
                                  err instanceof Error ? err.message : 'GPS lookup failed.'
                                );
                              }
                            }}
                            className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-emerald-600 dark:text-emerald-400 cursor-pointer"
                          >
                            GPS
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                          <button
                            type="button"
                            onClick={() => editImageInputRef.current?.click()}
                            className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 cursor-pointer"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            <span>{editImageDataUrl ? 'Replace Photo' : 'Add Photo'}</span>
                          </button>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editAllowReactions}
                              onChange={(e) => setEditAllowReactions(e.target.checked)}
                              className="accent-emerald-600"
                            />
                            Reactions
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editAllowComments}
                              onChange={(e) => setEditAllowComments(e.target.checked)}
                              className="accent-emerald-600"
                            />
                            Comments
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editPinned}
                              onChange={(e) => setEditPinned(e.target.checked)}
                              className="accent-emerald-600"
                            />
                            Pinned
                          </label>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingPostId(null)}
                            className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={savingEdit}
                            onClick={() => void handleSaveEditPost(post.id)}
                            className="min-h-[34px] px-3.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                          >
                            {savingEdit ? 'Saving...' : 'Save Changes'}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    post.text && (() => {
                      const tx = translatedPosts[post.id];
                      const showTx = Boolean(tx && !tx.showOriginal);
                      return (
                        <div className="space-y-1.5">
                          <p
                            dir="auto"
                            style={{ fontSize: `${prefs.textSizePx}px` }}
                            className="text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words leading-relaxed"
                          >
                            {showTx ? tx!.text : post.text}
                          </p>
                          {tx && (
                            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                              <Languages className="h-3.5 w-3.5 shrink-0" />
                              <span>
                                {showTx ? `${t('translatedFrom')} ${tx.detectedLang}` : tx.detectedLang}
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
                      );
                    })()
                  )}

                  {post.imageDataUrl && (
                    <div
                      onDoubleClick={() => {
                        if (!post.allowReactions) return;
                        if (animatedReactionsEnabled) {
                          setDoubleTapPostId(post.id);
                          window.setTimeout(
                            () =>
                              setDoubleTapPostId((curr) => (curr === post.id ? null : curr)),
                            720
                          );
                        }
                        void toggleGlobalFeedReaction(post.id, profile.uid, '❤️');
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
                          alt="Feed attachment"
                          style={{ maxHeight: `${prefs.photoHeightPx}px` }}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    </div>
                  )}

                  {/* Footer Action Row: Animated Reactions + Comments Toggle */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {post.allowReactions ? (
                      <div className="flex flex-col gap-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <AnimatedEmojiReactionsBar
                            reactions={post.reactions}
                            currentUserId={profile.uid}
                            animationsEnabled={animatedReactionsEnabled}
                            onToggleReaction={(emoji) =>
                              toggleGlobalFeedReaction(post.id, profile.uid, emoji)
                            }
                          />
                          <motion.button
                            type="button"
                            whileHover={animatedReactionsEnabled ? { scale: 1.06 } : undefined}
                            whileTap={animatedReactionsEnabled ? { scale: 0.92 } : undefined}
                            onClick={() =>
                              setReactionPickerPostId((curr) =>
                                curr === post.id ? null : post.id
                              )
                            }
                            aria-label="React with animated emoji"
                            className={`min-h-[30px] px-2.5 rounded-full border text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                              reactionPickerPostId === post.id
                                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] text-slate-600 dark:text-slate-300 hover:border-emerald-500/40'
                            }`}
                          >
                            <SmilePlus className="h-3.5 w-3.5 text-emerald-500" />
                            <span>React</span>
                          </motion.button>
                        </div>
                        <AnimatePresence>
                          {reactionPickerPostId === post.id && (
                            <AnimatedEmojiPickerTray
                              reactions={post.reactions}
                              currentUserId={profile.uid}
                              animationsEnabled={animatedReactionsEnabled}
                              onSelectEmoji={async (emoji) => {
                                setReactionPickerPostId(null);
                                await toggleGlobalFeedReaction(post.id, profile.uid, emoji);
                              }}
                            />
                          )}
                        </AnimatePresence>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400">Reactions off</span>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 ml-auto">
                      {reactionEntries.length > 0 && (
                        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mr-1 whitespace-nowrap">
                          {reactionEntries.reduce((sum, [, u]) => sum + u.length, 0)} reactions
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleSavedBookmark(post.id)}
                        aria-label={isBookmarked ? 'Remove bookmark' : 'Save post'}
                        className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                          isBookmarked
                            ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] text-slate-600 dark:text-slate-300 hover:border-amber-500/40'
                        }`}
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                        <span>{isBookmarked ? 'Saved' : 'Save'}</span>
                      </button>
                      {post.text && (
                        <button
                          type="button"
                          disabled={Boolean(translatingPostIds[post.id])}
                          onClick={() => void handleTranslatePost(post)}
                          aria-label={t('translate')}
                          className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                            translatedPosts[post.id] && !translatedPosts[post.id].showOriginal
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] text-slate-600 dark:text-slate-300 hover:border-emerald-500/40'
                          }`}
                        >
                          <Languages className="h-3.5 w-3.5" />
                          <span>
                            {translatingPostIds[post.id]
                              ? t('translating')
                              : translatedPosts[post.id] && !translatedPosts[post.id].showOriginal
                              ? t('showOriginal')
                              : t('translate')}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleShareFeedPost(post)}
                        aria-label="Share post"
                        className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-sky-500/40 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Share</span>
                      </button>
                      {onForwardToChat && (
                        <button
                          type="button"
                          onClick={() => handleForwardFeedPost(post)}
                          aria-label="Forward post to encrypted chat"
                          className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-emerald-500/40 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Forward className="h-3.5 w-3.5" />
                          <span>Forward</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedComments((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                        }
                        className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                          commentsOpen
                            ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] text-slate-600 dark:text-slate-300 hover:border-emerald-500/40'
                        }`}
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>{commentsOpen ? 'Hide Replies' : 'Reply'}</span>
                      </button>
                    </div>
                  </div>

                  {commentsOpen && (
                    <FeedPostCommentsDrawer
                      post={post}
                      profile={profile}
                      isAdmin={isAdmin}
                      locale={locale}
                      peerDirectories={peerDirectories}
                      blockedUidSet={blockedUidSet}
                      onOpenProfile={(uid) => {
                        if (variant !== 'embedded') onClose();
                        onOpenProfileViewer(uid);
                      }}
                    />
                  )}
                </article>
              );
            })
          )}

              {filteredPosts.length > feedLimit && (
                <div className="pt-2 pb-4 flex flex-col items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFeedLimit((prev) => prev + 30)}
                    className="min-h-[40px] px-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] hover:border-emerald-500/40 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer shadow-xs"
                  >
                    Load More Posts ({filteredPosts.length - feedLimit} more available)
                  </button>
                  <span className="text-[11px] text-slate-400">
                    Showing {Math.min(feedLimit, filteredPosts.length)} of {filteredPosts.length}
                  </span>
                </div>
              )}
            </div>

            {/* Right Desktop Sticky Discovery & Call Sidebar */}
            <aside className="hidden lg:flex lg:flex-col gap-4 sticky top-0 self-start">
              {/* Quick Call & Reachable People */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#111720] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Call &amp; Connect
                  </h3>
                  {onOpenQuickCall && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenQuickCall();
                      }}
                      className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Open Dialer
                    </button>
                  )}
                </div>
                {quickConnectPeers.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Start chats or follow people to see quick voice &amp; video call shortcuts here.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {quickConnectPeers.map((peer) => {
                      const isSaved = savedContactUidSet.has(peer.uid);
                      const showPresence = canViewerSeeOnlineStatus(peer, profile.uid, {
                        isSavedContact: isSaved,
                      });
                      const peerPresence = showPresence
                        ? resolveEffectivePresence(peer, effectiveNowMs)
                        : undefined;
                      const isOnline = peerPresence === 'online';
                      const canCall = canViewerCallUser(peer, profile.uid, {
                        isSavedContact: isSaved,
                      }).allowed;
                      return (
                        <div
                          key={peer.uid}
                          className="flex items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#151D28] border border-slate-200/80 dark:border-slate-800 px-2.5 py-2"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (variant !== 'embedded') onClose();
                              onOpenProfileViewer(peer.uid);
                            }}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div className="relative h-8 w-8 shrink-0">
                              <ProfileAvatar
                                avatarDataUrl={peer.avatarDataUrl}
                                photoURL={peer.photoURL}
                                displayName={peer.displayName}
                                photoFrameId={peer.photoFrameId}
                                photoFrameExpiresAtMs={peer.photoFrameExpiresAtMs}
                                frameNowMs={effectiveNowMs}
                                className="h-8 w-8 rounded-full"
                                textClassName="text-[11px] font-bold"
                                iconClassName="h-4 w-4"
                                emojiClassName="text-base leading-none"
                                fallbackBgClassName="bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                              />
                              {peerPresence && (
                                <AnimatedPresenceBadge
                                  presence={peerPresence}
                                  size="xs"
                                  showOffline
                                  ringClassName="ring-white dark:ring-[#151D28]"
                                  className="absolute bottom-0 right-0"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate inline-flex items-center gap-1 max-w-full">
                                <span className="truncate">{peer.displayName}</span>
                                {peer.verifiedBadge && <VerifiedBadge size="xs" />}
                              </p>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {peerPresence ? (
                                  <AnimatedPresenceStatus
                                    presence={peerPresence}
                                    statusLabel={
                                      isOnline
                                        ? 'online'
                                        : peerPresence === 'away'
                                        ? 'away'
                                        : peer.username
                                        ? `@${peer.username}`
                                        : 'offline'
                                    }
                                    className="text-[11px]"
                                  />
                                ) : (
                                  <span className="truncate">
                                    {peer.username ? `@${peer.username}` : 'Member'}
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            {onStartDirectCall && canCall && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    void onStartDirectCall(peer, 'voice');
                                  }}
                                  title={`Voice call ${peer.displayName}`}
                                  aria-label={`Voice call ${peer.displayName}`}
                                  className="min-h-[32px] min-w-[32px] rounded-lg bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  <Phone className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onClose();
                                    void onStartDirectCall(peer, 'video');
                                  }}
                                  title={`Video call ${peer.displayName}`}
                                  aria-label={`Video call ${peer.displayName}`}
                                  className="min-h-[32px] min-w-[32px] rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 hover:bg-sky-500 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                                >
                                  <Video className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                void onStartDirectChat(peer);
                              }}
                              title={`Message ${peer.displayName}`}
                              aria-label={`Message ${peer.displayName}`}
                              className="min-h-[32px] min-w-[32px] rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-500/50 flex items-center justify-center cursor-pointer"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Popular Locations & Topics */}
              {(trendingPlacesAndCategories.places.length > 0 ||
                trendingPlacesAndCategories.categories.length > 0) && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#111720] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Places &amp; Topics
                    </h3>
                    {(locationQuery || prefs.categoryFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setLocationQuery('');
                          setPrefs((p) => ({ ...p, categoryFilter: 'all' }));
                        }}
                        className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                  {trendingPlacesAndCategories.places.length > 0 && (
                    <div className="space-y-1">
                      {trendingPlacesAndCategories.places.map(([place, count]) => {
                        const active = locationQuery.toLowerCase() === place.toLowerCase();
                        return (
                          <button
                            key={place}
                            type="button"
                            onClick={() => setLocationQuery(active ? '' : place)}
                            className={`w-full min-h-[34px] px-2.5 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              active
                                ? 'bg-emerald-600 text-white'
                                : 'hover:bg-white dark:hover:bg-[#151D28] text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                              <MapPin
                                className={`h-3.5 w-3.5 shrink-0 ${
                                  active ? 'text-white' : 'text-emerald-500'
                                }`}
                              />
                              <span className="truncate">{place}</span>
                            </span>
                            <span className="font-mono text-[11px] tabular-nums opacity-75 shrink-0">
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {trendingPlacesAndCategories.categories.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/80 dark:border-slate-800 space-y-1">
                      {trendingPlacesAndCategories.categories.map(([cat, count]) => {
                        const active = prefs.categoryFilter === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() =>
                              setPrefs((p) => ({
                                ...p,
                                categoryFilter: active ? 'all' : (cat as GlobalFeedCategory),
                              }))
                            }
                            className={`w-full min-h-[32px] px-2.5 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              active
                                ? 'bg-emerald-600 text-white'
                                : 'hover:bg-white dark:hover:bg-[#151D28] text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <span className="truncate">{cat}</span>
                            <span className="font-mono text-[11px] tabular-nums opacity-75 shrink-0">
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Saved Bookmarks & Audience Quick Switch */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#111720] p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Your Feed Summary
                  </span>
                  <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {filteredPosts.length} visible
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setFilterMode(filterMode === 'saved' ? 'all' : 'saved')}
                    className={`min-h-[36px] px-2.5 rounded-xl border font-medium flex items-center justify-between gap-1 cursor-pointer ${
                      filterMode === 'saved'
                        ? 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D28] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <span>Saved</span>
                    <span className="font-mono tabular-nums">{prefs.savedPostIds.length}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFilterMode(filterMode === 'following_stream' ? 'all' : 'following_stream')
                    }
                    className={`min-h-[36px] px-2.5 rounded-xl border font-medium flex items-center justify-between gap-1 cursor-pointer ${
                      filterMode === 'following_stream'
                        ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D28] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <span>Following</span>
                    <span className="font-mono tabular-nums">{followingUidSet.size}</span>
                  </button>
                </div>
              </div>
            </aside>
          </div>
        </div>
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
            alt="Full feed photo"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] max-w-[94vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
};
