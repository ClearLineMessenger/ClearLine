import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Ban,
  Bell,
  BookUser,
  Bot,
  CalendarClock,
  Check,
  ChevronRight,
  Compass,
  Eye,
  Globe,
  HelpCircle,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  MessageSquare,
  Moon,
  Palette,
  Pencil,
  Plus,
  Search,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatedPresenceBadge, AnimatedPresenceStatus } from './PresenceIndicator';
import { ProfileAvatar } from './ProfileMediaVisuals';
import { VerifiedBadge } from './VerifiedBadge';
import { getLocaleOption } from '../lib/locales';
import { canViewerSeeOnlineStatus, resolveEffectivePresence } from '../lib/presence';
import type {
  CallPermission,
  FollowEdge,
  OnlineShareMode,
  OnlineVisibility,
  ProfileViewRecord,
  StatusVisibility,
  ThemePreference,
  UserContact,
  UserDirectoryEntry,
  UserPresence,
  UserPrivateProfile,
} from '../types/chat';

export type YouHubSubView = 'main' | 'privacy' | 'last_seen' | 'alerts_views';

interface YouHubPanelProps {
  profile: UserPrivateProfile;
  currentPresence: UserPresence;
  myVerifiedBadge?: boolean;
  locale: string;
  theme: ThemePreference;
  isAdmin: boolean;
  savedContacts: UserContact[];
  peerDirectories?: Record<string, UserDirectoryEntry>;
  followersEdges?: FollowEdge[];
  followingEdges?: FollowEdge[];
  profileViews?: ProfileViewRecord[];
  blockedCount: number;
  pendingScheduledCount: number;
  archivedCount: number;
  draftsCount: number;
  unresolvedIssuesCount: number;
  hasKeyBackup: boolean;
  initialView?: YouHubSubView;
  onUpdatePrivacyPrefs: (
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
  ) => Promise<void>;
  onUpdateNotificationPrefs?: (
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
  ) => Promise<void>;
  onSwitchPresence?: (presence: UserPresence) => Promise<void>;
  onDeleteProfileView?: (viewerUid: string) => Promise<void>;
  onOpenProfileAlerts?: () => void;
  onQuickSaveStatusMessage: (statusMessage: string) => Promise<void>;
  onToggleTheme: () => void;
  onOpenProfile: () => void;
  onOpenProfileViewer: (uid: string) => void;
  onOpenStatusComposer: () => void;
  onOpenContacts: () => void;
  onOpenDiscover: () => void;
  onOpenGlobalFeed: () => void;
  onOpenPagesGroups: () => void;
  onOpenScheduledMessages: () => void;
  onOpenArchivedVault: () => void;
  onOpenMediaEditor: () => void;
  onOpenChatCustomization: () => void;
  onOpenSafety: () => void;
  onOpenKeyBackup: () => void;
  onOpenSettings: () => void;
  onOpenSupport: (tab?: 'ask' | 'safety') => void;
  onOpenDiagnostics: () => void;
  onOpenDemoAiCall: () => void;
  onOpenAdmin: () => void;
  onLockNow: () => void;
  onSignOut: () => void;
}

const LAST_SEEN_LABELS: Record<OnlineVisibility, string> = {
  everyone: 'Everyone',
  contacts: 'My contacts',
  except: 'My contacts except...',
  specific: 'Selected contacts',
  nobody: 'Nobody',
};

const QUICK_MOODS = [
  'Available on ClearLine',
  'At work 💼',
  'Busy — text only',
  'Listening to music 🎧',
  'On a call',
  'Out & about ☀️',
];

export const YouHubPanel: React.FC<YouHubPanelProps> = ({
  profile,
  currentPresence,
  myVerifiedBadge = false,
  locale,
  theme,
  isAdmin,
  savedContacts,
  peerDirectories = {},
  followersEdges = [],
  followingEdges = [],
  profileViews = [],
  blockedCount,
  pendingScheduledCount,
  archivedCount,
  draftsCount,
  unresolvedIssuesCount,
  hasKeyBackup,
  initialView = 'main',
  onUpdatePrivacyPrefs,
  onUpdateNotificationPrefs,
  onSwitchPresence,
  onDeleteProfileView,
  onOpenProfileAlerts,
  onQuickSaveStatusMessage,
  onToggleTheme,
  onOpenProfile,
  onOpenProfileViewer,
  onOpenStatusComposer,
  onOpenContacts,
  onOpenDiscover,
  onOpenGlobalFeed,
  onOpenPagesGroups,
  onOpenScheduledMessages,
  onOpenArchivedVault,
  onOpenMediaEditor,
  onOpenChatCustomization,
  onOpenSafety,
  onOpenKeyBackup,
  onOpenSettings,
  onOpenSupport,
  onOpenDiagnostics,
  onOpenDemoAiCall,
  onOpenAdmin,
  onLockNow,
  onSignOut,
}) => {
  const [subView, setSubView] = useState<YouHubSubView>(initialView);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [checkupDismissed, setCheckupDismissed] = useState(false);
  const [editingMood, setEditingMood] = useState(false);
  const [moodDraft, setMoodDraft] = useState(profile.statusMessage || '');
  const [savingMood, setSavingMood] = useState(false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [switchingPresence, setSwitchingPresence] = useState(false);

  const onlineVis: OnlineVisibility = profile.onlineVisibility || 'everyone';
  const onlineShareMode: OnlineShareMode =
    profile.onlineShareMode === 'everyone' ? 'everyone' : 'same_as_last_seen';
  const exceptUids = profile.onlineExceptUids || [];
  const visibleUids = profile.onlineVisibleUids || [];
  const localeName = getLocaleOption(locale)?.nativeName || locale;
  const followersCount = followersEdges.length;
  const subscribersCount = followersEdges.filter((e) => e.subscribed).length;
  const watchedCount = (profile.watchedPresenceUids || []).length;
  const savedContactUidSet = useMemo(
    () => new Set(savedContacts.map((c) => c.contactUid)),
    [savedContacts]
  );

  const handleShareProfile = async () => {
    const shareText = profile.username
      ? `Message ${profile.displayName} (@${profile.username}) on ClearLine: ${window.location.origin}`
      : `Message ${profile.displayName} on ClearLine: ${window.location.origin}`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleSaveMood = async (val: string) => {
    setSavingMood(true);
    try {
      await onQuickSaveStatusMessage(val.trim() || 'Available on ClearLine');
      setEditingMood(false);
    } finally {
      setSavingMood(false);
    }
  };

  const updateVisibility = async (nextVis: OnlineVisibility) => {
    setSavingPrivacy(true);
    try {
      await onUpdatePrivacyPrefs({ onlineVisibility: nextVis });
    } finally {
      setSavingPrivacy(false);
    }
  };

  const updateOnlineShareMode = async (mode: OnlineShareMode) => {
    setSavingPrivacy(true);
    try {
      await onUpdatePrivacyPrefs({ onlineShareMode: mode });
    } finally {
      setSavingPrivacy(false);
    }
  };

  const toggleExceptUid = async (uid: string) => {
    setSavingPrivacy(true);
    const next = exceptUids.includes(uid)
      ? exceptUids.filter((id) => id !== uid)
      : [...exceptUids, uid];
    try {
      await onUpdatePrivacyPrefs({ onlineVisibility: 'except', onlineExceptUids: next });
    } finally {
      setSavingPrivacy(false);
    }
  };

  const toggleSpecificUid = async (uid: string) => {
    setSavingPrivacy(true);
    const next = visibleUids.includes(uid)
      ? visibleUids.filter((id) => id !== uid)
      : [...visibleUids, uid];
    try {
      await onUpdatePrivacyPrefs({ onlineVisibility: 'specific', onlineVisibleUids: next });
    } finally {
      setSavingPrivacy(false);
    }
  };

  const mainRows = useMemo(
    () => [
      {
        id: 'privacy',
        title: 'Privacy',
        subtitle: `Last seen: ${LAST_SEEN_LABELS[onlineVis]} · ${blockedCount} blocked`,
        icon: <Lock className="h-5 w-5 text-[#54656F] dark:text-[#AEBAC1]" />,
        onClick: () => setSubView('privacy'),
      },
      {
        id: 'alerts-views',
        title: 'Profile Views & Presence Alerts',
        subtitle: `${profileViews.length} view${profileViews.length === 1 ? '' : 's'} · ${watchedCount} watched contact${watchedCount === 1 ? '' : 's'} · Follow & online alerts`,
        icon: <Bell className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />,
        badge: profileViews.length > 0 ? String(profileViews.length) : undefined,
        onClick: () => setSubView('alerts_views'),
      },
      {
        id: 'account',
        title: 'Account & Safety Keys',
        subtitle: hasKeyBackup
          ? 'Safety keys, cloud backup & biometric lock'
          : 'Back up encryption keys & verify safety codes',
        icon: <KeyRound className="h-5 w-5 text-[#54656F] dark:text-[#AEBAC1]" />,
        badge: !hasKeyBackup ? 'Backup' : undefined,
        onClick: onOpenKeyBackup,
      },
      {
        id: 'lists',
        title: 'Contacts & Lists',
        subtitle: `Manage ${savedContacts.length} contacts, phone sync & custom lists`,
        icon: <BookUser className="h-5 w-5 text-[#54656F] dark:text-[#AEBAC1]" />,
        onClick: onOpenContacts,
      },
      {
        id: 'chats',
        title: 'Chats & Scheduled Queue',
        subtitle: `Chat wallpaper, archived vault (${archivedCount}) & scheduled (${pendingScheduledCount})`,
        icon: <MessageSquare className="h-5 w-5 text-[#54656F] dark:text-[#AEBAC1]" />,
        onClick: onOpenChatCustomization,
      },
      {
        id: 'appearance',
        title: 'Appearance & Language',
        subtitle: `${theme === 'dark' ? 'Dark' : 'Light'} mode · ${localeName} · Text size`,
        icon: <Palette className="h-5 w-5 text-[#54656F] dark:text-[#AEBAC1]" />,
        trailing: (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleTheme();
            }}
            aria-label="Toggle Light or Dark mode"
            className="min-h-[34px] px-3 rounded-full bg-[#F0F2F5] dark:bg-[#202C33] text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {theme === 'dark' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            <span>{theme === 'dark' ? 'Dark' : 'Light'}</span>
          </button>
        ),
        onClick: onOpenSettings,
      },
      {
        id: 'discover-people',
        title: 'Discover People',
        subtitle: 'Find friends, creators & @usernames worldwide',
        icon: <Compass className="h-5 w-5 text-[#54656F] dark:text-[#AEBAC1]" />,
        onClick: onOpenDiscover,
      },
      {
        id: 'discover-feed',
        title: 'Global Feed & Discovery',
        subtitle: 'Browse global posts & live location stream',
        icon: <Globe className="h-5 w-5 text-[#54656F] dark:text-[#AEBAC1]" />,
        onClick: onOpenGlobalFeed,
      },
      {
        id: 'pages-groups',
        title: 'Pages & Communities',
        subtitle: 'Manage your public channels, groups, polls & events',
        icon: <Layers className="h-5 w-5 text-[#54656F] dark:text-[#AEBAC1]" />,
        onClick: onOpenPagesGroups,
      },
      {
        id: 'studio',
        title: 'Photo & Video Studio',
        subtitle:
          draftsCount > 0
            ? `${draftsCount} saved draft${draftsCount === 1 ? '' : 's'} ready`
            : 'Crop, filter, sticker & export media',
        icon: <Sparkles className="h-5 w-5 text-[#54656F] dark:text-[#AEBAC1]" />,
        onClick: onOpenMediaEditor,
      },
      {
        id: 'scheduled',
        title: 'Scheduled Messages',
        subtitle:
          pendingScheduledCount > 0
            ? `${pendingScheduledCount} queued for future delivery`
            : 'Schedule messages for later delivery',
        icon: <CalendarClock className="h-5 w-5 text-[#54656F] dark:text-[#AEBAC1]" />,
        onClick: onOpenScheduledMessages,
      },
      {
        id: 'vault',
        title: 'Saved & Archived Vault',
        subtitle:
          archivedCount > 0
            ? `${archivedCount} archived chats & saved messages`
            : 'Keep important messages & chats tucked away',
        icon: <Archive className="h-5 w-5 text-[#54656F] dark:text-[#AEBAC1]" />,
        onClick: onOpenArchivedVault,
      },
      {
        id: 'call-test',
        title: 'Voice & Video Self-Test',
        subtitle: 'Test microphone, camera, blur & screen share',
        icon: <Bot className="h-5 w-5 text-[#54656F] dark:text-[#AEBAC1]" />,
        onClick: onOpenDemoAiCall,
      },
      {
        id: 'help',
        title: 'Help, Support & Diagnostics',
        subtitle:
          unresolvedIssuesCount > 0
            ? `${unresolvedIssuesCount} diagnostic note(s) · Support & feedback`
            : 'Questions, safety center & health diagnostics',
        icon: <HelpCircle className="h-5 w-5 text-[#54656F] dark:text-[#AEBAC1]" />,
        onClick: () => onOpenSupport('ask'),
      },
      ...(isAdmin
        ? [
            {
              id: 'admin',
              title: 'Admin Control Center',
              subtitle: 'Users, policies, reports, support inbox & moderation',
              icon: <Shield className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />,
              badge: 'Admin',
              onClick: onOpenAdmin,
            },
          ]
        : []),
      {
        id: 'all-settings',
        title: 'All Preferences & Sliders',
        subtitle: 'Notifications, auto-lock, data saver & device cache',
        icon: <Settings className="h-5 w-5 text-[#54656F] dark:text-[#AEBAC1]" />,
        onClick: onOpenSettings,
      },
    ],
    [
      onlineVis,
      blockedCount,
      profileViews.length,
      watchedCount,
      hasKeyBackup,
      savedContacts.length,
      archivedCount,
      pendingScheduledCount,
      theme,
      localeName,
      draftsCount,
      unresolvedIssuesCount,
      isAdmin,
      onOpenKeyBackup,
      onOpenContacts,
      onOpenChatCustomization,
      onToggleTheme,
      onOpenSettings,
      onOpenDiscover,
      onOpenGlobalFeed,
      onOpenPagesGroups,
      onOpenMediaEditor,
      onOpenScheduledMessages,
      onOpenArchivedVault,
      onOpenDemoAiCall,
      onOpenSupport,
      onOpenAdmin,
    ]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return mainRows;
    return mainRows.filter(
      (r) => r.title.toLowerCase().includes(q) || r.subtitle.toLowerCase().includes(q)
    );
  }, [mainRows, searchQuery]);

  // SUB-VIEW 3: PROFILE VIEWS & PRESENCE ALERTS
  if (subView === 'alerts_views') {
    const togglePref = async (
      key:
        | 'profileViewsEnabled'
        | 'notifyOnProfileView'
        | 'notifyOnFollow'
        | 'notifyOnOnline'
        | 'notifyOnOffline'
        | 'notifySubscribedContent',
      nextVal: boolean
    ) => {
      if (!onUpdateNotificationPrefs) return;
      setSavingPrivacy(true);
      try {
        await onUpdateNotificationPrefs({ [key]: nextVal });
      } finally {
        setSavingPrivacy(false);
      }
    };

    return (
      <div className="flex-1 flex flex-col h-full w-full bg-white dark:bg-[#111B21] overflow-hidden">
        <header className="px-4 sm:px-6 py-3 border-b border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#111B21] shrink-0">
          <div className="max-w-3xl mx-auto w-full flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSubView('main')}
                aria-label="Back to You hub"
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33] cursor-pointer"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <h2 className="text-lg font-bold text-[#111B21] dark:text-[#E9EDEF] truncate">
                Views &amp; Presence Alerts
              </h2>
            </div>
            {onOpenProfileAlerts && (
              <button
                type="button"
                onClick={onOpenProfileAlerts}
                className="min-h-[36px] px-3.5 rounded-full bg-[#D8FDD2] dark:bg-[#0A332C] text-xs font-semibold text-[#008069] dark:text-[#00A884] shrink-0 cursor-pointer"
              >
                Watched Contacts
              </button>
            )}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 pb-16">
          <div className="max-w-3xl mx-auto w-full space-y-5">
            <div className="space-y-1 divide-y divide-[#E9EDEF] dark:divide-[#222E35] rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] px-4">
              {[
                {
                  key: 'profileViewsEnabled' as const,
                  title: 'Track & Share Profile Views',
                  desc: 'Count profile visitors & share visits when viewing peers',
                  checked: profile.profileViewsEnabled !== false,
                },
                {
                  key: 'notifyOnProfileView' as const,
                  title: 'Profile View Notifications',
                  desc: 'Alert when someone opens your profile',
                  checked: profile.notifyOnProfileView !== false,
                },
                {
                  key: 'notifyOnFollow' as const,
                  title: 'Follower & Subscriber Alerts',
                  desc: 'Alert when someone follows or subscribes to you',
                  checked: profile.notifyOnFollow !== false,
                },
                {
                  key: 'notifyOnOnline' as const,
                  title: 'Contact Came Online Alerts',
                  desc: 'Notify when watched or subscribed peers come online',
                  checked: profile.notifyOnOnline !== false,
                },
                {
                  key: 'notifyOnOffline' as const,
                  title: 'Contact Went Offline Alerts',
                  desc: 'Notify when watched or subscribed peers go offline',
                  checked: profile.notifyOnOffline !== false,
                },
                {
                  key: 'notifySubscribedContent' as const,
                  title: 'Subscribed Story & Feed Alerts',
                  desc: 'Notify on new stories or posts from subscribed peers',
                  checked: profile.notifySubscribedContent !== false,
                },
              ].map((item) => (
                <div key={item.key} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                      {item.title}
                    </p>
                    <p className="text-xs text-[#667781] dark:text-[#8696A0]">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    disabled={savingPrivacy || !onUpdateNotificationPrefs}
                    aria-checked={item.checked}
                    aria-label={item.title}
                    onClick={() => void togglePref(item.key, !item.checked)}
                    className={`relative h-7 w-12 rounded-full transition-colors cursor-pointer shrink-0 disabled:opacity-50 ${
                      item.checked ? 'bg-[#25D366]' : 'bg-[#CBD5E1] dark:bg-[#2A3942]'
                    }`}
                  >
                    <span
                      className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        item.checked ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-[#667781] dark:text-[#8696A0] flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5 text-[#00A884]" />
                  <span>Recent Profile Viewers ({profileViews.length})</span>
                </p>
                <span className="text-[11px] font-mono text-[#667781] dark:text-[#8696A0]">
                  {followingEdges.length} following · {followersCount} followers
                </span>
              </div>

              {profileViews.length === 0 ? (
                <div className="rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-6 text-center text-xs text-[#667781] dark:text-[#8696A0]">
                  No profile visits recorded yet. When someone views your profile, they appear here.
                </div>
              ) : (
                <div className="rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] divide-y divide-[#E9EDEF] dark:divide-[#222E35] overflow-hidden">
                  {profileViews.map((v) => {
                    const peer = peerDirectories[v.viewerUid];
                    const canSee =
                      peer &&
                      canViewerSeeOnlineStatus(peer, profile.uid, {
                        isSavedContact: savedContactUidSet.has(v.viewerUid),
                      });
                    const pres = canSee ? resolveEffectivePresence(peer) : undefined;
                    return (
                      <div
                        key={v.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F7F8FA] dark:hover:bg-[#182229]"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenProfileViewer(v.viewerUid)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="relative h-10 w-10 shrink-0">
                            <ProfileAvatar
                              avatarDataUrl={peer?.avatarDataUrl || v.viewerPhotoRef}
                              photoURL={peer?.photoURL || v.viewerPhotoRef}
                              displayName={peer?.displayName || v.viewerName}
                              photoFrameId={peer?.photoFrameId}
                              photoFrameExpiresAtMs={peer?.photoFrameExpiresAtMs}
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
                            <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate">
                              {v.viewCount > 1 ? `${v.viewCount} views` : '1 view'}
                              {v.viewerUsername ? ` · @${v.viewerUsername}` : ''}
                            </p>
                          </div>
                        </button>
                        {onDeleteProfileView && (
                          <button
                            type="button"
                            onClick={() => void onDeleteProfileView(v.viewerUid)}
                            aria-label="Remove view record"
                            className="min-h-[34px] min-w-[34px] rounded-full flex items-center justify-center text-[#667781] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // SUB-VIEW 2: LAST SEEN AND ONLINE
  if (subView === 'last_seen') {
    return (
      <div className="flex-1 flex flex-col h-full w-full bg-white dark:bg-[#111B21] overflow-hidden">
        <header className="px-4 sm:px-6 py-3 border-b border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#111B21] shrink-0">
          <div className="max-w-3xl mx-auto w-full flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSubView('privacy')}
              aria-label="Back to Privacy"
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33] cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-bold text-[#111B21] dark:text-[#E9EDEF]">
              Last seen and online
            </h2>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 pb-16">
          <div className="max-w-3xl mx-auto w-full space-y-6">
            {/* Section 1: Who can see my last seen */}
            <div className="space-y-2">
              <p className="text-sm font-medium text-[#667781] dark:text-[#8696A0]">
                Who can see my last seen
              </p>
              <div className="divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
                {(
                  [
                    ['everyone', 'Everyone'],
                    ['contacts', 'My contacts'],
                    ['except', 'My contacts except...'],
                    ['specific', 'Selected contacts only'],
                    ['nobody', 'Nobody'],
                  ] as [OnlineVisibility, string][]
                ).map(([value, label]) => {
                  const selected = onlineVis === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      disabled={savingPrivacy}
                      onClick={() => void updateVisibility(value)}
                      className="w-full min-h-[50px] py-2.5 flex items-center gap-4 text-left cursor-pointer disabled:opacity-60"
                    >
                      <span
                        className={`h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                          selected
                            ? 'border-[#008069] dark:border-[#00A884]'
                            : 'border-[#667781] dark:border-[#8696A0]'
                        }`}
                      >
                        {selected && (
                          <span className="h-2.5 w-2.5 rounded-full bg-[#008069] dark:bg-[#00A884]" />
                        )}
                      </span>
                      <span className="text-[15px] font-medium text-[#111B21] dark:text-[#E9EDEF] flex-1">
                        {label}
                      </span>
                      {value === 'except' && exceptUids.length > 0 && (
                        <span className="text-xs text-[#667781] dark:text-[#8696A0]">
                          {exceptUids.length} excluded
                        </span>
                      )}
                      {value === 'specific' && visibleUids.length > 0 && (
                        <span className="text-xs text-[#667781] dark:text-[#8696A0]">
                          {visibleUids.length} allowed
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {(onlineVis === 'except' || onlineVis === 'specific') && (
                <div className="mt-2 rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-3 space-y-2">
                  <p className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                    {onlineVis === 'except'
                      ? `Hide last seen from (${exceptUids.length} excluded)`
                      : `Allow last seen for (${visibleUids.length} selected)`}
                  </p>
                  {savedContacts.length === 0 ? (
                    <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                      Save contacts first to pick specific people.
                    </p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
                      {savedContacts.map((c) => {
                        const checked =
                          onlineVis === 'except'
                            ? exceptUids.includes(c.contactUid)
                            : visibleUids.includes(c.contactUid);
                        return (
                          <label
                            key={c.contactUid}
                            className="flex items-center justify-between gap-2 py-2 text-sm cursor-pointer"
                          >
                            <span className="text-[#111B21] dark:text-[#E9EDEF] truncate">
                              {c.displayName}
                            </span>
                            <input
                              type="checkbox"
                              disabled={savingPrivacy}
                              checked={checked}
                              onChange={() =>
                                onlineVis === 'except'
                                  ? void toggleExceptUid(c.contactUid)
                                  : void toggleSpecificUid(c.contactUid)
                              }
                              className="h-4 w-4 accent-[#008069] rounded cursor-pointer"
                            />
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="border-t border-[#E9EDEF] dark:border-[#222E35] pt-5 space-y-2">
              <p className="text-sm font-medium text-[#667781] dark:text-[#8696A0]">
                Who can see when I&apos;m online
              </p>
              <div className="divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
                {(
                  [
                    ['everyone', 'Everyone'],
                    ['same_as_last_seen', 'Same as last seen'],
                  ] as [OnlineShareMode, string][]
                ).map(([mode, label]) => {
                  const selected = onlineShareMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      disabled={savingPrivacy}
                      onClick={() => void updateOnlineShareMode(mode)}
                      className="w-full min-h-[50px] py-2.5 flex items-center gap-4 text-left cursor-pointer disabled:opacity-60"
                    >
                      <span
                        className={`h-5 w-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                          selected
                            ? 'border-[#008069] dark:border-[#00A884]'
                            : 'border-[#667781] dark:border-[#8696A0]'
                        }`}
                      >
                        {selected && (
                          <span className="h-2.5 w-2.5 rounded-full bg-[#008069] dark:bg-[#00A884]" />
                        )}
                      </span>
                      <span className="text-[15px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                        {label}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="pt-2 text-xs leading-relaxed text-[#667781] dark:text-[#8696A0]">
                If you don&apos;t share when you were last seen or online, you won&apos;t be able to
                see when other people were last seen or online.
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // SUB-VIEW 1: PRIVACY SCREEN
  if (subView === 'privacy') {
    const statusLabel =
      profile.statusVisibility === 'contacts'
        ? 'My contacts'
        : profile.statusVisibility === 'specific'
        ? 'Selected contacts'
        : profile.statusVisibility === 'nobody'
        ? 'Nobody'
        : 'Everyone';
    const callLabel =
      profile.callPermission === 'contacts'
        ? 'My contacts'
        : profile.callPermission === 'nobody'
        ? 'Nobody'
        : 'Everyone';

    return (
      <div className="flex-1 flex flex-col h-full w-full bg-white dark:bg-[#111B21] overflow-hidden">
        <header className="px-4 sm:px-6 py-3 border-b border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#111B21] shrink-0">
          <div className="max-w-3xl mx-auto w-full flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSubView('main')}
              aria-label="Back to You hub"
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33] cursor-pointer"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h2 className="text-lg font-bold text-[#111B21] dark:text-[#E9EDEF]">Privacy</h2>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 pb-16">
          <div className="max-w-3xl mx-auto w-full space-y-4">
            {/* Dismissible Privacy Checkup Banner */}
            {!checkupDismissed && (
              <div className="rounded-2xl bg-[#E7FCE3] dark:bg-[#0A332C] border border-[#25D366]/35 p-4 flex items-start gap-3">
                <span className="h-9 w-9 rounded-full bg-[#25D366]/20 text-[#008069] dark:text-[#00A884] flex items-center justify-center shrink-0">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#111B21] dark:text-[#E9EDEF]">
                    Privacy checkup
                  </p>
                  <p className="text-xs text-[#54656F] dark:text-[#AEBAC1] mt-0.5">
                    Control your privacy and choose the right settings for you.{' '}
                    <button
                      type="button"
                      onClick={onOpenProfile}
                      className="font-bold text-[#008069] dark:text-[#00A884] hover:underline cursor-pointer"
                    >
                      Start checkup
                    </button>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCheckupDismissed(true)}
                  aria-label="Dismiss privacy checkup"
                  className="text-[#54656F] dark:text-[#AEBAC1] hover:text-[#111B21] cursor-pointer p-1"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Who can see my personal info */}
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#667781] dark:text-[#8696A0] pb-1">
                Who can see my personal info
              </p>

              <button
                type="button"
                onClick={() => setSubView('last_seen')}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60 px-2 -mx-2 rounded-xl cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                    Last seen and online
                  </p>
                  <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                    {LAST_SEEN_LABELS[onlineVis]} · Online:{' '}
                    {onlineShareMode === 'everyone' ? 'Everyone' : 'Same as last seen'}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-[#667781] shrink-0" />
              </button>

              <button
                type="button"
                onClick={onOpenProfile}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60 px-2 -mx-2 rounded-xl cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                    Profile picture &amp; About
                  </p>
                  <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                    {profile.profileVisibility === 'private'
                      ? 'Private (Only me & chats)'
                      : profile.profileVisibility === 'specific'
                      ? `Selected contacts (${(profile.profileVisibleUids || []).length})`
                      : 'Everyone'}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-[#667781] shrink-0" />
              </button>

              <button
                type="button"
                onClick={onOpenProfile}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60 px-2 -mx-2 rounded-xl cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                    Links &amp; Searchability
                  </p>
                  <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                    {[
                      profile.allowSearchByUsername !== false ? '@username' : null,
                      profile.allowSearchByPhone !== false ? 'Phone' : null,
                      profile.allowSearchByEmail !== false ? 'Email' : null,
                    ]
                      .filter(Boolean)
                      .join(', ') || 'Hidden from public search'}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-[#667781] shrink-0" />
              </button>

              {/* Status Visibility inline selector */}
              <div className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                    Status
                  </p>
                  <p className="text-xs text-[#667781] dark:text-[#8696A0]">{statusLabel}</p>
                </div>
                <select
                  aria-label="Status audience default"
                  disabled={savingPrivacy}
                  value={profile.statusVisibility || 'everyone'}
                  onChange={async (e) => {
                    setSavingPrivacy(true);
                    try {
                      await onUpdatePrivacyPrefs({
                        statusVisibility: e.target.value as StatusVisibility,
                      });
                    } finally {
                      setSavingPrivacy(false);
                    }
                  }}
                  className="min-h-[36px] rounded-xl border border-[#D1D7DB] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#182229] px-2.5 text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]"
                >
                  <option value="everyone">Everyone</option>
                  <option value="contacts">My contacts</option>
                  <option value="specific">Selected</option>
                  <option value="nobody">Nobody</option>
                </select>
              </div>

              {/* Calls permission */}
              <div className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                    Calls
                  </p>
                  <p className="text-xs text-[#667781] dark:text-[#8696A0]">{callLabel}</p>
                </div>
                <select
                  aria-label="Who can call me"
                  disabled={savingPrivacy}
                  value={profile.callPermission || 'everyone'}
                  onChange={async (e) => {
                    setSavingPrivacy(true);
                    try {
                      await onUpdatePrivacyPrefs({
                        callPermission: e.target.value as CallPermission,
                      });
                    } finally {
                      setSavingPrivacy(false);
                    }
                  }}
                  className="min-h-[36px] rounded-xl border border-[#D1D7DB] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#182229] px-2.5 text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]"
                >
                  <option value="everyone">Everyone</option>
                  <option value="contacts">My contacts</option>
                  <option value="nobody">Nobody</option>
                </select>
              </div>
            </div>

            {/* Read Receipts & Typing Indicators */}
            <div className="border-t border-[#E9EDEF] dark:border-[#222E35] pt-3 space-y-2">
              <div className="py-2 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                    Read receipts
                  </p>
                  <p className="text-xs text-[#667781] dark:text-[#8696A0] mt-0.5 leading-relaxed">
                    If turned off, you won&apos;t send or receive Read receipts. Read receipts are
                    always sent for group chats.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.readReceiptsEnabled !== false}
                  disabled={savingPrivacy}
                  onClick={async () => {
                    setSavingPrivacy(true);
                    try {
                      await onUpdatePrivacyPrefs({
                        readReceiptsEnabled: profile.readReceiptsEnabled === false,
                      });
                    } finally {
                      setSavingPrivacy(false);
                    }
                  }}
                  className={`relative h-7 w-12 rounded-full transition-colors cursor-pointer shrink-0 ${
                    profile.readReceiptsEnabled !== false
                      ? 'bg-[#25D366]'
                      : 'bg-[#CBD5E1] dark:bg-[#2A3942]'
                  }`}
                >
                  <span
                    className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      profile.readReceiptsEnabled !== false ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="py-2 flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-[15px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                    Typing &amp; voice recording indicator
                  </p>
                  <p className="text-xs text-[#667781] dark:text-[#8696A0] mt-0.5">
                    Show live typing or recording dots inside chats
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={profile.typingIndicatorsEnabled !== false}
                  disabled={savingPrivacy}
                  onClick={async () => {
                    setSavingPrivacy(true);
                    try {
                      await onUpdatePrivacyPrefs({
                        typingIndicatorsEnabled: profile.typingIndicatorsEnabled === false,
                      });
                    } finally {
                      setSavingPrivacy(false);
                    }
                  }}
                  className={`relative h-7 w-12 rounded-full transition-colors cursor-pointer shrink-0 ${
                    profile.typingIndicatorsEnabled !== false
                      ? 'bg-[#25D366]'
                      : 'bg-[#CBD5E1] dark:bg-[#2A3942]'
                  }`}
                >
                  <span
                    className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      profile.typingIndicatorsEnabled !== false ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Blocked & Safety Actions */}
            <div className="border-t border-[#E9EDEF] dark:border-[#222E35] pt-3 space-y-1">
              <button
                type="button"
                onClick={() => onOpenSupport('safety')}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60 px-2 -mx-2 rounded-xl cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Ban className="h-4 w-4 text-[#54656F] dark:text-[#AEBAC1] shrink-0" />
                  <div>
                    <p className="text-[15px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                      Blocked accounts
                    </p>
                    <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                      {blockedCount === 0 ? 'None' : `${blockedCount} blocked user(s)`}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#667781] shrink-0" />
              </button>

              <button
                type="button"
                onClick={onOpenSafety}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60 px-2 -mx-2 rounded-xl cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ShieldCheck className="h-4 w-4 text-[#008069] dark:text-[#00A884] shrink-0" />
                  <div>
                    <p className="text-[15px] font-medium text-[#111B21] dark:text-[#E9EDEF]">
                      Safety numbers &amp; encryption keys
                    </p>
                    <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                      Verify E2EE fingerprints with contacts
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 text-[#667781] shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // MAIN "YOU" HUB SCREEN
  return (
    <div className="flex-1 flex flex-col h-full w-full bg-white dark:bg-[#111B21] overflow-hidden">
      <div className="flex-1 overflow-y-auto pb-16">
        {/* Top Subtle Messenger Pattern Banner + Action Icons */}
        <div className="relative bg-gradient-to-b from-[#E7FCE3]/70 via-[#F0F2F5]/65 to-white dark:from-[#0A332C]/60 dark:via-[#182229] dark:to-[#111B21] pt-3 pb-4 px-4 sm:px-6 border-b border-[#E9EDEF] dark:border-[#222E35]">
          <div className="max-w-3xl mx-auto w-full">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#54656F] dark:text-[#AEBAC1] inline-flex items-center gap-1.5">
                <AnimatedPresenceStatus
                  presence={onlineVis === 'nobody' ? 'hidden' : currentPresence}
                  statusLabel={onlineVis === 'nobody' ? 'Stealth' : currentPresence}
                />
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSearchOpen((v) => !v)}
                  aria-label="Search settings and tools"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  {searchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => void handleShareProfile()}
                  aria-label="Share ClearLine profile"
                  title="Copy invite link"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  {copiedShare ? (
                    <Check className="h-5 w-5 text-[#008069] dark:text-[#00A884]" />
                  ) : (
                    <Share2 className="h-5 w-5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onOpenProfile}
                  aria-label="Edit profile"
                  title="Edit profile, photo & cover"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    aria-label="Open Admin Control Center"
                    title="Admin Control Center"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884] cursor-pointer"
                  >
                    <Shield className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {searchOpen && (
              <div className="mt-2.5 relative">
                <Search className="h-4 w-4 text-[#667781] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search privacy, backup, appearance, studio, or tools..."
                  className="w-full min-h-[40px] rounded-full bg-white dark:bg-[#202C33] border border-[#E9EDEF] dark:border-[#2A3942] pl-10 pr-9 text-sm text-[#111B21] dark:text-[#E9EDEF]"
                />
              </div>
            )}

            {/* Centered Profile Hero with Floating Mood Pill */}
            <div className="mt-3 flex flex-col items-center text-center">
              <button
                type="button"
                onClick={() => {
                  setMoodDraft(profile.statusMessage || '');
                  setEditingMood((v) => !v);
                }}
                className="mb-2 px-3.5 py-1 rounded-full bg-white dark:bg-[#202C33] border border-[#E9EDEF] dark:border-[#2A3942] shadow-xs text-xs font-medium text-[#54656F] dark:text-[#E9EDEF] hover:border-[#008069]/50 transition-colors cursor-pointer max-w-[260px] truncate"
              >
                {profile.statusMessage || "I'm feeling..."}
              </button>

              {editingMood && (
                <div className="mb-3 w-full max-w-sm rounded-2xl border border-[#E9EDEF] dark:border-[#2A3942] bg-white dark:bg-[#182229] p-3 shadow-md space-y-2 text-left">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={120}
                      value={moodDraft}
                      onChange={(e) => setMoodDraft(e.target.value)}
                      placeholder="Set a quick mood or status note..."
                      className="flex-1 min-h-[38px] rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] px-3 text-xs text-[#111B21] dark:text-[#E9EDEF]"
                    />
                    <button
                      type="button"
                      disabled={savingMood}
                      onClick={() => void handleSaveMood(moodDraft)}
                      className="min-h-[38px] px-3 rounded-xl bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21] text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      Save
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_MOODS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={savingMood}
                        onClick={() => void handleSaveMood(m)}
                        className="px-2.5 py-1 rounded-full bg-[#F0F2F5] dark:bg-[#202C33] text-[11px] font-medium text-[#111B21] dark:text-[#E9EDEF] hover:bg-[#D8FDD2] hover:text-[#008069] cursor-pointer"
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => onOpenProfileViewer(profile.uid)}
                  title="Preview your public profile card"
                  className="rounded-full ring-4 ring-white dark:ring-[#111B21] shadow-md cursor-pointer block"
                >
                  <ProfileAvatar
                    avatarDataUrl={profile.avatarDataUrl}
                    photoURL={profile.photoURL}
                    displayName={profile.displayName}
                    photoFrameId={profile.photoFrameId}
                    photoFrameExpiresAtMs={profile.photoFrameExpiresAtMs}
                    className="h-24 w-24 rounded-full"
                    textClassName="text-2xl font-bold"
                    iconClassName="h-9 w-9"
                    emojiClassName="text-3xl"
                  />
                </button>
                <button
                  type="button"
                  onClick={onOpenStatusComposer}
                  aria-label="Add status story"
                  title="Post a status story"
                  className="absolute bottom-0 right-0 h-8 w-8 rounded-full bg-[#25D366] hover:bg-[#1FA855] text-white ring-2 ring-white dark:ring-[#111B21] flex items-center justify-center shadow cursor-pointer"
                >
                  <Plus className="h-4 w-4 stroke-[2.75]" />
                </button>
              </div>

              <h2 className="mt-3 text-xl font-bold text-[#111B21] dark:text-[#E9EDEF] truncate max-w-full inline-flex items-center justify-center gap-1.5">
                <span className="truncate">{profile.displayName}</span>
                {myVerifiedBadge && <VerifiedBadge size="sm" />}
              </h2>
              <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                {profile.username ? `@${profile.username}` : profile.email}
              </p>

              {/* 1-Tap Live Presence Switcher */}
              {onSwitchPresence && (
                <div className="mt-2.5 inline-flex items-center gap-1 p-1 rounded-full bg-white dark:bg-[#202C33] border border-[#E9EDEF] dark:border-[#2A3942] shadow-xs">
                  {(['online', 'away', 'offline'] as UserPresence[]).map((mode) => {
                    const active = currentPresence === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        disabled={switchingPresence}
                        onClick={async () => {
                          setSwitchingPresence(true);
                          try {
                            await onSwitchPresence(mode);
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

              {/* Quick Followers · Subscribers · Views Strip */}
              <div className="mt-3 flex items-center justify-center gap-4 text-xs">
                <button
                  type="button"
                  onClick={() => onOpenProfileViewer(profile.uid)}
                  className="px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <span className="font-bold font-mono tabular-nums text-[#111B21] dark:text-[#E9EDEF]">
                    {followersCount}
                  </span>{' '}
                  <span className="text-[#667781] dark:text-[#8696A0]">Followers</span>
                </button>
                <span className="h-3.5 w-px bg-[#D1D7DB] dark:bg-[#2A3942]" />
                <button
                  type="button"
                  onClick={() => onOpenProfileViewer(profile.uid)}
                  className="px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <span className="font-bold font-mono tabular-nums text-[#111B21] dark:text-[#E9EDEF]">
                    {subscribersCount}
                  </span>{' '}
                  <span className="text-[#667781] dark:text-[#8696A0]">Subscribers</span>
                </button>
                <span className="h-3.5 w-px bg-[#D1D7DB] dark:bg-[#2A3942]" />
                <button
                  type="button"
                  onClick={() => setSubView('alerts_views')}
                  className="px-2 py-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <span className="font-bold font-mono tabular-nums text-[#008069] dark:text-[#00A884]">
                    {profileViews.length}
                  </span>{' '}
                  <span className="text-[#667781] dark:text-[#8696A0]">Views</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Clean Single-Column Settings & Tools List */}
        <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-2 divide-y divide-[#E9EDEF]/80 dark:divide-[#222E35]/80">
          {filteredRows.map((row) => (
            <div
              key={row.id}
              className="w-full flex items-center justify-between gap-3 hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60 px-2 -mx-2 rounded-xl transition-colors"
            >
              <button
                type="button"
                onClick={row.onClick}
                className="flex-1 min-w-0 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  <span className="h-9 w-9 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] flex items-center justify-center shrink-0">
                    {row.icon}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                      {row.title}
                    </p>
                    <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate">
                      {row.subtitle}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {row.badge && (
                    <span className="px-2 py-0.5 rounded-full bg-[#D8FDD2] dark:bg-[#0A332C] text-[10px] font-bold text-[#008069] dark:text-[#00A884]">
                      {row.badge}
                    </span>
                  )}
                  {!row.trailing && <ChevronRight className="h-4 w-4 text-[#8696A0]" />}
                </div>
              </button>
              {row.trailing && <div className="shrink-0 py-2">{row.trailing}</div>}
            </div>
          ))}

          {/* Session Actions */}
          <div className="pt-4 pb-6 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onLockNow}
              className="min-h-[44px] rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] inline-flex items-center justify-center gap-2 hover:border-[#008069]/50 cursor-pointer"
            >
              <Lock className="h-4 w-4 text-[#008069] dark:text-[#00A884]" />
              <span>Lock App</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] rounded-2xl border border-rose-500/25 bg-rose-500/5 text-xs font-semibold text-rose-600 dark:text-rose-400 inline-flex items-center justify-center gap-2 hover:bg-rose-500/10 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
