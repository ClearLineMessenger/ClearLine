import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Activity,
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  Bookmark,
  BookUser,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Eraser,
  Eye,
  FilePlus2,
  Globe,
  HelpCircle,
  Languages,
  Layers,
  Lock,
  MessageSquare,
  MessageSquarePlus,
  MoreVertical,
  Phone,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  User as UserIcon,
  Users,
  Video,
  WifiOff,
  X,
} from 'lucide-react';
import { ActionMenu, type ActionMenuItem } from './ActionMenu';
import { LanguagePicker } from './LanguagePicker';
import { OnboardingChecklistCard } from './OnboardingChecklistCard';
import {
  canViewerSeeOnlineStatus,
  formatPeerLastSeenLabel,
  lookupUserByEmailOrUid,
  resolveEffectivePresence,
} from '../lib/chatService';
import { getLocaleOption } from '../lib/locales';
import { useTranslation } from '../lib/i18n';
import { resolveAvatarAppearance } from '../lib/profileVisuals';
import { ProfileAvatar } from './ProfileMediaVisuals';
import type {
  CallMode,
  ChatCustomization,
  ChatRoom,
  StatusPost,
  UserDirectoryEntry,
  UserPresence,
  UserPrivateProfile,
} from '../types/chat';

export type ChatFilter = 'all' | 'unread' | 'direct' | 'group' | 'archived';

interface SidebarProps {
  profile: UserPrivateProfile;
  currentPresence: UserPresence;
  locale: string;
  onChangeLocale?: (newLocale: string) => void | Promise<void>;
  isAdmin: boolean;
  maintenanceMode: boolean;
  maintenanceNotice?: string;
  chats: ChatRoom[];
  decryptedPreviews: Record<string, string>;
  participantNamesMap: Record<string, string[]>;
  archivedChatIds: string[];
  archivedMessagesCount: number;
  peerDirectories: Record<string, UserDirectoryEntry>;
  savedContactUidSet?: Set<string>;
  nowMs?: number;
  activeChatId: string | null;
  statusPosts: StatusPost[];
  onSelectChat: (chatId: string) => void;
  onOpenNewChat: () => void;
  onOpenContacts: () => void;
  onOpenArchivedVault: () => void;
  onToggleArchiveChat: (chatId: string) => void;
  onOpenStatusComposer: () => void;
  onOpenStatusViewer: (authorId: string) => void;
  onOpenSettings: () => void;
  onOpenSafety: () => void;
  onOpenProfile: () => void;
  onOpenProfileViewer: (uid: string) => void;
  onOpenDiscover: (initialQuery?: string) => void;
  onStartDirectChat?: (peer: UserDirectoryEntry) => Promise<void>;
  onOpenQuickCall?: () => void;
  onStartChatCall?: (chat: ChatRoom, mode: CallMode) => void;
  onStartDirectCall?: (peer: UserDirectoryEntry, mode: CallMode) => Promise<void>;
  onOpenAdmin: () => void;
  onOpenPagesGroups: (
    tab?: 'pages' | 'groups' | 'create',
    createKind?: 'page' | 'group'
  ) => void;
  showStatusStrip: boolean;
  onToggleStatusStrip: () => void;
  pendingScheduledCount?: number;
  onOpenGlobalFeed: () => void;
  onOpenScheduledMessages: () => void;
  onOpenSupport?: () => void;
  onOpenDemoAiCall?: (mode: CallMode) => void;
  isOnline: boolean;
  pendingOutboxCount: number;
  onFlushOutbox: () => void;
  chatCustomizations?: Record<string, ChatCustomization>;
  onOpenUniversalSearch?: (initialQuery?: string) => void;
  onTogglePinChat?: (chatId: string) => void;
  onToggleMuteChat?: (chatId: string) => void;
  onClearChatHistory?: (chat: ChatRoom) => void;
  onDeleteOrLeaveChat?: (chat: ChatRoom) => void;
  draftsCount?: number;
  onOpenMediaEditor?: () => void;
  unresolvedIssuesCount?: number;
  onOpenDiagnostics?: () => void;
  unreadCounts?: Record<string, number>;
  hasKeyBackup?: boolean;
  onOpenKeyBackup?: () => void;
  onOpenProfileSetup?: () => void;
  onEnableBrowserNotifications?: () => Promise<void>;
  allowStatuses?: boolean;
}

function formatShortTime(tsMs: number | undefined, locale: string): string {
  if (!tsMs) return '';
  const date = new Date(tsMs);
  const now = new Date();
  try {
    if (date.toDateString() === now.toDateString()) {
      return new Intl.DateTimeFormat(locale, {
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
    }
    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

export const Sidebar: React.FC<SidebarProps> = ({
  profile,
  currentPresence,
  locale,
  onChangeLocale,
  isAdmin,
  maintenanceMode,
  maintenanceNotice,
  chats,
  decryptedPreviews,
  participantNamesMap,
  archivedChatIds,
  archivedMessagesCount,
  peerDirectories,
  savedContactUidSet,
  nowMs,
  activeChatId,
  onOpenProfileSetup,
  statusPosts,
  onSelectChat,
  onOpenNewChat,
  onOpenContacts,
  onOpenArchivedVault,
  onToggleArchiveChat,
  onOpenStatusComposer,
  onOpenStatusViewer,
  onOpenSettings,
  onOpenSafety,
  onOpenProfile,
  onOpenProfileViewer,
  onOpenDiscover,
  onStartDirectChat,
  onOpenQuickCall,
  onStartChatCall,
  onStartDirectCall,
  onOpenAdmin,
  onOpenPagesGroups,
  showStatusStrip,
  onToggleStatusStrip,
  pendingScheduledCount = 0,
  onOpenGlobalFeed,
  onOpenScheduledMessages,
  onOpenSupport,
  onOpenDemoAiCall,
  isOnline,
  pendingOutboxCount,
  onFlushOutbox,
  chatCustomizations,
  onOpenUniversalSearch,
  onTogglePinChat,
  onToggleMuteChat,
  onClearChatHistory,
  onDeleteOrLeaveChat,
  draftsCount = 0,
  onOpenMediaEditor,
  unresolvedIssuesCount = 0,
  onOpenDiagnostics,
  unreadCounts,
  hasKeyBackup = false,
  onOpenKeyBackup,
  onEnableBrowserNotifications,
  allowStatuses = true,
}) => {
  const { t } = useTranslation(locale);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [logoError, setLogoError] = useState(false);
  const [showLanguagePicker, setShowLanguagePicker] = useState(false);
  const [inlinePeopleMatch, setInlinePeopleMatch] = useState<UserDirectoryEntry | null>(null);
  const [searchingPeople, setSearchingPeople] = useState(false);
  const [notifPromptDismissed, setNotifPromptDismissed] = useState(() => {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem('clearline_notif_prompt_dismissed') === 'true';
    } catch {
      return false;
    }
  });
  const [enablingNotifs, setEnablingNotifs] = useState(false);
  const hasCustomOrPresetAvatar = resolveAvatarAppearance(profile).type !== 'initials';

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setInlinePeopleMatch(null);
      setSearchingPeople(false);
      return;
    }
    let cancelled = false;
    setSearchingPeople(true);
    const timer = window.setTimeout(() => {
      void lookupUserByEmailOrUid(trimmed, { viewerUid: profile.uid })
        .then((found) => {
          if (!cancelled) {
            setInlinePeopleMatch(found && found.uid !== profile.uid ? found : null);
          }
        })
        .catch(() => {
          if (!cancelled) setInlinePeopleMatch(null);
        })
        .finally(() => {
          if (!cancelled) setSearchingPeople(false);
        });
    }, 360);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, profile.uid]);

  const { myStatusGroup, otherStatusGroups, totalUnseenAuthors } = useMemo(() => {
    const map = new Map<
      string,
      {
        authorId: string;
        authorName: string;
        count: number;
        latestMs: number;
        hasUnseen: boolean;
        totalViews: number;
      }
    >();
    statusPosts.forEach((post) => {
      const ms = post.createdAt?.toMillis?.() ?? 0;
      const isMine = post.authorId === profile.uid;
      const isUnseen = !isMine && !(post.viewedBy || []).includes(profile.uid);
      const viewsCount = (post.viewedBy || []).filter((uid) => uid !== post.authorId).length;
      const existing = map.get(post.authorId);
      if (existing) {
        existing.count += 1;
        existing.latestMs = Math.max(existing.latestMs, ms);
        existing.hasUnseen = existing.hasUnseen || isUnseen;
        existing.totalViews += viewsCount;
      } else {
        map.set(post.authorId, {
          authorId: post.authorId,
          authorName: post.authorName,
          count: 1,
          latestMs: ms,
          hasUnseen: isUnseen,
          totalViews: viewsCount,
        });
      }
    });
    const own = map.get(profile.uid) || null;
    if (own) map.delete(profile.uid);
    const others = Array.from(map.values()).sort((a, b) => {
      if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
      return b.latestMs - a.latestMs;
    });
    const unseenCount = others.filter((g) => g.hasUnseen).length;
    return { myStatusGroup: own, otherStatusGroups: others, totalUnseenAuthors: unseenCount };
  }, [statusPosts, profile.uid]);

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return chats
      .filter((chat) => {
        const isArchived = archivedChatIds.includes(chat.id);
        if (filter === 'archived') {
          if (!isArchived) return false;
        } else {
          if (isArchived) return false;
          if (filter === 'unread' && (unreadCounts?.[chat.id] || 0) <= 0) return false;
          if (filter === 'direct' && chat.type === 'group') return false;
          if (filter === 'group' && chat.type !== 'group') return false;
        }

        if (!q) return true;
        const clearedAt = chatCustomizations?.[chat.id]?.clearedAtMs || 0;
        const lastMs = chat.lastMessageAt?.toMillis?.() ?? 0;
        const rawPreview = clearedAt > 0 && lastMs <= clearedAt ? '' : decryptedPreviews[chat.id] || '';
        const preview = rawPreview.toLowerCase();
        const participants = (participantNamesMap[chat.id] || []).join(' ').toLowerCase();
        return (
          chat.title.toLowerCase().includes(q) ||
          participants.includes(q) ||
          preview.includes(q)
        );
      })
      .sort((a, b) => {
        const aPinned = Boolean(chatCustomizations?.[a.id]?.pinned);
        const bPinned = Boolean(chatCustomizations?.[b.id]?.pinned);
        if (aPinned !== bPinned) return aPinned ? -1 : 1;
        const aTime = a.lastMessageAt?.toMillis?.() ?? a.updatedAt?.toMillis?.() ?? 0;
        const bTime = b.lastMessageAt?.toMillis?.() ?? b.updatedAt?.toMillis?.() ?? 0;
        return bTime - aTime;
      });
  }, [
    archivedChatIds,
    chatCustomizations,
    chats,
    decryptedPreviews,
    filter,
    participantNamesMap,
    searchQuery,
    unreadCounts,
  ]);

  const unreadChatsCount = useMemo(
    () =>
      chats.filter((c) => !archivedChatIds.includes(c.id) && (unreadCounts?.[c.id] || 0) > 0).length,
    [chats, archivedChatIds, unreadCounts]
  );

  const totalArchiveCount = archivedChatIds.length + archivedMessagesCount;

  const mainMenuItems: ActionMenuItem[] = [
    ...(onOpenQuickCall
      ? [
          {
            id: 'quick-call',
            label: 'Instant Voice / Video Call',
            sublabel: 'Call any contact, chat, or @username',
            icon: <Phone className="h-4 w-4 text-emerald-500" />,
            onSelect: onOpenQuickCall,
          } as ActionMenuItem,
        ]
      : []),
    {
      id: 'new-chat',
      label: 'New Chat',
      sublabel: 'Direct message or private room',
      icon: <MessageSquarePlus className="h-4 w-4 text-emerald-500" />,
      onSelect: onOpenNewChat,
    },
    {
      id: 'new-group',
      label: 'Create Group',
      sublabel: 'Public or private group chat',
      icon: <Users className="h-4 w-4 text-sky-500" />,
      onSelect: () => onOpenPagesGroups('create', 'group'),
    },
    {
      id: 'new-page',
      label: 'Create Page',
      sublabel: 'Updates channel & followers',
      icon: <FilePlus2 className="h-4 w-4 text-emerald-500" />,
      onSelect: () => onOpenPagesGroups('create', 'page'),
    },
    {
      id: 'new-status',
      label: 'Post Status',
      sublabel: 'Share text, photo, or short video',
      icon: <Plus className="h-4 w-4 text-amber-500" />,
      onSelect: onOpenStatusComposer,
    },
    {
      id: 'global-feed',
      label: 'Global Feed',
      sublabel: 'Nearby news, friends & public updates',
      icon: <Globe className="h-4 w-4 text-emerald-500" />,
      onSelect: onOpenGlobalFeed,
    },
    {
      id: 'pages-groups',
      label: 'Pages & Groups',
      sublabel: 'Browse public & private spaces',
      icon: <Layers className="h-4 w-4 text-emerald-500" />,
      onSelect: () => onOpenPagesGroups('pages'),
    },
    {
      id: 'discover',
      label: 'Discover People',
      sublabel: 'Find friends, creators & neighbors',
      icon: <Compass className="h-4 w-4 text-sky-500" />,
      onSelect: onOpenDiscover,
    },
    {
      id: 'contacts',
      label: 'Contacts & Phone Sync',
      sublabel: 'Lists, phone match & invites',
      icon: <BookUser className="h-4 w-4 text-emerald-500" />,
      onSelect: onOpenContacts,
    },
    {
      id: 'scheduled-messages',
      label: 'Scheduled Messages',
      sublabel: 'Manage messages set to send later',
      icon: <CalendarClock className="h-4 w-4 text-sky-500" />,
      badgeText: pendingScheduledCount > 0 ? String(pendingScheduledCount) : undefined,
      onSelect: onOpenScheduledMessages,
    },
    {
      id: 'archived-vault',
      label: 'Saved & Archived Vault',
      sublabel: 'Archived chats & saved notes',
      icon: <Archive className="h-4 w-4 text-slate-500" />,
      badgeText: totalArchiveCount > 0 ? String(totalArchiveCount) : undefined,
      onSelect: onOpenArchivedVault,
    },
    {
      id: 'safety-keys',
      label: 'Privacy & Safety Keys',
      sublabel: 'Safety code check & backup',
      icon: <ShieldCheck className="h-4 w-4 text-emerald-500" />,
      onSelect: onOpenSafety,
    },
    {
      id: 'toggle-status-strip',
      label: 'Status Bar',
      sublabel: showStatusStrip ? 'Shown above your chats' : 'Hidden from chat list',
      icon: showStatusStrip ? (
        <ChevronUp className="h-4 w-4 text-slate-500" />
      ) : (
        <ChevronDown className="h-4 w-4 text-slate-500" />
      ),
      toggleValue: showStatusStrip,
      onSelect: onToggleStatusStrip,
    },
    ...(isAdmin
      ? [
          {
            id: 'admin-panel',
            label: 'Admin Control Center',
            sublabel: 'Workspace & safety controls',
            icon: <Shield className="h-4 w-4 text-emerald-500" />,
            onSelect: onOpenAdmin,
          },
        ]
      : []),
    ...(onOpenDiagnostics && unresolvedIssuesCount > 0
      ? [
          {
            id: 'auto-diagnostics-health',
            label: 'Health & Fix Monitor',
            sublabel: `${unresolvedIssuesCount} item(s) need attention`,
            icon: <Activity className="h-4 w-4 text-amber-500" />,
            badgeText: String(unresolvedIssuesCount),
            onSelect: onOpenDiagnostics,
          } as ActionMenuItem,
        ]
      : []),
    ...(onOpenSupport
      ? [
          {
            id: 'support-safety',
            label: 'Help & Support',
            sublabel: 'Questions, call test, blocks & tools',
            icon: <HelpCircle className="h-4 w-4 text-blue-500" />,
            onSelect: onOpenSupport,
          },
        ]
      : []),
    ...(onChangeLocale
      ? [
          {
            id: 'language-selector',
            label: t('chooseLanguage'),
            sublabel: getLocaleOption(locale)?.nativeName || locale,
            icon: <Languages className="h-4 w-4 text-emerald-500" />,
            onSelect: () => setShowLanguagePicker(true),
          },
        ]
      : []),
    {
      id: 'settings',
      label: t('settingsAndTools'),
      sublabel: 'Theme, text size, lock & backup',
      icon: <Settings className="h-4 w-4 text-slate-500" />,
      onSelect: onOpenSettings,
    },
  ];

  return (
    <aside className="flex h-full w-full flex-col border-r border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#111B21]">
      {/* Top Header */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-[#E9EDEF] dark:border-[#222E35]">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onOpenProfileViewer(profile.uid)}
            title="View your watchable profile card"
            aria-label="View your profile card"
            className="h-10 w-10 rounded-full overflow-hidden bg-slate-900 border border-[#D1D7DB] dark:border-[#2A3942] shrink-0 flex items-center justify-center hover:ring-2 hover:ring-[#00A884]/60 transition-all cursor-pointer"
          >
            {hasCustomOrPresetAvatar ? (
              <ProfileAvatar
                avatarDataUrl={profile.avatarDataUrl}
                photoURL={profile.photoURL}
                displayName={profile.displayName}
                className="h-full w-full rounded-full"
                textClassName="text-xs font-bold"
                iconClassName="h-4 w-4"
                emojiClassName="text-base leading-none"
              />
            ) : !logoError ? (
              <img
                src="/src/assets/images/clearline_brand_mark_1795954727793.jpg"
                alt="ClearLine logo"
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <Lock className="h-4 w-4 text-[#00A884]" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            title="Edit User Profile, @username & Wall Cover"
            className="min-w-0 min-h-[44px] rounded-xl px-2 hover:bg-black/5 dark:hover:bg-white/5 transition-colors text-left cursor-pointer"
          >
            <h1 className="text-[17px] font-bold tracking-tight text-[#111B21] dark:text-[#E9EDEF] truncate">
              ClearLine
            </h1>
            <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate">
              <span>{profile.username ? `@${profile.username}` : profile.displayName}</span>
              <span aria-hidden="true"> · </span>
              <span className="capitalize text-[#008069] dark:text-[#00A884] font-medium">
                {profile.onlineVisibility === 'nobody' ? 'hidden' : currentPresence}
              </span>
            </p>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {onChangeLocale && (
            <button
              type="button"
              onClick={() => setShowLanguagePicker(true)}
              aria-label={t('chooseLanguage')}
              title={`${t('chooseLanguage')} (${
                getLocaleOption(locale)?.nativeName || locale
              })`}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10 hover:text-[#008069] transition-colors cursor-pointer"
            >
              <Languages className="h-[19px] w-[19px]" />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenNewChat}
            aria-label="Start new chat"
            title="Start a new encrypted chat or group"
            className="min-h-[38px] px-3 flex items-center justify-center gap-1.5 rounded-full bg-[#008069] dark:bg-[#00A884] text-xs font-semibold text-white hover:bg-[#017561] dark:hover:bg-[#06CF9C] transition-colors cursor-pointer whitespace-nowrap shadow-xs"
          >
            <MessageSquarePlus className="h-4 w-4 shrink-0" />
            <span>New</span>
          </button>

          <ActionMenu
            ariaLabel="Main messenger menu"
            title="Pages, Groups, Contacts, Archive & Settings"
            items={mainMenuItems}
            trigger={<MoreVertical className="h-5 w-5" />}
            triggerClassName="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          />
        </div>
      </div>

      {/* Maintenance Notice */}
      {maintenanceMode && (
        <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="truncate">
            {maintenanceNotice || 'Maintenance mode active'}
          </span>
        </div>
      )}

      {/* Offline / Outbox Banner */}
      {(!isOnline || pendingOutboxCount > 0) && (
        <div className="px-4 py-2.5 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between gap-2 text-xs text-amber-700 dark:text-amber-300">
          <div className="flex items-center gap-2 min-w-0">
            {!isOnline ? (
              <WifiOff className="h-4 w-4 shrink-0" />
            ) : (
              <Clock className="h-4 w-4 shrink-0" />
            )}
            <span className="truncate">
              {!isOnline
                ? `Offline Mode · ${pendingOutboxCount} queued`
                : `${pendingOutboxCount} queued message(s) ready to sync`}
            </span>
          </div>
          {isOnline && pendingOutboxCount > 0 && (
            <button
              type="button"
              onClick={onFlushOutbox}
              className="font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sync now
            </button>
          )}
        </div>
      )}

      {/* Top Conversation Search & Filter */}
      <div className="px-3 py-2.5 space-y-2 border-b border-[#E9EDEF] dark:border-[#222E35]">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="h-4 w-4 text-[#667781] dark:text-[#8696A0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && searchQuery) {
                  e.preventDefault();
                  setSearchQuery('');
                }
              }}
              placeholder={t('searchConversations')}
              aria-label={t('searchConversations')}
              className="w-full min-h-[38px] rounded-full bg-[#F0F2F5] dark:bg-[#202C33] pl-10 pr-8 text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] focus:outline-none focus:ring-2 focus:ring-[#008069]/50 dark:focus:ring-[#00A884]/50"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#667781] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {onOpenUniversalSearch && (
            <button
              type="button"
              onClick={() => onOpenUniversalSearch(searchQuery.trim() || undefined)}
              title="Universal Search & Explore Everything (Ctrl/Cmd + K)"
              aria-label="Universal Search and Explore"
              className="min-h-[38px] px-3 rounded-full bg-[#E7FCE3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884] hover:opacity-90 inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 cursor-pointer transition-opacity"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Explore</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(['all', 'unread', 'direct', 'group', 'archived'] as ChatFilter[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`min-h-[32px] px-3 rounded-full text-xs font-medium transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1 cursor-pointer shrink-0 ${
                filter === tab
                  ? 'bg-[#E7FCE3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884] font-semibold'
                  : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#54656F] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-[#E9EDEF]'
              }`}
            >
              <span className="truncate">
                {tab === 'all'
                  ? t('allFilter')
                  : tab === 'unread'
                  ? t('unreadFilter')
                  : tab === 'direct'
                  ? t('directFilter')
                  : tab === 'group'
                  ? t('groupsFilter')
                  : t('archivedFilter')}
              </span>
              {tab === 'unread' && unreadChatsCount > 0 && (
                <span className="font-mono text-[10px] font-bold text-[#008069] dark:text-[#00A884] tabular-nums">
                  {unreadChatsCount}
                </span>
              )}
              {tab === 'archived' && archivedChatIds.length > 0 && (
                <span className="font-mono text-[10px] opacity-80 tabular-nums">
                  {archivedChatIds.length}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {onOpenQuickCall && (
            <button
              type="button"
              onClick={onOpenQuickCall}
              className="min-h-[36px] px-2 rounded-full bg-[#E7FCE3] dark:bg-[#0A332C] hover:opacity-90 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#008069] dark:text-[#00A884] transition-opacity cursor-pointer whitespace-nowrap"
            >
              <Phone className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t('callTab')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenGlobalFeed}
            className="min-h-[36px] px-2 rounded-full bg-[#F0F2F5] dark:bg-[#202C33] hover:bg-[#E9EDEF] dark:hover:bg-[#2A3942] flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#111B21] dark:text-[#E9EDEF] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Globe className="h-3.5 w-3.5 text-[#008069] dark:text-[#00A884] shrink-0" />
            <span className="truncate">{t('globalFeed')}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenPagesGroups('pages')}
            className="min-h-[36px] px-2 rounded-full bg-[#F0F2F5] dark:bg-[#202C33] hover:bg-[#E9EDEF] dark:hover:bg-[#2A3942] flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#111B21] dark:text-[#E9EDEF] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Layers className="h-3.5 w-3.5 text-[#008069] dark:text-[#00A884] shrink-0" />
            <span className="truncate">{t('pagesTab')}</span>
          </button>
          {onOpenMediaEditor && (
            <button
              type="button"
              onClick={onOpenMediaEditor}
              title="Open Photo & Video Editor Studio (auto-saved drafts)"
              className="min-h-[36px] px-2 rounded-full bg-[#F0F2F5] dark:bg-[#202C33] hover:bg-[#E9EDEF] dark:hover:bg-[#2A3942] flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#111B21] dark:text-[#E9EDEF] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              <span className="truncate">Studio</span>
              {draftsCount > 0 && (
                <span className="rounded-full bg-[#25D366] px-1.5 py-0.2 text-[9px] font-mono font-bold text-[#111B21] tabular-nums shrink-0">
                  {draftsCount}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Status Updates Strip */}
      {allowStatuses && (
      <div className="px-3 py-2 border-b border-[#E9EDEF] dark:border-[#222E35]">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleStatusStrip}
            aria-expanded={showStatusStrip}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#667781] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-[#E9EDEF] cursor-pointer"
          >
            <span>{t('statusUpdates')}</span>
            {totalUnseenAuthors > 0 && (
              <span className="h-2 w-2 rounded-full bg-[#25D366] shrink-0" aria-hidden="true" />
            )}
            {showStatusStrip ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
          <div className="flex items-center gap-2.5">
            {(myStatusGroup || otherStatusGroups.length > 0) && (
              <button
                type="button"
                onClick={() => onOpenStatusViewer('')}
                className="text-[11px] font-semibold text-[#008069] dark:text-[#00A884] hover:underline cursor-pointer"
              >
                {!showStatusStrip && otherStatusGroups.length > 0
                  ? `Updates (${otherStatusGroups.length + (myStatusGroup ? 1 : 0)})`
                  : 'All Updates'}
              </button>
            )}
            <button
              type="button"
              onClick={onToggleStatusStrip}
              className="text-[11px] font-medium text-[#667781] hover:text-[#008069] dark:hover:text-[#00A884] cursor-pointer"
            >
              {showStatusStrip ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        {showStatusStrip && (
          <div className="mt-2 flex items-center gap-3 overflow-x-auto pb-0.5">
            {/* My Status Tile (View own stories if present, quick + badge to add) */}
            <div className="flex flex-col items-center gap-1 shrink-0 min-w-[56px]">
              <div className="relative">
                <motion.button
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={() =>
                    myStatusGroup ? onOpenStatusViewer(profile.uid) : onOpenStatusComposer()
                  }
                  aria-label={
                    myStatusGroup
                      ? `View my ${myStatusGroup.count} active status updates`
                      : 'Add text, photo, or video status'
                  }
                  className="cursor-pointer block rounded-full focus:outline-none"
                >
                  <div
                    className={`p-[2px] rounded-full ${
                      myStatusGroup
                        ? 'bg-gradient-to-tr from-[#25D366] to-[#00A884]'
                        : 'border-2 border-dashed border-[#00A884]/60 bg-[#00A884]/5'
                    }`}
                  >
                    <div className="h-10 w-10 rounded-full bg-white dark:bg-[#111B21] p-[2px]">
                      <ProfileAvatar
                        avatarDataUrl={profile.avatarDataUrl}
                        photoURL={profile.photoURL}
                        displayName={profile.displayName}
                        className="h-full w-full rounded-full"
                        textClassName="text-xs font-semibold"
                        iconClassName="h-4 w-4"
                        emojiClassName="text-base leading-none"
                        fallbackBgClassName="bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                      />
                    </div>
                  </div>
                </motion.button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenStatusComposer();
                  }}
                  aria-label="Add new status update"
                  title="Add new status"
                  className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full bg-[#25D366] text-[#111B21] border-2 border-white dark:border-[#111B21] flex items-center justify-center shadow-xs hover:scale-105 transition-transform cursor-pointer"
                >
                  <Plus className="h-3 w-3 stroke-[2.75]" />
                </button>
              </div>
              <span className="text-[11px] font-medium text-[#111B21] dark:text-[#E9EDEF] truncate max-w-[60px]">
                {myStatusGroup ? 'My status' : t('addStatus')}
              </span>
            </div>

            {otherStatusGroups.map((group) => {
              const statusPeer = peerDirectories[group.authorId];
              return (
                <motion.button
                  key={group.authorId}
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={() => onOpenStatusViewer(group.authorId)}
                  aria-label={`View ${group.hasUnseen ? 'unseen ' : ''}status updates by ${group.authorName}`}
                  className="flex flex-col items-center gap-1 shrink-0 min-w-[56px] min-h-[44px] cursor-pointer"
                >
                  <div
                    className={`relative p-[2px] rounded-full ${
                      group.hasUnseen
                        ? 'bg-gradient-to-tr from-[#25D366] to-[#00A884]'
                        : 'bg-[#8696A0]/55 dark:bg-[#8696A0]/40'
                    }`}
                  >
                    <div className="h-10 w-10 rounded-full bg-white dark:bg-[#111B21] p-[2px]">
                      <ProfileAvatar
                        avatarDataUrl={statusPeer?.avatarDataUrl}
                        photoURL={statusPeer?.photoURL}
                        displayName={group.authorName}
                        className="h-full w-full rounded-full"
                        textClassName="text-xs font-semibold"
                        iconClassName="h-4 w-4"
                        emojiClassName="text-base leading-none"
                        fallbackBgClassName="bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    {group.count > 1 && (
                      <span
                        className={`absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full text-[10px] font-mono font-bold flex items-center justify-center tabular-nums ${
                          group.hasUnseen
                            ? 'bg-[#25D366] text-[#111B21]'
                            : 'bg-slate-500 text-white'
                        }`}
                      >
                        {group.count}
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[11px] truncate max-w-[60px] ${
                      group.hasUnseen
                        ? 'font-semibold text-[#111B21] dark:text-[#E9EDEF]'
                        : 'font-normal text-[#667781] dark:text-[#8696A0]'
                    }`}
                  >
                    {group.authorName.split(' ')[0]}
                  </span>
                </motion.button>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
        {onEnableBrowserNotifications &&
          !notifPromptDismissed &&
          typeof Notification !== 'undefined' &&
          Notification.permission === 'default' && (
            <div className="px-3.5 py-2.5 bg-[#E7FCE3]/70 dark:bg-[#0A332C]/80 border-b border-[#E9EDEF] dark:border-[#222E35] flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-8 w-8 rounded-full bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21] flex items-center justify-center shrink-0">
                  <Bell className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                    Turn on message &amp; call alerts
                  </p>
                  <p className="text-[11px] text-[#54656F] dark:text-[#AEBAC1] truncate">
                    Get instant alerts even when minimized
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={enablingNotifs}
                  onClick={() => {
                    setEnablingNotifs(true);
                    void onEnableBrowserNotifications().finally(() => {
                      setEnablingNotifs(false);
                    });
                  }}
                  className="min-h-[32px] px-3 rounded-full bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21] text-[11px] font-semibold hover:opacity-90 cursor-pointer disabled:opacity-60"
                >
                  {enablingNotifs ? '...' : 'Turn On'}
                </button>
                <button
                  type="button"
                  aria-label="Dismiss notification prompt"
                  onClick={() => {
                    setNotifPromptDismissed(true);
                    try {
                      localStorage.setItem('clearline_notif_prompt_dismissed', 'true');
                    } catch {
                      // Ignore storage errors
                    }
                  }}
                  className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        {!searchQuery.trim() && filter !== 'archived' && (
          <OnboardingChecklistCard
            uid={profile.uid}
            hasProfileDetails={Boolean(
              profile.avatarDataUrl || profile.coverDataUrl || profile.bio?.trim()
            )}
            hasKeyBackup={hasKeyBackup}
            hasPeerChat={chats.some((c) => c.type !== 'self')}
            onOpenProfileSetup={onOpenProfileSetup || onOpenProfile}
            onOpenKeyBackup={onOpenKeyBackup}
            onOpenNewChat={onOpenNewChat}
            onOpenDemoAiCall={onOpenDemoAiCall}
            onOpenPagesGroups={onOpenPagesGroups}
            onOpenMediaEditor={onOpenMediaEditor}
          />
        )}
        {filteredChats.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {filter === 'archived'
                ? 'No archived conversations'
                : filter === 'unread'
                ? 'All caught up — no unread messages'
                : 'No conversations found'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {filter === 'archived'
                ? 'Archive any chat from its options menu to keep your main list tidy.'
                : filter === 'unread'
                ? 'New messages in muted or other chats will show up here.'
                : 'Try another search word or start a brand new chat.'}
            </p>
            {filter === 'unread' ? (
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="mt-4 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 transition-colors cursor-pointer"
              >
                Show All Chats
              </button>
            ) : (
              filter !== 'archived' && (
                <button
                  type="button"
                  onClick={onOpenNewChat}
                  className="mt-4 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors cursor-pointer"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  Start a Chat
                </button>
              )
            )}
          </div>
        ) : (
          filteredChats.map((chat) => {
            const isActive = chat.id === activeChatId;
            const isArchived = archivedChatIds.includes(chat.id);
            const chatCustom = chatCustomizations?.[chat.id];
            const isPinned = Boolean(chatCustom?.pinned);
            const isMuted = Boolean(chatCustom?.muted);
            const clearedAtMs = chatCustom?.clearedAtMs || 0;
            const lastMsgMs = chat.lastMessageAt?.toMillis?.() ?? 0;
            const isClearedPreview = clearedAtMs > 0 && lastMsgMs <= clearedAtMs;
            const preview = isClearedPreview
              ? 'Chat history cleared'
              : decryptedPreviews[chat.id] || 'Private chat ready';
            const timeMs = chat.lastMessageAt?.toMillis?.() ?? chat.updatedAt?.toMillis?.();
            const peerUid =
              chat.type === 'direct'
                ? chat.memberUids.find((uid) => uid !== profile.uid)
                : undefined;
            const peerEntry = peerUid ? peerDirectories[peerUid] : undefined;
            const isSavedPeer = Boolean(peerUid && savedContactUidSet?.has(peerUid));
            const effectiveNowMs = nowMs ?? Date.now();
            const showPeerPresence = canViewerSeeOnlineStatus(peerEntry, profile.uid, {
              isSavedContact: isSavedPeer,
            });
            const peerPresence = showPeerPresence
              ? resolveEffectivePresence(peerEntry, effectiveNowMs)
              : undefined;
            const peerStatusTooltip = showPeerPresence
              ? formatPeerLastSeenLabel(peerEntry, profile.uid, locale, effectiveNowMs, {
                  isSavedContact: isSavedPeer,
                })
              : undefined;
            const participantSubtitle =
              chat.type === 'group' && (participantNamesMap[chat.id] || []).length > 0
                ? participantNamesMap[chat.id].join(', ')
                : null;

            const avatarTargetUid =
              chat.type === 'direct' ? peerUid : chat.type === 'self' ? profile.uid : undefined;
            const unreadCount = unreadCounts?.[chat.id] || 0;

            return (
              <div
                key={chat.id}
                className={`group relative flex items-center transition-colors ${
                  isActive
                    ? 'bg-[#F0F2F5] dark:bg-[#2A3942]'
                    : 'hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]'
                }`}
              >
                <div className="flex-1 min-w-0 px-3.5 sm:px-4 py-3 flex items-center gap-3 min-h-[72px]">
                  <button
                    type="button"
                    onClick={(e) => {
                      if (avatarTargetUid) {
                        e.stopPropagation();
                        onOpenProfileViewer(avatarTargetUid);
                      } else {
                        onSelectChat(chat.id);
                      }
                    }}
                    aria-label={
                      avatarTargetUid ? `View ${chat.title} profile` : `Open ${chat.title}`
                    }
                    title={
                      avatarTargetUid
                        ? `${chat.title}${peerStatusTooltip ? ` · ${peerStatusTooltip}` : ''}`
                        : chat.title
                    }
                    className={`relative h-12 w-12 rounded-full flex items-center justify-center shrink-0 text-sm font-semibold cursor-pointer ${
                      chat.type === 'self'
                        ? 'bg-[#008069]/15 dark:bg-[#00A884]/20 text-[#008069] dark:text-[#00A884]'
                        : chat.type === 'group'
                        ? 'bg-[#008069]/15 dark:bg-[#00A884]/20 text-[#008069] dark:text-[#00A884]'
                        : 'bg-[#DFE5E7] dark:bg-[#2A3942] text-[#54656F] dark:text-[#E9EDEF]'
                    }`}
                  >
                    {chat.type === 'self' && !hasCustomOrPresetAvatar ? (
                      <Bookmark className="h-5 w-5" />
                    ) : chat.type === 'group' ? (
                      <Users className="h-5 w-5" />
                    ) : (
                      <ProfileAvatar
                        avatarDataUrl={
                          chat.type === 'self' ? profile.avatarDataUrl : peerEntry?.avatarDataUrl
                        }
                        photoURL={chat.type === 'self' ? profile.photoURL : peerEntry?.photoURL}
                        displayName={chat.title}
                        className="h-12 w-12 rounded-full"
                        textClassName="text-sm font-semibold"
                        iconClassName="h-5 w-5"
                        emojiClassName="text-xl leading-none"
                        fallbackBgClassName="bg-[#DFE5E7] dark:bg-[#2A3942] text-[#54656F] dark:text-[#E9EDEF]"
                      />
                    )}
                    {peerPresence === 'online' && (
                      <span
                        aria-label="Online"
                        className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full bg-[#25D366] ring-2 ring-white dark:ring-[#111B21]"
                      />
                    )}
                    {peerPresence === 'away' && (
                      <span
                        aria-label="Away"
                        className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full bg-amber-400 ring-2 ring-white dark:ring-[#111B21]"
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectChat(chat.id)}
                    className="min-w-0 flex-1 text-left cursor-pointer py-0.5"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        className={`text-[15px] text-[#111B21] dark:text-[#E9EDEF] truncate inline-flex items-center gap-1.5 min-w-0 ${
                          unreadCount > 0 ? 'font-bold' : 'font-semibold'
                        }`}
                      >
                        <span className="truncate">{chat.title}</span>
                        {chat.type === 'group' && (
                          <span className="font-mono text-[11px] font-normal text-[#667781] dark:text-[#8696A0] shrink-0">
                            ({chat.memberUids.length})
                          </span>
                        )}
                      </span>
                      <span
                        className={`text-[11px] tabular-nums shrink-0 ${
                          unreadCount > 0
                            ? 'font-semibold text-[#1FA855] dark:text-[#00A884]'
                            : 'text-[#667781] dark:text-[#8696A0]'
                        }`}
                      >
                        {formatShortTime(timeMs, locale)}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center justify-between gap-2 text-[13px] text-[#667781] dark:text-[#8696A0]">
                      <span
                        dir="auto"
                        className={`truncate flex-1 ${
                          isClearedPreview
                            ? 'italic opacity-75'
                            : unreadCount > 0
                            ? 'font-medium text-[#111B21] dark:text-[#E9EDEF]'
                            : ''
                        }`}
                      >
                        {participantSubtitle && searchQuery.trim()
                          ? `${participantSubtitle} · ${preview}`
                          : preview}
                      </span>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isMuted && (
                          <BellOff className="h-3.5 w-3.5 text-[#8696A0] shrink-0" aria-label="Muted" />
                        )}
                        {isPinned && (
                          <Pin className="h-3.5 w-3.5 text-[#8696A0] shrink-0" aria-label="Pinned chat" />
                        )}
                        {unreadCount > 0 && (
                          <span
                            aria-label={`${unreadCount} unread messages`}
                            className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#25D366] text-[11px] font-bold text-[#111B21] tabular-nums shrink-0"
                          >
                            {unreadCount > 99 ? '99+' : unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </div>

                <div className="mr-1.5 flex items-center gap-0.5 shrink-0">
                  {chat.type !== 'self' && onStartChatCall && (
                    <div className="hidden sm:flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onStartChatCall(chat, 'voice');
                        }}
                        title={`Voice call ${chat.title}`}
                        aria-label={`Voice call ${chat.title}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all cursor-pointer"
                      >
                        <Phone className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onStartChatCall(chat, 'video');
                        }}
                        title={`Video call ${chat.title}`}
                        aria-label={`Video call ${chat.title}`}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-sky-600 dark:text-sky-400 hover:bg-sky-500/15 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all cursor-pointer"
                      >
                        <Video className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                  <div className="opacity-70 sm:opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                    <ActionMenu
                      ariaLabel={`Actions for ${chat.title}`}
                      title="Chat options"
                      items={[
                        {
                          id: 'open',
                          label: 'Open Conversation',
                          icon: <MessageSquare className="h-4 w-4 text-emerald-500" />,
                          onSelect: () => onSelectChat(chat.id),
                        },
                        ...(chat.type !== 'self' && onStartChatCall
                          ? [
                              {
                                id: 'voice-call',
                                label: 'Voice Call',
                                icon: <Phone className="h-4 w-4 text-emerald-500" />,
                                onSelect: () => onStartChatCall(chat, 'voice'),
                              } as ActionMenuItem,
                              {
                                id: 'video-call',
                                label: 'Video Call',
                                icon: <Video className="h-4 w-4 text-sky-500" />,
                                onSelect: () => onStartChatCall(chat, 'video'),
                              } as ActionMenuItem,
                            ]
                          : []),
                      ...(onTogglePinChat
                        ? [
                            {
                              id: 'pin',
                              label: isPinned ? 'Unpin Chat' : 'Pin Chat to Top',
                              icon: isPinned ? (
                                <PinOff className="h-4 w-4 text-amber-500" />
                              ) : (
                                <Pin className="h-4 w-4 text-emerald-500" />
                              ),
                              onSelect: () => onTogglePinChat(chat.id),
                            } as ActionMenuItem,
                          ]
                        : []),
                      ...(onToggleMuteChat
                        ? [
                            {
                              id: 'mute',
                              label: isMuted ? 'Unmute Notifications' : 'Mute Notifications',
                              icon: isMuted ? (
                                <Bell className="h-4 w-4 text-emerald-500" />
                              ) : (
                                <BellOff className="h-4 w-4 text-slate-500" />
                              ),
                              onSelect: () => onToggleMuteChat(chat.id),
                            } as ActionMenuItem,
                          ]
                        : []),
                      ...(avatarTargetUid
                        ? [
                            {
                              id: 'profile',
                              label: 'View Profile Card',
                              icon: <UserIcon className="h-4 w-4 text-sky-500" />,
                              onSelect: () => onOpenProfileViewer(avatarTargetUid),
                            } as ActionMenuItem,
                          ]
                        : []),
                      {
                        id: 'archive',
                        label: isArchived ? 'Unarchive Chat' : 'Archive Chat',
                        icon: isArchived ? (
                          <ArchiveRestore className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <Archive className="h-4 w-4 text-slate-500" />
                        ),
                        onSelect: () => onToggleArchiveChat(chat.id),
                      },
                      ...(onClearChatHistory
                        ? [
                            {
                              id: 'clear-history',
                              label: 'Clear Chat History',
                              sublabel: 'Wipe messages from view',
                              icon: <Eraser className="h-4 w-4 text-amber-500" />,
                              onSelect: () => onClearChatHistory(chat),
                            } as ActionMenuItem,
                          ]
                        : []),
                      ...(onDeleteOrLeaveChat
                        ? [
                            {
                              id: 'delete-chat',
                              label:
                                chat.type === 'self'
                                  ? 'Clear All Saved Notes'
                                  : chat.type === 'group' && chat.createdBy !== profile.uid
                                  ? 'Leave Group Chat'
                                  : 'Delete Chat Forever',
                              icon: <Trash2 className="h-4 w-4 text-rose-500" />,
                              danger: true,
                              onSelect: () => onDeleteOrLeaveChat(chat),
                            } as ActionMenuItem,
                          ]
                        : []),
                    ]}
                    trigger={<MoreVertical className="h-4 w-4" />}
                    triggerClassName="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  />
                  </div>
                </div>
              </div>
            );
          })
        )}

        {/* On-demand People Search shortcut ONLY while user is actively searching */}
        {searchQuery.trim().length >= 2 && (
          <div className="p-3 bg-slate-50/70 dark:bg-[#0B0F14]/70 space-y-2">
            {inlinePeopleMatch && (
              <div className="rounded-xl border border-emerald-500/30 bg-white dark:bg-[#131922] px-3 py-2.5 flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenProfileViewer(inlinePeopleMatch.uid)}
                  className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                >
                  <ProfileAvatar
                    avatarDataUrl={inlinePeopleMatch.avatarDataUrl}
                    photoURL={inlinePeopleMatch.photoURL}
                    displayName={inlinePeopleMatch.displayName}
                    className="h-9 w-9 rounded-full shrink-0"
                    textClassName="text-xs font-bold"
                    iconClassName="h-4 w-4"
                    emojiClassName="text-base leading-none"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {inlinePeopleMatch.displayName}
                    </p>
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 truncate">
                      {inlinePeopleMatch.username && inlinePeopleMatch.allowSearchByUsername !== false
                        ? `@${inlinePeopleMatch.username} · `
                        : ''}
                      ClearLine match
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenProfileViewer(inlinePeopleMatch.uid)}
                    title="View Profile"
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                  </button>
                  {onStartDirectCall && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          void onStartDirectCall(inlinePeopleMatch, 'voice');
                          setSearchQuery('');
                        }}
                        title={`Voice call ${inlinePeopleMatch.displayName}`}
                        aria-label={`Voice call ${inlinePeopleMatch.displayName}`}
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 cursor-pointer"
                      >
                        <Phone className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void onStartDirectCall(inlinePeopleMatch, 'video');
                          setSearchQuery('');
                        }}
                        title={`Video call ${inlinePeopleMatch.displayName}`}
                        aria-label={`Video call ${inlinePeopleMatch.displayName}`}
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 cursor-pointer"
                      >
                        <Video className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  {onStartDirectChat && (
                    <button
                      type="button"
                      onClick={() => {
                        void onStartDirectChat(inlinePeopleMatch);
                        setSearchQuery('');
                      }}
                      className="min-h-[34px] px-2.5 rounded-lg bg-emerald-600 text-[11px] font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                    >
                      Message
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              {onOpenUniversalSearch && (
                <button
                  type="button"
                  onClick={() => onOpenUniversalSearch(searchQuery.trim())}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 flex items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0 font-semibold">
                    <Sparkles className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span className="truncate">
                      Explore all chats, posts, pages, groups &amp; places for &ldquo;
                      {searchQuery.trim()}&rdquo;
                    </span>
                  </span>
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-300 shrink-0">
                    Explore
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onOpenDiscover(searchQuery.trim())}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 hover:border-emerald-500/40 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Compass className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span className="truncate">
                    {searchingPeople
                      ? 'Searching ClearLine directory...'
                      : `Search people for "${searchQuery.trim()}"`}
                  </span>
                </span>
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                  Find
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {onChangeLocale && (
        <LanguagePicker
          isOpen={showLanguagePicker}
          selectedLocale={locale}
          onSelect={onChangeLocale}
          onClose={() => setShowLanguagePicker(false)}
        />
      )}
    </aside>
  );
};
