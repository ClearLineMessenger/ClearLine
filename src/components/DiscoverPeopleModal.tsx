import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BookmarkCheck,
  BookmarkPlus,
  Compass,
  Eye,
  MessageSquare,
  Search,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  followOrSubscribeUser,
  listDiscoverableUsers,
  saveUserContact,
  searchClearLinePeople,
  unfollowUser,
  type PeopleSearchMatchSource,
  type PeopleSearchResult,
} from '../lib/chatService';
import {
  canViewerSeeOnlineStatus,
  formatPeerLastSeenLabel,
  resolveEffectivePresence,
} from '../lib/presence';
import { AnimatedPresenceBadge } from './PresenceIndicator';
import { ProfileAvatar } from './ProfileMediaVisuals';
import { VerifiedBadge } from './VerifiedBadge';
import type { FollowEdge, UserContact, UserDirectoryEntry, UserPrivateProfile } from '../types/chat';

interface DiscoverPeopleModalProps {
  isOpen: boolean;
  initialQuery?: string;
  onClose: () => void;
  profile: UserPrivateProfile;
  savedContacts: UserContact[];
  myFollowingEdges: FollowEdge[];
  nowMs?: number;
  blockedUidSet?: Set<string>;
  onViewProfile: (uid: string) => void;
  onStartDirectChat: (peer: UserDirectoryEntry) => Promise<void>;
}

const MATCH_SOURCE_LABEL: Record<PeopleSearchMatchSource, string> = {
  username: 'Matched @username',
  email: 'Matched email',
  phone: 'Matched mobile number',
  id: 'Matched ClearLine ID',
  name: 'Public profile',
  contact: 'Saved contact',
};

export const DiscoverPeopleModal: React.FC<DiscoverPeopleModalProps> = ({
  isOpen,
  initialQuery = '',
  onClose,
  profile,
  savedContacts,
  myFollowingEdges,
  nowMs,
  blockedUidSet,
  onViewProfile,
  onStartDirectChat,
}) => {
  const [directoryUsers, setDirectoryUsers] = useState<UserDirectoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [searchResults, setSearchResults] = useState<PeopleSearchResult[] | null>(null);
  const [noMatchNote, setNoMatchNote] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSearchInput(initialQuery || '');
    setSearchResults(null);
    setNoMatchNote(null);
    setError(null);
    let cancelled = false;
    setLoading(true);
    void listDiscoverableUsers(60)
      .then((list) => {
        if (!cancelled) setDirectoryUsers(list);
      })
      .catch(() => {
        if (!cancelled) setError('Unable to load suggested ClearLine profiles right now.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, initialQuery]);

  // Debounced live search across @username, phone number, email, UID, public profiles & saved contacts
  useEffect(() => {
    if (!isOpen) return;
    const trimmed = searchInput.trim();
    if (!trimmed) {
      setSearchResults(null);
      setNoMatchNote(null);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    setNoMatchNote(null);
    const timer = window.setTimeout(() => {
      void searchClearLinePeople(trimmed, profile.uid, savedContacts, directoryUsers)
        .then(({ results, isSpecificIdentifier }) => {
          if (cancelled) return;
          setSearchResults(results);
          if (results.length === 0) {
            setNoMatchNote(
              isSpecificIdentifier
                ? 'No match found. Either no account uses that identifier or the person turned off discovery in Privacy Settings.'
                : 'No public profiles or contacts match that search.'
            );
          }
        })
        .catch(() => {
          if (!cancelled) setError('Lookup failed. Please try again.');
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 260);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, searchInput, profile.uid, savedContacts, directoryUsers]);

  const followingMap = useMemo(
    () => new Map(myFollowingEdges.map((edge) => [edge.targetUid, edge])),
    [myFollowingEdges]
  );

  const contactUidSet = useMemo(
    () => new Set(savedContacts.map((c) => c.contactUid)),
    [savedContacts]
  );

  const suggestions = useMemo(() => {
    return directoryUsers
      .filter((u) => u.uid !== profile.uid && !blockedUidSet?.has(u.uid))
      .sort((a, b) => {
        const aScore = (followingMap.has(a.uid) ? 0 : 2) + (contactUidSet.has(a.uid) ? 1 : 0);
        const bScore = (followingMap.has(b.uid) ? 0 : 2) + (contactUidSet.has(b.uid) ? 1 : 0);
        if (aScore !== bScore) return bScore - aScore;
        return a.displayName.localeCompare(b.displayName);
      });
  }, [directoryUsers, profile.uid, followingMap, contactUidSet, blockedUidSet]);

  if (!isOpen) return null;

  const handleExactSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    if (!trimmed) {
      setSearchResults(null);
      setNoMatchNote(null);
      return;
    }
    setSearching(true);
    setError(null);
    setNoMatchNote(null);
    try {
      const { results, isSpecificIdentifier } = await searchClearLinePeople(
        trimmed,
        profile.uid,
        savedContacts,
        directoryUsers
      );
      setSearchResults(results);
      if (results.length === 0) {
        setNoMatchNote(
          isSpecificIdentifier
            ? 'No match found. Either no account uses that identifier or the person turned off discovery in Privacy Settings.'
            : 'No public profiles or contacts match that search.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lookup failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleToggleFollow = async (target: UserDirectoryEntry) => {
    if (target.uid === profile.uid) return;
    setBusyUid(target.uid);
    setError(null);
    try {
      if (followingMap.has(target.uid)) {
        await unfollowUser(profile.uid, target.uid);
      } else {
        await followOrSubscribeUser({
          followerUid: profile.uid,
          followerName: profile.displayName,
          targetEntry: target,
          subscribed: false,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update follow status.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleSubscribe = async (target: UserDirectoryEntry) => {
    if (target.uid === profile.uid) return;
    setBusyUid(target.uid);
    setError(null);
    try {
      const existing = followingMap.get(target.uid);
      await followOrSubscribeUser({
        followerUid: profile.uid,
        followerName: profile.displayName,
        targetEntry: target,
        subscribed: !(existing?.subscribed ?? false),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update subscription.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleSaveToContacts = async (target: UserDirectoryEntry) => {
    if (target.uid === profile.uid) return;
    setBusyUid(target.uid);
    setError(null);
    try {
      await saveUserContact(profile.uid, target, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save contact.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleMessage = async (target: UserDirectoryEntry) => {
    setBusyUid(target.uid);
    try {
      await onStartDirectChat(target);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start chat.');
    } finally {
      setBusyUid(null);
    }
  };

  const renderUserCard = (entry: UserDirectoryEntry, matchSource?: PeopleSearchMatchSource) => {
    const edge = followingMap.get(entry.uid);
    const isFollowing = Boolean(edge);
    const isSubscribed = Boolean(edge?.subscribed);
    const isSaved = contactUidSet.has(entry.uid);
    const isSelf = entry.uid === profile.uid;
    const showHandle = entry.username && entry.allowSearchByUsername !== false;
    const effectiveNowMs = nowMs ?? Date.now();
    const canSeePresence =
      !isSelf && canViewerSeeOnlineStatus(entry, profile.uid, { isSavedContact: isSaved });
    const effectivePresence = canSeePresence
      ? resolveEffectivePresence(entry, effectiveNowMs)
      : undefined;
    const statusLabel = canSeePresence
      ? formatPeerLastSeenLabel(entry, profile.uid, profile.locale || 'en-US', effectiveNowMs, {
          isSavedContact: isSaved,
        })
      : '';

    return (
      <div
        key={entry.uid}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <button
          type="button"
          onClick={() => onViewProfile(entry.uid)}
          className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
        >
          <div className="relative h-11 w-11 shrink-0">
            <ProfileAvatar
              avatarDataUrl={entry.avatarDataUrl}
              photoURL={entry.photoURL}
              displayName={entry.displayName}
              photoFrameId={entry.photoFrameId}
              photoFrameExpiresAtMs={entry.photoFrameExpiresAtMs}
              className="h-11 w-11 rounded-full border border-slate-200 dark:border-slate-700"
              textClassName="font-bold text-sm"
              iconClassName="h-5 w-5"
              emojiClassName="text-xl leading-none"
            />
            {effectivePresence && (
              <AnimatedPresenceBadge
                presence={effectivePresence}
                size="xs"
                showOffline
                ringClassName="ring-white dark:ring-[#0B0F14]"
                className="absolute bottom-0 right-0"
              />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors truncate inline-flex items-center gap-1 max-w-full">
              <span className="truncate">{entry.displayName}</span>
              {entry.verifiedBadge && <VerifiedBadge size="xs" />}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {showHandle ? `@${entry.username}` : 'ClearLine member'}
              {statusLabel ? ` · ${statusLabel}` : ''}
              {matchSource ? ` · ${MATCH_SOURCE_LABEL[matchSource]}` : ''}
              {entry.bio ? ` · ${entry.bio}` : entry.statusMessage ? ` · ${entry.statusMessage}` : ''}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => onViewProfile(entry.uid)}
            className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Profile</span>
          </button>

          {!isSelf && (
            <>
              <button
                type="button"
                disabled={busyUid === entry.uid || isSaved}
                onClick={() => void handleSaveToContacts(entry)}
                title={isSaved ? 'Saved in Contacts' : 'Save to Contacts'}
                className={`min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:cursor-default ${
                  isSaved
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {isSaved ? (
                  <BookmarkCheck className="h-3.5 w-3.5" />
                ) : (
                  <BookmarkPlus className="h-3.5 w-3.5" />
                )}
                <span>{isSaved ? 'Saved' : 'Save'}</span>
              </button>

              <button
                type="button"
                disabled={busyUid === entry.uid}
                onClick={() => void handleToggleFollow(entry)}
                className={`min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  isFollowing
                    ? 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171F2B] text-slate-800 dark:text-slate-200'
                    : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                }`}
              >
                {isFollowing ? (
                  <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <UserPlus className="h-3.5 w-3.5" />
                )}
                <span>{isFollowing ? 'Following' : 'Follow'}</span>
              </button>

              <button
                type="button"
                disabled={busyUid === entry.uid}
                onClick={() => void handleToggleSubscribe(entry)}
                aria-label={isSubscribed ? 'Unsubscribe from updates' : 'Subscribe to updates'}
                title={isSubscribed ? 'Subscribed' : 'Subscribe'}
                className={`min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                  isSubscribed
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Bell className="h-3.5 w-3.5" />
                <span>{isSubscribed ? 'Subscribed' : 'Subscribe'}</span>
              </button>

              <button
                type="button"
                disabled={busyUid === entry.uid}
                onClick={() => void handleMessage(entry)}
                className="min-h-[36px] px-3 inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer disabled:opacity-50"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Message</span>
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  const hasQuery = searchInput.trim().length > 0;

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        <header className="sticky top-0 z-30 px-3 sm:px-6 min-h-[56px] py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md shrink-0">
          <div className="max-w-4xl w-full mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Back to chats"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <Compass className="h-5 w-5 text-emerald-500 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  Find People &amp; Public Profiles
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Worldwide directory · @username, mobile number, email, or name
                </p>
              </div>
            </div>
          </div>
        </header>

        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E141C] shrink-0">
          <div className="max-w-4xl w-full mx-auto space-y-2">
            <form onSubmit={(e) => void handleExactSearch(e)} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  autoFocus
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Type @username, mobile (+1...), email, or name..."
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F14] pl-10 pr-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {searching ? 'Finding...' : 'Find'}
              </button>
            </form>
            <p className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
              <span>
                Results only include identifiers each person allows in their Privacy Settings.
              </span>
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-4xl w-full mx-auto space-y-4">
          {error && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}

          {hasQuery ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Search Results
                </span>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {searching ? 'Searching...' : `${searchResults?.length ?? 0} found`}
                </span>
              </div>

              {searching && (!searchResults || searchResults.length === 0) ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
                  Looking up ClearLine directory...
                </p>
              ) : searchResults && searchResults.length > 0 ? (
                <div className="space-y-2.5">
                  {searchResults.map(({ entry, matchSource }) => renderUserCard(entry, matchSource))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {noMatchNote || 'No matching ClearLine users found.'}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                  Suggested Public Profiles
                </span>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {suggestions.length} available
                </span>
              </div>

              {loading ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
                  Loading suggested profiles...
                </p>
              ) : suggestions.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  No public profiles available yet. Search above by `@username`, mobile number, or
                  email address.
                </div>
              ) : (
                <div className="space-y-2.5">{suggestions.map((u) => renderUserCard(u))}</div>
              )}
            </div>
          )}
          </div>
        </div>
      </div>
    </div>
  );
};
