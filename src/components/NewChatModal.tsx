import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Bookmark, Compass, Copy, Check, Eye, Plus, Search, Users } from 'lucide-react';
import {
  canViewerAddToGroup,
  lookupUserByEmailOrUid,
  searchClearLinePeople,
  type PeopleSearchResult,
} from '../lib/chatService';
import { ProfileAvatar } from './ProfileMediaVisuals';
import {
  DEFAULT_CONTACT_LISTS,
  type UserContact,
  type UserDirectoryEntry,
} from '../types/chat';

interface NewChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
  maxGroupMembers?: number;
  savedContacts: UserContact[];
  customContactLists?: string[];
  onStartDirectChat: (peer: UserDirectoryEntry) => Promise<void>;
  onStartGroupChat: (title: string, peers: UserDirectoryEntry[]) => Promise<void>;
  onOpenSelfSync: () => Promise<void>;
  onViewProfile?: (uid: string) => void;
  onOpenDiscover?: () => void;
}

export const NewChatModal: React.FC<NewChatModalProps> = ({
  isOpen,
  onClose,
  currentUserId,
  maxGroupMembers = 25,
  savedContacts,
  customContactLists = [],
  onStartDirectChat,
  onStartGroupChat,
  onOpenSelfSync,
  onViewProfile,
  onOpenDiscover,
}) => {
  const [mode, setMode] = useState<'direct' | 'group'>('direct');
  const [queryInput, setQueryInput] = useState('');
  const [groupTitle, setGroupTitle] = useState('');
  const [selectedPeers, setSelectedPeers] = useState<UserDirectoryEntry[]>([]);
  const [listFilter, setListFilter] = useState<string>('All');
  const [liveMatches, setLiveMatches] = useState<PeopleSearchResult[]>([]);
  const [liveSearchHint, setLiveSearchHint] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setLiveMatches([]);
      setLiveSearchHint(null);
      setQueryInput('');
      setError(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Live privacy-respecting search while typing >= 2 characters
  useEffect(() => {
    if (!isOpen) return;
    const trimmed = queryInput.trim();
    if (trimmed.length < 2) {
      setLiveMatches([]);
      setLiveSearchHint(null);
      return;
    }

    let cancelled = false;
    setSearching(true);
    setLiveSearchHint(null);
    const timer = window.setTimeout(() => {
      void searchClearLinePeople(trimmed, currentUserId, savedContacts)
        .then(({ results, isSpecificIdentifier }) => {
          if (cancelled) return;
          setLiveMatches(results);
          if (results.length === 0 && isSpecificIdentifier) {
            setLiveSearchHint(
              'No visible account matches that identifier (or discovery is turned off in their Privacy Settings).'
            );
          }
        })
        .catch(() => {
          if (!cancelled) setLiveMatches([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, queryInput, currentUserId, savedContacts]);

  const availableLists = useMemo(() => {
    const custom = customContactLists.filter(
      (l) => !DEFAULT_CONTACT_LISTS.includes(l as (typeof DEFAULT_CONTACT_LISTS)[number])
    );
    return ['All', ...DEFAULT_CONTACT_LISTS, ...custom];
  }, [customContactLists]);

  const filteredSavedContacts = useMemo(() => {
    const q = queryInput.trim().toLowerCase();
    return savedContacts.filter((c) => {
      if (listFilter !== 'All' && !(c.listTags || []).includes(listFilter)) return false;
      if (!q) return true;
      return (
        c.displayName.toLowerCase().includes(q) ||
        (c.phoneNumber || '').toLowerCase().includes(q)
      );
    });
  }, [listFilter, savedContacts, queryInput]);

  if (!isOpen) return null;

  const maxPeers = Math.max(1, maxGroupMembers - 1);
  const inviteUrl = `${window.location.origin}/?connect=${encodeURIComponent(currentUserId)}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      setError('Could not copy invite link.');
    }
  };

  const handleSelectDirectoryEntry = async (entry: UserDirectoryEntry) => {
    setError(null);
    if (entry.uid === currentUserId) {
      await onOpenSelfSync();
      onClose();
      return;
    }
    if (mode === 'direct') {
      setSubmitting(true);
      try {
        await onStartDirectChat(entry);
        onClose();
      } finally {
        setSubmitting(false);
      }
    } else {
      const isSaved = savedContacts.some((c) => c.contactUid === entry.uid);
      const groupCheck = canViewerAddToGroup(entry, currentUserId, { isSavedContact: isSaved });
      if (!groupCheck.allowed) {
        setError(groupCheck.reason || `${entry.displayName} restricts group invitations.`);
        return;
      }
      if (!selectedPeers.some((p) => p.uid === entry.uid)) {
        if (selectedPeers.length >= maxPeers) {
          setError(`Workspace policy caps encrypted groups at ${maxGroupMembers} members.`);
          return;
        }
        setSelectedPeers((prev) => [...prev, entry]);
      }
      setQueryInput('');
    }
  };

  const handleLookupAndAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!queryInput.trim()) return;
    setSearching(true);
    try {
      const entry = await lookupUserByEmailOrUid(queryInput, { viewerUid: currentUserId });
      if (!entry) {
        if (liveMatches.length > 0) {
          await handleSelectDirectoryEntry(liveMatches[0].entry);
          return;
        }
        setError(
          'No discoverable ClearLine user found for that @username, email, mobile number, or ID.'
        );
        return;
      }
      await handleSelectDirectoryEntry(entry);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lookup failed.');
    } finally {
      setSearching(false);
      setSubmitting(false);
    }
  };

  const handlePickSavedContact = async (contactUid: string) => {
    setError(null);
    setSearching(true);
    try {
      const entry = await lookupUserByEmailOrUid(contactUid, {
        viewerUid: currentUserId,
        bypassPrivacy: true,
      });
      if (!entry) {
        setError('Contact key directory record unavailable.');
        return;
      }
      await handleSelectDirectoryEntry(entry);
    } finally {
      setSearching(false);
    }
  };

  const handleAddEntireList = async () => {
    if (filteredSavedContacts.length === 0) return;
    setSearching(true);
    setError(null);
    try {
      const resolved = (
        await Promise.all(
          filteredSavedContacts.map((c) =>
            lookupUserByEmailOrUid(c.contactUid, {
              viewerUid: currentUserId,
              bypassPrivacy: true,
            })
          )
        )
      )
        .filter((e): e is UserDirectoryEntry => Boolean(e))
        .filter((e) => e.uid !== currentUserId);

      setSelectedPeers((prev) => {
        const merged = [...prev];
        for (const entry of resolved) {
          if (merged.length >= maxPeers) break;
          const groupCheck = canViewerAddToGroup(entry, currentUserId, { isSavedContact: true });
          if (!groupCheck.allowed) continue;
          if (!merged.some((p) => p.uid === entry.uid)) {
            merged.push(entry);
          }
        }
        return merged;
      });
      if (!groupTitle.trim() && listFilter !== 'All') {
        setGroupTitle(`${listFilter} Group`);
      }
    } finally {
      setSearching(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!groupTitle.trim()) {
      setError('Please enter a group name.');
      return;
    }
    if (selectedPeers.length === 0) {
      setError('Add at least one member to create an encrypted group.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onStartGroupChat(groupTitle.trim(), selectedPeers);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create group chat.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        <header className="sticky top-0 z-30 px-3 sm:px-6 min-h-[56px] py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md shrink-0">
          <div className="max-w-3xl w-full mx-auto flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to chats"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              Start a Chat or Group
            </h2>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-3xl w-full mx-auto">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#111720] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('direct');
              setError(null);
            }}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'direct'
                ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Direct Message
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('group');
              setError(null);
            }}
            className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mode === 'group'
                ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            New Group
          </button>
        </div>

        {mode === 'direct' && (
          <button
            type="button"
            disabled={submitting}
            onClick={async () => {
              setSubmitting(true);
              try {
                await onOpenSelfSync();
                onClose();
              } finally {
                setSubmitting(false);
              }
            }}
            className="mt-3 w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#111720] hover:border-emerald-500/50 px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <span className="h-9 w-9 rounded-full bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Bookmark className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                  Saved Notes (Message Yourself)
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Save notes, links &amp; files privately for yourself
                </span>
              </span>
            </span>
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
              Open
            </span>
          </button>
        )}

        {mode === 'group' && (
          <div className="mt-4">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Group Channel Name
            </label>
            <input
              type="text"
              maxLength={80}
              value={groupTitle}
              onChange={(e) => setGroupTitle(e.target.value)}
              placeholder="e.g. Family Updates or Project Team"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
            />
          </div>
        )}

        <form onSubmit={(e) => void handleLookupAndAction(e)} className="mt-4">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              {mode === 'direct'
                ? 'Search @username, Name, Email, or Mobile Number'
                : 'Find member by @username, Name, Email, or Mobile'}
            </label>
            {onOpenDiscover && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDiscover();
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
              >
                <Compass className="h-3.5 w-3.5" />
                Discover People
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="@username, name, email, or mobile (+1...)"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-10 pr-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
              />
            </div>
            <button
              type="submit"
              disabled={searching || submitting}
              className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors whitespace-nowrap cursor-pointer"
            >
              {mode === 'direct' ? 'Connect' : 'Add'}
            </button>
          </div>
        </form>

        {/* Live Directory Search Results */}
        {queryInput.trim().length >= 2 && (liveMatches.length > 0 || liveSearchHint) && (
          <div className="mt-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-2.5 space-y-1.5">
            <p className="px-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              Matching People
            </p>
            {liveMatches.length === 0 ? (
              <p className="px-1 py-1 text-xs text-slate-500 dark:text-slate-400">
                {liveSearchHint}
              </p>
            ) : (
              liveMatches.map(({ entry, matchSource }) => {
                const showHandle = entry.username && entry.allowSearchByUsername !== false;
                return (
                  <div
                    key={entry.uid}
                    className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-white dark:hover:bg-[#171F2B] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => void handleSelectDirectoryEntry(entry)}
                      className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <ProfileAvatar
                        avatarDataUrl={entry.avatarDataUrl}
                        photoURL={entry.photoURL}
                        displayName={entry.displayName}
                        photoFrameId={entry.photoFrameId}
                        photoFrameExpiresAtMs={entry.photoFrameExpiresAtMs}
                        className="h-8 w-8 rounded-full shrink-0"
                        textClassName="text-xs font-bold"
                        iconClassName="h-4 w-4"
                        emojiClassName="text-base leading-none"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {entry.displayName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {showHandle ? `@${entry.username}` : 'ClearLine member'} · {matchSource}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      {onViewProfile && (
                        <button
                          type="button"
                          onClick={() => onViewProfile(entry.uid)}
                          title="View Profile"
                          className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleSelectDirectoryEntry(entry)}
                        className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 text-[11px] font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                      >
                        {mode === 'direct' ? 'Chat' : 'Add'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {mode === 'group' && selectedPeers.length > 0 && (
          <div className="mt-4 space-y-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Selected Members ({selectedPeers.length} / {maxPeers})
            </p>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
              {selectedPeers.map((peer) => (
                <div key={peer.uid} className="flex items-center justify-between px-3 py-2 text-sm">
                  <span className="truncate font-medium">{peer.displayName}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedPeers((prev) => prev.filter((p) => p.uid !== peer.uid))
                    }
                    className="text-xs text-rose-500 hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void handleCreateGroup()}
              disabled={submitting}
              className="mt-2 min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Users className="h-4 w-4" />
              {submitting ? 'Creating group...' : 'Create Group'}
            </button>
          </div>
        )}

        {savedContacts.length > 0 && (
          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Saved Contacts by List
              </p>
              {mode === 'group' && listFilter !== 'All' && filteredSavedContacts.length > 0 && (
                <button
                  type="button"
                  disabled={searching}
                  onClick={() => void handleAddEntireList()}
                  className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Add entire {listFilter} list
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {availableLists.map((listName) => (
                <button
                  key={listName}
                  type="button"
                  onClick={() => setListFilter(listName)}
                  className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    listFilter === listName
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-[#0B0F14] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {listName}
                </button>
              ))}
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {filteredSavedContacts.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">
                  No contacts match "{queryInput.trim() || listFilter}".
                </p>
              ) : (
                filteredSavedContacts.map((c) => (
                  <div
                    key={c.id}
                    className="w-full min-h-[44px] flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-slate-100 dark:hover:bg-[#1A222E] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => void handlePickSavedContact(c.contactUid)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span className="font-medium text-slate-900 dark:text-white truncate block">
                        {c.displayName}
                      </span>
                      {(c.listTags || []).length > 0 && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate block">
                          {(c.listTags || []).join(' · ')}
                        </span>
                      )}
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      {onViewProfile && (
                        <button
                          type="button"
                          onClick={() => onViewProfile(c.contactUid)}
                          aria-label={`View ${c.displayName}'s profile`}
                          title="View Profile"
                          className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-500 hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handlePickSavedContact(c.contactUid)}
                        aria-label={`Start chat with ${c.displayName}`}
                        className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 text-xs text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        {/* Shareable Invite Link */}
        <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Share your personal chat link
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Share this link with friends so they can message you in one tap.
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={inviteUrl}
              className="flex-1 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-mono text-slate-600 dark:text-slate-300"
            />
            <button
              type="button"
              onClick={() => void handleCopyInvite()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              {copiedInvite ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedInvite ? 'Copied' : 'Copy'}
            </button>
            </div>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
};
