import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  Delete,
  Eye,
  Grid3X3,
  Heart,
  Layers,
  Lock,
  MessageSquare,
  MoreVertical,
  Phone,
  PhoneCall,
  PhoneMissed,
  Plus,
  Search,
  Star,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { ActionMenu, type ActionMenuItem } from './ActionMenu';
import {
  canViewerCallUser,
  canViewerSeeOnlineStatus,
  formatPeerLastSeenLabel,
  resolveEffectivePresence,
  searchClearLinePeople,
  type PeopleSearchResult,
} from '../lib/chatService';
import { AnimatedPresenceBadge, AnimatedPresenceStatus } from './PresenceIndicator';
import { ProfileAvatar } from './ProfileMediaVisuals';
import { VerifiedBadge } from './VerifiedBadge';
import { resolveChatDisplayTitle } from '../lib/chatDisplay';
import type {
  CallLogEntry,
  CallMode,
  ChatRoom,
  UserContact,
  UserDirectoryEntry,
  UserPresence,
  UserPrivateProfile,
} from '../types/chat';

interface QuickCallModalProps {
  isOpen: boolean;
  variant?: 'modal' | 'embedded';
  onClose: () => void;
  profile: UserPrivateProfile;
  chats: ChatRoom[];
  savedContacts: UserContact[];
  peerDirectories: Record<string, UserDirectoryEntry>;
  nowMs?: number;
  blockedUidSet: Set<string>;
  allowVoiceCalls: boolean;
  allowVideoCalls: boolean;
  isAdmin: boolean;
  maintenanceMode: boolean;
  callLogs?: CallLogEntry[];
  onClearCallLogs?: () => void;
  favoritePeerUids?: string[];
  onToggleFavoritePeer?: (peerUid: string) => void;
  onOpenScheduledMessages?: () => void;
  onOpenCommunityEvents?: () => void;
  onStartChatCall: (chat: ChatRoom, mode: CallMode) => void;
  onStartDirectCall: (peer: UserDirectoryEntry, mode: CallMode) => Promise<void>;
  onStartDirectChat: (peer: UserDirectoryEntry) => Promise<void>;
  onSelectChat: (chatId: string) => void;
  onViewProfile: (uid: string) => void;
  onOpenDemoAiCall?: (mode: CallMode) => void;
}

type CallHubTab = 'people' | 'rooms';

function formatCallTime(timestampMs: number, locale: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestampMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? '' : 's'} ago`;
  const d = new Date(timestampMs);
  const now = new Date(nowMs);
  try {
    const timeStr = new Intl.DateTimeFormat(locale, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(d);
    if (d.toDateString() === now.toDateString()) {
      return `Today, ${timeStr}`;
    }
    return new Intl.DateTimeFormat(locale, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(d);
  } catch {
    return d.toLocaleDateString();
  }
}

export const QuickCallModal: React.FC<QuickCallModalProps> = ({
  isOpen,
  variant = 'modal',
  onClose,
  profile,
  chats,
  savedContacts,
  peerDirectories,
  nowMs,
  blockedUidSet,
  allowVoiceCalls,
  allowVideoCalls,
  isAdmin,
  maintenanceMode,
  callLogs = [],
  onClearCallLogs,
  favoritePeerUids = [],
  onToggleFavoritePeer,
  onOpenScheduledMessages,
  onOpenCommunityEvents,
  onStartChatCall,
  onStartDirectCall,
  onStartDirectChat,
  onSelectChat,
  onViewProfile,
  onOpenDemoAiCall,
}) => {
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(variant !== 'embedded');
  const [keypadOpen, setKeypadOpen] = useState(false);
  const [keypadInput, setKeypadInput] = useState('');
  const [tab, setTab] = useState<CallHubTab>('people');
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [directoryMatches, setDirectoryMatches] = useState<PeopleSearchResult[]>([]);
  const [searchingDirectory, setSearchingDirectory] = useState(false);
  const [callingUid, setCallingUid] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isEmbedded = variant === 'embedded';
  const favoriteSet = useMemo(() => new Set(favoritePeerUids), [favoritePeerUids]);

  useEffect(() => {
    if (!isOpen) {
      setErrorMsg(null);
      setCallingUid(null);
      return;
    }
    if (isEmbedded) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isEmbedded, onClose]);

  const activeSearchTerm = (keypadOpen ? keypadInput : query).trim();

  useEffect(() => {
    if (!isOpen) return;
    if (activeSearchTerm.length < 2) {
      setDirectoryMatches([]);
      setSearchingDirectory(false);
      return;
    }
    let cancelled = false;
    setSearchingDirectory(true);
    const timer = window.setTimeout(() => {
      void searchClearLinePeople(
        activeSearchTerm,
        profile.uid,
        savedContacts,
        Object.values(peerDirectories)
      )
        .then((res) => {
          if (!cancelled) {
            setDirectoryMatches(
              res.results.filter(
                (r) => r.entry.uid !== profile.uid && !blockedUidSet.has(r.entry.uid)
              )
            );
          }
        })
        .catch(() => {
          if (!cancelled) setDirectoryMatches([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingDirectory(false);
        });
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, activeSearchTerm, profile.uid, savedContacts, peerDirectories, blockedUidSet]);

  const savedContactUidSet = useMemo(
    () => new Set(savedContacts.map((c) => c.contactUid)),
    [savedContacts]
  );

  const callablePeople = useMemo(() => {
    const map = new Map<
      string,
      {
        entry: UserDirectoryEntry;
        isContact: boolean;
        directChat?: ChatRoom;
        online: boolean;
        presence?: UserPresence;
      }
    >();

    const directChatByPeerUid = new Map<string, ChatRoom>();
    chats.forEach((c) => {
      if (c.type === 'direct') {
        const peerUid = c.memberUids.find((u) => u !== profile.uid);
        if (peerUid) directChatByPeerUid.set(peerUid, c);
      }
    });

    const effectiveNowMs = nowMs ?? Date.now();
    const addPeer = (entry: UserDirectoryEntry) => {
      if (!entry?.uid || entry.uid === profile.uid || blockedUidSet.has(entry.uid)) return;
      const isSaved = savedContactUidSet.has(entry.uid);
      const showOnline = canViewerSeeOnlineStatus(entry, profile.uid, {
        isSavedContact: isSaved,
      });
      const resolvedPresence = showOnline
        ? resolveEffectivePresence(entry, effectiveNowMs)
        : undefined;
      const isOnline = resolvedPresence === 'online';
      if (!map.has(entry.uid)) {
        map.set(entry.uid, {
          entry,
          isContact: isSaved,
          directChat: directChatByPeerUid.get(entry.uid),
          online: isOnline,
          presence: resolvedPresence,
        });
      }
    };

    directoryMatches.forEach((m) => addPeer(m.entry));
    savedContacts.forEach((c) => {
      const peer = peerDirectories[c.contactUid];
      if (peer) addPeer(peer);
    });
    Object.values(peerDirectories).forEach((peer) => addPeer(peer));

    const q = activeSearchTerm.toLowerCase();
    const list = Array.from(map.values()).filter(({ entry, online }) => {
      if (onlineOnly && !online) return false;
      if (favoritesOnly && !favoriteSet.has(entry.uid)) return false;
      if (!q) return true;
      return (
        entry.displayName.toLowerCase().includes(q) ||
        (entry.username || '').toLowerCase().includes(q) ||
        (entry.bio || '').toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      const aFav = favoriteSet.has(a.entry.uid);
      const bFav = favoriteSet.has(b.entry.uid);
      if (aFav !== bFav) return aFav ? -1 : 1;
      if (a.online !== b.online) return a.online ? -1 : 1;
      if (Boolean(a.directChat) !== Boolean(b.directChat)) {
        return a.directChat ? -1 : 1;
      }
      if (a.isContact !== b.isContact) return a.isContact ? -1 : 1;
      return a.entry.displayName.localeCompare(b.entry.displayName);
    });
  }, [
    chats,
    profile.uid,
    blockedUidSet,
    savedContactUidSet,
    directoryMatches,
    savedContacts,
    peerDirectories,
    activeSearchTerm,
    onlineOnly,
    favoritesOnly,
    favoriteSet,
    nowMs,
  ]);

  const callableRooms = useMemo(() => {
    const q = activeSearchTerm.toLowerCase();
    return chats
      .filter((c) => {
        if (c.type === 'self') return false;
        if (c.type === 'direct') {
          const peerUid = c.memberUids.find((u) => u !== profile.uid);
          if (peerUid && blockedUidSet.has(peerUid)) return false;
          if (favoritesOnly && (!peerUid || !favoriteSet.has(peerUid))) return false;
        } else if (favoritesOnly) {
          return false;
        }
        if (!q) return true;
        const resolvedTitle = resolveChatDisplayTitle(c, profile.uid, {
          peerDirectories,
          currentUserDisplayName: profile.displayName,
        }).toLowerCase();
        return resolvedTitle.includes(q);
      })
      .sort((a, b) => {
        const aMs = a.lastMessageAt?.toMillis?.() ?? a.updatedAt?.toMillis?.() ?? 0;
        const bMs = b.lastMessageAt?.toMillis?.() ?? b.updatedAt?.toMillis?.() ?? 0;
        return bMs - aMs;
      });
  }, [chats, profile.uid, profile.displayName, peerDirectories, blockedUidSet, activeSearchTerm, favoritesOnly, favoriteSet]);

  const groupedRecentLogs = useMemo(() => {
    const q = activeSearchTerm.toLowerCase();
    const filtered = callLogs.filter((entry) => {
      if (favoritesOnly && (!entry.peerUid || !favoriteSet.has(entry.peerUid))) return false;
      if (!q) return true;
      return entry.peerName.toLowerCase().includes(q);
    });
    const groups: { latest: CallLogEntry; count: number }[] = [];
    for (const item of filtered) {
      const prev = groups[groups.length - 1];
      if (
        prev &&
        prev.latest.chatId === item.chatId &&
        prev.latest.direction === item.direction &&
        prev.latest.callMode === item.callMode
      ) {
        prev.count += 1;
      } else {
        groups.push({ latest: item, count: 1 });
      }
    }
    return groups.slice(0, 20);
  }, [callLogs, activeSearchTerm, favoritesOnly, favoriteSet]);

  if (!isOpen) return null;

  const voiceBlocked = !allowVoiceCalls || (maintenanceMode && !isAdmin);
  const videoBlocked = !allowVideoCalls || (maintenanceMode && !isAdmin);
  const effectiveNow = nowMs ?? Date.now();

  const handleCallPerson = async (entry: UserDirectoryEntry, mode: CallMode) => {
    setErrorMsg(null);
    setCallingUid(entry.uid);
    try {
      await onStartDirectCall(entry, mode);
      if (!isEmbedded) onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start call.');
    } finally {
      setCallingUid(null);
    }
  };

  const handleRedialLog = (log: CallLogEntry, mode: CallMode) => {
    if (log.peerUid && peerDirectories[log.peerUid]) {
      void handleCallPerson(peerDirectories[log.peerUid], mode);
      return;
    }
    const matchingChat = chats.find((c) => c.id === log.chatId);
    if (matchingChat) {
      if (!isEmbedded) onClose();
      onStartChatCall(matchingChat, mode);
    } else {
      setQuery(log.peerName);
      setSearchOpen(true);
    }
  };

  const menuItems: ActionMenuItem[] = [
    ...(callLogs.length > 0 && onClearCallLogs
      ? [
          {
            id: 'clear-call-log',
            label: 'Clear call log',
            sublabel: `Remove ${callLogs.length} recent call entry`,
            icon: <Trash2 className="h-4 w-4 text-rose-500" />,
            onSelect: onClearCallLogs,
          } as ActionMenuItem,
        ]
      : []),
    ...(onOpenScheduledMessages
      ? [
          {
            id: 'scheduled-calls',
            label: 'Scheduled calls & queue',
            sublabel: 'Plan & manage scheduled messages',
            icon: <CalendarClock className="h-4 w-4 text-[#008069]" />,
            onSelect: onOpenScheduledMessages,
          } as ActionMenuItem,
        ]
      : []),
    ...(onOpenCommunityEvents
      ? [
          {
            id: 'community-events',
            label: 'Community events',
            sublabel: 'Browse upcoming live group events',
            icon: <Layers className="h-4 w-4 text-sky-500" />,
            onSelect: onOpenCommunityEvents,
          } as ActionMenuItem,
        ]
      : []),
    ...(onOpenDemoAiCall
      ? [
          {
            id: 'voice-self-test',
            label: 'Voice Self-Test',
            sublabel: 'Verify microphone & echo level',
            icon: <Bot className="h-4 w-4 text-[#008069]" />,
            onSelect: () => {
              if (!isEmbedded) onClose();
              onOpenDemoAiCall('voice');
            },
          } as ActionMenuItem,
          {
            id: 'video-self-test',
            label: 'Video Self-Test',
            sublabel: 'Verify camera, blur & screen share',
            icon: <Video className="h-4 w-4 text-sky-500" />,
            onSelect: () => {
              if (!isEmbedded) onClose();
              onOpenDemoAiCall('video');
            },
          } as ActionMenuItem,
        ]
      : []),
  ];

  return (
    <div
      role={isEmbedded ? undefined : 'dialog'}
      aria-modal={isEmbedded ? undefined : 'true'}
      aria-label="Calls hub"
      className={
        isEmbedded
          ? 'relative flex-1 flex flex-col h-full w-full bg-white dark:bg-[#111B21] overflow-hidden'
          : 'fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4'
      }
    >
      <div
        className={
          isEmbedded
            ? 'w-full h-full flex flex-col overflow-hidden'
            : 'w-full sm:max-w-xl h-[92dvh] sm:h-auto sm:max-h-[86dvh] rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#111B21] border border-[#E9EDEF] dark:border-[#222E35] shadow-2xl flex flex-col overflow-hidden'
        }
      >
        {/* Top Clean Header */}
        <header className="px-4 sm:px-6 py-3 border-b border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#111B21] shrink-0">
          <div className="max-w-4xl mx-auto w-full flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[22px] font-bold tracking-tight text-[#111B21] dark:text-[#E9EDEF]">
                Calls
              </h2>
              <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                HD voice, video &amp; live screen sharing
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setTab('people');
                  setOnlineOnly((v) => !v);
                }}
                className={`min-h-[36px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  onlineOnly
                    ? 'bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21]'
                    : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF]'
                }`}
              >
                <AnimatedPresenceBadge
                  presence="online"
                  size="xs"
                  ringClassName="ring-transparent"
                />
                <span>Online</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setKeypadOpen(false);
                  setSearchOpen((v) => !v);
                }}
                aria-label="Search calls and contacts"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33] cursor-pointer"
              >
                {searchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
              </button>
              {menuItems.length > 0 && (
                <ActionMenu
                  ariaLabel="Call actions"
                  title="Call options"
                  items={menuItems}
                  trigger={<MoreVertical className="h-5 w-5" />}
                  triggerClassName="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33] cursor-pointer"
                />
              )}
              {!isEmbedded && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close call dialer"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto pb-20">
          <div className="max-w-4xl mx-auto w-full">
            {/* 4 Circular Quick-Action Buttons */}
            <div className="px-4 sm:px-6 pt-4 pb-3 grid grid-cols-4 gap-2 border-b border-[#E9EDEF] dark:border-[#222E35]">
              <button
                type="button"
                onClick={() => {
                  setKeypadOpen(false);
                  setSearchOpen(true);
                  setTab('people');
                }}
                className="flex flex-col items-center gap-1.5 cursor-pointer group"
              >
                <span className="h-12 w-12 rounded-full bg-[#F0F2F5] dark:bg-[#202C33] group-hover:bg-[#D8FDD2] dark:group-hover:bg-[#0A332C] text-[#111B21] dark:text-[#E9EDEF] group-hover:text-[#008069] dark:group-hover:text-[#00A884] flex items-center justify-center transition-colors">
                  <PhoneCall className="h-5 w-5" />
                </span>
                <span className="text-xs font-medium text-[#111B21] dark:text-[#E9EDEF]">Call</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!isEmbedded) onClose();
                  onOpenScheduledMessages?.();
                }}
                className="flex flex-col items-center gap-1.5 cursor-pointer group"
              >
                <span className="h-12 w-12 rounded-full bg-[#F0F2F5] dark:bg-[#202C33] group-hover:bg-[#D8FDD2] dark:group-hover:bg-[#0A332C] text-[#111B21] dark:text-[#E9EDEF] group-hover:text-[#008069] dark:group-hover:text-[#00A884] flex items-center justify-center transition-colors">
                  <CalendarClock className="h-5 w-5" />
                </span>
                <span className="text-xs font-medium text-[#111B21] dark:text-[#E9EDEF]">
                  Schedule
                </span>
              </button>

              <button
                type="button"
                onClick={() => setKeypadOpen((v) => !v)}
                className="flex flex-col items-center gap-1.5 cursor-pointer group"
              >
                <span
                  className={`h-12 w-12 rounded-full flex items-center justify-center transition-colors ${
                    keypadOpen
                      ? 'bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                      : 'bg-[#F0F2F5] dark:bg-[#202C33] group-hover:bg-[#D8FDD2] dark:group-hover:bg-[#0A332C] text-[#111B21] dark:text-[#E9EDEF]'
                  }`}
                >
                  <Grid3X3 className="h-5 w-5" />
                </span>
                <span className="text-xs font-medium text-[#111B21] dark:text-[#E9EDEF]">
                  Keypad
                </span>
              </button>

              <button
                type="button"
                onClick={() => setFavoritesOnly((v) => !v)}
                className="flex flex-col items-center gap-1.5 cursor-pointer group"
              >
                <span
                  className={`h-12 w-12 rounded-full flex items-center justify-center transition-colors ${
                    favoritesOnly
                      ? 'bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                      : 'bg-[#F0F2F5] dark:bg-[#202C33] group-hover:bg-[#D8FDD2] dark:group-hover:bg-[#0A332C] text-[#111B21] dark:text-[#E9EDEF]'
                  }`}
                >
                  <Heart className={`h-5 w-5 ${favoritesOnly ? 'fill-current' : ''}`} />
                </span>
                <span className="text-xs font-medium text-[#111B21] dark:text-[#E9EDEF]">
                  Favorites
                </span>
              </button>
            </div>

            {/* Interactive Keypad Dialer */}
            {keypadOpen && (
              <div className="px-4 sm:px-6 py-4 border-b border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229]">
                <div className="max-w-sm mx-auto space-y-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={keypadInput}
                      onChange={(e) => setKeypadInput(e.target.value)}
                      placeholder="Enter phone digits or @username"
                      aria-label="Dialpad input"
                      className="flex-1 min-h-[42px] rounded-2xl bg-white dark:bg-[#202C33] border border-[#E9EDEF] dark:border-[#2A3942] px-4 text-center text-base font-mono font-semibold text-[#111B21] dark:text-[#E9EDEF]"
                    />
                    {keypadInput && (
                      <button
                        type="button"
                        onClick={() => setKeypadInput((s) => s.slice(0, -1))}
                        aria-label="Backspace"
                        className="min-h-[42px] min-w-[42px] rounded-2xl bg-white dark:bg-[#202C33] border border-[#E9EDEF] dark:border-[#2A3942] flex items-center justify-center text-[#54656F] dark:text-[#AEBAC1] cursor-pointer"
                      >
                        <Delete className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '+'].map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setKeypadInput((prev) => `${prev}${key}`)}
                        className="min-h-[44px] rounded-2xl bg-white dark:bg-[#202C33] border border-[#E9EDEF] dark:border-[#2A3942] text-base font-bold text-[#111B21] dark:text-[#E9EDEF] hover:border-[#008069] cursor-pointer"
                      >
                        {key}
                      </button>
                    ))}
                  </div>
                  {callablePeople.length > 0 && keypadInput.trim() && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        disabled={voiceBlocked}
                        onClick={() => void handleCallPerson(callablePeople[0].entry, 'voice')}
                        className="min-h-[42px] rounded-full bg-[#25D366] hover:bg-[#1FA855] text-[#111B21] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <Phone className="h-4 w-4" />
                        <span>Call {callablePeople[0].entry.displayName.split(' ')[0]}</span>
                      </button>
                      <button
                        type="button"
                        disabled={videoBlocked}
                        onClick={() => void handleCallPerson(callablePeople[0].entry, 'video')}
                        className="min-h-[42px] rounded-full bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                      >
                        <Video className="h-4 w-4" />
                        <span>Video Call</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Search Input */}
            {(searchOpen || !isEmbedded) && !keypadOpen && (
              <div className="px-4 sm:px-6 pt-3 pb-2 border-b border-[#E9EDEF] dark:border-[#222E35] space-y-2.5">
                <div className="relative">
                  <Search className="h-4 w-4 text-[#667781] dark:text-[#8696A0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    autoFocus={!isEmbedded}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search name, @username, email, phone, or group..."
                    className="w-full min-h-[42px] rounded-full bg-[#F0F2F5] dark:bg-[#202C33] pl-10 pr-9 text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] focus:outline-none focus:ring-2 focus:ring-[#008069]/60 dark:focus:ring-[#00A884]/60"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[32px] min-w-[32px] flex items-center justify-center text-[#667781] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-[#F0F2F5] dark:bg-[#202C33]">
                  <button
                    type="button"
                    onClick={() => setTab('people')}
                    className={`min-h-[34px] rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      tab === 'people'
                        ? 'bg-[#E7FCE3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884] shadow-xs'
                        : 'text-[#54656F] dark:text-[#8696A0]'
                    }`}
                  >
                    People ({callablePeople.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('rooms')}
                    className={`min-h-[34px] rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                      tab === 'rooms'
                        ? 'bg-[#E7FCE3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884] shadow-xs'
                        : 'text-[#54656F] dark:text-[#8696A0]'
                    }`}
                  >
                    Chats &amp; Groups ({callableRooms.length})
                  </button>
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="mx-4 sm:mx-6 mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-600 dark:text-rose-300"
              >
                {errorMsg}
              </div>
            )}

            {/* Recent Call History Section */}
            {groupedRecentLogs.length > 0 && !keypadOpen && (
              <section className="pt-3 pb-2 border-b border-[#E9EDEF] dark:border-[#222E35]">
                <div className="px-4 sm:px-6 pb-1.5 flex items-center justify-between gap-2">
                  <p className="text-[13px] font-bold text-[#111B21] dark:text-[#E9EDEF]">Recent</p>
                  {onClearCallLogs && (
                    <button
                      type="button"
                      onClick={onClearCallLogs}
                      className="text-xs font-semibold text-[#667781] hover:text-rose-500 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div>
                  {groupedRecentLogs.map(({ latest, count }) => {
                    const peerEntry = latest.peerUid ? peerDirectories[latest.peerUid] : undefined;
                    const isMissed = latest.direction === 'missed';
                    return (
                      <div
                        key={latest.id}
                        className="px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/70 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            latest.peerUid ? onViewProfile(latest.peerUid) : onSelectChat(latest.chatId)
                          }
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <ProfileAvatar
                            avatarDataUrl={peerEntry?.avatarDataUrl || latest.peerAvatarDataUrl}
                            photoURL={peerEntry?.photoURL}
                            displayName={latest.peerName}
                            photoFrameId={peerEntry?.photoFrameId}
                            photoFrameExpiresAtMs={peerEntry?.photoFrameExpiresAtMs}
                            className="h-11 w-11 rounded-full shrink-0"
                            textClassName="text-xs font-bold"
                            iconClassName="h-5 w-5"
                            emojiClassName="text-xl leading-none"
                            fallbackBgClassName="bg-[#DFE5E7] dark:bg-[#2A3942] text-[#54656F] dark:text-[#E9EDEF]"
                          />
                          <div className="min-w-0">
                            <p
                              className={`text-[15px] font-semibold truncate flex items-center gap-1 ${
                                isMissed
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-[#111B21] dark:text-[#E9EDEF]'
                              }`}
                            >
                              <span className="truncate">
                                {peerEntry?.displayName || latest.peerName}
                                {count > 1 ? ` (${count})` : ''}
                              </span>
                              {peerEntry?.verifiedBadge && <VerifiedBadge size="xs" />}
                            </p>
                            <p className="text-xs text-[#667781] dark:text-[#8696A0] inline-flex items-center gap-1.5">
                              {isMissed ? (
                                <PhoneMissed className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                              ) : latest.direction === 'incoming' ? (
                                <ArrowDownLeft className="h-3.5 w-3.5 text-[#00A884] shrink-0" />
                              ) : (
                                <ArrowUpRight className="h-3.5 w-3.5 text-[#00A884] shrink-0" />
                              )}
                              <span>
                                {formatCallTime(latest.startedAtMs, profile.locale || 'en', effectiveNow)}
                              </span>
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRedialLog(latest, latest.callMode)}
                          disabled={latest.callMode === 'video' ? videoBlocked : voiceBlocked}
                          title={`Call back (${latest.callMode})`}
                          aria-label={`Call back ${latest.peerName}`}
                          className="min-h-[42px] min-w-[42px] rounded-full flex items-center justify-center text-[#111B21] dark:text-[#E9EDEF] hover:bg-[#D8FDD2] dark:hover:bg-[#0A332C] hover:text-[#008069] cursor-pointer disabled:opacity-40"
                        >
                          {latest.callMode === 'video' ? (
                            <Video className="h-5 w-5" />
                          ) : (
                            <Phone className="h-5 w-5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* People / Chats Directory List */}
            <section className="divide-y divide-[#E9EDEF] dark:divide-[#222E35]/70">
              {searchingDirectory && (
                <p className="px-5 py-2.5 text-xs text-[#667781] dark:text-[#8696A0]">
                  Finding people...
                </p>
              )}

              {tab === 'people' ? (
                callablePeople.length === 0 ? (
                  <div className="px-6 py-12 text-center space-y-2">
                    <Phone className="h-8 w-8 text-[#667781] mx-auto" />
                    <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                      {favoritesOnly
                        ? 'No favorite callers yet'
                        : activeSearchTerm
                        ? 'No matching people found'
                        : 'Search anyone or save contacts to call'}
                    </p>
                    <p className="text-xs text-[#667781] dark:text-[#8696A0] max-w-sm mx-auto">
                      {favoritesOnly
                        ? 'Tap the star icon next to any contact to pin them in Favorites.'
                        : 'Tap Search or Keypad above to dial any @username, phone number, or contact.'}
                    </p>
                  </div>
                ) : (
                  callablePeople.map(({ entry, isContact, directChat, presence }) => {
                    const statusLabel = formatPeerLastSeenLabel(
                      entry,
                      profile.uid,
                      profile.locale || 'en',
                      effectiveNow,
                      { isSavedContact: isContact }
                    );
                    const callCheck = canViewerCallUser(entry, profile.uid, {
                      isSavedContact: isContact,
                    });
                    const isBusy = callingUid === entry.uid;
                    const isFav = favoriteSet.has(entry.uid);

                    return (
                      <div
                        key={entry.uid}
                        className="px-4 sm:px-6 py-3 flex items-center justify-between gap-2.5 hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/70 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (!isEmbedded) onClose();
                            onViewProfile(entry.uid);
                          }}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="relative h-11 w-11 shrink-0">
                            <ProfileAvatar
                              avatarDataUrl={entry.avatarDataUrl}
                              photoURL={entry.photoURL}
                              displayName={entry.displayName}
                              photoFrameId={entry.photoFrameId}
                              photoFrameExpiresAtMs={entry.photoFrameExpiresAtMs}
                              className="h-11 w-11 rounded-full"
                              textClassName="text-xs font-bold"
                              iconClassName="h-5 w-5"
                              emojiClassName="text-xl leading-none"
                              fallbackBgClassName="bg-[#DFE5E7] dark:bg-[#2A3942] text-[#54656F] dark:text-[#E9EDEF]"
                            />
                            {presence && (
                              <AnimatedPresenceBadge
                                presence={presence}
                                size="sm"
                                showOffline
                                ringClassName="ring-white dark:ring-[#111B21]"
                                className="absolute bottom-0 right-0"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate flex items-center gap-1">
                              <span className="truncate">{entry.displayName}</span>
                              {entry.verifiedBadge && <VerifiedBadge size="xs" />}
                              {isContact && (
                                <CheckCircle2
                                  aria-label="Saved contact"
                                  className="h-3.5 w-3.5 text-[#00A884] shrink-0"
                                />
                              )}
                            </p>
                            <div className="text-xs text-[#667781] dark:text-[#8696A0] truncate flex items-center gap-1.5">
                              {statusLabel ? (
                                <AnimatedPresenceStatus
                                  presence={presence}
                                  statusLabel={statusLabel}
                                />
                              ) : (
                                <span className="truncate">
                                  {entry.username ? `@${entry.username}` : 'ClearLine member'}
                                </span>
                              )}
                              {directChat && <span className="shrink-0 opacity-75">· Chat</span>}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          {onToggleFavoritePeer && (
                            <button
                              type="button"
                              onClick={() => onToggleFavoritePeer(entry.uid)}
                              title={isFav ? 'Remove from favorites' : 'Add to favorites'}
                              aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                              className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full cursor-pointer ${
                                isFav
                                  ? 'text-amber-500 bg-amber-500/10'
                                  : 'text-[#8696A0] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33]'
                              }`}
                            >
                              <Star className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (!isEmbedded) onClose();
                              void onStartDirectChat(entry);
                            }}
                            title={`Message ${entry.displayName}`}
                            aria-label={`Message ${entry.displayName}`}
                            className="hidden sm:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33] cursor-pointer"
                          >
                            <MessageSquare className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || voiceBlocked || !callCheck.allowed}
                            onClick={() => void handleCallPerson(entry, 'voice')}
                            aria-label={`Voice call ${entry.displayName}`}
                            className="min-h-[40px] min-w-[40px] rounded-full bg-[#008069] hover:bg-[#017561] dark:bg-[#00A884] text-white dark:text-[#111B21] flex items-center justify-center disabled:opacity-40 cursor-pointer"
                          >
                            <Phone className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || videoBlocked || !callCheck.allowed}
                            onClick={() => void handleCallPerson(entry, 'video')}
                            aria-label={`Video call ${entry.displayName}`}
                            className="min-h-[40px] min-w-[40px] rounded-full bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] hover:bg-[#D8FDD2] hover:text-[#008069] flex items-center justify-center disabled:opacity-40 cursor-pointer"
                          >
                            <Video className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )
              ) : callableRooms.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-2">
                  <Users className="h-8 w-8 text-[#667781] mx-auto" />
                  <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                    No active chats or groups match
                  </p>
                </div>
              ) : (
                callableRooms.map((chat) => {
                  const peerUid =
                    chat.type === 'direct'
                      ? chat.memberUids.find((u) => u !== profile.uid)
                      : undefined;
                  const peerEntry = peerUid ? peerDirectories[peerUid] : undefined;
                  const displayTitle = resolveChatDisplayTitle(chat, profile.uid, {
                    peerDirectories,
                    currentUserDisplayName: profile.displayName,
                  });
                  const callCheck =
                    chat.type === 'direct'
                      ? canViewerCallUser(peerEntry, profile.uid, {
                          isSavedContact: Boolean(peerUid && savedContactUidSet.has(peerUid)),
                        })
                      : { allowed: true };

                  return (
                    <div
                      key={chat.id}
                      className="px-4 sm:px-6 py-3 flex items-center justify-between gap-2.5 hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/70 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (!isEmbedded) onClose();
                          onSelectChat(chat.id);
                        }}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        {chat.type === 'group' ? (
                          <div className="h-11 w-11 rounded-full bg-[#008069]/15 dark:bg-[#00A884]/20 text-[#008069] dark:text-[#00A884] flex items-center justify-center shrink-0">
                            <Users className="h-5 w-5" />
                          </div>
                        ) : (
                          <ProfileAvatar
                            avatarDataUrl={peerEntry?.avatarDataUrl}
                            photoURL={peerEntry?.photoURL}
                            displayName={displayTitle}
                            photoFrameId={peerEntry?.photoFrameId}
                            photoFrameExpiresAtMs={peerEntry?.photoFrameExpiresAtMs}
                            className="h-11 w-11 rounded-full shrink-0"
                            textClassName="text-xs font-bold"
                            iconClassName="h-5 w-5"
                            emojiClassName="text-xl leading-none"
                            fallbackBgClassName="bg-[#DFE5E7] dark:bg-[#2A3942] text-[#54656F] dark:text-[#E9EDEF]"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate flex items-center gap-1">
                            <span className="truncate">{displayTitle}</span>
                            {peerEntry?.verifiedBadge && <VerifiedBadge size="xs" />}
                          </p>
                          <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate flex items-center gap-1">
                            <Lock className="h-3 w-3 text-[#008069] dark:text-[#00A884] shrink-0" />
                            <span>
                              {chat.type === 'group'
                                ? `Group · ${chat.memberUids.length} members`
                                : 'Private Direct Chat'}
                            </span>
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {peerUid && (
                          <button
                            type="button"
                            onClick={() => {
                              if (!isEmbedded) onClose();
                              onViewProfile(peerUid);
                            }}
                            title="View Profile"
                            aria-label={`View ${displayTitle} profile`}
                            className="hidden sm:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33] cursor-pointer"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={voiceBlocked || !callCheck.allowed}
                          onClick={() => {
                            if (!isEmbedded) onClose();
                            onStartChatCall(chat, 'voice');
                          }}
                          aria-label={`Voice call ${displayTitle}`}
                          className="min-h-[40px] min-w-[40px] rounded-full bg-[#008069] hover:bg-[#017561] dark:bg-[#00A884] text-white dark:text-[#111B21] flex items-center justify-center disabled:opacity-40 cursor-pointer"
                        >
                          <Phone className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={videoBlocked || !callCheck.allowed}
                          onClick={() => {
                            if (!isEmbedded) onClose();
                            onStartChatCall(chat, 'video');
                          }}
                          aria-label={`Video call ${displayTitle}`}
                          className="min-h-[40px] min-w-[40px] rounded-full bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] hover:bg-[#D8FDD2] hover:text-[#008069] flex items-center justify-center disabled:opacity-40 cursor-pointer"
                        >
                          <Video className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </section>
          </div>
        </div>

        {/* Emerald Floating New Call FAB (embedded mode) */}
        {isEmbedded && (
          <button
            type="button"
            onClick={() => {
              setKeypadOpen(false);
              setSearchOpen(true);
              setTab('people');
            }}
            aria-label="Start new call"
            title="Start a new call"
            className="absolute bottom-5 right-5 z-20 h-14 w-14 rounded-2xl bg-[#25D366] hover:bg-[#1FA855] text-[#111B21] shadow-lg flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
          >
            <div className="relative">
              <Phone className="h-6 w-6 stroke-[2.25]" />
              <Plus className="h-3.5 w-3.5 stroke-[3] absolute -top-1 -right-1.5" />
            </div>
          </button>
        )}
      </div>
    </div>
  );
};
