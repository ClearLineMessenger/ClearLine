import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookUser,
  Check,
  Eye,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Smartphone,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  deletePhoneContact,
  lookupUserByEmailOrUid,
  saveCustomContactLists,
  saveUserContact,
  searchClearLinePeople,
  syncPhoneContactsOnline,
  updateContactListTags,
  updatePhoneContactTags,
  updateUserProfileAndDirectory,
  type PeopleSearchResult,
} from '../lib/chatService';
import { normalizePhoneNumber } from '../lib/crypto';
import {
  DEFAULT_CONTACT_LISTS,
  type PhoneContact,
  type UserContact,
  type UserDirectoryEntry,
  type UserPresence,
  type UserPrivateProfile,
} from '../types/chat';

interface ContactsManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserPrivateProfile;
  currentPresence: UserPresence;
  myFingerprint: string;
  savedContacts: UserContact[];
  phoneContacts: PhoneContact[];
  onStartDirectChat: (peer: UserDirectoryEntry) => Promise<void>;
  onStartGroupChat: (title: string, peers: UserDirectoryEntry[]) => Promise<void>;
  onProfilePhoneUpdated: (phoneNumber: string) => void;
  onCustomListsUpdated: (lists: string[]) => void;
  onViewProfile?: (uid: string) => void;
}

interface ParsedPhoneEntry {
  name: string;
  phoneNumber: string;
}

function parseVcfContent(content: string): ParsedPhoneEntry[] {
  const results: ParsedPhoneEntry[] = [];
  const cards = content.split(/END:VCARD/i);
  for (const card of cards) {
    const fnMatch = card.match(/^FN[^:]*:(.+)$/im);
    const nMatch = card.match(/^N[^:]*:([^;\r\n]+);?([^;\r\n]*)/im);
    const rawName = (
      fnMatch?.[1] ||
      [nMatch?.[2], nMatch?.[1]].filter(Boolean).join(' ') ||
      ''
    ).trim();

    const telLines = card.match(/^TEL[^:]*:(.+)$/gim) || [];
    for (const line of telLines) {
      const idx = line.indexOf(':');
      if (idx === -1) continue;
      const phone = line.slice(idx + 1).trim();
      if (normalizePhoneNumber(phone)) {
        results.push({
          name: rawName || phone,
          phoneNumber: phone,
        });
      }
    }
  }
  return results;
}

function parseCsvContent(content: string): ParsedPhoneEntry[] {
  const results: ParsedPhoneEntry[] = [];
  const lines = content.split(/\r?\n/).filter((l) => l.trim());
  for (let i = 0; i < lines.length; i += 1) {
    const cols = lines[i].split(',').map((c) => c.replace(/^["']|["']$/g, '').trim());
    if (cols.length === 0) continue;
    const phoneCandidate = cols.find((c) => normalizePhoneNumber(c).length >= 7);
    if (!phoneCandidate) continue;
    if (i === 0 && /phone|mobile|number|tel/i.test(lines[i]) && !/\d{6,}/.test(lines[i])) {
      continue;
    }
    const nameCandidate =
      cols.find((c) => c && c !== phoneCandidate) || phoneCandidate;
    results.push({ name: nameCandidate, phoneNumber: phoneCandidate });
  }
  return results;
}

export const ContactsManagerModal: React.FC<ContactsManagerModalProps> = ({
  isOpen,
  onClose,
  profile,
  currentPresence,
  myFingerprint,
  savedContacts,
  phoneContacts,
  onStartDirectChat,
  onStartGroupChat,
  onProfilePhoneUpdated,
  onCustomListsUpdated,
  onViewProfile,
}) => {
  const [tab, setTab] = useState<'lists' | 'phone'>('lists');
  const [activeListFilter, setActiveListFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [newCustomListName, setNewCustomListName] = useState('');
  const [editingTagsKey, setEditingTagsKey] = useState<string | null>(null);

  const [myPhoneInput, setMyPhoneInput] = useState(profile.phoneNumber || '');
  const [savingMyPhone, setSavingMyPhone] = useState(false);

  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualListTag, setManualListTag] = useState<string>('Family');
  const [syncingPhones, setSyncingPhones] = useState(false);

  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [directoryMatches, setDirectoryMatches] = useState<PeopleSearchResult[]>([]);
  const [searchingDirectory, setSearchingDirectory] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setDirectoryMatches([]);
      setSearchingDirectory(false);
      return;
    }
    let cancelled = false;
    setSearchingDirectory(true);
    const timer = window.setTimeout(() => {
      void searchClearLinePeople(trimmed, profile.uid, savedContacts)
        .then(({ results }) => {
          if (cancelled) return;
          const savedSet = new Set(savedContacts.map((c) => c.contactUid));
          setDirectoryMatches(results.filter((r) => !savedSet.has(r.entry.uid)));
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
  }, [isOpen, searchQuery, profile.uid, savedContacts]);

  const allLists = useMemo(() => {
    const custom = (profile.customContactLists || []).filter(
      (l) => !DEFAULT_CONTACT_LISTS.includes(l as (typeof DEFAULT_CONTACT_LISTS)[number])
    );
    return [...DEFAULT_CONTACT_LISTS, ...custom];
  }, [profile.customContactLists]);

  const listCounts = useMemo(() => {
    const counts: Record<string, number> = { All: savedContacts.length + phoneContacts.length };
    for (const l of allLists) counts[l] = 0;

    const seenByList = new Map<string, Set<string>>();
    for (const c of savedContacts) {
      for (const tag of c.listTags || []) {
        if (!seenByList.has(tag)) seenByList.set(tag, new Set());
        seenByList.get(tag)!.add(`uid:${c.contactUid}`);
      }
    }
    for (const p of phoneContacts) {
      const dedupeKey = p.matchedUid ? `uid:${p.matchedUid}` : `ph:${p.id}`;
      for (const tag of p.listTags || []) {
        if (!seenByList.has(tag)) seenByList.set(tag, new Set());
        seenByList.get(tag)!.add(dedupeKey);
      }
    }
    seenByList.forEach((set, tag) => {
      counts[tag] = set.size;
    });
    return counts;
  }, [allLists, phoneContacts, savedContacts]);

  const filteredSavedContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return savedContacts.filter((c) => {
      if (activeListFilter !== 'All' && !(c.listTags || []).includes(activeListFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        c.displayName.toLowerCase().includes(q) ||
        (c.phoneNumber || '').toLowerCase().includes(q) ||
        (c.listTags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [activeListFilter, savedContacts, searchQuery]);

  const filteredPhoneContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return phoneContacts.filter((p) => {
      if (activeListFilter !== 'All' && !(p.listTags || []).includes(activeListFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.phoneNumber.toLowerCase().includes(q) ||
        (p.listTags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [activeListFilter, phoneContacts, searchQuery]);

  if (!isOpen) return null;

  const handleCreateCustomList = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newCustomListName.trim().slice(0, 40);
    if (!cleaned) return;
    if (allLists.some((l) => l.toLowerCase() === cleaned.toLowerCase())) {
      setError(`A list named "${cleaned}" already exists.`);
      return;
    }
    setError(null);
    const nextCustom = [...(profile.customContactLists || []), cleaned];
    await saveCustomContactLists(profile.uid, nextCustom);
    onCustomListsUpdated(nextCustom);
    setNewCustomListName('');
    setActiveListFilter(cleaned);
    setFeedback(`Created custom list "${cleaned}".`);
  };

  const handleDeleteCustomList = async (listName: string) => {
    const nextCustom = (profile.customContactLists || []).filter((l) => l !== listName);
    await saveCustomContactLists(profile.uid, nextCustom);
    onCustomListsUpdated(nextCustom);
    if (activeListFilter === listName) {
      setActiveListFilter('All');
    }
  };

  const handleToggleSavedContactTag = async (contact: UserContact, listName: string) => {
    const current = contact.listTags || [];
    const next = current.includes(listName)
      ? current.filter((t) => t !== listName)
      : [...current, listName];
    await updateContactListTags(profile.uid, contact.contactUid, next);
  };

  const handleTogglePhoneContactTag = async (phoneContact: PhoneContact, listName: string) => {
    const current = phoneContact.listTags || [];
    const next = current.includes(listName)
      ? current.filter((t) => t !== listName)
      : [...current, listName];
    await updatePhoneContactTags(profile.uid, phoneContact.id, next);
  };

  const handleStartChatByUid = async (uid: string) => {
    setBusyUid(uid);
    setError(null);
    try {
      const entry = await lookupUserByEmailOrUid(uid, {
        viewerUid: profile.uid,
        bypassPrivacy: true,
      });
      if (!entry) {
        setError('User directory record unavailable.');
        return;
      }
      await onStartDirectChat(entry);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start chat.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleSaveDirectoryPerson = async (entry: UserDirectoryEntry) => {
    setBusyUid(entry.uid);
    setError(null);
    try {
      const initialTags = activeListFilter !== 'All' ? [activeListFilter] : [];
      await saveUserContact(profile.uid, entry, false, { listTags: initialTags });
      setDirectoryMatches((prev) => prev.filter((r) => r.entry.uid !== entry.uid));
      setFeedback(
        initialTags.length > 0
          ? `Added ${entry.displayName} to "${initialTags[0]}".`
          : `Saved ${entry.displayName} to your contacts.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save contact.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleStartGroupFromActiveList = async () => {
    if (activeListFilter === 'All') return;
    const candidateUids = Array.from(
      new Set([
        ...filteredSavedContacts.map((c) => c.contactUid),
        ...filteredPhoneContacts.map((p) => p.matchedUid).filter((u): u is string => Boolean(u)),
      ])
    ).filter((uid) => uid !== profile.uid);

    if (candidateUids.length === 0) {
      setError(`No registered ClearLine users in "${activeListFilter}" yet.`);
      return;
    }

    setBusyUid('group');
    setError(null);
    try {
      const entries = (
        await Promise.all(candidateUids.map((uid) => lookupUserByEmailOrUid(uid)))
      ).filter((e): e is UserDirectoryEntry => Boolean(e));
      if (entries.length === 0) {
        setError('Could not resolve member encryption keys.');
        return;
      }
      await onStartGroupChat(`${activeListFilter} Group`, entries);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create group from list.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleSaveMyPhoneNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMyPhone(true);
    setError(null);
    setFeedback(null);
    try {
      const normalized = myPhoneInput.trim() ? normalizePhoneNumber(myPhoneInput) : '';
      if (myPhoneInput.trim() && !normalized) {
        throw new Error('Enter a valid mobile number with country/area digits (7–15 digits).');
      }
      await updateUserProfileAndDirectory(profile.uid, profile.email, myFingerprint, {
        displayName: profile.displayName,
        ...(profile.username
          ? {
              username: profile.username,
              previousUsername: profile.username,
            }
          : {}),
        previousUsernameChangeCount: profile.usernameChangeCount ?? 0,
        statusMessage: profile.statusMessage || 'Available on ClearLine',
        locale: profile.locale || 'en-US',
        presence: currentPresence,
        onlineVisibility: profile.onlineVisibility || 'everyone',
        onlineVisibleUids: profile.onlineVisibleUids || [],
        allowSearchByUsername: profile.allowSearchByUsername !== false,
        allowSearchByEmail: profile.allowSearchByEmail !== false,
        allowSearchByPhone: profile.allowSearchByPhone !== false,
        phoneNumber: normalized,
        previousPhoneNumber: profile.phoneNumber || '',
        typingIndicatorsEnabled: profile.typingIndicatorsEnabled !== false,
        readReceiptsEnabled: profile.readReceiptsEnabled !== false,
      });
      setMyPhoneInput(normalized);
      onProfilePhoneUpdated(normalized);
      setFeedback(
        normalized
          ? profile.allowSearchByPhone === false
            ? 'Your ClearLine mobile number is saved, with phone search discovery paused in Privacy Settings.'
            : 'Your ClearLine mobile number is saved online and discoverable via private SHA-256 lookup.'
          : 'Your ClearLine mobile number was removed from discovery.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update mobile number.');
    } finally {
      setSavingMyPhone(false);
    }
  };

  const handlePickDeviceContacts = async () => {
    setError(null);
    setFeedback(null);
    const nav = navigator as unknown as {
      contacts?: {
        select?: (
          props: string[],
          opts?: { multiple?: boolean }
        ) => Promise<Array<{ name?: string[]; tel?: string[] }>>;
      };
    };

    if (!nav.contacts || typeof nav.contacts.select !== 'function') {
      setError(
        'Device Contact Picker is only supported on Android Chrome / mobile browsers. Use ".vcf / .csv Upload" or Quick Add below.'
      );
      return;
    }

    setSyncingPhones(true);
    try {
      const selected = await nav.contacts.select(['name', 'tel'], { multiple: true });
      const entries: { name: string; phoneNumber: string }[] = [];
      for (const item of selected) {
        const displayName = item.name?.[0] || 'Mobile Contact';
        for (const tel of item.tel || []) {
          if (normalizePhoneNumber(tel)) {
            entries.push({ name: displayName, phoneNumber: tel });
          }
        }
      }
      if (entries.length === 0) {
        setFeedback('No phone numbers selected from device contacts.');
        return;
      }
      const res = await syncPhoneContactsOnline(profile.uid, entries);
      setFeedback(
        `Synced ${res.savedCount} mobile number(s) online · ${res.matchedCount} matched on ClearLine.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Device contact sync cancelled or unavailable.');
    } finally {
      setSyncingPhones(false);
    }
  };

  const handleImportContactFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setFeedback(null);
    setSyncingPhones(true);
    try {
      const text = await file.text();
      const parsed = file.name.toLowerCase().endsWith('.vcf') || /BEGIN:VCARD/i.test(text)
        ? parseVcfContent(text)
        : parseCsvContent(text);
      if (parsed.length === 0) {
        throw new Error('No valid phone numbers found in that file.');
      }
      const res = await syncPhoneContactsOnline(
        profile.uid,
        parsed.slice(0, 150).map((entry) => ({
          ...entry,
          listTags: activeListFilter !== 'All' ? [activeListFilter] : [],
        }))
      );
      setFeedback(
        `Uploaded ${res.savedCount} mobile contact(s) online · ${res.matchedCount} matched on ClearLine.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse contact file.');
    } finally {
      setSyncingPhones(false);
    }
  };

  const handleManualAddPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = normalizePhoneNumber(manualPhone);
    if (!normalized) {
      setError('Enter a valid phone number (7–15 digits, e.g. +14155550199).');
      return;
    }
    setSyncingPhones(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await syncPhoneContactsOnline(profile.uid, [
        {
          name: manualName.trim() || normalized,
          phoneNumber: normalized,
          listTags: manualListTag ? [manualListTag] : [],
        },
      ]);
      setManualName('');
      setManualPhone('');
      setFeedback(
        res.matchedCount > 0
          ? 'Phone number saved online and matched with an active ClearLine user.'
          : 'Phone number saved online to your encrypted backup.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save phone contact.');
    } finally {
      setSyncingPhones(false);
    }
  };

  const groupEligibleCount =
    activeListFilter === 'All'
      ? 0
      : Array.from(
          new Set([
            ...filteredSavedContacts.map((c) => c.contactUid),
            ...filteredPhoneContacts
              .map((p) => p.matchedUid)
              .filter((u): u is string => Boolean(u)),
          ])
        ).filter((uid) => uid !== profile.uid).length;

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Header */}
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
              <BookUser className="h-5 w-5 text-emerald-500 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  Contacts, Lists &amp; Mobile Sync
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Organize Family, Friends, Business, Relatives, Neighborhood &amp; custom phone lists
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Mode Switch */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E141C] shrink-0">
          <div className="max-w-4xl w-full mx-auto grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14]">
            <button
              type="button"
              onClick={() => setTab('lists')}
              className={`min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'lists'
                  ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Users className="h-4 w-4" />
              Contact Lists ({savedContacts.length + phoneContacts.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('phone')}
              className={`min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                tab === 'phone'
                  ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Smartphone className="h-4 w-4" />
              Mobile Number Sync ({phoneContacts.length})
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-4xl w-full mx-auto space-y-5">
          {feedback && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              {feedback}
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300">
              {error}
            </div>
          )}

          {tab === 'lists' ? (
            <>
              {/* Create Custom List */}
              <form onSubmit={(e) => void handleCreateCustomList(e)} className="flex gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={newCustomListName}
                  onChange={(e) => setNewCustomListName(e.target.value)}
                  placeholder="Create custom list (e.g. Project Team, Gym, Study)..."
                  className="flex-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3.5 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                />
                <button
                  type="submit"
                  disabled={!newCustomListName.trim()}
                  className="min-h-[42px] px-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-45 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Create List
                </button>
              </form>

              {/* Category Filter Buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                {(['All', ...allLists] as string[]).map((listName) => {
                  const isCustom =
                    listName !== 'All' &&
                    !DEFAULT_CONTACT_LISTS.includes(
                      listName as (typeof DEFAULT_CONTACT_LISTS)[number]
                    );
                  const active = activeListFilter === listName;
                  return (
                    <div key={listName} className="inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => setActiveListFilter(listName)}
                        className={`min-h-[34px] px-3 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          isCustom ? 'rounded-l-lg' : 'rounded-lg'
                        } ${
                          active
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 dark:bg-[#0B0F14] text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                        }`}
                      >
                        {listName} <span className="font-mono opacity-80">({listCounts[listName] || 0})</span>
                      </button>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteCustomList(listName)}
                          aria-label={`Delete custom list ${listName}`}
                          title="Delete custom list"
                          className={`min-h-[34px] px-1.5 rounded-r-lg border-l border-black/10 dark:border-white/10 text-xs transition-colors cursor-pointer ${
                            active
                              ? 'bg-emerald-700 text-white hover:bg-rose-600'
                              : 'bg-slate-100 dark:bg-[#0B0F14] text-slate-400 hover:text-rose-500'
                          }`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Search & Group Shortcut */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search contacts or find @username / phone / email..."
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-10 pr-3 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                  />
                </div>
                {activeListFilter !== 'All' && groupEligibleCount > 0 && (
                  <button
                    type="button"
                    disabled={busyUid === 'group'}
                    onClick={() => void handleStartGroupFromActiveList()}
                    className="min-h-[40px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap cursor-pointer"
                  >
                    <Users className="h-4 w-4" />
                    Start Group ({groupEligibleCount})
                  </button>
                )}
              </div>

              {/* Inline ClearLine Directory Discovery when typing */}
              {searchQuery.trim().length >= 2 && (searchingDirectory || directoryMatches.length > 0) && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <span>Add from ClearLine Directory</span>
                    {searchingDirectory && <span>Searching...</span>}
                  </div>
                  {directoryMatches.map(({ entry, matchSource }) => (
                    <div
                      key={entry.uid}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-[#131922] px-3 py-2 border border-slate-200/80 dark:border-slate-800"
                    >
                      <button
                        type="button"
                        onClick={() => onViewProfile?.(entry.uid)}
                        disabled={!onViewProfile}
                        className="min-w-0 text-left cursor-pointer"
                      >
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {entry.displayName}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {entry.username && entry.allowSearchByUsername !== false
                            ? `@${entry.username} · `
                            : ''}
                          Matched via {matchSource}
                        </p>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onViewProfile && (
                          <button
                            type="button"
                            onClick={() => onViewProfile(entry.uid)}
                            title="View Profile"
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyUid === entry.uid}
                          onClick={() => void handleSaveDirectoryPerson(entry)}
                          className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>{activeListFilter !== 'All' ? `Add to ${activeListFilter}` : 'Save'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Combined Directory & Phone Contacts */}
              <div className="space-y-2.5">
                {filteredSavedContacts.length === 0 && filteredPhoneContacts.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    No contacts in {activeListFilter === 'All' ? 'your directory' : `"${activeListFilter}"`} yet.
                    Assign tags to existing contacts, search by `@username` / phone above, or upload
                    numbers in Mobile Number Sync.
                  </div>
                ) : (
                  <>
                    {filteredSavedContacts.map((contact) => {
                      const rowKey = `saved:${contact.contactUid}`;
                      const isEditing = editingTagsKey === rowKey;
                      return (
                        <div
                          key={contact.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]/80 p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <button
                              type="button"
                              onClick={() => onViewProfile?.(contact.contactUid)}
                              disabled={!onViewProfile}
                              className="min-w-0 text-left hover:underline cursor-pointer disabled:cursor-default"
                            >
                              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {contact.displayName}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {contact.phoneNumber ? `${contact.phoneNumber} · ` : ''}
                                {(contact.listTags || []).length > 0
                                  ? (contact.listTags || []).join(' · ')
                                  : 'No list assigned'}
                              </p>
                            </button>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {onViewProfile && (
                                <button
                                  type="button"
                                  onClick={() => onViewProfile(contact.contactUid)}
                                  aria-label={`View ${contact.displayName} profile`}
                                  title="View Profile"
                                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setEditingTagsKey(isEditing ? null : rowKey)}
                                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                {isEditing ? 'Done' : 'Lists'}
                              </button>
                              <button
                                type="button"
                                disabled={busyUid === contact.contactUid}
                                onClick={() => void handleStartChatByUid(contact.contactUid)}
                                className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                                Chat
                              </button>
                            </div>
                          </div>

                          {isEditing && (
                            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
                              {allLists.map((listName) => {
                                const assigned = (contact.listTags || []).includes(listName);
                                return (
                                  <button
                                    key={listName}
                                    type="button"
                                    onClick={() => void handleToggleSavedContactTag(contact, listName)}
                                    className={`min-h-[30px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                                      assigned
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-white dark:bg-[#151D28] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {assigned && <Check className="h-3 w-3" />}
                                    {listName}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {filteredPhoneContacts.map((p) => {
                      const rowKey = `phone:${p.id}`;
                      const isEditing = editingTagsKey === rowKey;
                      return (
                        <div
                          key={p.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]/80 p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                  {p.name}
                                </p>
                                {p.matchedUid && (
                                  <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                                    ClearLine User
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                                {p.phoneNumber}
                                {(p.listTags || []).length > 0
                                  ? ` · ${(p.listTags || []).join(' · ')}`
                                  : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setEditingTagsKey(isEditing ? null : rowKey)}
                                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                              >
                                {isEditing ? 'Done' : 'Lists'}
                              </button>
                              {p.matchedUid && onViewProfile && (
                                <button
                                  type="button"
                                  onClick={() => onViewProfile(p.matchedUid!)}
                                  aria-label={`View ${p.name} profile`}
                                  title="View Profile"
                                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {p.matchedUid && (
                                <button
                                  type="button"
                                  disabled={busyUid === p.matchedUid}
                                  onClick={() => void handleStartChatByUid(p.matchedUid!)}
                                  className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                                >
                                  <MessageSquare className="h-3.5 w-3.5" />
                                  Chat
                                </button>
                              )}
                            </div>
                          </div>

                          {isEditing && (
                            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
                              {allLists.map((listName) => {
                                const assigned = (p.listTags || []).includes(listName);
                                return (
                                  <button
                                    key={listName}
                                    type="button"
                                    onClick={() => void handleTogglePhoneContactTag(p, listName)}
                                    className={`min-h-[30px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                                      assigned
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-white dark:bg-[#151D28] border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {assigned && <Check className="h-3 w-3" />}
                                    {listName}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              {/* Own ClearLine Mobile Number Registration */}
              <form
                onSubmit={(e) => void handleSaveMyPhoneNumber(e)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-4 space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-emerald-500" />
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    My ClearLine Mobile Number (Online Discovery)
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Register your mobile number so contacts who sync their phone book can find and
                  message you on ClearLine. Stored with a one-way SHA-256 hash—never exposed in plaintext.
                </p>
                <div className="flex gap-2">
                  <input
                    type="tel"
                    value={myPhoneInput}
                    onChange={(e) => setMyPhoneInput(e.target.value)}
                    placeholder="+1 415 555 0199"
                    className="flex-1 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                  />
                  <button
                    type="submit"
                    disabled={savingMyPhone}
                    className="min-h-[42px] px-4 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    {savingMyPhone ? 'Saving...' : 'Save Number'}
                  </button>
                </div>
              </form>

              {/* Upload / Device Sync Actions */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Sync &amp; Upload Mobile Phone Contacts Online
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Read numbers from your phone address book or import a `.vcf` / `.csv` contact backup.
                    </p>
                  </div>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".vcf,.csv,.txt"
                  onChange={(e) => void handleImportContactFile(e)}
                  className="hidden"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={syncingPhones}
                    onClick={() => void handlePickDeviceContacts()}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                  >
                    <Smartphone className="h-4 w-4" />
                    {syncingPhones ? 'Syncing...' : 'Sync from Device Contacts'}
                  </button>
                  <button
                    type="button"
                    disabled={syncingPhones}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="h-4 w-4" />
                    Upload .VCF / .CSV Contacts
                  </button>
                </div>

                {/* Quick Add Phone Contact */}
                <form
                  onSubmit={(e) => void handleManualAddPhone(e)}
                  className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2"
                >
                  <input
                    type="text"
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="Contact name"
                    className="sm:col-span-4 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                  />
                  <input
                    type="tel"
                    required
                    value={manualPhone}
                    onChange={(e) => setManualPhone(e.target.value)}
                    placeholder="+1 415 555 0142"
                    className="sm:col-span-4 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                  />
                  <select
                    value={manualListTag}
                    onChange={(e) => setManualListTag(e.target.value)}
                    aria-label="Contact list category"
                    className="sm:col-span-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="">No list</option>
                    {allLists.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={syncingPhones}
                    className="sm:col-span-2 min-h-[40px] inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 dark:bg-emerald-600 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Save
                  </button>
                </form>
              </div>

              {/* Online Synced Phone Numbers List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Saved Online Phone Contacts ({phoneContacts.length})
                  </h3>
                </div>
                {phoneContacts.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    No mobile phone numbers synced online yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                    {phoneContacts.map((p) => (
                      <div
                        key={p.id}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                              {p.name}
                            </p>
                            {p.matchedUid ? (
                              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                                On ClearLine
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400 shrink-0">
                                Saved online
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
                            {p.phoneNumber}
                            {(p.listTags || []).length > 0
                              ? ` · ${(p.listTags || []).join(', ')}`
                              : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {p.matchedUid && onViewProfile && (
                            <button
                              type="button"
                              onClick={() => onViewProfile(p.matchedUid!)}
                              aria-label={`View ${p.name} profile`}
                              title="View Profile"
                              className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {p.matchedUid && (
                            <button
                              type="button"
                              disabled={busyUid === p.matchedUid}
                              onClick={() => void handleStartChatByUid(p.matchedUid!)}
                              className="min-h-[36px] px-3 inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              Chat
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void deletePhoneContact(profile.uid, p.id)}
                            aria-label={`Remove ${p.name}`}
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
          </div>
        </div>
      </div>
    </div>
  );
};
