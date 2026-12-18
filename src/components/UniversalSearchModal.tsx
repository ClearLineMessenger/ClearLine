import React, { useEffect, useMemo, useState } from 'react';
import {
  Compass,
  ExternalLink,
  Globe,
  Hash,
  Layers,
  Loader2,
  MapPin,
  MessageSquare,
  Radio,
  Search,
  Sparkles,
  Trash2,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import {
  fetchUniversalSearchCatalog,
  searchClearLinePeople,
  type UniversalSearchCatalog,
} from '../lib/chatService';
import { buildOsmMapUrl, searchWorldwidePlaces, type WorldwidePlaceSuggestion } from '../lib/geolocation';
import {
  getDirectChatPeerUid,
  resolveChatDisplayTitle,
  resolveSenderDisplayName,
} from '../lib/chatDisplay';
import { ProfileAvatar } from './ProfileMediaVisuals';
import { VerifiedBadge } from './VerifiedBadge';
import type {
  ChatRoom,
  CommunityGroup,
  CommunityPage,
  DecryptedMessage,
  GlobalFeedPost,
  StatusPost,
  UserContact,
  UserDirectoryEntry,
  UserPrivateProfile,
} from '../types/chat';

export type UniversalSearchTab =
  | 'all'
  | 'chats'
  | 'people'
  | 'pages'
  | 'groups'
  | 'feed'
  | 'statuses'
  | 'places';

interface UniversalSearchModalProps {
  isOpen: boolean;
  initialQuery?: string;
  initialTab?: UniversalSearchTab;
  onClose: () => void;
  profile: UserPrivateProfile;
  locale: string;
  chats: ChatRoom[];
  decryptedPreviews: Record<string, string>;
  participantNamesMap: Record<string, string[]>;
  peerDirectories?: Record<string, UserDirectoryEntry>;
  activeChatMessages: DecryptedMessage[];
  activeChat: ChatRoom | null;
  savedContacts: UserContact[];
  statusPosts: StatusPost[];
  blockedUidSet: Set<string>;
  onSelectChat: (chatId: string) => void;
  onOpenUserProfile: (uid: string) => void;
  onStartDirectChat: (peer: UserDirectoryEntry) => Promise<void>;
  onOpenPage: (pageId: string) => void;
  onOpenGroup: (groupId: string) => void;
  onOpenGlobalFeed: () => void;
  onOpenStatusViewer: (authorId: string) => void;
  onSharePlaceToActiveChat?: (place: WorldwidePlaceSuggestion) => Promise<void>;
}

const RECENT_SEARCHES_KEY = 'clearline_universal_recent_searches';

const QUICK_TOPICS = [
  'Tech',
  'Community',
  'Business',
  'Local Update',
  'Event',
  'Marketplace',
  'Question',
  'Friends',
  'Online',
];

export const UniversalSearchModal: React.FC<UniversalSearchModalProps> = ({
  isOpen,
  initialQuery = '',
  initialTab = 'all',
  onClose,
  profile,
  chats,
  decryptedPreviews,
  participantNamesMap,
  peerDirectories = {},
  activeChatMessages,
  activeChat,
  savedContacts,
  statusPosts,
  blockedUidSet,
  onSelectChat,
  onOpenUserProfile,
  onStartDirectChat,
  onOpenPage,
  onOpenGroup,
  onOpenGlobalFeed,
  onOpenStatusViewer,
  onSharePlaceToActiveChat,
}) => {
  const [queryText, setQueryText] = useState(initialQuery);
  const [activeTab, setActiveTab] = useState<UniversalSearchTab>(initialTab);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalog, setCatalog] = useState<UniversalSearchCatalog>({
    users: [],
    pages: [],
    groups: [],
    feedPosts: [],
  });
  const [exactPeople, setExactPeople] = useState<UserDirectoryEntry[]>([]);
  const [searchingPeople, setSearchingPeople] = useState(false);
  const [places, setPlaces] = useState<WorldwidePlaceSuggestion[]>([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 8) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!isOpen) return;
    setQueryText(initialQuery);
    setActiveTab(initialTab);
    let cancelled = false;
    setLoadingCatalog(true);
    void fetchUniversalSearchCatalog(profile.uid)
      .then((res) => {
        if (!cancelled) setCatalog(res);
      })
      .finally(() => {
        if (!cancelled) setLoadingCatalog(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, initialQuery, initialTab, profile.uid]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = queryText.trim();
    if (trimmed.length < 2) {
      setExactPeople([]);
      setSearchingPeople(false);
      return;
    }
    let cancelled = false;
    setSearchingPeople(true);
    const timer = window.setTimeout(() => {
      void searchClearLinePeople(trimmed, profile.uid, savedContacts, catalog.users)
        .then((res) => {
          if (!cancelled) {
            setExactPeople(res.results.map((r) => r.entry).filter((u) => !blockedUidSet.has(u.uid)));
          }
        })
        .catch(() => {
          if (!cancelled) setExactPeople([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingPeople(false);
        });
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, queryText, profile.uid, savedContacts, catalog.users, blockedUidSet]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = queryText.trim();
    if (trimmed.length < 2 || (activeTab !== 'all' && activeTab !== 'places')) {
      if (trimmed.length < 2) setPlaces([]);
      setSearchingPlaces(false);
      return;
    }
    let cancelled = false;
    setSearchingPlaces(true);
    const timer = window.setTimeout(() => {
      void searchWorldwidePlaces(trimmed, 6)
        .then((res) => {
          if (!cancelled) setPlaces(res);
        })
        .catch(() => {
          if (!cancelled) setPlaces([]);
        })
        .finally(() => {
          if (!cancelled) setSearchingPlaces(false);
        });
    }, 360);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, queryText, activeTab]);

  const recordRecentQuery = (q: string) => {
    const clean = q.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        8
      );
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota error
      }
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // Ignore
    }
  };

  const qLower = queryText.trim().toLowerCase();

  const matchingChats = useMemo(() => {
    return chats
      .filter((chat) => {
        if (!qLower) return true;
        const resolvedTitle = resolveChatDisplayTitle(chat, profile.uid, {
          peerDirectories,
          participantNames: participantNamesMap[chat.id],
          currentUserDisplayName: profile.displayName,
        }).toLowerCase();
        const preview = (decryptedPreviews[chat.id] || '').toLowerCase();
        const participants = (participantNamesMap[chat.id] || []).join(' ').toLowerCase();
        return (
          resolvedTitle.includes(qLower) ||
          preview.includes(qLower) ||
          participants.includes(qLower)
        );
      })
      .slice(0, 12);
  }, [chats, decryptedPreviews, participantNamesMap, peerDirectories, profile.uid, profile.displayName, qLower]);

  const matchingActiveMessages = useMemo(() => {
    if (!qLower || !activeChat) return [];
    return activeChatMessages
      .filter((m) => {
        const senderLabel = resolveSenderDisplayName(
          m.senderId,
          m.senderName,
          profile.uid,
          peerDirectories,
          profile.displayName
        ).toLowerCase();
        return (
          m.text.toLowerCase().includes(qLower) ||
          senderLabel.includes(qLower) ||
          (m.mediaName || '').toLowerCase().includes(qLower)
        );
      })
      .slice(-8)
      .reverse();
  }, [activeChatMessages, activeChat, peerDirectories, profile.uid, profile.displayName, qLower]);

  const matchingPeople = useMemo(() => {
    const map = new Map<string, UserDirectoryEntry>();
    exactPeople.forEach((u) => {
      if (u.uid !== profile.uid && !blockedUidSet.has(u.uid)) map.set(u.uid, u);
    });
    catalog.users.forEach((u) => {
      if (u.uid === profile.uid || blockedUidSet.has(u.uid)) return;
      if (!qLower) {
        map.set(u.uid, u);
        return;
      }
      if (qLower === 'online' && u.presence === 'online') {
        map.set(u.uid, u);
        return;
      }
      const hay = `${u.displayName} ${u.username || ''} ${u.bio || ''} ${u.statusMessage || ''}`.toLowerCase();
      if (hay.includes(qLower)) {
        map.set(u.uid, u);
      }
    });
    return Array.from(map.values()).slice(0, 18);
  }, [exactPeople, catalog.users, profile.uid, blockedUidSet, qLower]);

  const matchingPages = useMemo<CommunityPage[]>(() => {
    return catalog.pages
      .filter((p) => {
        if (blockedUidSet.has(p.ownerId)) return false;
        if (!qLower) return true;
        const hay = `${p.title} ${p.handle || ''} ${p.category} ${p.description || ''} ${p.location || ''} ${(p.tags || []).join(' ')}`.toLowerCase();
        return hay.includes(qLower);
      })
      .slice(0, 16);
  }, [catalog.pages, blockedUidSet, qLower]);

  const matchingGroups = useMemo<CommunityGroup[]>(() => {
    return catalog.groups
      .filter((g) => {
        if (blockedUidSet.has(g.ownerId)) return false;
        if (!qLower) return true;
        const hay = `${g.title} ${g.category} ${g.description || ''} ${g.location || ''} ${g.inviteCode || ''} ${(g.tags || []).join(' ')}`.toLowerCase();
        return hay.includes(qLower);
      })
      .slice(0, 16);
  }, [catalog.groups, blockedUidSet, qLower]);

  const matchingFeedPosts = useMemo<GlobalFeedPost[]>(() => {
    return catalog.feedPosts
      .filter((post) => {
        if (blockedUidSet.has(post.authorId)) return false;
        if (!qLower) return true;
        const hay = `${post.text} ${post.authorName} ${post.authorUsername || ''} ${post.category || ''} ${post.locationLabel || ''}`.toLowerCase();
        return hay.includes(qLower);
      })
      .slice(0, 16);
  }, [catalog.feedPosts, blockedUidSet, qLower]);

  const matchingStatuses = useMemo<StatusPost[]>(() => {
    return statusPosts
      .filter((st) => {
        if (blockedUidSet.has(st.authorId)) return false;
        if (!qLower) return true;
        const hay = `${st.authorName} ${st.authorUsername || ''} ${st.text || ''} ${st.locationLabel || ''}`.toLowerCase();
        return hay.includes(qLower);
      })
      .slice(0, 12);
  }, [statusPosts, blockedUidSet, qLower]);

  if (!isOpen) return null;

  const tabs: { id: UniversalSearchTab; label: string; count: number }[] = [
    {
      id: 'all',
      label: 'All',
      count:
        matchingChats.length +
        matchingPeople.length +
        matchingPages.length +
        matchingGroups.length +
        matchingFeedPosts.length +
        matchingStatuses.length +
        places.length,
    },
    { id: 'chats', label: 'Chats & Msgs', count: matchingChats.length + matchingActiveMessages.length },
    { id: 'people', label: 'People', count: matchingPeople.length },
    { id: 'pages', label: 'Pages', count: matchingPages.length },
    { id: 'groups', label: 'Groups', count: matchingGroups.length },
    { id: 'feed', label: 'Feed', count: matchingFeedPosts.length },
    { id: 'statuses', label: 'Statuses', count: matchingStatuses.length },
    { id: 'places', label: 'Places', count: places.length },
  ];

  const showSection = (section: Exclude<UniversalSearchTab, 'all'>) =>
    activeTab === 'all' || activeTab === section;

  const totalMatches =
    matchingChats.length +
    matchingActiveMessages.length +
    matchingPeople.length +
    matchingPages.length +
    matchingGroups.length +
    matchingFeedPosts.length +
    matchingStatuses.length +
    places.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Universal Search and Explore"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-start justify-center p-2 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-4xl bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] my-auto">
        {/* Top Search Bar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/70 dark:bg-[#0E141C]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Compass className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                  Universal Search &amp; Explore
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Find chats, decrypted messages, @people, pages, groups, feed posts, statuses &amp; places
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 text-[10px] font-mono text-slate-500">
                Ctrl / ⌘ + K
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Universal Search"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="relative flex items-center">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 pointer-events-none" />
            <input
              type="search"
              autoFocus
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && queryText.trim()) {
                  recordRecentQuery(queryText);
                }
              }}
              placeholder="Search anything: @username, chat message, page title, #tag, group invite code, city..."
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F14] pl-10 pr-24 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
            <div className="absolute right-2 flex items-center gap-1.5">
              {(loadingCatalog || searchingPeople || searchingPlaces) && (
                <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
              )}
              {queryText && (
                <button
                  type="button"
                  onClick={() => setQueryText('')}
                  className="px-2 py-1 rounded-lg text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white dark:bg-[#161E29] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Quick Topics & Recent Searches */}
          {!qLower && (
            <div className="space-y-3">
              {recentSearches.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Recent Searches
                    </span>
                    <button
                      type="button"
                      onClick={clearRecentSearches}
                      className="text-[11px] text-rose-500 hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setQueryText(item)}
                        className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-xs text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 cursor-pointer"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-emerald-500" />
                  Quick Explore Topics
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TOPICS.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => {
                        setQueryText(topic);
                        recordRecentQuery(topic);
                      }}
                      className="min-h-[30px] px-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                    >
                      #{topic}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {qLower && totalMatches === 0 && !loadingCatalog && !searchingPeople && !searchingPlaces && (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-2">
              <Search className="h-7 w-7 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                No exact matches for &ldquo;{queryText.trim()}&rdquo;
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Try searching by @username, full email, phone number, #topic tag, group invite code, or switch to Places to search worldwide cities.
              </p>
            </div>
          )}

          {/* Chats & Decrypted Active Messages */}
          {showSection('chats') && (matchingChats.length > 0 || matchingActiveMessages.length > 0) && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <MessageSquare className="h-3.5 w-3.5 text-emerald-500" />
                Chats &amp; Encrypted Messages
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchingChats.map((chat) => {
                  const displayTitle = resolveChatDisplayTitle(chat, profile.uid, {
                    peerDirectories,
                    participantNames: participantNamesMap[chat.id],
                    currentUserDisplayName: profile.displayName,
                  });
                  const peerUid = getDirectChatPeerUid(chat, profile.uid);
                  const peerVerified = Boolean(peerUid && peerDirectories[peerUid]?.verifiedBadge);
                  return (
                    <button
                      key={chat.id}
                      type="button"
                      onClick={() => {
                        if (queryText.trim()) recordRecentQuery(queryText);
                        onSelectChat(chat.id);
                        onClose();
                      }}
                      className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] hover:border-emerald-500/50 text-left cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate inline-flex items-center gap-1 max-w-full">
                          <span className="truncate">{displayTitle}</span>
                          {peerVerified && <VerifiedBadge size="xs" />}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {decryptedPreviews[chat.id] || `${chat.memberUids.length} participant(s)`}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold capitalize shrink-0">
                        {chat.type}
                      </span>
                    </button>
                  );
                })}
              </div>
              {matchingActiveMessages.length > 0 && activeChat && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] text-slate-400">
                    Decrypted matches in{' '}
                    <strong className="text-slate-700 dark:text-slate-200">
                      {resolveChatDisplayTitle(activeChat, profile.uid, {
                        peerDirectories,
                        participantNames: participantNamesMap[activeChat.id],
                        currentUserDisplayName: profile.displayName,
                      })}
                    </strong>
                    :
                  </p>
                  {matchingActiveMessages.map((msg) => {
                    const senderLabel = resolveSenderDisplayName(
                      msg.senderId,
                      msg.senderName,
                      profile.uid,
                      peerDirectories,
                      profile.displayName
                    );
                    return (
                      <button
                        key={msg.id}
                        type="button"
                        onClick={() => {
                          if (queryText.trim()) recordRecentQuery(queryText);
                          onSelectChat(activeChat.id);
                          onClose();
                        }}
                        className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F14] hover:border-emerald-500/40 text-left cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {senderLabel}
                          </span>
                          <span>{new Date(msg.createdAtMs).toLocaleString()}</span>
                        </div>
                        <p className="text-xs text-slate-800 dark:text-slate-200 line-clamp-2 mt-0.5">
                          {msg.text}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* People */}
          {showSection('people') && matchingPeople.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <UserIcon className="h-3.5 w-3.5 text-sky-500" />
                People &amp; Accounts
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchingPeople.map((person) => {
                  return (
                    <div
                      key={person.uid}
                      className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (queryText.trim()) recordRecentQuery(queryText);
                          onClose();
                          onOpenUserProfile(person.uid);
                        }}
                        className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                      >
                        <ProfileAvatar
                          avatarDataUrl={person.avatarDataUrl}
                          photoURL={person.photoURL}
                          displayName={person.displayName}
                          photoFrameId={person.photoFrameId}
                          photoFrameExpiresAtMs={person.photoFrameExpiresAtMs}
                          className="h-9 w-9 rounded-full border border-slate-200 dark:border-slate-700 shrink-0"
                          textClassName="text-xs font-semibold"
                          iconClassName="h-4 w-4"
                          emojiClassName="text-base leading-none"
                          fallbackBgClassName="bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate inline-flex items-center gap-1 max-w-full">
                            <span className="truncate">{person.displayName}</span>
                            {person.verifiedBadge && <VerifiedBadge size="xs" />}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {person.username ? `@${person.username}` : person.presence}
                            {person.bio ? ` · ${person.bio}` : ''}
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        disabled={actionBusyId === person.uid}
                        onClick={async () => {
                          setActionBusyId(person.uid);
                          try {
                            if (queryText.trim()) recordRecentQuery(queryText);
                            await onStartDirectChat(person);
                            onClose();
                          } finally {
                            setActionBusyId(null);
                          }
                        }}
                        className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {actionBusyId === person.uid ? '...' : 'Chat'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Pages */}
          {showSection('pages') && matchingPages.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-emerald-500" />
                Pages &amp; Channels
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchingPages.map((page) => (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => {
                      if (queryText.trim()) recordRecentQuery(queryText);
                      onClose();
                      onOpenPage(page.id);
                    }}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] hover:border-emerald-500/50 text-left space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {page.title}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 shrink-0">
                        {page.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {page.handle ? `@${page.handle} · ` : ''}
                      {page.description || `${page.followersCount} followers · ${page.postsCount} posts`}
                    </p>
                    {page.tags && page.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {page.tags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-0.5 text-[10px] text-slate-500"
                          >
                            <Hash className="h-2.5 w-2.5" />
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Community Groups */}
          {showSection('groups') && matchingGroups.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-purple-500" />
                Community Groups
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchingGroups.map((group) => (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => {
                      if (queryText.trim()) recordRecentQuery(queryText);
                      onClose();
                      onOpenGroup(group.id);
                    }}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] hover:border-purple-500/50 text-left space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {group.title}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-700 dark:text-purple-300 shrink-0">
                        {group.membersCount}/{group.maxMembers}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                      {group.category}
                      {group.inviteCode ? ` · Code ${group.inviteCode}` : ''}
                      {group.description ? ` · ${group.description}` : ''}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Global Feed Posts */}
          {showSection('feed') && matchingFeedPosts.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-amber-500" />
                Global Feed Posts
              </h3>
              <div className="space-y-2">
                {matchingFeedPosts.map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => {
                      if (queryText.trim()) recordRecentQuery(queryText);
                      onClose();
                      onOpenGlobalFeed();
                    }}
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] hover:border-amber-500/50 text-left space-y-1 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1 min-w-0">
                        <span className="truncate">{post.authorName}</span>
                        {peerDirectories[post.authorId]?.verifiedBadge && <VerifiedBadge size="xs" />}
                        {post.authorUsername ? (
                          <span className="font-normal text-slate-500 dark:text-slate-400">
                            (@{post.authorUsername})
                          </span>
                        ) : null}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {post.category && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[10px]">
                            {post.category}
                          </span>
                        )}
                        {post.locationLabel && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-600 dark:text-emerald-400">
                            <MapPin className="h-3 w-3" />
                            {post.locationLabel}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-200 line-clamp-2">
                      {post.text}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Status Stories */}
          {showSection('statuses') && matchingStatuses.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5 text-rose-500" />
                Active Status Updates
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {matchingStatuses.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      if (queryText.trim()) recordRecentQuery(queryText);
                      onClose();
                      onOpenStatusViewer(st.authorId);
                    }}
                    className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] hover:border-rose-500/50 text-left cursor-pointer"
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1 max-w-full">
                      <span className="truncate">{st.authorName}</span>
                      {peerDirectories[st.authorId]?.verifiedBadge && <VerifiedBadge size="xs" />}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                      {st.text || `${st.kind} status`}
                      {st.locationLabel ? ` · ${st.locationLabel}` : ''}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Worldwide Places */}
          {showSection('places') && places.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-emerald-500" />
                Worldwide Places &amp; Locations
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {places.map((place) => (
                  <div
                    key={place.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {place.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {place.lat.toFixed(4)}, {place.lng.toFixed(4)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {activeChat && onSharePlaceToActiveChat && (
                        <button
                          type="button"
                          onClick={async () => {
                            await onSharePlaceToActiveChat(place);
                            onClose();
                          }}
                          className="min-h-[30px] px-2.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Send
                        </button>
                      )}
                      <a
                        href={buildOsmMapUrl(place.lat, place.lng)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[30px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Map
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
