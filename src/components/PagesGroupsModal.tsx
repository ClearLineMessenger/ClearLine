import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { sanitizeSafeExternalUrl } from '../lib/urlSafety';
import {
  ArrowLeft,
  Ban,
  BarChart3,
  Bell,
  Bookmark,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Edit3,
  EyeOff,
  Flag,
  Forward,
  Globe,
  Hash,
  Image as ImageIcon,
  KeyRound,
  Languages,
  Layers,
  Link2,
  Lock,
  MapPin,
  MessageSquare,
  MoreVertical,
  Pin,
  PinOff,
  Plus,
  Reply,
  Search,
  Send,
  Settings2,
  Share2,
  ShieldCheck,
  Sliders,
  SmilePlus,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { translateSingleText } from '../lib/translator';
import { useTranslation } from '../lib/i18n';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  approveOrPromoteGroupMember,
  approveOrPromotePageFollower,
  createPagePost,
  deleteCommunityGroup,
  deleteCommunityGroupMessage,
  deleteCommunityPage,
  deletePagePost,
  editCommunityGroupMessage,
  editPagePost,
  fetchCommunityGroupById,
  fetchCommunityPageById,
  findPublicGroupByInviteCode,
  followOrRequestPage,
  generateCommunityInviteCode,
  inviteUserToCommunityGroup,
  inviteUserToPage,
  joinOrRequestCommunityGroup,
  leaveCommunityGroup,
  listPublicCommunityGroups,
  listPublicPages,
  lookupUserByEmailOrUid,
  normalizeUsername,
  sendCommunityGroupMessage,
  toggleCommunityGroupMessageReaction,
  togglePagePostReaction,
  togglePinCommunityGroupMessage,
  togglePinPagePost,
  unfollowOrLeavePage,
  updateCommunityGroupSettings,
  updateCommunityPageSettings,
} from '../lib/chatService';
import { compressImageToFit } from '../lib/crypto';
import { db, isFirestoreUnavailableError } from '../lib/firebase';
import { resolveCoverVisual, WALL_COVER_PRESETS } from '../lib/profileVisuals';
import {
  GROUP_CATEGORIES,
  PAGE_CATEGORIES,
  type CommunityGroup,
  type CommunityGroupMember,
  type CommunityGroupMessage,
  type CommunityPage,
  type GroupJoinPolicy,
  type HiddenContentTargetType,
  type HideDurationMode,
  type PageFollower,
  type PagePost,
  type PageVisibility,
  type ReportTargetInput,
  type UserContact,
  type UserDirectoryEntry,
  type UserPrivateProfile,
} from '../types/chat';
import { ActionMenu, type ActionMenuItem } from './ActionMenu';
import {
  AnimatedEmojiPickerTray,
  AnimatedEmojiReactionsBar,
} from './AnimatedEmojiReactions';
import { CommunityCreateWizard } from './CommunityCreateWizard';
import { CommunityCommentThread, EventCard, PollCard } from './CommunityPollEventCards';
import { CommunityInsightsPanel } from './CommunityInsightsPanel';

type HubTab = 'pages' | 'groups' | 'joined' | 'saved' | 'create';
type DetailSubView = 'feed' | 'polls_events' | 'members' | 'insights' | 'settings';
type FeedFilterType = 'all' | 'pinned' | 'poll' | 'event' | 'image';
type ComposerMode = 'text' | 'poll' | 'event';

interface SavedBookmarkMeta {
  id: string;
  kind: 'page' | 'group';
  parentId: string;
  parentTitle: string;
  authorName: string;
  preview: string;
}

export interface PagesGroupsModalProps {
  isOpen: boolean;
  initialTab?: 'pages' | 'groups' | 'create';
  initialCreateKind?: 'page' | 'group';
  initialPageId?: string | null;
  initialGroupId?: string | null;
  onClose: () => void;
  profile: UserPrivateProfile;
  locale: string;
  isAdmin: boolean;
  savedContacts: UserContact[];
  onCreateEncryptedGroupFromPeers?: (
    title: string,
    peers: UserDirectoryEntry[]
  ) => Promise<string>;
  onOpenChatRoom?: (chatId: string) => void;
  onOpenUserProfile?: (uid: string) => void;
  onForwardToChat?: (payload: {
    senderName: string;
    kind: 'text' | 'image';
    text: string;
    mediaDataUrl?: string;
    mediaName?: string;
  }) => void;
  blockedUidSet?: Set<string>;
  activeHiddenKeySet?: Set<string>;
  onHideCommunityItem?: (input: {
    targetType: HiddenContentTargetType;
    targetId: string;
    parentId?: string;
    authorId?: string;
    authorName?: string;
    previewText?: string;
    durationMode: HideDurationMode;
    customHours?: number;
  }) => void;
  onBlockUser?: (uid: string, name: string) => void;
  onReportTarget?: (target: ReportTargetInput) => void;
  animatedReactionsEnabled?: boolean;
}

export const PagesGroupsModal: React.FC<PagesGroupsModalProps> = ({
  isOpen,
  initialTab = 'pages',
  initialCreateKind = 'page',
  initialPageId = null,
  initialGroupId = null,
  onClose,
  profile,
  locale,
  isAdmin,
  savedContacts,
  onCreateEncryptedGroupFromPeers,
  onOpenChatRoom,
  onOpenUserProfile,
  onForwardToChat,
  blockedUidSet,
  activeHiddenKeySet,
  onHideCommunityItem,
  onBlockUser,
  onReportTarget,
  animatedReactionsEnabled = true,
}) => {
  const [activeTab, setActiveTab] = useState<HubTab>(initialTab);
  const [createWizardKind, setCreateWizardKind] = useState<'page' | 'group'>(initialCreateKind);
  const [searchQuery, setSearchQuery] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'public' | 'private' | 'mine'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'recent' | 'popular' | 'active_posts'>('recent');

  const [inviteCodeLookup, setInviteCodeLookup] = useState('');
  const [lookingUpCode, setLookingUpCode] = useState(false);

  const [publicPages, setPublicPages] = useState<CommunityPage[]>([]);
  const [myPages, setMyPages] = useState<CommunityPage[]>([]);
  const [publicGroups, setPublicGroups] = useState<CommunityGroup[]>([]);
  const [myGroups, setMyGroups] = useState<CommunityGroup[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(false);

  const [selectedPage, setSelectedPage] = useState<CommunityPage | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<CommunityGroup | null>(null);
  const [detailSubView, setDetailSubView] = useState<DetailSubView>('feed');
  const [showAboutPanel, setShowAboutPanel] = useState(true);
  const [showRulesInline, setShowRulesInline] = useState(false);

  const [pagePosts, setPagePosts] = useState<PagePost[]>([]);
  const [pageFollowers, setPageFollowers] = useState<PageFollower[]>([]);
  const [groupMessages, setGroupMessages] = useState<CommunityGroupMessage[]>([]);
  const [groupMembers, setGroupMembers] = useState<CommunityGroupMember[]>([]);

  // In-feed filters & threads
  const [feedSearch, setFeedSearch] = useState('');
  const [feedTypeFilter, setFeedTypeFilter] = useState<FeedFilterType>('all');
  const [expandedThreadIds, setExpandedThreadIds] = useState<Record<string, boolean>>({});
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editingItemText, setEditingItemText] = useState('');
  const [editingItemTag, setEditingItemTag] = useState('');
  const [editingItemImage, setEditingItemImage] = useState<string | null>(null);
  const [expandedEditHistoryIds, setExpandedEditHistoryIds] = useState<Record<string, boolean>>({});

  // Member directory search/filter
  const [memberSearch, setMemberSearch] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState<'all' | 'pending' | 'staff'>('all');

  // Rich Composer state
  const [composerMode, setComposerMode] = useState<ComposerMode>('text');
  const [composerText, setComposerText] = useState('');
  const [composerImage, setComposerImage] = useState<string | null>(null);
  const [composerTag, setComposerTag] = useState('');
  const [composerPinNow, setComposerPinNow] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollMultiple, setPollMultiple] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDateInput, setEventDateInput] = useState('');
  const [eventLocation, setEventLocation] = useState('');

  const [replyingItem, setReplyingItem] = useState<{
    id: string;
    authorName: string;
    snippet: string;
  } | null>(null);

  const [savedBookmarks, setSavedBookmarks] = useState<SavedBookmarkMeta[]>(() => {
    try {
      const rawMeta = localStorage.getItem(`clearline_saved_pg_meta_${profile.uid}`);
      if (rawMeta) return JSON.parse(rawMeta) as SavedBookmarkMeta[];
      const rawIds = localStorage.getItem(`clearline_saved_pg_items_${profile.uid}`);
      if (rawIds) {
        const ids = JSON.parse(rawIds) as string[];
        return ids.map((id) => ({
          id,
          kind: 'page' as const,
          parentId: '',
          parentTitle: 'Saved Community Item',
          authorName: 'ClearLine',
          preview: 'Bookmarked item',
        }));
      }
      return [];
    } catch {
      return [];
    }
  });

  const savedItemIdSet = useMemo(
    () => new Set(savedBookmarks.map((b) => b.id)),
    [savedBookmarks]
  );

  const { t } = useTranslation(locale);
  const [sendingPost, setSendingPost] = useState(false);
  const [lastSentAtMs, setLastSentAtMs] = useState<number>(0);
  const [slowModeRemainingSec, setSlowModeRemainingSec] = useState<number>(0);

  const [reactionPickerId, setReactionPickerId] = useState<string | null>(null);
  const [hideBarItemId, setHideBarItemId] = useState<string | null>(null);
  const [customHideHours, setCustomHideHours] = useState<number>(12);
  const [translatedItems, setTranslatedItems] = useState<
    Record<string, { text: string; detectedLang: string; showOriginal?: boolean }>
  >({});
  const [translatingItemIds, setTranslatingItemIds] = useState<Record<string, boolean>>({});

  // Edit settings state (when detailSubView === 'settings')
  const [editTitle, setEditTitle] = useState('');
  const [editHandle, setEditHandle] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editRules, setEditRules] = useState('');
  const [editWelcomeNote, setEditWelcomeNote] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editWebsite, setEditWebsite] = useState('');
  const [editTagsText, setEditTagsText] = useState('');
  const [editInviteCode, setEditInviteCode] = useState('');
  const [editVisibility, setEditVisibility] = useState<PageVisibility>('public');
  const [editJoinPolicy, setEditJoinPolicy] = useState<GroupJoinPolicy>('open');
  const [editCover, setEditCover] = useState('preset:emerald');
  const [editAvatar, setEditAvatar] = useState<string | null>(null);
  const [editSlowModeSec, setEditSlowModeSec] = useState(0);
  const [editMaxMembers, setEditMaxMembers] = useState(25);
  const [editAllowReactions, setEditAllowReactions] = useState(true);
  const [editAllowComments, setEditAllowComments] = useState(true);
  const [editAllowMemberPosts, setEditAllowMemberPosts] = useState(false);
  const [editAllowMediaSharing, setEditAllowMediaSharing] = useState(true);
  const [editAllowMemberInvites, setEditAllowMemberInvites] = useState(true);
  const [editAllowPolls, setEditAllowPolls] = useState(true);
  const [editAllowEvents, setEditAllowEvents] = useState(true);

  const [inviteQuery, setInviteQuery] = useState('');
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [copiedInviteCode, setCopiedInviteCode] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const postImageInputRef = useRef<HTMLInputElement | null>(null);
  const editItemImageInputRef = useRef<HTMLInputElement | null>(null);
  const editCoverInputRef = useRef<HTMLInputElement | null>(null);
  const editAvatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setCreateWizardKind(initialCreateKind);
    setError(null);
    setStatusNote(null);
  }, [isOpen, initialTab, initialCreateKind]);

  // Open deep-linked page or group if provided
  useEffect(() => {
    if (!isOpen) return;
    if (initialPageId) {
      void fetchCommunityPageById(initialPageId).then((pg) => {
        if (pg) {
          setSelectedGroup(null);
          setSelectedPage(pg);
          setDetailSubView('feed');
        }
      });
    } else if (initialGroupId) {
      void fetchCommunityGroupById(initialGroupId).then((grp) => {
        if (grp) {
          setSelectedPage(null);
          setSelectedGroup(grp);
          setDetailSubView('feed');
        }
      });
    }
  }, [isOpen, initialPageId, initialGroupId]);

  // Live slow-mode countdown tick
  useEffect(() => {
    const activeSlow = selectedPage?.slowModeSec || selectedGroup?.slowModeSec || 0;
    const isOwner =
      (selectedPage && selectedPage.ownerId === profile.uid) ||
      (selectedGroup && selectedGroup.ownerId === profile.uid);
    if (!activeSlow || isOwner || lastSentAtMs === 0) {
      setSlowModeRemainingSec(0);
      return;
    }
    const updateTick = () => {
      const elapsed = Math.floor((Date.now() - lastSentAtMs) / 1000);
      const rem = Math.max(0, activeSlow - elapsed);
      setSlowModeRemainingSec(rem);
    };
    updateTick();
    const timer = window.setInterval(updateTick, 1000);
    return () => window.clearInterval(timer);
  }, [selectedPage, selectedGroup, profile.uid, lastSentAtMs]);

  // Load public + my pages and groups
  useEffect(() => {
    if (!isOpen) return;
    setLoadingDirectory(true);

    const refreshPublic = async () => {
      try {
        const [pgs, grps] = await Promise.all([
          listPublicPages(40),
          listPublicCommunityGroups(40),
        ]);
        setPublicPages(pgs);
        setPublicGroups(grps);
      } catch {
        // Ignore transient offline fetch
      } finally {
        setLoadingDirectory(false);
      }
    };
    void refreshPublic();

    const myPagesQ = query(
      collection(db, 'pages'),
      where('memberUids', 'array-contains', profile.uid),
      limit(50)
    );
    const unsubPages = onSnapshot(
      myPagesQ,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CommunityPage, 'id'>),
        }));
        setMyPages(list);
        setSelectedPage((prev) => {
          if (!prev) return prev;
          const updated = list.find((p) => p.id === prev.id);
          return updated || prev;
        });
      },
      (err) => {
        if (!isFirestoreUnavailableError(err)) {
          console.warn('Pages subscription error', err);
        }
      }
    );

    const myGroupsQ = query(
      collection(db, 'communityGroups'),
      where('memberUids', 'array-contains', profile.uid),
      limit(50)
    );
    const unsubGroups = onSnapshot(
      myGroupsQ,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CommunityGroup, 'id'>),
        }));
        setMyGroups(list);
        setSelectedGroup((prev) => {
          if (!prev) return prev;
          const updated = list.find((g) => g.id === prev.id);
          return updated || prev;
        });
      },
      (err) => {
        if (!isFirestoreUnavailableError(err)) {
          console.warn('Groups subscription error', err);
        }
      }
    );

    return () => {
      unsubPages();
      unsubGroups();
    };
  }, [isOpen, profile.uid]);

  // Subscribe to selected Page posts and followers
  useEffect(() => {
    if (!isOpen || !selectedPage) {
      setPagePosts([]);
      setPageFollowers([]);
      return;
    }
    const canReadContent =
      selectedPage.visibility === 'public' ||
      selectedPage.ownerId === profile.uid ||
      selectedPage.memberUids.includes(profile.uid);

    if (!canReadContent) {
      setPagePosts([]);
      setPageFollowers([]);
      return;
    }

    const postsQ =
      selectedPage.visibility === 'public'
        ? query(
            collection(db, 'pages', selectedPage.id, 'posts'),
            where('isPublic', '==', true),
            limit(60)
          )
        : query(
            collection(db, 'pages', selectedPage.id, 'posts'),
            where('pageMemberUids', 'array-contains', profile.uid),
            limit(60)
          );

    const followersQ =
      selectedPage.ownerId === profile.uid
        ? query(
            collection(db, 'pages', selectedPage.id, 'followers'),
            where('pageOwnerId', '==', profile.uid),
            limit(60)
          )
        : selectedPage.visibility === 'public'
        ? query(
            collection(db, 'pages', selectedPage.id, 'followers'),
            where('isPublic', '==', true),
            limit(60)
          )
        : query(
            collection(db, 'pages', selectedPage.id, 'followers'),
            where('uid', '==', profile.uid),
            limit(10)
          );

    const unsubPosts = onSnapshot(
      postsQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PagePost, 'id'>) }))
          .sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            const now = Date.now();
            return (b.createdAt?.toMillis?.() ?? now) - (a.createdAt?.toMillis?.() ?? now);
          });
        setPagePosts(list);
      },
      () => setPagePosts([])
    );

    const unsubFollowers = onSnapshot(
      followersQ,
      (snap) => {
        setPageFollowers(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PageFollower, 'id'>) }))
        );
      },
      () => setPageFollowers([])
    );

    return () => {
      unsubPosts();
      unsubFollowers();
    };
  }, [isOpen, selectedPage, profile.uid]);

  // Subscribe to selected Group messages and members
  useEffect(() => {
    if (!isOpen || !selectedGroup) {
      setGroupMessages([]);
      setGroupMembers([]);
      return;
    }
    const canReadContent =
      selectedGroup.visibility === 'public' ||
      selectedGroup.ownerId === profile.uid ||
      selectedGroup.memberUids.includes(profile.uid);

    if (!canReadContent) {
      setGroupMessages([]);
      setGroupMembers([]);
      return;
    }

    const msgsQ =
      selectedGroup.visibility === 'public'
        ? query(
            collection(db, 'communityGroups', selectedGroup.id, 'messages'),
            where('isPublic', '==', true),
            limit(80)
          )
        : query(
            collection(db, 'communityGroups', selectedGroup.id, 'messages'),
            where('groupMemberUids', 'array-contains', profile.uid),
            limit(80)
          );

    const membersQ =
      selectedGroup.ownerId === profile.uid
        ? query(
            collection(db, 'communityGroups', selectedGroup.id, 'members'),
            where('groupOwnerId', '==', profile.uid),
            limit(60)
          )
        : selectedGroup.visibility === 'public'
        ? query(
            collection(db, 'communityGroups', selectedGroup.id, 'members'),
            where('isPublic', '==', true),
            limit(60)
          )
        : query(
            collection(db, 'communityGroups', selectedGroup.id, 'members'),
            where('uid', '==', profile.uid),
            limit(10)
          );

    const unsubMsgs = onSnapshot(
      msgsQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CommunityGroupMessage, 'id'>),
          }))
          .sort((a, b) => {
            if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
            const now = Date.now();
            return (b.createdAt?.toMillis?.() ?? now) - (a.createdAt?.toMillis?.() ?? now);
          });
        setGroupMessages(list);
      },
      () => setGroupMessages([])
    );

    const unsubMembers = onSnapshot(
      membersQ,
      (snap) => {
        setGroupMembers(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CommunityGroupMember, 'id'>),
          }))
        );
      },
      () => setGroupMembers([])
    );

    return () => {
      unsubMsgs();
      unsubMembers();
    };
  }, [isOpen, selectedGroup, profile.uid]);

  const mergedPages = useMemo(() => {
    const map = new Map<string, CommunityPage>();
    for (const p of [...myPages, ...publicPages]) {
      map.set(p.id, p);
    }
    const q = searchQuery.trim().toLowerCase().replace(/^@+/, '');
    return Array.from(map.values())
      .filter((p) => {
        if (visibilityFilter === 'public' && p.visibility !== 'public') return false;
        if (visibilityFilter === 'private' && p.visibility !== 'private') return false;
        if (
          visibilityFilter === 'mine' &&
          p.ownerId !== profile.uid &&
          !p.memberUids.includes(profile.uid)
        ) {
          return false;
        }
        if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
        if (!q) return true;
        return (
          p.title.toLowerCase().includes(q) ||
          (p.handle || '').toLowerCase().includes(q) ||
          (p.description || '').toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.tags || []).some((tag) => tag.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === 'popular') return b.followersCount - a.followersCount;
        if (sortBy === 'active_posts') return b.postsCount - a.postsCount;
        return (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0);
      });
  }, [myPages, publicPages, searchQuery, visibilityFilter, categoryFilter, sortBy, profile.uid]);

  const mergedGroups = useMemo(() => {
    const map = new Map<string, CommunityGroup>();
    for (const g of [...myGroups, ...publicGroups]) {
      map.set(g.id, g);
    }
    const q = searchQuery.trim().toLowerCase();
    return Array.from(map.values())
      .filter((g) => {
        if (visibilityFilter === 'public' && g.visibility !== 'public') return false;
        if (visibilityFilter === 'private' && g.visibility !== 'private') return false;
        if (
          visibilityFilter === 'mine' &&
          g.ownerId !== profile.uid &&
          !g.memberUids.includes(profile.uid)
        ) {
          return false;
        }
        if (categoryFilter !== 'All' && g.category !== categoryFilter) return false;
        if (!q) return true;
        return (
          g.title.toLowerCase().includes(q) ||
          (g.description || '').toLowerCase().includes(q) ||
          g.category.toLowerCase().includes(q) ||
          (g.inviteCode || '').toLowerCase().includes(q) ||
          (g.tags || []).some((tag) => tag.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === 'popular') return b.membersCount - a.membersCount;
        if (sortBy === 'active_posts') return b.messagesCount - a.messagesCount;
        return (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0);
      });
  }, [myGroups, publicGroups, searchQuery, visibilityFilter, categoryFilter, sortBy, profile.uid]);

  const joinedCount = myPages.length + myGroups.length;

  if (!isOpen) return null;

  const formatTimestamp = (ms?: number | null) => {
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

  const handleImagePick = async (
    file: File | undefined,
    maxWidth: number,
    quality: number,
    maxBytes: number,
    onSuccess: (dataUrl: string) => void
  ) => {
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await compressImageToFit(file, {
        maxDataUrlLength: maxBytes,
        maxDim: maxWidth,
        minDim: Math.min(200, maxWidth),
        initialQuality: quality,
        minQuality: 0.4,
      });
      onSuccess(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleTranslateCommunityItem = async (itemId: string, itemText: string) => {
    if (!itemText.trim()) return;
    const existing = translatedItems[itemId];
    if (existing) {
      setTranslatedItems((prev) => ({
        ...prev,
        [itemId]: { ...existing, showOriginal: !existing.showOriginal },
      }));
      return;
    }
    setTranslatingItemIds((prev) => ({ ...prev, [itemId]: true }));
    try {
      const res = await translateSingleText({ text: itemText, targetLocale: locale });
      setTranslatedItems((prev) => ({
        ...prev,
        [itemId]: {
          text: res.translatedText,
          detectedLang: res.detectedSourceLang,
          showOriginal: false,
        },
      }));
    } catch {
      // Keep original text on translation failure
    } finally {
      setTranslatingItemIds((prev) => {
        const next = { ...prev };
        delete next[itemId];
        return next;
      });
    }
  };

  const handleJoinByInviteCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCodeLookup.trim()) return;
    setLookingUpCode(true);
    setError(null);
    setStatusNote(null);
    try {
      const found = await findPublicGroupByInviteCode(inviteCodeLookup);
      if (!found) {
        setError('No public group matched that invite code. Check spelling or ask owner for an invite link.');
      } else {
        setSelectedPage(null);
        setSelectedGroup(found);
        setDetailSubView('feed');
        setInviteCodeLookup('');
      }
    } finally {
      setLookingUpCode(false);
    }
  };

  const openPageSettingsEditor = (pg: CommunityPage) => {
    setEditTitle(pg.title);
    setEditHandle(pg.handle || '');
    setEditCategory(pg.category);
    setEditDescription(pg.description || '');
    setEditRules(pg.rules || '');
    setEditWelcomeNote(pg.welcomeNote || '');
    setEditLocation(pg.location || '');
    setEditWebsite(pg.website || '');
    setEditTagsText((pg.tags || []).join(', '));
    setEditVisibility(pg.visibility);
    setEditCover(pg.coverDataUrl || 'preset:emerald');
    setEditAvatar(pg.avatarDataUrl || null);
    setEditSlowModeSec(pg.slowModeSec);
    setEditAllowReactions(pg.allowReactions);
    setEditAllowComments(pg.allowComments);
    setEditAllowMemberPosts(pg.allowMemberPosts);
    setEditAllowPolls(pg.allowPolls !== false);
    setEditAllowEvents(pg.allowEvents !== false);
    setDetailSubView('settings');
  };

  const openGroupSettingsEditor = (grp: CommunityGroup) => {
    setEditTitle(grp.title);
    setEditCategory(grp.category);
    setEditDescription(grp.description || '');
    setEditRules(grp.rules || '');
    setEditWelcomeNote(grp.welcomeNote || '');
    setEditLocation(grp.location || '');
    setEditTagsText((grp.tags || []).join(', '));
    setEditInviteCode(grp.inviteCode || '');
    setEditVisibility(grp.visibility);
    setEditJoinPolicy(grp.joinPolicy);
    setEditCover(grp.coverDataUrl || 'preset:ocean');
    setEditAvatar(grp.avatarDataUrl || null);
    setEditSlowModeSec(grp.slowModeSec);
    setEditMaxMembers(grp.maxMembers);
    setEditAllowMediaSharing(grp.allowMediaSharing);
    setEditAllowReactions(grp.allowReactions);
    setEditAllowComments(grp.allowComments !== false);
    setEditAllowMemberInvites(grp.allowMemberInvites);
    setEditAllowPolls(grp.allowPolls !== false);
    setEditAllowEvents(grp.allowEvents !== false);
    setDetailSubView('settings');
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusNote(null);
    const parsedTags = editTagsText
      .split(',')
      .map((s) => s.trim().replace(/^#+/, ''))
      .filter(Boolean);

    try {
      if (selectedPage) {
        await updateCommunityPageSettings(selectedPage.id, {
          title: editTitle,
          handle: editHandle,
          category: editCategory,
          description: editDescription,
          rules: editRules,
          welcomeNote: editWelcomeNote,
          location: editLocation,
          website: editWebsite,
          tags: parsedTags,
          visibility: editVisibility,
          coverDataUrl: editCover,
          avatarDataUrl: editAvatar,
          allowReactions: editAllowReactions,
          allowComments: editAllowComments,
          allowMemberPosts: editAllowMemberPosts,
          allowPolls: editAllowPolls,
          allowEvents: editAllowEvents,
          slowModeSec: editSlowModeSec,
        });
        setSelectedPage({
          ...selectedPage,
          title: editTitle.trim() || selectedPage.title,
          handle: normalizeUsername(editHandle) || undefined,
          category: editCategory,
          description: editDescription.trim(),
          rules: editRules.trim() || undefined,
          welcomeNote: editWelcomeNote.trim() || undefined,
          location: editLocation.trim() || undefined,
          website: editWebsite.trim() || undefined,
          tags: parsedTags.length ? parsedTags : undefined,
          visibility: editVisibility,
          coverDataUrl: editCover,
          avatarDataUrl: editAvatar || undefined,
          allowReactions: editAllowReactions,
          allowComments: editAllowComments,
          allowMemberPosts: editAllowMemberPosts,
          allowPolls: editAllowPolls,
          allowEvents: editAllowEvents,
          slowModeSec: editSlowModeSec,
        });
        setStatusNote('Page settings saved.');
        setDetailSubView('feed');
      } else if (selectedGroup) {
        await updateCommunityGroupSettings(selectedGroup.id, {
          title: editTitle,
          category: editCategory,
          description: editDescription,
          rules: editRules,
          welcomeNote: editWelcomeNote,
          location: editLocation,
          tags: parsedTags,
          inviteCode: editInviteCode,
          visibility: editVisibility,
          joinPolicy: editJoinPolicy,
          coverDataUrl: editCover,
          avatarDataUrl: editAvatar,
          slowModeSec: editSlowModeSec,
          maxMembers: editMaxMembers,
          allowMediaSharing: editAllowMediaSharing,
          allowReactions: editAllowReactions,
          allowComments: editAllowComments,
          allowMemberInvites: editAllowMemberInvites,
          allowPolls: editAllowPolls,
          allowEvents: editAllowEvents,
        });
        setSelectedGroup({
          ...selectedGroup,
          title: editTitle.trim() || selectedGroup.title,
          category: editCategory,
          description: editDescription.trim(),
          rules: editRules.trim() || undefined,
          welcomeNote: editWelcomeNote.trim() || undefined,
          location: editLocation.trim() || undefined,
          tags: parsedTags.length ? parsedTags : undefined,
          inviteCode: editInviteCode.trim().toUpperCase() || selectedGroup.inviteCode,
          visibility: editVisibility,
          joinPolicy: editJoinPolicy,
          coverDataUrl: editCover,
          avatarDataUrl: editAvatar || undefined,
          slowModeSec: editSlowModeSec,
          maxMembers: editMaxMembers,
          allowMediaSharing: editAllowMediaSharing,
          allowReactions: editAllowReactions,
          allowComments: editAllowComments,
          allowMemberInvites: editAllowMemberInvites,
          allowPolls: editAllowPolls,
          allowEvents: editAllowEvents,
        });
        setStatusNote('Group settings saved.');
        setDetailSubView('feed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    }
  };

  const resetComposer = () => {
    setComposerText('');
    setComposerImage(null);
    setComposerTag('');
    setComposerPinNow(false);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollMultiple(false);
    setEventTitle('');
    setEventDateInput('');
    setEventLocation('');
    setReplyingItem(null);
    setComposerMode('text');
  };

  const handlePublishUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (composerMode === 'text' && !composerText.trim() && !composerImage) return;
    if (composerMode === 'poll') {
      const validOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
      if (!pollQuestion.trim() || validOpts.length < 2) {
        setError('Enter a poll question and at least 2 options.');
        return;
      }
    }
    if (composerMode === 'event') {
      if (!eventTitle.trim() || !eventDateInput) {
        setError('Enter an event title and date/time.');
        return;
      }
    }

    const activeSlowMode = selectedPage?.slowModeSec || selectedGroup?.slowModeSec || 0;
    const isOwner =
      (selectedPage && selectedPage.ownerId === profile.uid) ||
      (selectedGroup && selectedGroup.ownerId === profile.uid);

    if (activeSlowMode > 0 && !isOwner && slowModeRemainingSec > 0) {
      setError(`Slow-mode active: wait ${slowModeRemainingSec}s before posting again.`);
      return;
    }

    setSendingPost(true);
    setError(null);

    const parsedEventMs =
      composerMode === 'event' && eventDateInput
        ? new Date(eventDateInput).getTime() || Date.now() + 3600_000
        : undefined;

    const cleanOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
    const bodyText =
      composerMode === 'poll'
        ? composerText.trim() || pollQuestion.trim()
        : composerMode === 'event'
        ? composerText.trim() || eventTitle.trim()
        : composerText.trim() || 'Shared a photo';

    try {
      if (selectedPage) {
        await createPagePost(selectedPage, {
          authorId: profile.uid,
          authorName: profile.displayName,
          kind: composerMode === 'text' ? (composerImage ? 'image' : 'text') : composerMode,
          text: bodyText,
          imageDataUrl: composerMode === 'text' ? composerImage || undefined : undefined,
          topicTag: composerTag.trim() || undefined,
          replyToId: replyingItem?.id,
          replyToAuthor: replyingItem?.authorName,
          replyToSnippet: replyingItem?.snippet,
          pollQuestion: composerMode === 'poll' ? pollQuestion.trim() : undefined,
          pollOptions: composerMode === 'poll' ? cleanOptions : undefined,
          pollMultiple: composerMode === 'poll' ? pollMultiple : undefined,
          eventTitle: composerMode === 'event' ? eventTitle.trim() : undefined,
          eventDateMs: parsedEventMs,
          eventLocation: composerMode === 'event' ? eventLocation.trim() || undefined : undefined,
          pinned: Boolean(isOwner && composerPinNow),
        });
      } else if (selectedGroup) {
        await sendCommunityGroupMessage(selectedGroup, {
          senderId: profile.uid,
          senderName: profile.displayName,
          kind: composerMode === 'text' ? (composerImage ? 'image' : 'text') : composerMode,
          text: bodyText,
          imageDataUrl: composerMode === 'text' ? composerImage || undefined : undefined,
          topicTag: composerTag.trim() || undefined,
          replyToId: replyingItem?.id,
          replyToAuthor: replyingItem?.authorName,
          replyToSnippet: replyingItem?.snippet,
          pollQuestion: composerMode === 'poll' ? pollQuestion.trim() : undefined,
          pollOptions: composerMode === 'poll' ? cleanOptions : undefined,
          pollMultiple: composerMode === 'poll' ? pollMultiple : undefined,
          eventTitle: composerMode === 'event' ? eventTitle.trim() : undefined,
          eventDateMs: parsedEventMs,
          eventLocation: composerMode === 'event' ? eventLocation.trim() || undefined : undefined,
          pinned: Boolean(isOwner && composerPinNow),
        });
      }
      setLastSentAtMs(Date.now());
      resetComposer();
      if (detailSubView === 'polls_events' && composerMode === 'text') {
        setDetailSubView('feed');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to post update.');
    } finally {
      setSendingPost(false);
    }
  };

  const toggleSaveCommunityItem = (meta: SavedBookmarkMeta) => {
    setSavedBookmarks((prev) => {
      const exists = prev.some((b) => b.id === meta.id);
      const next = exists ? prev.filter((b) => b.id !== meta.id) : [meta, ...prev];
      try {
        localStorage.setItem(`clearline_saved_pg_meta_${profile.uid}`, JSON.stringify(next));
        localStorage.setItem(
          `clearline_saved_pg_items_${profile.uid}`,
          JSON.stringify(next.map((x) => x.id))
        );
      } catch {
        // Ignore storage error
      }
      setStatusNote(exists ? 'Removed from saved items.' : 'Saved for quick access.');
      return next;
    });
  };

  const handleShareCommunityItem = async (
    entityTitle: string,
    authorName: string,
    text: string
  ) => {
    const shareText = `[${entityTitle}] ${authorName}: ${text}`;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: entityTitle,
          text: shareText,
        });
      } else {
        await navigator.clipboard.writeText(shareText);
      }
      setStatusNote('Update shared.');
    } catch {
      try {
        await navigator.clipboard.writeText(shareText);
        setStatusNote('Update copied to clipboard.');
      } catch {
        // Ignore cancelled share
      }
    }
  };

  const handleCopyShareLink = async (kind: 'page' | 'group', id: string) => {
    const url = `${window.location.origin}/?${kind}=${encodeURIComponent(id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShareLink(true);
      setStatusNote(`Copied ${kind} invite link.`);
      window.setTimeout(() => setCopiedShareLink(false), 2000);
    } catch {
      setError('Could not copy link to clipboard.');
    }
  };

  const handleCopyInviteCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedInviteCode(true);
      setStatusNote(`Copied group code ${code}.`);
      window.setTimeout(() => setCopiedInviteCode(false), 2000);
    } catch {
      setError('Could not copy invite code.');
    }
  };

  const handleInviteByLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteQuery.trim()) return;
    setError(null);
    try {
      const entry = await lookupUserByEmailOrUid(inviteQuery.trim(), { viewerUid: profile.uid });
      if (!entry) {
        setError('No discoverable ClearLine user found for that @username, email, phone, or ID.');
        return;
      }
      if (selectedPage) {
        await inviteUserToPage(selectedPage, entry);
        setSelectedPage({
          ...selectedPage,
          memberUids: Array.from(new Set([...selectedPage.memberUids, entry.uid])),
        });
        setStatusNote(`Invited ${entry.displayName} to ${selectedPage.title}.`);
      } else if (selectedGroup) {
        await inviteUserToCommunityGroup(selectedGroup, entry);
        setSelectedGroup({
          ...selectedGroup,
          memberUids: Array.from(new Set([...selectedGroup.memberUids, entry.uid])),
        });
        setStatusNote(`Added ${entry.displayName} to ${selectedGroup.title}.`);
      }
      setInviteQuery('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invite failed.');
    }
  };

  const handleReactionTap = async (
    kind: 'page' | 'group',
    parentId: string,
    itemId: string,
    emoji: string
  ) => {
    setReactionPickerId(null);
    if (kind === 'page') {
      await togglePagePostReaction(parentId, itemId, profile.uid, emoji);
    } else {
      await toggleCommunityGroupMessageReaction(parentId, itemId, profile.uid, emoji);
    }
  };

  // Render Detail View if a Page or Group is selected
  const renderDetailView = () => {
    const isPage = Boolean(selectedPage);
    const entity = selectedPage || selectedGroup;
    if (!entity) return null;

    const isOwner = entity.ownerId === profile.uid;
    const isMember = isOwner || entity.memberUids.includes(profile.uid);
    const myFollowerRec = pageFollowers.find((f) => f.uid === profile.uid);
    const myGroupRec = groupMembers.find((m) => m.uid === profile.uid);
    const isStaff =
      isOwner ||
      isAdmin ||
      myFollowerRec?.role === 'moderator' ||
      myGroupRec?.role === 'admin';
    const isPending =
      (isPage && myFollowerRec?.status === 'pending') ||
      (!isPage && myGroupRec?.status === 'pending');

    const coverVisual = resolveCoverVisual(
      entity.coverDataUrl || (isPage ? 'preset:emerald' : 'preset:ocean')
    );
    const canPost = selectedPage
      ? isOwner || (selectedPage.allowMemberPosts && isMember)
      : isMember;
    const canReact = entity.allowReactions;
    const canComment = isPage
      ? Boolean(selectedPage?.allowComments)
      : selectedGroup?.allowComments !== false;
    const allowPolls = entity.allowPolls !== false;
    const allowEvents = entity.allowEvents !== false;
    const canSeePollsOrEvents =
      entity.visibility === 'public' || isMember;

    const pendingList = isPage
      ? pageFollowers.filter((f) => f.status === 'pending')
      : groupMembers.filter((m) => m.status === 'pending');

    const menuItems: ActionMenuItem[] = [
      {
        id: 'about-toggle',
        label: showAboutPanel ? 'Hide Banner & Info' : 'Show Banner & Info',
        icon: showAboutPanel ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />,
        toggleValue: showAboutPanel,
        onSelect: () => setShowAboutPanel((prev) => !prev),
      },
      {
        id: 'members',
        label: isPage ? 'Followers & Requests' : 'Members & Approvals',
        icon: <Users className="h-4 w-4 text-emerald-500" />,
        badgeText: String(
          isPage ? selectedPage!.followersCount : selectedGroup!.membersCount
        ),
        onSelect: () => setDetailSubView('members'),
      },
      {
        id: 'share',
        label: 'Copy Shareable Invite Link',
        icon: <Share2 className="h-4 w-4 text-sky-500" />,
        onSelect: () => void handleCopyShareLink(isPage ? 'page' : 'group', entity.id),
      },
    ];

    if (selectedGroup?.linkedChatId && onOpenChatRoom && isMember) {
      menuItems.push({
        id: 'linked-e2ee',
        label: 'Open Linked E2EE Chat Room',
        icon: <Lock className="h-4 w-4 text-emerald-500" />,
        onSelect: () => {
          onOpenChatRoom(selectedGroup.linkedChatId!);
          onClose();
        },
      });
    }

    if (isOwner || isAdmin) {
      menuItems.push(
        {
          id: 'insights',
          label: 'Insights & Analytics',
          icon: <BarChart3 className="h-4 w-4 text-sky-500" />,
          onSelect: () => setDetailSubView('insights'),
        },
        {
          id: 'edit-settings',
          label: 'Settings, Branding & Sliders',
          icon: <Settings2 className="h-4 w-4 text-emerald-500" />,
          onSelect: () =>
            selectedPage
              ? openPageSettingsEditor(selectedPage)
              : openGroupSettingsEditor(selectedGroup!),
        },
        {
          id: 'delete-entity',
          label: isPage ? 'Delete Page' : 'Delete Group',
          icon: <Trash2 className="h-4 w-4" />,
          danger: true,
          onSelect: async () => {
            if (isPage) {
              await deleteCommunityPage(entity.id);
              setPublicPages((prev) => prev.filter((p) => p.id !== entity.id));
              setSelectedPage(null);
            } else {
              await deleteCommunityGroup(entity.id);
              setPublicGroups((prev) => prev.filter((g) => g.id !== entity.id));
              setSelectedGroup(null);
            }
          },
        }
      );
    }

    if (entity.ownerId !== profile.uid && onReportTarget) {
      menuItems.push({
        id: 'report-entity',
        label: isPage ? 'Report Page' : 'Report Group',
        icon: <Flag className="h-4 w-4 text-rose-500" />,
        danger: true,
        onSelect: () =>
          onReportTarget({
            targetType: isPage ? 'page' : 'group',
            targetId: entity.id,
            targetTitle: entity.title,
            targetOwnerId: entity.ownerId,
            targetOwnerName: entity.ownerName,
          }),
      });
    }

    const itemTargetType: HiddenContentTargetType = isPage ? 'page_post' : 'group_message';
    const rawItems = isPage ? pagePosts : groupMessages;
    const baseVisibleItems = rawItems.filter((item) => {
      const aId = isPage
        ? (item as PagePost).authorId
        : (item as CommunityGroupMessage).senderId;
      if (blockedUidSet?.has(aId)) return false;
      if (activeHiddenKeySet?.has(`${itemTargetType}:${item.id}`)) return false;
      return true;
    });

    const filteredItems = baseVisibleItems.filter((item) => {
      if (detailSubView === 'polls_events') {
        if (item.kind !== 'poll' && item.kind !== 'event') return false;
      } else {
        if (feedTypeFilter === 'pinned' && !item.pinned) return false;
        if (feedTypeFilter === 'poll' && item.kind !== 'poll') return false;
        if (feedTypeFilter === 'event' && item.kind !== 'event') return false;
        if (feedTypeFilter === 'image' && !item.imageDataUrl) return false;
      }

      const q = feedSearch.trim().toLowerCase().replace(/^#+/, '');
      if (!q) return true;
      const authorName = isPage
        ? (item as PagePost).authorName
        : (item as CommunityGroupMessage).senderName;
      return (
        (item.text || '').toLowerCase().includes(q) ||
        (item.pollQuestion || '').toLowerCase().includes(q) ||
        (item.eventTitle || '').toLowerCase().includes(q) ||
        (item.topicTag || '').toLowerCase().includes(q) ||
        authorName.toLowerCase().includes(q)
      );
    });

    const pollsEventsCount = baseVisibleItems.filter(
      (i) => i.kind === 'poll' || i.kind === 'event'
    ).length;

    const entityInitials = entity.title
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');

    const filteredFollowers = pageFollowers.filter((f) => {
      if (memberRoleFilter === 'pending' && f.status !== 'pending') return false;
      if (memberRoleFilter === 'staff' && f.role === 'subscriber') return false;
      if (!memberSearch.trim()) return true;
      return f.displayName.toLowerCase().includes(memberSearch.trim().toLowerCase());
    });

    const filteredGroupMembers = groupMembers.filter((m) => {
      if (memberRoleFilter === 'pending' && m.status !== 'pending') return false;
      if (memberRoleFilter === 'staff' && m.role === 'member') return false;
      if (!memberSearch.trim()) return true;
      return m.displayName.toLowerCase().includes(memberSearch.trim().toLowerCase());
    });

    return (
      <div className="flex-1 flex flex-col min-h-0">
        {/* Sub-Header */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 shrink-0">
          <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedPage(null);
                  setSelectedGroup(null);
                  setDetailSubView('feed');
                  resetComposer();
                  setFeedSearch('');
                  setFeedTypeFilter('all');
                }}
                aria-label="Back to Pages and Groups directory"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>

              <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white font-bold text-xs flex items-center justify-center overflow-hidden shrink-0">
                {entity.avatarDataUrl ? (
                  <img
                    src={entity.avatarDataUrl}
                    alt={entity.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{entityInitials || 'CL'}</span>
                )}
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                    {entity.title}
                  </h3>
                  {entity.visibility === 'private' ? (
                    <Lock className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                  ) : (
                    <Globe className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {isPage && selectedPage?.handle ? `@${selectedPage.handle} · ` : ''}
                  <span>{entity.category} · </span>
                  <span className="font-mono tabular-nums">
                    {isPage
                      ? `${selectedPage!.followersCount} followers`
                      : `${selectedGroup!.membersCount}/${selectedGroup!.maxMembers} members`}
                  </span>
                  {entity.slowModeSec > 0 && (
                    <span className="font-mono tabular-nums"> · {entity.slowModeSec}s slow</span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!isOwner && (
                <button
                  type="button"
                  onClick={async () => {
                    setError(null);
                    try {
                      if (isPage && selectedPage) {
                        if (isMember || isPending) {
                          await unfollowOrLeavePage(selectedPage, profile.uid);
                          setStatusNote('Unfollowed page.');
                        } else {
                          const st = await followOrRequestPage(
                            selectedPage,
                            profile.uid,
                            profile.displayName,
                            true
                          );
                          setStatusNote(
                            st === 'pending'
                              ? 'Follow request sent to private page owner.'
                              : 'Following and subscribed to page updates.'
                          );
                        }
                      } else if (selectedGroup) {
                        if (isMember || isPending) {
                          await leaveCommunityGroup(selectedGroup, profile.uid);
                          setStatusNote('Left group.');
                        } else {
                          const st = await joinOrRequestCommunityGroup(
                            selectedGroup,
                            profile.uid,
                            profile.displayName
                          );
                          setStatusNote(
                            st === 'pending'
                              ? 'Join request submitted for approval.'
                              : 'Joined group!'
                          );
                        }
                      }
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Action failed.');
                    }
                  }}
                  className={`min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                    isMember
                      ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      : isPending
                      ? 'border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                      : 'bg-emerald-600 text-white hover:bg-emerald-500'
                  }`}
                >
                  {isMember ? (
                    <>
                      <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                      <span>{isPage ? 'Following' : 'Joined'}</span>
                    </>
                  ) : isPending ? (
                    <span>Requested</span>
                  ) : (
                    <>
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>
                        {isPage
                          ? entity.visibility === 'private'
                            ? 'Request'
                            : 'Follow'
                          : selectedGroup?.joinPolicy === 'open' && entity.visibility === 'public'
                          ? 'Join Group'
                          : 'Request Join'}
                      </span>
                    </>
                  )}
                </button>
              )}

              <ActionMenu
                ariaLabel="Page or group options menu"
                items={menuItems}
                trigger={<MoreVertical className="h-4 w-4" />}
                triggerClassName="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Sub-view Switcher */}
        <div className="px-4 sm:px-6 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E141C] shrink-0">
          <div className="max-w-5xl w-full mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setDetailSubView('feed')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
                  detailSubView === 'feed'
                    ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {isPage ? 'Updates Feed' : 'Group Chat'}
              </button>
              <button
                type="button"
                onClick={() => setDetailSubView('polls_events')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
                  detailSubView === 'polls_events'
                    ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Polls &amp; Events ({pollsEventsCount})
              </button>
              <button
                type="button"
                onClick={() => setDetailSubView('members')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
                  detailSubView === 'members'
                    ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <span>Members</span>
                {pendingList.length > 0 && isOwner && (
                  <span className="ml-1.5 font-mono text-[10px] text-amber-500">
                    ({pendingList.length} pending)
                  </span>
                )}
              </button>
              {isStaff && (
                <button
                  type="button"
                  onClick={() => setDetailSubView('insights')}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
                    detailSubView === 'insights'
                      ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Insights
                </button>
              )}
              {(isOwner || isAdmin) && (
                <button
                  type="button"
                  onClick={() =>
                    selectedPage
                      ? openPageSettingsEditor(selectedPage)
                      : openGroupSettingsEditor(selectedGroup!)
                  }
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer transition-colors shrink-0 ${
                    detailSubView === 'settings'
                      ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Settings
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowAboutPanel((prev) => !prev)}
              className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              {showAboutPanel ? 'Hide Info' : 'Show Info'}
              {showAboutPanel ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Collapsible Cover, Bio, Rules & Quick Info */}
        <AnimatePresence>
          {showAboutPanel && (detailSubView === 'feed' || detailSubView === 'polls_events') && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-b border-slate-200 dark:border-slate-800 shrink-0"
            >
              <div className="relative h-24 w-full bg-slate-900">
                {coverVisual.imageSrc ? (
                  <img
                    src={coverVisual.imageSrc}
                    alt={entity.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className={`h-full w-full ${coverVisual.gradientClass}`} />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                <div className="max-w-5xl mx-auto absolute inset-x-0 bottom-2.5 px-4 sm:px-6 flex items-end justify-between gap-2 text-white">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs text-slate-100 line-clamp-1">
                      {entity.description || `Managed by ${entity.ownerName}`}
                    </p>
                    <p className="text-[11px] text-slate-300 truncate flex items-center gap-2">
                      {entity.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-emerald-300" />
                          {entity.location}
                        </span>
                      )}
                      {isPage && (() => {
                        const safeSite = sanitizeSafeExternalUrl(selectedPage?.website);
                        if (!safeSite) return null;
                        return (
                          <a
                            href={safeSite}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-300 hover:underline"
                          >
                            <Link2 className="h-3 w-3" />
                            <span>Website</span>
                          </a>
                        );
                      })()}
                      {entity.tags && entity.tags.length > 0 && (
                        <span className="font-mono text-emerald-300">
                          {entity.tags.slice(0, 4).map((tg) => `#${tg}`).join(' ')}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isPage && selectedGroup?.inviteCode && (
                      <button
                        type="button"
                        onClick={() => void handleCopyInviteCode(selectedGroup.inviteCode!)}
                        className="min-h-[30px] px-2.5 rounded-lg bg-black/55 hover:bg-black/75 text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer"
                        title="Copy group invite code"
                      >
                        {copiedInviteCode ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <KeyRound className="h-3 w-3 text-emerald-300" />
                        )}
                        <span>{selectedGroup.inviteCode}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyShareLink(isPage ? 'page' : 'group', entity.id)}
                      className="min-h-[30px] px-2.5 rounded-lg bg-black/55 hover:bg-black/75 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                    >
                      {copiedShareLink ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>Invite Link</span>
                    </button>
                  </div>
                </div>
              </div>

              {(entity.welcomeNote || entity.rules) && (
                <div className="bg-slate-50/90 dark:bg-[#0E141C] px-4 sm:px-6 py-2">
                  <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
                    {entity.welcomeNote && (
                      <p className="text-slate-700 dark:text-slate-200 line-clamp-1 flex-1 min-w-[200px]">
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          Welcome:{' '}
                        </span>
                        {entity.welcomeNote}
                      </p>
                    )}
                    {entity.rules && (
                      <button
                        type="button"
                        onClick={() => setShowRulesInline((prev) => !prev)}
                        className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>{showRulesInline ? 'Hide Rules' : 'Community Rules'}</span>
                      </button>
                    )}
                  </div>
                  {showRulesInline && entity.rules && (
                    <div className="max-w-5xl mx-auto mt-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-3 text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                      {entity.rules}
                    </div>
                  )}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Body of Detail View */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4">
          <div className="max-w-5xl w-full mx-auto space-y-3">
            {error && (
              <p role="alert" className="rounded-xl bg-rose-500/10 border border-rose-500/20 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                {error}
              </p>
            )}
            {statusNote && (
              <p className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                {statusNote}
              </p>
            )}

            {detailSubView === 'insights' && isStaff ? (
              <CommunityInsightsPanel
                kind={isPage ? 'page' : 'group'}
                page={selectedPage}
                group={selectedGroup}
                posts={pagePosts}
                messages={groupMessages}
                followers={pageFollowers}
                members={groupMembers}
                onOpenSettings={() =>
                  selectedPage
                    ? openPageSettingsEditor(selectedPage)
                    : openGroupSettingsEditor(selectedGroup!)
                }
                onOpenMembers={() => setDetailSubView('members')}
              />
            ) : detailSubView === 'settings' && (isOwner || isAdmin) ? (
              <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-4">
                {/* Cover & Avatar Editor */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] overflow-hidden">
                  <input
                    ref={editCoverInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      void handleImagePick(file, 960, 0.72, 340000, setEditCover);
                    }}
                    className="hidden"
                  />
                  <input
                    ref={editAvatarInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      void handleImagePick(file, 320, 0.8, 190000, setEditAvatar);
                    }}
                    className="hidden"
                  />
                  <div className="relative h-24 w-full bg-slate-900">
                    {resolveCoverVisual(editCover).imageSrc ? (
                      <img
                        src={resolveCoverVisual(editCover).imageSrc!}
                        alt="Cover edit preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className={`h-full w-full ${resolveCoverVisual(editCover).gradientClass}`} />
                    )}
                    <button
                      type="button"
                      onClick={() => editCoverInputRef.current?.click()}
                      className="absolute top-2 right-2 min-h-[32px] px-2.5 rounded-lg bg-black/65 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>Change Cover</span>
                    </button>
                  </div>
                  <div className="p-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => editAvatarInputRef.current?.click()}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>{editAvatar ? 'Change Avatar' : 'Upload Avatar'}</span>
                      </button>
                      {editAvatar && (
                        <button
                          type="button"
                          onClick={() => setEditAvatar(null)}
                          className="text-xs text-rose-500 hover:underline cursor-pointer"
                        >
                          Remove Avatar
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {WALL_COVER_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setEditCover(preset.id)}
                          aria-label={`Select ${preset.label}`}
                          className={`h-5 w-5 rounded-full ${preset.className} cursor-pointer ${
                            editCover === preset.id ? 'ring-2 ring-emerald-500 scale-110' : ''
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Title
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-sm"
                    />
                  </div>
                  {isPage ? (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Page @handle
                      </label>
                      <input
                        type="text"
                        maxLength={24}
                        value={editHandle}
                        onChange={(e) =>
                          setEditHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                        }
                        placeholder="optional_handle"
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-sm font-mono"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Join Policy
                      </label>
                      <select
                        value={editJoinPolicy}
                        onChange={(e) => setEditJoinPolicy(e.target.value as GroupJoinPolicy)}
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-sm"
                      >
                        <option value="open">Open (Instant Join)</option>
                        <option value="approval">Approval Required</option>
                        <option value="invite_only">Invite Only</option>
                      </select>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Visibility
                    </label>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14]">
                      {(['public', 'private'] as const).map((vis) => (
                        <button
                          key={vis}
                          type="button"
                          onClick={() => setEditVisibility(vis)}
                          className={`min-h-[36px] rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                            editVisibility === vis
                              ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500'
                          }`}
                        >
                          {vis}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Category
                    </label>
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value)}
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-sm"
                    >
                      {(isPage ? PAGE_CATEGORIES : GROUP_CATEGORIES).map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Location
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={editLocation}
                      onChange={(e) => setEditLocation(e.target.value)}
                      placeholder="City or region"
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-sm"
                    />
                  </div>
                  {isPage ? (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Website (https://)
                      </label>
                      <input
                        type="url"
                        maxLength={200}
                        value={editWebsite}
                        onChange={(e) => setEditWebsite(e.target.value)}
                        placeholder="https://..."
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-sm"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Group Invite Code
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          maxLength={16}
                          value={editInviteCode}
                          onChange={(e) =>
                            setEditInviteCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                          }
                          className="flex-1 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-sm font-mono uppercase"
                        />
                        <button
                          type="button"
                          onClick={() => setEditInviteCode(generateCommunityInviteCode())}
                          className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold cursor-pointer"
                        >
                          New
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Topic Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={editTagsText}
                    onChange={(e) => setEditTagsText(e.target.value)}
                    placeholder="news, events, releases"
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-3 text-sm resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Welcome Greeting
                    </label>
                    <input
                      type="text"
                      maxLength={400}
                      value={editWelcomeNote}
                      onChange={(e) => setEditWelcomeNote(e.target.value)}
                      placeholder="Pinned greeting for visitors..."
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Community Rules
                    </label>
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={editRules}
                      onChange={(e) => setEditRules(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-2.5 text-xs resize-none"
                    />
                  </div>
                </div>

                {/* Sliders */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-3.5 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <Sliders className="h-3.5 w-3.5 text-emerald-500" />
                    <span>Moderation &amp; Capacity Sliders</span>
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Slow-Mode Cooldown Slider
                      </span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {editSlowModeSec === 0 ? 'Off' : `${editSlowModeSec}s`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      step={5}
                      value={editSlowModeSec}
                      onChange={(e) => setEditSlowModeSec(Number(e.target.value))}
                      className="w-full accent-emerald-600 cursor-pointer"
                    />
                  </div>

                  {!isPage && (
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          Max Group Members Slider
                        </span>
                        <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {editMaxMembers}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={100}
                        step={5}
                        value={editMaxMembers}
                        onChange={(e) => setEditMaxMembers(Number(e.target.value))}
                        className="w-full accent-emerald-600 cursor-pointer"
                      />
                    </div>
                  )}
                </div>

                {/* Toggles */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-3.5 space-y-2.5">
                  <label className="flex items-center justify-between text-xs cursor-pointer">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Allow Animated Emoji Reactions
                    </span>
                    <input
                      type="checkbox"
                      checked={editAllowReactions}
                      onChange={(e) => setEditAllowReactions(e.target.checked)}
                      className="h-4 w-4 accent-emerald-600"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs cursor-pointer">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Allow Threaded Comments &amp; Replies
                    </span>
                    <input
                      type="checkbox"
                      checked={editAllowComments}
                      onChange={(e) => setEditAllowComments(e.target.checked)}
                      className="h-4 w-4 accent-emerald-600"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs cursor-pointer">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Allow Interactive Polls
                    </span>
                    <input
                      type="checkbox"
                      checked={editAllowPolls}
                      onChange={(e) => setEditAllowPolls(e.target.checked)}
                      className="h-4 w-4 accent-emerald-600"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs cursor-pointer">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Allow Events &amp; RSVPs
                    </span>
                    <input
                      type="checkbox"
                      checked={editAllowEvents}
                      onChange={(e) => setEditAllowEvents(e.target.checked)}
                      className="h-4 w-4 accent-emerald-600"
                    />
                  </label>

                  {isPage ? (
                    <label className="flex items-center justify-between text-xs cursor-pointer">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Allow Follower Updates &amp; Posts
                      </span>
                      <input
                        type="checkbox"
                        checked={editAllowMemberPosts}
                        onChange={(e) => setEditAllowMemberPosts(e.target.checked)}
                        className="h-4 w-4 accent-emerald-600"
                      />
                    </label>
                  ) : (
                    <>
                      <label className="flex items-center justify-between text-xs cursor-pointer">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          Allow Photo Sharing in Group
                        </span>
                        <input
                          type="checkbox"
                          checked={editAllowMediaSharing}
                          onChange={(e) => setEditAllowMediaSharing(e.target.checked)}
                          className="h-4 w-4 accent-emerald-600"
                        />
                      </label>
                      <label className="flex items-center justify-between text-xs cursor-pointer">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          Allow Members to Invite Others
                        </span>
                        <input
                          type="checkbox"
                          checked={editAllowMemberInvites}
                          onChange={(e) => setEditAllowMemberInvites(e.target.checked)}
                          className="h-4 w-4 accent-emerald-600"
                        />
                      </label>
                    </>
                  )}
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailSubView('feed')}
                    className="min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="min-h-[40px] px-5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 cursor-pointer"
                  >
                    Save Settings
                  </button>
                </div>
              </form>
            ) : detailSubView === 'members' ? (
              <div className="space-y-4">
                {!isPage && selectedGroup?.inviteCode && (
                  <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <KeyRound className="h-3.5 w-3.5 text-emerald-500" />
                        <span>Group Invite Code: </span>
                        <span className="font-mono text-emerald-600 dark:text-emerald-400">
                          {selectedGroup.inviteCode}
                        </span>
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Share this code or invite link so friends can find and join quickly.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyInviteCode(selectedGroup.inviteCode!)}
                        className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-semibold cursor-pointer"
                      >
                        {copiedInviteCode ? 'Copied Code' : 'Copy Code'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyShareLink('group', selectedGroup.id)}
                        className="min-h-[34px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Copy Link
                      </button>
                    </div>
                  </div>
                )}

                {isOwner && (
                  <div className="space-y-2">
                    <form onSubmit={(e) => void handleInviteByLookup(e)} className="flex gap-2">
                      <input
                        type="text"
                        value={inviteQuery}
                        onChange={(e) => setInviteQuery(e.target.value)}
                        placeholder="Invite by @username, mobile number, email, or UID..."
                        className="flex-1 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs"
                      />
                      <button
                        type="submit"
                        className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 cursor-pointer"
                      >
                        Invite
                      </button>
                    </form>
                    {inviteQuery.trim().length >= 2 && (
                      <div className="flex flex-wrap gap-1.5">
                        {savedContacts
                          .filter(
                            (c) =>
                              !entity.memberUids.includes(c.contactUid) &&
                              (c.displayName
                                .toLowerCase()
                                .includes(inviteQuery.trim().toLowerCase()) ||
                                (c.phoneNumber || '').includes(inviteQuery.trim()))
                          )
                          .slice(0, 5)
                          .map((c) => (
                            <button
                              key={c.contactUid}
                              type="button"
                              onClick={async () => {
                                const entry = await lookupUserByEmailOrUid(c.contactUid, {
                                  viewerUid: profile.uid,
                                  bypassPrivacy: true,
                                });
                                if (!entry) return;
                                if (selectedPage) {
                                  await inviteUserToPage(selectedPage, entry);
                                  setSelectedPage({
                                    ...selectedPage,
                                    memberUids: Array.from(
                                      new Set([...selectedPage.memberUids, entry.uid])
                                    ),
                                  });
                                  setStatusNote(`Invited ${entry.displayName}.`);
                                } else if (selectedGroup) {
                                  await inviteUserToCommunityGroup(selectedGroup, entry);
                                  setSelectedGroup({
                                    ...selectedGroup,
                                    memberUids: Array.from(
                                      new Set([...selectedGroup.memberUids, entry.uid])
                                    ),
                                  });
                                  setStatusNote(`Added ${entry.displayName}.`);
                                }
                                setInviteQuery('');
                              }}
                              className="min-h-[30px] px-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                            >
                              + Invite {c.displayName}
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Member Search & Role Filter */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Search members..."
                      className="w-full min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-8 pr-3 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14]">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'pending', label: `Pending (${pendingList.length})` },
                        { id: 'staff', label: 'Staff' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setMemberRoleFilter(f.id)}
                        className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          memberRoleFilter === f.id
                            ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-500'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {isPage ? (
                  <div className="space-y-2">
                    {filteredFollowers.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center">
                        No followers match this filter.
                      </p>
                    ) : (
                      filteredFollowers.map((f) => (
                        <div
                          key={f.uid}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenUserProfile?.(f.uid)}
                            className="min-w-0 text-left cursor-pointer"
                          >
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate hover:text-emerald-500">
                              {f.displayName}
                            </p>
                            <p className="text-[11px] text-slate-500 capitalize">
                              {f.role} · {f.status}
                            </p>
                          </button>
                          {isOwner && f.uid !== entity.ownerId && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              {f.status === 'pending' ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void approveOrPromotePageFollower(
                                      selectedPage!,
                                      f.uid,
                                      'active',
                                      'subscriber'
                                    )
                                  }
                                  className="min-h-[30px] px-2.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Approve
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void approveOrPromotePageFollower(
                                      selectedPage!,
                                      f.uid,
                                      'active',
                                      f.role === 'moderator' ? 'subscriber' : 'moderator'
                                    )
                                  }
                                  className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium cursor-pointer"
                                >
                                  {f.role === 'moderator' ? 'Demote' : 'Make Mod'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  void approveOrPromotePageFollower(selectedPage!, f.uid, 'remove')
                                }
                                className="min-h-[30px] px-2 rounded-lg text-[11px] text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredGroupMembers.length === 0 ? (
                      <p className="text-xs text-slate-500 py-4 text-center">
                        No group members match this filter.
                      </p>
                    ) : (
                      filteredGroupMembers.map((m) => (
                        <div
                          key={m.uid}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 py-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenUserProfile?.(m.uid)}
                            className="min-w-0 text-left cursor-pointer"
                          >
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate hover:text-emerald-500">
                              {m.displayName}
                            </p>
                            <p className="text-[11px] text-slate-500 capitalize">
                              {m.role} · {m.status}
                            </p>
                          </button>
                          {isOwner && m.uid !== entity.ownerId && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              {m.status === 'pending' ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void approveOrPromoteGroupMember(selectedGroup!, m.uid, 'approve')
                                  }
                                  className="min-h-[30px] px-2.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Approve
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void approveOrPromoteGroupMember(
                                      selectedGroup!,
                                      m.uid,
                                      m.role === 'admin' ? 'member' : 'admin'
                                    )
                                  }
                                  className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium cursor-pointer"
                                >
                                  {m.role === 'admin' ? 'Set Member' : 'Make Admin'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  void approveOrPromoteGroupMember(selectedGroup!, m.uid, 'remove')
                                }
                                className="min-h-[30px] px-2 rounded-lg text-[11px] text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            ) : !isMember && entity.visibility === 'private' ? (
              <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
                <Lock className="h-8 w-8 text-amber-500 mx-auto" />
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Private {isPage ? 'Page' : 'Group'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                  Posts, polls, events, and member updates are restricted to approved members.
                  Request access above to join.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {/* In-Feed Search & Filter Bar */}
                {detailSubView === 'feed' && baseVisibleItems.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[160px]">
                      <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={feedSearch}
                        onChange={(e) => setFeedSearch(e.target.value)}
                        placeholder="Search updates, polls, #tags..."
                        className="w-full min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-8 pr-3 text-xs"
                      />
                    </div>
                    <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'pinned', label: 'Pinned' },
                          { id: 'poll', label: 'Polls' },
                          { id: 'event', label: 'Events' },
                          { id: 'image', label: 'Photos' },
                        ] as const
                      ).map((flt) => (
                        <button
                          key={flt.id}
                          type="button"
                          onClick={() => setFeedTypeFilter(flt.id)}
                          className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors shrink-0 ${
                            feedTypeFilter === flt.id
                              ? 'bg-emerald-600 text-white'
                              : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {flt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {filteredItems.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-2.5">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {detailSubView === 'polls_events'
                        ? 'No polls or events published here yet.'
                        : feedSearch || feedTypeFilter !== 'all'
                        ? 'No updates matched your search or filter.'
                        : isPage
                        ? 'No updates published on this page yet.'
                        : 'No messages in this group yet. Start the conversation below!'}
                    </p>
                    {detailSubView === 'polls_events' && canPost && (allowPolls || allowEvents) && (
                      <div className="flex items-center justify-center gap-2">
                        {allowPolls && (
                          <button
                            type="button"
                            onClick={() => setComposerMode('poll')}
                            className="min-h-[34px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                          >
                            <BarChart3 className="h-3.5 w-3.5" />
                            <span>Create Poll</span>
                          </button>
                        )}
                        {allowEvents && (
                          <button
                            type="button"
                            onClick={() => setComposerMode('event')}
                            className="min-h-[34px] px-3 rounded-xl border border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                          >
                            <Calendar className="h-3.5 w-3.5" />
                            <span>Create Event</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  filteredItems.map((item) => {
                    const authorId = isPage
                      ? (item as PagePost).authorId
                      : (item as CommunityGroupMessage).senderId;
                    const authorName = isPage
                      ? (item as PagePost).authorName
                      : (item as CommunityGroupMessage).senderName;
                    const isOwnItem = authorId === profile.uid;
                    const canManageItem = isOwnItem || isOwner || isAdmin;
                    const reactionEntries = item.reactions
                      ? Object.entries(item.reactions).filter(([, uids]) => uids && uids.length > 0)
                      : [];
                    const itemModerationMenu: ActionMenuItem[] = !isOwnItem
                      ? [
                          ...(onHideCommunityItem
                            ? [
                                {
                                  id: 'hide-item-timed',
                                  label: 'Hide for Limited Time',
                                  sublabel: '1h, 24h, 7d, 30d, or custom hours',
                                  icon: <Clock className="h-4 w-4 text-amber-500" />,
                                  onSelect: () =>
                                    setHideBarItemId((prev) =>
                                      prev === item.id ? null : item.id
                                    ),
                                } as ActionMenuItem,
                                {
                                  id: 'hide-item-forever',
                                  label: 'Hide Forever',
                                  icon: <EyeOff className="h-4 w-4 text-slate-500" />,
                                  onSelect: () => {
                                    onHideCommunityItem({
                                      targetType: itemTargetType,
                                      targetId: item.id,
                                      parentId: entity.id,
                                      authorId,
                                      authorName,
                                      previewText: (item.text || 'Photo update').slice(0, 120),
                                      durationMode: 'forever',
                                    });
                                    setStatusNote('Item hidden forever.');
                                  },
                                } as ActionMenuItem,
                              ]
                            : []),
                          ...(onReportTarget
                            ? [
                                {
                                  id: 'report-item',
                                  label: isPage ? 'Report Page Post' : 'Report Group Message',
                                  icon: <Flag className="h-4 w-4 text-rose-500" />,
                                  danger: true,
                                  onSelect: () =>
                                    onReportTarget({
                                      targetType: itemTargetType,
                                      targetId: item.id,
                                      parentId: entity.id,
                                      targetTitle: (
                                        item.text || `${entity.title} update`
                                      ).slice(0, 120),
                                      targetOwnerId: authorId,
                                      targetOwnerName: authorName,
                                      hideTargetType: itemTargetType,
                                    }),
                                } as ActionMenuItem,
                              ]
                            : []),
                          ...(onBlockUser
                            ? [
                                {
                                  id: 'block-item-author',
                                  label: `Block ${authorName}`,
                                  icon: <Ban className="h-4 w-4 text-rose-500" />,
                                  danger: true,
                                  onSelect: () => {
                                    onBlockUser(authorId, authorName);
                                    setStatusNote(`Blocked ${authorName}.`);
                                  },
                                } as ActionMenuItem,
                              ]
                            : []),
                        ]
                      : [];

                    const threadOpen = Boolean(expandedThreadIds[item.id]);
                    const isEditing = editingItemId === item.id;

                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B0F14]/90 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={() => onOpenUserProfile?.(authorId)}
                              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline truncate cursor-pointer"
                            >
                              {authorName}
                            </button>
                            {item.topicTag && (
                              <button
                                type="button"
                                onClick={() => setFeedSearch(`#${item.topicTag}`)}
                                className="text-[11px] font-mono text-sky-600 dark:text-sky-400 hover:underline cursor-pointer shrink-0"
                              >
                                #{item.topicTag}
                              </button>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 shrink-0">
                            {item.pinned && <Pin className="h-3 w-3 text-amber-500" />}
                            {(item.editCount || 0) > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedEditHistoryIds((prev) => ({
                                    ...prev,
                                    [item.id]: !prev[item.id],
                                  }))
                                }
                                title="View edit count & history"
                                className="inline-flex items-center gap-0.5 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                              >
                                <Clock className="h-2.5 w-2.5" />
                                <span>Edited {item.editCount}×</span>
                              </button>
                            )}
                            <span className="font-mono tabular-nums">
                              {formatTimestamp(item.createdAt?.toMillis?.())}
                            </span>
                            {itemModerationMenu.length > 0 && (
                              <ActionMenu
                                ariaLabel="Post safety options"
                                title="Hide, report, or block author"
                                items={itemModerationMenu}
                                trigger={<MoreVertical className="h-3.5 w-3.5" />}
                                triggerClassName="min-h-[28px] min-w-[28px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                              />
                            )}
                          </div>
                        </div>

                        {expandedEditHistoryIds[item.id] && (item.editCount || 0) > 0 && (
                          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-2.5 space-y-1 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                                Edited {item.editCount} time{item.editCount === 1 ? '' : 's'}
                                {item.lastEditedAtMs
                                  ? ` · Last edited ${formatTimestamp(item.lastEditedAtMs)}`
                                  : ''}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedEditHistoryIds((prev) => ({
                                    ...prev,
                                    [item.id]: false,
                                  }))
                                }
                                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                              >
                                Hide
                              </button>
                            </div>
                            {item.editHistory && item.editHistory.length > 0 && (
                              <div className="space-y-1 pt-1 border-t border-amber-500/20">
                                {item.editHistory
                                  .slice()
                                  .reverse()
                                  .map((rev, idx) => (
                                    <div
                                      key={`${rev.editedAtMs}-${idx}`}
                                      className="rounded-lg bg-white/75 dark:bg-[#131922]/85 px-2 py-1 text-[11px]"
                                    >
                                      <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                        Previous ({formatTimestamp(rev.editedAtMs)})
                                      </p>
                                      <p dir="auto" className="text-slate-700 dark:text-slate-200">
                                        {rev.text}
                                      </p>
                                    </div>
                                  ))}
                              </div>
                            )}
                          </div>
                        )}

                        {item.replyToId && item.replyToAuthor && (
                          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-2.5 py-1.5 text-[11px]">
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              Replying to {item.replyToAuthor}:{' '}
                            </span>
                            <span className="text-slate-600 dark:text-slate-300">
                              {item.replyToSnippet}
                            </span>
                          </div>
                        )}

                        {hideBarItemId === item.id && onHideCommunityItem && (
                          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                Hide for how long?
                              </span>
                              <button
                                type="button"
                                onClick={() => setHideBarItemId(null)}
                                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {(
                                [
                                  { mode: '1h', label: '1h' },
                                  { mode: '24h', label: '24h' },
                                  { mode: '7d', label: '7d' },
                                  { mode: '30d', label: '30d' },
                                  { mode: 'forever', label: 'Forever' },
                                ] as { mode: HideDurationMode; label: string }[]
                              ).map((opt) => (
                                <button
                                  key={opt.mode}
                                  type="button"
                                  onClick={() => {
                                    onHideCommunityItem({
                                      targetType: itemTargetType,
                                      targetId: item.id,
                                      parentId: entity.id,
                                      authorId,
                                      authorName,
                                      previewText: (item.text || 'Photo update').slice(0, 120),
                                      durationMode: opt.mode,
                                    });
                                    setHideBarItemId(null);
                                    setStatusNote(`Hidden (${opt.label}).`);
                                  }}
                                  className={`min-h-[28px] px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                                    opt.mode === 'forever'
                                      ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                                      : 'border-amber-500/30 bg-white dark:bg-[#131922] text-slate-800 dark:text-slate-200'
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
                                  aria-label="Custom hide hours"
                                  className="w-14 min-h-[28px] rounded-lg border border-amber-500/30 bg-white dark:bg-[#131922] px-1.5 text-[11px] font-mono text-slate-800 dark:text-slate-200"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    onHideCommunityItem({
                                      targetType: itemTargetType,
                                      targetId: item.id,
                                      parentId: entity.id,
                                      authorId,
                                      authorName,
                                      previewText: (item.text || 'Photo update').slice(0, 120),
                                      durationMode: 'custom',
                                      customHours: customHideHours,
                                    });
                                    setHideBarItemId(null);
                                    setStatusNote(`Hidden for ${customHideHours}h.`);
                                  }}
                                  className="min-h-[28px] px-2 rounded-lg bg-amber-600 text-[11px] font-semibold text-white cursor-pointer"
                                >
                                  h Hide
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        {item.imageDataUrl && (
                          <img
                            src={item.imageDataUrl}
                            alt="Attachment"
                            referrerPolicy="no-referrer"
                            className="max-h-64 w-auto rounded-xl object-cover"
                          />
                        )}

                        {/* Poll Card */}
                        {item.kind === 'poll' && item.pollQuestion && item.pollOptions && (
                          <PollCard
                            kind={isPage ? 'page' : 'group'}
                            parentId={entity.id}
                            itemId={item.id}
                            uid={profile.uid}
                            question={item.pollQuestion}
                            options={item.pollOptions}
                            votes={item.pollVotes}
                            multiple={item.pollMultiple}
                            canVote={canSeePollsOrEvents}
                          />
                        )}

                        {/* Event Card */}
                        {item.kind === 'event' && item.eventTitle && item.eventDateMs && (
                          <EventCard
                            kind={isPage ? 'page' : 'group'}
                            parentId={entity.id}
                            itemId={item.id}
                            uid={profile.uid}
                            locale={locale}
                            title={item.eventTitle}
                            dateMs={item.eventDateMs}
                            location={item.eventLocation}
                            rsvps={item.eventRsvps}
                            canRsvp={canSeePollsOrEvents}
                          />
                        )}

                        {isEditing ? (
                          <div className="space-y-2 rounded-xl border border-emerald-500/40 bg-white dark:bg-[#131922] p-2.5">
                            <input
                              ref={editItemImageInputRef}
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                void handleImagePick(file, 1024, 0.8, 360000, (url) =>
                                  setEditingItemImage(url)
                                );
                              }}
                              className="hidden"
                            />
                            <textarea
                              rows={2}
                              dir="auto"
                              maxLength={2000}
                              value={editingItemText}
                              onChange={(e) => setEditingItemText(e.target.value)}
                              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] p-2 text-xs"
                            />
                            {editingItemImage && (
                              <div className="relative inline-block rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
                                <img
                                  src={editingItemImage}
                                  alt="Edited attachment"
                                  className="max-h-36 w-auto object-cover"
                                />
                                <button
                                  type="button"
                                  onClick={() => setEditingItemImage(null)}
                                  aria-label="Remove photo"
                                  className="absolute top-1 right-1 h-6 w-6 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-rose-600 cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <input
                                  type="text"
                                  maxLength={32}
                                  value={editingItemTag}
                                  onChange={(e) => setEditingItemTag(e.target.value)}
                                  placeholder="#topicTag (optional)"
                                  className="min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-2.5 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => editItemImageInputRef.current?.click()}
                                  className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <ImageIcon className="h-3.5 w-3.5" />
                                  <span>{editingItemImage ? 'Replace Photo' : 'Add Photo'}</span>
                                </button>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingItemId(null)}
                                  className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!editingItemText.trim() && !editingItemImage) return;
                                    const safeText =
                                      editingItemText.trim() || 'Shared a photo update';
                                    if (isPage) {
                                      await editPagePost(entity.id, item.id, {
                                        text: safeText,
                                        topicTag: editingItemTag || null,
                                        imageDataUrl: editingItemImage,
                                      });
                                    } else {
                                      await editCommunityGroupMessage(entity.id, item.id, {
                                        text: safeText,
                                        topicTag: editingItemTag || null,
                                        imageDataUrl: editingItemImage,
                                      });
                                    }
                                    setEditingItemId(null);
                                    setStatusNote('Update edited & revision count saved.');
                                  }}
                                  className="min-h-[30px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Save
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          item.text &&
                          item.text !== item.pollQuestion &&
                          item.text !== item.eventTitle &&
                          (() => {
                            const tx = translatedItems[item.id];
                            const showTx = Boolean(tx && !tx.showOriginal);
                            return (
                              <div className="space-y-1">
                                <p
                                  dir="auto"
                                  className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words"
                                >
                                  {showTx ? tx!.text : item.text}
                                </p>
                                {tx && (
                                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                                    <Languages className="h-3 w-3" />
                                    <span>
                                      {showTx
                                        ? `${t('translatedFrom')} ${tx.detectedLang}`
                                        : tx.detectedLang}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleTranslateCommunityItem(item.id, item.text!)
                                      }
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

                        {/* Animated Emoji Reactions + Action Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {reactionEntries.length > 0 && (
                              <AnimatedEmojiReactionsBar
                                reactions={item.reactions}
                                currentUserId={profile.uid}
                                disabled={!canReact}
                                compact
                                animationsEnabled={animatedReactionsEnabled}
                                onToggleReaction={(emoji) =>
                                  handleReactionTap(
                                    isPage ? 'page' : 'group',
                                    entity.id,
                                    item.id,
                                    emoji
                                  )
                                }
                              />
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1">
                            {canComment && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedThreadIds((prev) => ({
                                    ...prev,
                                    [item.id]: !prev[item.id],
                                  }))
                                }
                                aria-label="Comments thread"
                                title="Comments thread"
                                className={`px-2 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                  threadOpen
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : 'text-slate-500 hover:text-emerald-500'
                                }`}
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                                <span className="font-mono tabular-nums">
                                  {item.commentsCount || 0}
                                </span>
                              </button>
                            )}

                            {canPost && (
                              <button
                                type="button"
                                onClick={() => {
                                  setComposerMode('text');
                                  setReplyingItem({
                                    id: item.id,
                                    authorName,
                                    snippet: (
                                      item.pollQuestion ||
                                      item.eventTitle ||
                                      item.text ||
                                      'Photo update'
                                    ).slice(0, 60),
                                  });
                                }}
                                aria-label="Quote reply"
                                title="Quote reply"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-500 cursor-pointer"
                              >
                                <Reply className="h-3.5 w-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                toggleSaveCommunityItem({
                                  id: item.id,
                                  kind: isPage ? 'page' : 'group',
                                  parentId: entity.id,
                                  parentTitle: entity.title,
                                  authorName,
                                  preview: (
                                    item.pollQuestion ||
                                    item.eventTitle ||
                                    item.text ||
                                    'Photo update'
                                  ).slice(0, 120),
                                })
                              }
                              aria-label="Save"
                              title={savedItemIdSet.has(item.id) ? 'Saved' : 'Save'}
                              className={`p-1.5 rounded-lg cursor-pointer ${
                                savedItemIdSet.has(item.id)
                                  ? 'text-amber-500'
                                  : 'text-slate-400 hover:text-amber-500'
                              }`}
                            >
                              <Bookmark className="h-3.5 w-3.5" />
                            </button>

                            {item.text && (
                              <button
                                type="button"
                                disabled={Boolean(translatingItemIds[item.id])}
                                onClick={() =>
                                  void handleTranslateCommunityItem(item.id, item.text!)
                                }
                                aria-label={t('translate')}
                                title={t('translate')}
                                className={`p-1.5 rounded-lg cursor-pointer ${
                                  translatedItems[item.id] && !translatedItems[item.id].showOriginal
                                    ? 'text-emerald-500'
                                    : 'text-slate-400 hover:text-emerald-500'
                                }`}
                              >
                                <Languages className="h-3.5 w-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                void handleShareCommunityItem(
                                  entity.title,
                                  authorName,
                                  item.text || 'Photo update'
                                )
                              }
                              aria-label="Share"
                              title="Share"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-sky-500 cursor-pointer"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                            </button>

                            {onForwardToChat && (
                              <button
                                type="button"
                                onClick={() =>
                                  onForwardToChat({
                                    senderName: `${authorName} (${entity.title})`,
                                    kind: item.imageDataUrl ? 'image' : 'text',
                                    text: `[${entity.title}]\n${item.text || 'Shared photo'}`,
                                    mediaDataUrl: item.imageDataUrl,
                                    mediaName: item.imageDataUrl
                                      ? `community-${item.id.slice(0, 8)}.jpg`
                                      : undefined,
                                  })
                                }
                                aria-label="Forward to encrypted chat"
                                title="Forward to encrypted chat"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-500 cursor-pointer"
                              >
                                <Forward className="h-3.5 w-3.5" />
                              </button>
                            )}

                            {canReact && (
                              <button
                                type="button"
                                onClick={() =>
                                  setReactionPickerId((prev) =>
                                    prev === item.id ? null : item.id
                                  )
                                }
                                aria-label="React with animated emoji"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-500 cursor-pointer"
                              >
                                <SmilePlus className="h-3.5 w-3.5" />
                              </button>
                            )}

                            {canManageItem && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingItemId(item.id);
                                  setEditingItemText(item.text || '');
                                  setEditingItemTag(item.topicTag || '');
                                  setEditingItemImage(item.imageDataUrl || null);
                                }}
                                aria-label="Edit text"
                                title="Edit"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-sky-500 cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                            )}

                            {(isOwner || isAdmin) && (
                              <button
                                type="button"
                                onClick={() =>
                                  isPage
                                    ? void togglePinPagePost(entity.id, item.id, !item.pinned)
                                    : void togglePinCommunityGroupMessage(
                                        entity.id,
                                        item.id,
                                        !item.pinned
                                      )
                                }
                                aria-label={item.pinned ? 'Unpin' : 'Pin'}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-amber-500 cursor-pointer"
                              >
                                {item.pinned ? (
                                  <PinOff className="h-3.5 w-3.5" />
                                ) : (
                                  <Pin className="h-3.5 w-3.5" />
                                )}
                              </button>
                            )}

                            {canManageItem && (
                              <button
                                type="button"
                                onClick={() =>
                                  isPage
                                    ? void deletePagePost(entity.id, item.id)
                                    : void deleteCommunityGroupMessage(entity.id, item.id)
                                }
                                aria-label="Delete"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <AnimatePresence>
                          {reactionPickerId === item.id && (
                            <AnimatedEmojiPickerTray
                              reactions={item.reactions}
                              currentUserId={profile.uid}
                              animationsEnabled={animatedReactionsEnabled}
                              onSelectEmoji={(emoji) =>
                                handleReactionTap(
                                  isPage ? 'page' : 'group',
                                  entity.id,
                                  item.id,
                                  emoji
                                )
                              }
                            />
                          )}
                        </AnimatePresence>

                        {threadOpen && (
                          <CommunityCommentThread
                            kind={isPage ? 'page' : 'group'}
                            parentId={entity.id}
                            targetId={item.id}
                            communityOwnerId={entity.ownerId}
                            isPublic={entity.visibility === 'public'}
                            communityMemberUids={entity.memberUids}
                            currentUid={profile.uid}
                            currentDisplayName={profile.displayName}
                            canComment={canComment && canSeePollsOrEvents}
                            isOwnerOrAdmin={isStaff}
                            locale={locale}
                          />
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>

        {/* Rich Composer */}
        {(detailSubView === 'feed' || detailSubView === 'polls_events') && canPost && (
          <form
            onSubmit={(e) => void handlePublishUpdate(e)}
            className="px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0E141C] shrink-0"
          >
            <div className="max-w-5xl w-full mx-auto space-y-2">
              {/* Composer Toolbar: Mode Switcher + Topic Tag + Pin + Slow-mode */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setComposerMode('text')}
                    className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      composerMode === 'text'
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {isPage ? 'Post' : 'Message'}
                  </button>
                  {allowPolls && (
                    <button
                      type="button"
                      onClick={() => setComposerMode('poll')}
                      className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        composerMode === 'poll'
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <BarChart3 className="h-3 w-3" />
                      <span>Poll</span>
                    </button>
                  )}
                  {allowEvents && (
                    <button
                      type="button"
                      onClick={() => setComposerMode('event')}
                      className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        composerMode === 'event'
                          ? 'bg-sky-600 text-white'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Calendar className="h-3 w-3" />
                      <span>Event</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <Hash className="h-3 w-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      maxLength={28}
                      value={composerTag}
                      onChange={(e) => setComposerTag(e.target.value)}
                      placeholder="topic"
                      className="w-24 sm:w-28 min-h-[28px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] pl-6 pr-2 text-[11px]"
                    />
                  </div>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => setComposerPinNow((prev) => !prev)}
                      className={`min-h-[28px] px-2 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        composerPinNow
                          ? 'border border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                          : 'border border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      <Pin className="h-3 w-3" />
                      <span>Pin</span>
                    </button>
                  )}
                  {slowModeRemainingSec > 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-amber-500">
                      Wait {slowModeRemainingSec}s
                    </span>
                  )}
                </div>
              </div>

              {replyingItem && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-emerald-700 dark:text-emerald-300 truncate">
                      Replying to {replyingItem.authorName}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {replyingItem.snippet}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReplyingItem(null)}
                    aria-label="Cancel reply"
                    className="text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {composerMode === 'poll' ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-3 space-y-2">
                  <input
                    type="text"
                    dir="auto"
                    maxLength={200}
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Ask a poll question..."
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-sm font-medium"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {pollOptions.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-1">
                        <input
                          type="text"
                          dir="auto"
                          maxLength={100}
                          value={opt}
                          onChange={(e) =>
                            setPollOptions((prev) =>
                              prev.map((v, i) => (i === idx ? e.target.value : v))
                            )
                          }
                          placeholder={`Option ${idx + 1}`}
                          className="flex-1 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-2.5 text-xs"
                        />
                        {pollOptions.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label="Remove option"
                            className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-3">
                      {pollOptions.length < 6 && (
                        <button
                          type="button"
                          onClick={() => setPollOptions((prev) => [...prev, ''])}
                          className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          + Add Option
                        </button>
                      )}
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={pollMultiple}
                          onChange={(e) => setPollMultiple(e.target.checked)}
                          className="h-3.5 w-3.5 accent-emerald-600"
                        />
                        <span>Allow multiple</span>
                      </label>
                    </div>
                    <button
                      type="submit"
                      disabled={sendingPost || slowModeRemainingSec > 0}
                      className="min-h-[36px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
                    >
                      Publish Poll
                    </button>
                  </div>
                </div>
              ) : composerMode === 'event' ? (
                <div className="rounded-xl border border-sky-500/30 bg-white dark:bg-[#131922] p-3 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      dir="auto"
                      maxLength={120}
                      value={eventTitle}
                      onChange={(e) => setEventTitle(e.target.value)}
                      placeholder="Event title..."
                      className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-medium"
                    />
                    <input
                      type="datetime-local"
                      value={eventDateInput}
                      onChange={(e) => setEventDateInput(e.target.value)}
                      className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-2.5 text-xs"
                    />
                    <input
                      type="text"
                      dir="auto"
                      maxLength={120}
                      value={eventLocation}
                      onChange={(e) => setEventLocation(e.target.value)}
                      placeholder="Location or Video Room"
                      className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      dir="auto"
                      maxLength={2000}
                      value={composerText}
                      onChange={(e) => setComposerText(e.target.value)}
                      placeholder="Optional event notes or agenda..."
                      className="flex-1 min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={sendingPost || slowModeRemainingSec > 0}
                      className="min-h-[36px] px-4 rounded-xl bg-sky-600 text-white text-xs font-semibold hover:bg-sky-500 disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      Publish Event
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {composerImage && (
                    <div className="relative inline-block">
                      <img
                        src={composerImage}
                        alt="Preview"
                        referrerPolicy="no-referrer"
                        className="h-20 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                      />
                      <button
                        type="button"
                        onClick={() => setComposerImage(null)}
                        className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      ref={postImageInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        void handleImagePick(file, 960, 0.72, 430000, setComposerImage);
                      }}
                      className="hidden"
                    />
                    {(!selectedGroup || selectedGroup.allowMediaSharing) && (
                      <button
                        type="button"
                        onClick={() => postImageInputRef.current?.click()}
                        aria-label="Attach photo"
                        className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171F2B] text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                      >
                        <ImageIcon className="h-4 w-4" />
                      </button>
                    )}
                    <input
                      type="text"
                      dir="auto"
                      maxLength={2000}
                      value={composerText}
                      onChange={(e) => setComposerText(e.target.value)}
                      placeholder={
                        isPage ? 'Publish a page update...' : 'Write a message to this group...'
                      }
                      className="flex-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                    />
                    <button
                      type="submit"
                      disabled={
                        sendingPost ||
                        slowModeRemainingSec > 0 ||
                        (!composerText.trim() && !composerImage)
                      }
                      aria-label="Publish"
                      className="min-h-[42px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 disabled:opacity-40 cursor-pointer shrink-0 inline-flex items-center gap-1.5"
                    >
                      <Send className="h-4 w-4" />
                      <span className="hidden sm:inline">{isPage ? 'Post' : 'Send'}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </form>
        )}
      </div>
    );
  };

  const renderPageCard = (pg: CommunityPage) => {
    const cover = resolveCoverVisual(pg.coverDataUrl || 'preset:emerald');
    const isJoined = pg.ownerId === profile.uid || pg.memberUids.includes(profile.uid);
    const initials = pg.title
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');

    return (
      <div
        key={pg.id}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]/90 overflow-hidden hover:border-emerald-500/60 transition-colors flex flex-col"
      >
        <button
          type="button"
          onClick={() => {
            setSelectedGroup(null);
            setSelectedPage(pg);
            setDetailSubView('feed');
          }}
          className="text-left flex-1 cursor-pointer group"
        >
          <div className="h-20 w-full relative bg-slate-900">
            {cover.imageSrc ? (
              <img
                src={cover.imageSrc}
                alt={pg.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className={`h-full w-full ${cover.gradientClass}`} />
            )}
            <span className="absolute top-2 right-2 text-[10px] font-semibold uppercase tracking-wide text-white bg-black/55 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
              {pg.visibility === 'private' ? (
                <Lock className="h-2.5 w-2.5 text-amber-300" />
              ) : (
                <Globe className="h-2.5 w-2.5 text-emerald-300" />
              )}
              {pg.visibility}
            </span>
            <div className="absolute -bottom-4 left-3.5 h-10 w-10 rounded-xl border-2 border-white dark:border-[#0B0F14] bg-emerald-600 text-white font-bold text-xs flex items-center justify-center overflow-hidden shadow-xs">
              {pg.avatarDataUrl ? (
                <img src={pg.avatarDataUrl} alt={pg.title} className="h-full w-full object-cover" />
              ) : (
                <span>{initials || 'PG'}</span>
              )}
            </div>
          </div>

          <div className="pt-5 px-3.5 pb-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-emerald-500">
                {pg.title}
              </p>
              {isJoined && <Bell className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {pg.handle ? `@${pg.handle} · ` : ''}
              {pg.category} ·{' '}
              <span className="font-mono tabular-nums">
                {pg.followersCount} followers · {pg.postsCount} posts
              </span>
            </p>
            {pg.description && (
              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                {pg.description}
              </p>
            )}
            {pg.tags && pg.tags.length > 0 && (
              <p className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 truncate">
                {pg.tags.slice(0, 3).map((tg) => `#${tg}`).join(' · ')}
              </p>
            )}
          </div>
        </button>

        {!isJoined && pg.visibility === 'public' && (
          <div className="px-3.5 pb-3 pt-0.5 flex items-center justify-end">
            <button
              type="button"
              onClick={async () => {
                try {
                  await followOrRequestPage(pg, profile.uid, profile.displayName, true);
                  setStatusNote(`Following ${pg.title}.`);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to follow page.');
                }
              }}
              className="min-h-[30px] px-3 rounded-lg bg-emerald-600/15 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-300 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              + Follow
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderGroupCard = (grp: CommunityGroup) => {
    const cover = resolveCoverVisual(grp.coverDataUrl || 'preset:ocean');
    const isJoined = grp.ownerId === profile.uid || grp.memberUids.includes(profile.uid);
    const initials = grp.title
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');

    return (
      <div
        key={grp.id}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]/90 overflow-hidden hover:border-emerald-500/60 transition-colors flex flex-col"
      >
        <button
          type="button"
          onClick={() => {
            setSelectedPage(null);
            setSelectedGroup(grp);
            setDetailSubView('feed');
          }}
          className="text-left flex-1 cursor-pointer group"
        >
          <div className="h-20 w-full relative bg-slate-900">
            {cover.imageSrc ? (
              <img
                src={cover.imageSrc}
                alt={grp.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className={`h-full w-full ${cover.gradientClass}`} />
            )}
            <span className="absolute top-2 right-2 text-[10px] font-semibold uppercase tracking-wide text-white bg-black/55 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
              {grp.visibility === 'private' ? (
                <Lock className="h-2.5 w-2.5 text-amber-300" />
              ) : (
                <Globe className="h-2.5 w-2.5 text-emerald-300" />
              )}
              {grp.visibility}
            </span>
            <div className="absolute -bottom-4 left-3.5 h-10 w-10 rounded-xl border-2 border-white dark:border-[#0B0F14] bg-sky-600 text-white font-bold text-xs flex items-center justify-center overflow-hidden shadow-xs">
              {grp.avatarDataUrl ? (
                <img src={grp.avatarDataUrl} alt={grp.title} className="h-full w-full object-cover" />
              ) : (
                <span>{initials || 'GR'}</span>
              )}
            </div>
          </div>

          <div className="pt-5 px-3.5 pb-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-emerald-500">
                {grp.title}
              </p>
              {isJoined && <UserCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {grp.category} ·{' '}
              <span className="font-mono tabular-nums">
                {grp.membersCount}/{grp.maxMembers} members
              </span>{' '}
              · <span className="capitalize">{grp.joinPolicy.replace('_', ' ')}</span>
            </p>
            {grp.description && (
              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                {grp.description}
              </p>
            )}
            {grp.tags && grp.tags.length > 0 && (
              <p className="text-[11px] font-mono text-sky-600 dark:text-sky-400 truncate">
                {grp.tags.slice(0, 3).map((tg) => `#${tg}`).join(' · ')}
              </p>
            )}
          </div>
        </button>

        {!isJoined && grp.visibility === 'public' && grp.joinPolicy === 'open' && (
          <div className="px-3.5 pb-3 pt-0.5 flex items-center justify-end">
            <button
              type="button"
              onClick={async () => {
                try {
                  await joinOrRequestCommunityGroup(grp, profile.uid, profile.displayName);
                  setStatusNote(`Joined ${grp.title}!`);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'Unable to join group.');
                }
              }}
              className="min-h-[30px] px-3 rounded-lg bg-emerald-600/15 hover:bg-emerald-600 text-emerald-700 dark:text-emerald-300 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              + Quick Join
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Modal Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-3 sm:px-6 min-h-[56px] py-2 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to chats"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <Layers className="h-5 w-5 text-emerald-500 shrink-0 hidden sm:block" />
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                Pages &amp; Community Groups
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                Templates, polls, events, threaded replies, insights &amp; E2EE rooms
              </p>
            </div>
          </div>

          {!selectedPage && !selectedGroup && activeTab !== 'create' && (
            <button
              type="button"
              onClick={() => {
                setCreateWizardKind(activeTab === 'groups' ? 'group' : 'page');
                setActiveTab('create');
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Create New</span>
            </button>
          )}
        </header>

        {/* If a page or group is open, show detail view */}
        {selectedPage || selectedGroup ? (
          renderDetailView()
        ) : (
          <>
            {/* Main Tabs */}
            <div className="px-4 sm:px-6 pt-3 pb-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
              <div className="max-w-5xl mx-auto space-y-2.5">
                <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14]">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('pages');
                      setCategoryFilter('All');
                    }}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      activeTab === 'pages'
                        ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Pages ({mergedPages.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('groups');
                      setCategoryFilter('All');
                    }}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      activeTab === 'groups'
                        ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Groups ({mergedGroups.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('joined')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      activeTab === 'joined'
                        ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Joined ({joinedCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('saved')}
                    className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      activeTab === 'saved'
                        ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Saved ({savedBookmarks.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('create')}
                    className={`min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      activeTab === 'create'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Create</span>
                  </button>
                </div>

                {(activeTab === 'pages' || activeTab === 'groups') && (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={
                          activeTab === 'pages'
                            ? 'Search pages, @handles, #tags, topics...'
                            : 'Search groups, invite codes, #tags...'
                        }
                        className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-9 pr-3 text-xs sm:text-sm"
                      />
                    </div>

                    <select
                      aria-label="Filter by visibility"
                      value={visibilityFilter}
                      onChange={(e) =>
                        setVisibilityFilter(
                          e.target.value as 'all' | 'public' | 'private' | 'mine'
                        )
                      }
                      className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-medium"
                    >
                      <option value="all">All Access</option>
                      <option value="public">Public Only</option>
                      <option value="private">Private Only</option>
                      <option value="mine">Mine &amp; Joined</option>
                    </select>

                    <select
                      aria-label="Filter by category"
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-medium"
                    >
                      <option value="All">All Categories</option>
                      {(activeTab === 'pages' ? PAGE_CATEGORIES : GROUP_CATEGORIES).map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Sort results"
                      value={sortBy}
                      onChange={(e) =>
                        setSortBy(e.target.value as 'recent' | 'popular' | 'active_posts')
                      }
                      className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-medium"
                    >
                      <option value="recent">Recently Active</option>
                      <option value="popular">Most Followers/Members</option>
                      <option value="active_posts">Most Updates</option>
                    </select>
                  </div>
                )}

                {activeTab === 'groups' && (
                  <form
                    onSubmit={(e) => void handleJoinByInviteCode(e)}
                    className="flex items-center gap-2"
                  >
                    <div className="relative flex-1 max-w-xs">
                      <KeyRound className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        maxLength={16}
                        value={inviteCodeLookup}
                        onChange={(e) =>
                          setInviteCodeLookup(
                            e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                          )
                        }
                        placeholder="Enter 8-char group invite code..."
                        className="w-full min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-8 pr-3 text-xs font-mono uppercase"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={lookingUpCode || inviteCodeLookup.trim().length < 4}
                      className="min-h-[34px] px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/20 disabled:opacity-45 cursor-pointer"
                    >
                      {lookingUpCode ? 'Finding...' : 'Join by Code'}
                    </button>
                  </form>
                )}
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
              <div className="max-w-5xl w-full mx-auto space-y-4">
                {error && (
                  <p role="alert" className="rounded-xl bg-rose-500/10 border border-rose-500/20 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                    {error}
                  </p>
                )}
                {statusNote && (
                  <p className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                    {statusNote}
                  </p>
                )}

                {activeTab === 'create' ? (
                  <CommunityCreateWizard
                    initialKind={createWizardKind}
                    profile={profile}
                    savedContacts={savedContacts}
                    onCreateEncryptedGroupFromPeers={onCreateEncryptedGroupFromPeers}
                    onError={setError}
                    onCreatedPage={(created) => {
                      setPublicPages((prev) =>
                        created.visibility === 'public' ? [created, ...prev] : prev
                      );
                      setSelectedGroup(null);
                      setSelectedPage(created);
                      setDetailSubView('feed');
                      setActiveTab('pages');
                      setStatusNote(`Created page "${created.title}".`);
                    }}
                    onCreatedGroup={(created) => {
                      setPublicGroups((prev) =>
                        created.visibility === 'public' ? [created, ...prev] : prev
                      );
                      setSelectedPage(null);
                      setSelectedGroup(created);
                      setDetailSubView('feed');
                      setActiveTab('groups');
                      setStatusNote(`Created group "${created.title}".`);
                    }}
                  />
                ) : activeTab === 'saved' ? (
                  savedBookmarks.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-2">
                      <Bookmark className="h-7 w-7 text-amber-500 mx-auto" />
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        No saved updates yet
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Bookmark any post, poll, event, or group message to access it quickly here.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {savedBookmarks.map((bm) => (
                        <div
                          key={bm.id}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-3.5 flex items-start justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 truncate">
                              {bm.parentTitle} · {bm.authorName}
                            </p>
                            <p className="text-sm text-slate-800 dark:text-slate-100">
                              {bm.preview}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {bm.parentId && (
                              <button
                                type="button"
                                onClick={async () => {
                                  if (bm.kind === 'page') {
                                    const pg = await fetchCommunityPageById(bm.parentId);
                                    if (pg) {
                                      setSelectedGroup(null);
                                      setSelectedPage(pg);
                                      setDetailSubView('feed');
                                    }
                                  } else {
                                    const grp = await fetchCommunityGroupById(bm.parentId);
                                    if (grp) {
                                      setSelectedPage(null);
                                      setSelectedGroup(grp);
                                      setDetailSubView('feed');
                                    }
                                  }
                                }}
                                className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                              >
                                Open
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => toggleSaveCommunityItem(bm)}
                              className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-rose-500 cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : activeTab === 'joined' ? (
                  joinedCount === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        You have not joined or created any Pages or Groups yet
                      </p>
                      <button
                        type="button"
                        onClick={() => setActiveTab('create')}
                        className="min-h-[40px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 cursor-pointer"
                      >
                        Create Your First Community
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {myPages.length > 0 && (
                        <div className="space-y-2.5">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Your Pages ({myPages.length})
                          </h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {myPages.map(renderPageCard)}
                          </div>
                        </div>
                      )}
                      {myGroups.length > 0 && (
                        <div className="space-y-2.5">
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Your Groups ({myGroups.length})
                          </h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {myGroups.map(renderGroupCard)}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                ) : loadingDirectory &&
                  mergedPages.length === 0 &&
                  mergedGroups.length === 0 ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    Loading Pages and Groups...
                  </p>
                ) : activeTab === 'pages' ? (
                  mergedPages.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        No pages match this filter yet
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Launch a Public creator page or a Private members page in seconds using
                        our templates.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setCreateWizardKind('page');
                          setActiveTab('create');
                        }}
                        className="min-h-[42px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 cursor-pointer"
                      >
                        Create First Page
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {mergedPages.map(renderPageCard)}
                    </div>
                  )
                ) : mergedGroups.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      No groups match this filter yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Create an open community group or private E2EE-linked team space with polls,
                      events &amp; invite codes.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setCreateWizardKind('group');
                        setActiveTab('create');
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 cursor-pointer"
                    >
                      Create First Group
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {mergedGroups.map(renderGroupCard)}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
