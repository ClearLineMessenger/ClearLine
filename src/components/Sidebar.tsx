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
  Bot,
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
import { canViewerSeeOnlineStatus, lookupUserByEmailOrUid } from '../lib/chatService';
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
}) => {
  const { t } = useTranslation(locale);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [logoError, setLogoError] = useState(false);
  const [showLanguagePicker, setShowLanguagePicker] = useState(false);
  const [inlinePeopleMatch, setInlinePeopleMatch] = useState<UserDirectoryEntry | null>(null);
  const [searchingPeople, setSearchingPeople] = useState(false);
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

  const groupedStatuses = useMemo(() => {
    const map = new Map<
      string,
      { authorId: string; authorName: string; count: number; latestMs: number }
    >();
    statusPosts.forEach((post) => {
      const ms = post.createdAt?.toMillis?.() ?? 0;
      const existing = map.get(post.authorId);
      if (existing) {
        existing.count += 1;
        existing.latestMs = Math.max(existing.latestMs, ms);
      } else {
        map.set(post.authorId, {
          authorId: post.authorId,
          authorName: post.authorName,
          count: 1,
          latestMs: ms,
        });
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      if (a.authorId === profile.uid) return -1;
      if (b.authorId === profile.uid) return 1;
      return b.latestMs - a.latestMs;
    });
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
      label: 'New Encrypted Chat',
      sublabel: 'Direct E2EE or private room',
      icon: <MessageSquarePlus className="h-4 w-4 text-emerald-500" />,
      onSelect: onOpenNewChat,
    },
    {
      id: 'new-group',
      label: 'Create Public / Private Group',
      sublabel: 'Approvals, slow-mode & sliders',
      icon: <Users className="h-4 w-4 text-sky-500" />,
      onSelect: () => onOpenPagesGroups('create', 'group'),
    },
    {
      id: 'new-page',
      label: 'Create Public / Private Page',
      sublabel: 'Broadcast feed & subscribers',
      icon: <FilePlus2 className="h-4 w-4 text-emerald-500" />,
      onSelect: () => onOpenPagesGroups('create', 'page'),
    },
    {
      id: 'new-status',
      label: 'Post Status Update',
      sublabel: 'Text, photo, or 30s/60s video',
      icon: <Plus className="h-4 w-4 text-amber-500" />,
      onSelect: onOpenStatusComposer,
    },
    {
      id: 'global-feed',
      label: 'Global Feed & Location Posts',
      sublabel: 'Followers, lists, family & nearby',
      icon: <Globe className="h-4 w-4 text-emerald-500" />,
      onSelect: onOpenGlobalFeed,
    },
    {
      id: 'scheduled-messages',
      label: 'Scheduled Messages Queue',
      sublabel: 'Manage & edit future E2EE sends',
      icon: <CalendarClock className="h-4 w-4 text-sky-500" />,
      badgeText: pendingScheduledCount > 0 ? String(pendingScheduledCount) : undefined,
      onSelect: onOpenScheduledMessages,
    },
    {
      id: 'pages-groups',
      label: 'Pages & Community Groups',
      sublabel: 'Browse public & private spaces',
      icon: <Layers className="h-4 w-4 text-emerald-500" />,
      onSelect: () => onOpenPagesGroups('pages'),
    },
    {
      id: 'discover',
      label: 'Discover People & Suggestions',
      sublabel: 'Follow profiles & creators',
      icon: <Compass className="h-4 w-4 text-sky-500" />,
      onSelect: onOpenDiscover,
    },
    {
      id: 'contacts',
      label: 'Contacts & Mobile Sync',
      sublabel: 'Lists, phone match & groups',
      icon: <BookUser className="h-4 w-4 text-emerald-500" />,
      onSelect: onOpenContacts,
    },
    {
      id: 'archived-vault',
      label: 'Archived Vault',
      sublabel: 'Saved chats & messages',
      icon: <Archive className="h-4 w-4 text-slate-500" />,
      badgeText: totalArchiveCount > 0 ? String(totalArchiveCount) : undefined,
      onSelect: onOpenArchivedVault,
    },
    {
      id: 'safety-keys',
      label: 'Encryption Keys & Safety',
      sublabel: 'ECDH P-256 verification',
      icon: <ShieldCheck className="h-4 w-4 text-emerald-500" />,
      onSelect: onOpenSafety,
    },
    {
      id: 'toggle-status-strip',
      label: 'Status Updates Strip',
      sublabel: showStatusStrip ? 'Visible above chats' : 'Hidden to reduce clutter',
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
            sublabel: 'Workspace & policy controls',
            icon: <Shield className="h-4 w-4 text-emerald-500" />,
            onSelect: onOpenAdmin,
          },
        ]
      : []),
    ...(onOpenDemoAiCall
      ? [
          {
            id: 'demo-ai-voice-call',
            label: 'Demo AI Voice Call Test',
            sublabel: 'Skype-style mic, echo & text check',
            icon: <Phone className="h-4 w-4 text-emerald-500" />,
            onSelect: () => onOpenDemoAiCall('voice'),
          } as ActionMenuItem,
          {
            id: 'demo-ai-video-call',
            label: 'Demo AI Video Call Test',
            sublabel: 'Test camera, voice note & AI reply',
            icon: <Video className="h-4 w-4 text-sky-500" />,
            onSelect: () => onOpenDemoAiCall('video'),
          } as ActionMenuItem,
        ]
      : []),
    ...(onOpenDiagnostics
      ? [
          {
            id: 'auto-diagnostics-health',
            label: 'Auto Error & Health Monitor',
            sublabel:
              unresolvedIssuesCount > 0
                ? `${unresolvedIssuesCount} issue(s) need attention`
                : 'Automatic error detector & quick fixes',
            icon: <Activity className="h-4 w-4 text-emerald-500" />,
            badgeText: unresolvedIssuesCount > 0 ? String(unresolvedIssuesCount) : undefined,
            onSelect: onOpenDiagnostics,
          } as ActionMenuItem,
        ]
      : []),
    ...(onOpenSupport
      ? [
          {
            id: 'support-safety',
            label: 'Support, Help & Safety',
            sublabel: 'Ask questions, feedback, blocks & hidden',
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
      sublabel: 'Text scale, lock timer, backup',
      icon: <Settings className="h-4 w-4 text-slate-500" />,
      onSelect: onOpenSettings,
    },
  ];

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0F141B]">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-800/80">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onOpenProfileViewer(profile.uid)}
            title="View your watchable profile card"
            aria-label="View your profile card"
            className="h-9 w-9 rounded-xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-800 shrink-0 flex items-center justify-center hover:ring-2 hover:ring-emerald-500/60 transition-all cursor-pointer"
          >
            {hasCustomOrPresetAvatar ? (
              <ProfileAvatar
                avatarDataUrl={profile.avatarDataUrl}
                photoURL={profile.photoURL}
                displayName={profile.displayName}
                className="h-full w-full rounded-xl"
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
              <Lock className="h-4 w-4 text-emerald-500" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            title="Edit User Profile, @username & Wall Cover"
            className="min-w-0 min-h-[44px] rounded-xl px-2 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors text-left cursor-pointer"
          >
            <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
              ClearLine
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
              <span>{profile.username ? `@${profile.username}` : profile.displayName}</span>
              <span aria-hidden="true"> · </span>
              <span className="capitalize">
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
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-emerald-600 transition-colors cursor-pointer"
            >
              <Languages className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenNewChat}
            aria-label="Start new chat"
            title="Start a new encrypted chat or group"
            className="min-h-[40px] px-3 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors cursor-pointer whitespace-nowrap"
          >
            <MessageSquarePlus className="h-4 w-4 shrink-0" />
            <span>New</span>
          </button>

          <ActionMenu
            ariaLabel="Main messenger menu"
            title="Pages, Groups, Contacts, Archive & Settings"
            items={mainMenuItems}
            trigger={<MoreVertical className="h-4 w-4" />}
            triggerClassName="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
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
      <div className="p-3 space-y-2.5 border-b border-slate-200 dark:border-slate-800/80">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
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
              className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] pl-10 pr-8 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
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
              className="min-h-[40px] px-2.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 cursor-pointer transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">Explore</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#131922]">
          {(['all', 'unread', 'direct', 'group', 'archived'] as ChatFilter[]).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`min-h-[34px] px-1 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1 cursor-pointer ${
                filter === tab
                  ? 'bg-white dark:bg-[#1D2633] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                <span className="font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {unreadChatsCount}
                </span>
              )}
              {tab === 'archived' && archivedChatIds.length > 0 && (
                <span className="font-mono text-[10px] opacity-75 tabular-nums">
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
              className="min-h-[38px] px-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Phone className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t('callTab')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenGlobalFeed}
            className="min-h-[38px] px-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#131922] hover:border-emerald-500/50 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Globe className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
            <span className="truncate">{t('globalFeed')}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenPagesGroups('pages')}
            className="min-h-[38px] px-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#131922] hover:border-emerald-500/50 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Layers className="h-3.5 w-3.5 text-sky-500 shrink-0" />
            <span className="truncate">{t('pagesTab')}</span>
          </button>
          {onOpenMediaEditor && (
            <button
              type="button"
              onClick={onOpenMediaEditor}
              title="Open Photo & Video Editor Studio (auto-saved drafts)"
              className="min-h-[38px] px-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#131922] hover:border-emerald-500/50 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              <span className="truncate">Studio</span>
              {draftsCount > 0 && (
                <span className="rounded-full bg-emerald-600 px-1.5 py-0.2 text-[9px] font-mono font-bold text-white tabular-nums shrink-0">
                  {draftsCount}
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Status Updates Strip */}
      <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800/80">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleStatusStrip}
            aria-expanded={showStatusStrip}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <span>{t('statusUpdates')}</span>
            {showStatusStrip ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
          <div className="flex items-center gap-2">
            {!showStatusStrip && groupedStatuses.length > 0 && (
              <span className="font-mono text-[11px] tabular-nums text-emerald-600 dark:text-emerald-400">
                {groupedStatuses.length} active
              </span>
            )}
            <button
              type="button"
              onClick={onToggleStatusStrip}
              className="text-[11px] font-medium text-slate-400 hover:text-emerald-500 cursor-pointer"
            >
              {showStatusStrip ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        {showStatusStrip && (
          <div className="mt-2 flex items-center gap-3 overflow-x-auto pb-0.5">
            <motion.button
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.94 }}
              type="button"
              onClick={onOpenStatusComposer}
              aria-label="Add text, photo, or video status"
              className="flex flex-col items-center gap-1 shrink-0 min-w-[56px] min-h-[44px] cursor-pointer group"
            >
              <div className="h-11 w-11 rounded-full border-2 border-dashed border-emerald-500/70 bg-emerald-500/10 flex items-center justify-center text-emerald-600 dark:text-emerald-400 group-hover:bg-emerald-500/20 transition-colors">
                <Plus className="h-5 w-5" />
              </div>
              <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate max-w-[60px]">
                {t('addStatus')}
              </span>
            </motion.button>

            {groupedStatuses.map((group) => {
              const isMine = group.authorId === profile.uid;
              const statusPeer = isMine ? null : peerDirectories[group.authorId];
              return (
                <motion.button
                  key={group.authorId}
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={() => onOpenStatusViewer(group.authorId)}
                  aria-label={`View status updates by ${isMine ? 'you' : group.authorName}`}
                  className="flex flex-col items-center gap-1 shrink-0 min-w-[56px] min-h-[44px] cursor-pointer"
                >
                  <div className="relative p-[2px] rounded-full bg-gradient-to-tr from-emerald-500 to-teal-400">
                    <div className="h-10 w-10 rounded-full bg-white dark:bg-[#0F141B] p-[2px]">
                      <ProfileAvatar
                        avatarDataUrl={isMine ? profile.avatarDataUrl : statusPeer?.avatarDataUrl}
                        photoURL={isMine ? profile.photoURL : statusPeer?.photoURL}
                        displayName={group.authorName}
                        className="h-full w-full rounded-full"
                        textClassName="text-xs font-semibold"
                        iconClassName="h-4 w-4"
                        emojiClassName="text-base leading-none"
                        fallbackBgClassName="bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100"
                      />
                    </div>
                    {group.count > 1 && (
                      <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-emerald-600 text-[10px] font-mono font-bold text-white flex items-center justify-center tabular-nums">
                        {group.count}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate max-w-[60px]">
                    {isMine ? 'My Status' : group.authorName.split(' ')[0]}
                  </span>
                </motion.button>
              );
            })}
          </div>
        )}
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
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
                ? 'Archive any chat from its header or row action to organize your inbox.'
                : filter === 'unread'
                ? 'New encrypted messages in muted or other threads will appear here.'
                : 'Try a different title/participant search or start a new encrypted chat.'}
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
                  Start Encrypted Chat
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
              : decryptedPreviews[chat.id] || 'End-to-end encrypted channel';
            const timeMs = chat.lastMessageAt?.toMillis?.() ?? chat.updatedAt?.toMillis?.();
            const peerUid =
              chat.type === 'direct'
                ? chat.memberUids.find((uid) => uid !== profile.uid)
                : undefined;
            const peerEntry = peerUid ? peerDirectories[peerUid] : undefined;
            const showPeerPresence = canViewerSeeOnlineStatus(peerEntry, profile.uid);
            const peerPresence = showPeerPresence ? peerEntry?.presence : undefined;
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
                    ? 'bg-emerald-500/10 dark:bg-emerald-500/12'
                    : 'hover:bg-slate-50 dark:hover:bg-[#151C26]'
                }`}
              >
                <div className="flex-1 min-w-0 px-4 py-3.5 flex items-center gap-3 min-h-[68px]">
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
                    title={avatarTargetUid ? `View ${chat.title}'s profile` : chat.title}
                    className={`relative h-11 w-11 rounded-full flex items-center justify-center shrink-0 text-sm font-semibold cursor-pointer ${
                      chat.type === 'self'
                        ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400'
                        : chat.type === 'group'
                        ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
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
                        className="h-11 w-11 rounded-full"
                        textClassName="text-sm font-semibold"
                        iconClassName="h-5 w-5"
                        emojiClassName="text-xl leading-none"
                        fallbackBgClassName="bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                      />
                    )}
                    {peerPresence === 'online' && (
                      <span
                        aria-label="Online"
                        className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#0F141B]"
                      />
                    )}
                    {peerPresence === 'away' && (
                      <span
                        aria-label="Away"
                        className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-amber-400 ring-2 ring-white dark:ring-[#0F141B]"
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectChat(chat.id)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white truncate inline-flex items-center gap-1 min-w-0">
                        {isPinned && (
                          <Pin className="h-3 w-3 text-emerald-500 shrink-0" aria-label="Pinned chat" />
                        )}
                        <span className="truncate">{chat.title}</span>
                        {isMuted && (
                          <BellOff className="h-3 w-3 text-slate-400 shrink-0" aria-label="Muted" />
                        )}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        {formatShortTime(timeMs, locale)}
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <div className="min-w-0 flex items-center gap-1.5 flex-1">
                        <Lock className="h-3 w-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span
                          dir="auto"
                          className={`truncate ${isClearedPreview ? 'italic opacity-80' : ''}`}
                        >
                          {participantSubtitle && searchQuery.trim()
                            ? `${participantSubtitle} · ${preview}`
                            : preview}
                        </span>
                        {peerPresence && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[11px] capitalize text-emerald-600 dark:text-emerald-400 shrink-0">
                              {peerPresence}
                            </span>
                          </>
                        )}
                        {chat.type === 'group' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[11px] shrink-0">
                              {chat.memberUids.length}
                            </span>
                          </>
                        )}
                      </div>
                      {unreadCount > 0 && (
                        <span
                          aria-label={`${unreadCount} unread messages`}
                          className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-600 text-[10px] font-mono font-bold text-white tabular-nums shrink-0"
                        >
                          {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                      )}
                    </div>
                  </button>
                </div>

                <div className="mr-2 flex items-center gap-0.5 shrink-0">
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
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all cursor-pointer"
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
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-sky-600 dark:text-sky-400 hover:bg-sky-500/15 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-all cursor-pointer"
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
