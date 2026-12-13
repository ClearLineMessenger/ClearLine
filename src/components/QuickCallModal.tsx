import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Eye,
  Lock,
  MessageSquare,
  Phone,
  Search,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  canViewerCallUser,
  canViewerSeeOnlineStatus,
  formatPeerLastSeenLabel,
  resolveEffectivePresence,
  searchClearLinePeople,
  type PeopleSearchResult,
} from '../lib/chatService';
import { ProfileAvatar } from './ProfileMediaVisuals';
import type {
  CallMode,
  ChatRoom,
  UserContact,
  UserDirectoryEntry,
  UserPrivateProfile,
} from '../types/chat';

interface QuickCallModalProps {
  isOpen: boolean;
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
  onStartChatCall: (chat: ChatRoom, mode: CallMode) => void;
  onStartDirectCall: (peer: UserDirectoryEntry, mode: CallMode) => Promise<void>;
  onStartDirectChat: (peer: UserDirectoryEntry) => Promise<void>;
  onSelectChat: (chatId: string) => void;
  onViewProfile: (uid: string) => void;
  onOpenDemoAiCall?: (mode: CallMode) => void;
}

type CallHubTab = 'people' | 'rooms';

export const QuickCallModal: React.FC<QuickCallModalProps> = ({
  isOpen,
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
  onStartChatCall,
  onStartDirectCall,
  onStartDirectChat,
  onSelectChat,
  onViewProfile,
  onOpenDemoAiCall,
}) => {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<CallHubTab>('people');
  const [directoryMatches, setDirectoryMatches] = useState<PeopleSearchResult[]>([]);
  const [searchingDirectory, setSearchingDirectory] = useState(false);
  const [callingUid, setCallingUid] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setErrorMsg(null);
      setCallingUid(null);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setDirectoryMatches([]);
      setSearchingDirectory(false);
      return;
    }
    let cancelled = false;
    setSearchingDirectory(true);
    const timer = window.setTimeout(() => {
      void searchClearLinePeople(
        trimmed,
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
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, query, profile.uid, savedContacts, peerDirectories, blockedUidSet]);

  const savedContactUidSet = useMemo(
    () => new Set(savedContacts.map((c) => c.contactUid)),
    [savedContacts]
  );

  // Merge reachable people from saved contacts, peerDirectories, and live search
  const callablePeople = useMemo(() => {
    const map = new Map<
      string,
      {
        entry: UserDirectoryEntry;
        isContact: boolean;
        directChat?: ChatRoom;
        online: boolean;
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
      const isOnline = showOnline && resolveEffectivePresence(entry, effectiveNowMs) === 'online';
      const existing = map.get(entry.uid);
      if (!existing) {
        map.set(entry.uid, {
          entry,
          isContact: savedContactUidSet.has(entry.uid),
          directChat: directChatByPeerUid.get(entry.uid),
          online: isOnline,
        });
      }
    };

    directoryMatches.forEach((m) => addPeer(m.entry));
    savedContacts.forEach((c) => {
      const peer = peerDirectories[c.contactUid];
      if (peer) addPeer(peer);
    });
    Object.values(peerDirectories).forEach((peer) => addPeer(peer));

    const q = query.trim().toLowerCase();
    const list = Array.from(map.values()).filter(({ entry }) => {
      if (!q) return true;
      return (
        entry.displayName.toLowerCase().includes(q) ||
        (entry.username || '').toLowerCase().includes(q) ||
        (entry.bio || '').toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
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
    query,
  ]);

  const callableRooms = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chats
      .filter((c) => {
        if (c.type === 'self') return false;
        if (c.type === 'direct') {
          const peerUid = c.memberUids.find((u) => u !== profile.uid);
          if (peerUid && blockedUidSet.has(peerUid)) return false;
        }
        if (!q) return true;
        return c.title.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        const aMs = a.lastMessageAt?.toMillis?.() ?? a.updatedAt?.toMillis?.() ?? 0;
        const bMs = b.lastMessageAt?.toMillis?.() ?? b.updatedAt?.toMillis?.() ?? 0;
        return bMs - aMs;
      });
  }, [chats, profile.uid, blockedUidSet, query]);

  const quickDialTop = useMemo(() => {
    if (query.trim()) return [];
    return callablePeople.slice(0, 6);
  }, [callablePeople, query]);

  if (!isOpen) return null;

  const voiceBlocked = !allowVoiceCalls || (maintenanceMode && !isAdmin);
  const videoBlocked = !allowVideoCalls || (maintenanceMode && !isAdmin);

  const handleCallPerson = async (entry: UserDirectoryEntry, mode: CallMode) => {
    setErrorMsg(null);
    setCallingUid(entry.uid);
    try {
      await onStartDirectCall(entry, mode);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start call.');
    } finally {
      setCallingUid(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Instant Voice & Video Call"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-xl h-[92dvh] sm:h-auto sm:max-h-[86dvh] rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#111B21] border border-[#E9EDEF] dark:border-[#222E35] shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#E9EDEF] dark:border-[#222E35] bg-[#F0F2F5] dark:bg-[#202C33] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-10 w-10 rounded-full bg-[#008069]/15 dark:bg-[#00A884]/20 text-[#008069] dark:text-[#00A884] flex items-center justify-center shrink-0">
              <Phone className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-[#111B21] dark:text-[#E9EDEF] truncate">
                Voice &amp; Video Calls
              </h2>
              <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate">
                Tap once for HD voice, video &amp; live screen sharing
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close call dialer"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search & Mode Tabs */}
        <div className="px-4 sm:px-5 pt-3.5 pb-3 border-b border-[#E9EDEF] dark:border-[#222E35] space-y-2.5 shrink-0 bg-white dark:bg-[#111B21]">
          <div className="relative">
            <Search className="h-4 w-4 text-[#667781] dark:text-[#8696A0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, @username, email, phone, or group..."
              className="w-full min-h-[44px] rounded-full bg-[#F0F2F5] dark:bg-[#202C33] pl-10 pr-9 text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] focus:outline-none focus:ring-2 focus:ring-[#008069]/60 dark:focus:ring-[#00A884]/60"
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
              className={`min-h-[36px] rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'people'
                  ? 'bg-[#E7FCE3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884] shadow-xs'
                  : 'text-[#54656F] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-white'
              }`}
            >
              People ({callablePeople.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('rooms')}
              className={`min-h-[36px] rounded-full text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'rooms'
                  ? 'bg-[#E7FCE3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884] shadow-xs'
                  : 'text-[#54656F] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-white'
              }`}
            >
              Chats &amp; Groups ({callableRooms.length})
            </button>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mx-4 sm:mx-5 mt-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-600 dark:text-rose-300 shrink-0"
          >
            {errorMsg}
          </div>
        )}

        {/* Quick Dial Strip when not searching */}
        {!query.trim() && quickDialTop.length > 0 && tab === 'people' && (
          <div className="px-4 sm:px-5 py-3 border-b border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#111B21] shrink-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667781] dark:text-[#8696A0] mb-2">
              Quick Dial
            </p>
            <div className="flex items-center gap-2.5 overflow-x-auto pb-0.5">
              {quickDialTop.map(({ entry, online, isContact }) => {
                const allowed = canViewerCallUser(entry, profile.uid, {
                  isSavedContact: isContact,
                }).allowed;
                return (
                  <div
                    key={`quick-${entry.uid}`}
                    className="shrink-0 w-[132px] rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F0F2F5]/75 dark:bg-[#202C33]/80 p-2.5 flex flex-col items-center gap-2"
                  >
                    <div className="relative h-10 w-10 shrink-0">
                      <ProfileAvatar
                        avatarDataUrl={entry.avatarDataUrl}
                        photoURL={entry.photoURL}
                        displayName={entry.displayName}
                        className="h-10 w-10 rounded-full"
                        textClassName="text-xs font-bold"
                        iconClassName="h-5 w-5"
                        emojiClassName="text-lg leading-none"
                        fallbackBgClassName="bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                      />
                      {online && (
                        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#25D366] ring-2 ring-white dark:ring-[#202C33]" />
                      )}
                    </div>
                    <p className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate max-w-full">
                      {entry.displayName.split(' ')[0]}
                    </p>
                    <div className="grid grid-cols-2 gap-1.5 w-full">
                      <button
                        type="button"
                        disabled={voiceBlocked || !allowed}
                        onClick={() => void handleCallPerson(entry, 'voice')}
                        aria-label={`Voice call ${entry.displayName}`}
                        title={`Voice call ${entry.displayName}`}
                        className="min-h-[38px] rounded-full bg-[#008069] hover:bg-[#017561] dark:bg-[#00A884] dark:hover:bg-[#06CF9C] text-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
                      >
                        <Phone className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={videoBlocked || !allowed}
                        onClick={() => void handleCallPerson(entry, 'video')}
                        aria-label={`Video call ${entry.displayName}`}
                        title={`Video call ${entry.displayName}`}
                        className="min-h-[38px] rounded-full bg-[#008069]/12 dark:bg-[#00A884]/20 hover:bg-[#008069]/20 text-[#008069] dark:text-[#00A884] flex items-center justify-center disabled:opacity-40 cursor-pointer"
                      >
                        <Video className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* List Body */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {tab === 'people' ? (
            <>
              {searchingDirectory && (
                <p className="px-5 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                  Finding people...
                </p>
              )}
              {callablePeople.length === 0 ? (
                <div className="px-6 py-12 text-center space-y-2">
                  <Phone className="h-8 w-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {query.trim()
                      ? 'No matching people found'
                      : 'Search anyone or save contacts to call'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    Type any @username, email, phone number, or display name above to call them
                    instantly.
                  </p>
                </div>
              ) : (
                callablePeople.map(({ entry, isContact, directChat, online }) => {
                  const statusLabel = formatPeerLastSeenLabel(
                    entry,
                    profile.uid,
                    profile.locale || 'en',
                    nowMs ?? Date.now(),
                    { isSavedContact: isContact }
                  );
                  const callCheck = canViewerCallUser(entry, profile.uid, {
                    isSavedContact: isContact,
                  });
                  const isBusy = callingUid === entry.uid;

                  return (
                    <div
                      key={entry.uid}
                      className="px-4 sm:px-5 py-3 flex items-center justify-between gap-2.5 hover:bg-slate-50 dark:hover:bg-[#161E29] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onViewProfile(entry.uid);
                        }}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="relative h-11 w-11 shrink-0">
                          <ProfileAvatar
                            avatarDataUrl={entry.avatarDataUrl}
                            photoURL={entry.photoURL}
                            displayName={entry.displayName}
                            className="h-11 w-11 rounded-full"
                            textClassName="text-xs font-bold"
                            iconClassName="h-5 w-5"
                            emojiClassName="text-xl leading-none"
                            fallbackBgClassName="bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                          />
                          {online && (
                            <span
                              aria-label="Online"
                              className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#111720]"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate flex items-center gap-1">
                            <span className="truncate">{entry.displayName}</span>
                            {isContact && (
                              <CheckCircle2
                                aria-label="Saved contact"
                                className="h-3.5 w-3.5 text-emerald-500 shrink-0"
                              />
                            )}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {entry.username ? `@${entry.username}` : 'ClearLine member'}
                            {statusLabel ? ` · ${statusLabel}` : ''}
                            {directChat ? ' · Recent chat' : ''}
                          </p>
                          {!callCheck.allowed && callCheck.reason && (
                            <p className="text-[11px] text-amber-600 dark:text-amber-400 truncate mt-0.5">
                              {callCheck.reason}
                            </p>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            void onStartDirectChat(entry);
                          }}
                          title={`Message ${entry.displayName}`}
                          aria-label={`Message ${entry.displayName}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-500/50 hover:text-emerald-600 cursor-pointer"
                        >
                          <MessageSquare className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || voiceBlocked || !callCheck.allowed}
                          onClick={() => void handleCallPerson(entry, 'voice')}
                          title={
                            !callCheck.allowed
                              ? callCheck.reason
                              : voiceBlocked
                              ? 'Voice calls disabled'
                              : `Voice call ${entry.displayName}`
                          }
                          aria-label={`Voice call ${entry.displayName}`}
                          className="min-h-[44px] min-w-[44px] sm:px-3.5 rounded-full bg-[#008069] hover:bg-[#017561] dark:bg-[#00A884] dark:hover:bg-[#06CF9C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                        >
                          <Phone className="h-4 w-4 shrink-0" />
                          <span className="hidden sm:inline">Voice</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || videoBlocked || !callCheck.allowed}
                          onClick={() => void handleCallPerson(entry, 'video')}
                          title={
                            !callCheck.allowed
                              ? callCheck.reason
                              : videoBlocked
                              ? 'Video calls disabled'
                              : `Video call ${entry.displayName}`
                          }
                          aria-label={`Video call ${entry.displayName}`}
                          className="min-h-[44px] min-w-[44px] sm:px-3.5 rounded-full bg-[#008069]/12 dark:bg-[#00A884]/20 hover:bg-[#008069]/20 text-[#008069] dark:text-[#00A884] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                        >
                          <Video className="h-4 w-4 shrink-0" />
                          <span className="hidden sm:inline">Video</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </>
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
              const callCheck =
                chat.type === 'direct'
                  ? canViewerCallUser(peerEntry, profile.uid, {
                      isSavedContact: Boolean(peerUid && savedContactUidSet.has(peerUid)),
                    })
                  : { allowed: true };

              return (
                <div
                  key={chat.id}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-2.5 hover:bg-[#F5F6F6] dark:hover:bg-[#202C33] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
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
                        displayName={chat.title}
                        className="h-11 w-11 rounded-full shrink-0"
                        textClassName="text-xs font-bold"
                        iconClassName="h-5 w-5"
                        emojiClassName="text-xl leading-none"
                        fallbackBgClassName="bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                        {chat.title}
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
                          onClose();
                          onViewProfile(peerUid);
                        }}
                        title="View Profile"
                        aria-label={`View ${chat.title} profile`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full border border-[#E9EDEF] dark:border-[#222E35] text-[#54656F] dark:text-[#AEBAC1] hover:border-[#008069]/50 cursor-pointer"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={voiceBlocked || !callCheck.allowed}
                      onClick={() => {
                        onClose();
                        onStartChatCall(chat, 'voice');
                      }}
                      title={
                        !callCheck.allowed
                          ? callCheck.reason
                          : `Voice call ${chat.title}`
                      }
                      aria-label={`Voice call ${chat.title}`}
                      className="min-h-[44px] min-w-[44px] sm:px-3.5 rounded-full bg-[#008069] hover:bg-[#017561] dark:bg-[#00A884] dark:hover:bg-[#06CF9C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      <Phone className="h-4 w-4 shrink-0" />
                      <span className="hidden sm:inline">Voice</span>
                    </button>
                    <button
                      type="button"
                      disabled={videoBlocked || !callCheck.allowed}
                      onClick={() => {
                        onClose();
                        onStartChatCall(chat, 'video');
                      }}
                      title={
                        !callCheck.allowed
                          ? callCheck.reason
                          : `Video call ${chat.title}`
                      }
                      aria-label={`Video call ${chat.title}`}
                      className="min-h-[44px] min-w-[44px] sm:px-3.5 rounded-full bg-[#008069]/12 dark:bg-[#00A884]/20 hover:bg-[#008069]/20 text-[#008069] dark:text-[#00A884] text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      <Video className="h-4 w-4 shrink-0" />
                      <span className="hidden sm:inline">Video</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Diagnostics / Demo AI Call Bar */}
        {onOpenDemoAiCall && (
          <div className="px-4 sm:px-5 py-3 border-t border-[#E9EDEF] dark:border-[#222E35] bg-[#F0F2F5] dark:bg-[#202C33] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span className="text-xs text-[#54656F] dark:text-[#AEBAC1] inline-flex items-center gap-1.5">
              <Bot className="h-4 w-4 text-[#008069] dark:text-[#00A884] shrink-0" />
              <span>Check mic, camera &amp; screen share:</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDemoAiCall('voice');
                }}
                className="min-h-[38px] px-3 rounded-full border border-[#E9EDEF] dark:border-[#2A3942] bg-white dark:bg-[#111B21] text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] hover:border-[#008069]/50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Phone className="h-3.5 w-3.5 text-[#008069] dark:text-[#00A884]" />
                <span>Voice Test</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDemoAiCall('video');
                }}
                className="min-h-[38px] px-3 rounded-full border border-[#E9EDEF] dark:border-[#2A3942] bg-white dark:bg-[#111B21] text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] hover:border-[#008069]/50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Video className="h-3.5 w-3.5 text-[#008069] dark:text-[#00A884]" />
                <span>Video Test</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
