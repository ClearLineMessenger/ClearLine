import React, { useEffect, useMemo, useState } from 'react';
import { Check, Forward, Lock, Search, Users, Bookmark, X } from 'lucide-react';
import { VerifiedBadge } from './VerifiedBadge';
import { getDirectChatPeerUid, resolveChatDisplayTitle } from '../lib/chatDisplay';
import type { ChatRoom, DecryptedMessage, UserDirectoryEntry } from '../types/chat';

interface ForwardMessageModalProps {
  isOpen: boolean;
  message: DecryptedMessage | null;
  chats: ChatRoom[];
  archivedChatIds: string[];
  participantNamesMap: Record<string, string[]>;
  currentUserId?: string;
  peerDirectories?: Record<string, UserDirectoryEntry>;
  onClose: () => void;
  onConfirmForward: (message: DecryptedMessage, targetChatIds: string[]) => Promise<void>;
}

export const ForwardMessageModal: React.FC<ForwardMessageModalProps> = ({
  isOpen,
  message,
  chats,
  archivedChatIds,
  participantNamesMap,
  currentUserId,
  peerDirectories,
  onClose,
  onConfirmForward,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSearchQuery('');
    setSelectedIds([]);
    setError(null);
  }, [isOpen, message?.id]);

  const chatTitleMap = useMemo(() => {
    const map: Record<string, string> = {};
    chats.forEach((chat) => {
      map[chat.id] = resolveChatDisplayTitle(chat, currentUserId, {
        peerDirectories,
        participantNames: participantNamesMap[chat.id],
      });
    });
    return map;
  }, [chats, currentUserId, peerDirectories, participantNamesMap]);

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return chats
      .filter((chat) => {
        if (!q) return true;
        const resolved = (chatTitleMap[chat.id] || chat.title).toLowerCase();
        const participants = (participantNamesMap[chat.id] || []).join(' ').toLowerCase();
        return resolved.includes(q) || participants.includes(q);
      })
      .sort((a, b) => {
        const aTime = a.lastMessageAt?.toMillis?.() ?? a.updatedAt?.toMillis?.() ?? 0;
        const bTime = b.lastMessageAt?.toMillis?.() ?? b.updatedAt?.toMillis?.() ?? 0;
        return bTime - aTime;
      });
  }, [chats, chatTitleMap, participantNamesMap, searchQuery]);

  if (!isOpen || !message) return null;

  const toggleChat = (chatId: string) => {
    setSelectedIds((prev) =>
      prev.includes(chatId) ? prev.filter((id) => id !== chatId) : [...prev, chatId]
    );
  };

  const handleSubmit = async () => {
    if (selectedIds.length === 0 || sending) return;
    setSending(true);
    setError(null);
    try {
      await onConfirmForward(message, selectedIds);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to forward message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden">
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md px-3 sm:px-6 min-h-[56px] flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
          <Forward className="h-5 w-5 text-emerald-500 shrink-0" />
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
            Forward Encrypted Message
          </h2>
        </div>
        <span className="hidden sm:inline-flex items-center gap-1 text-xs font-mono text-emerald-600 dark:text-emerald-400 shrink-0">
          <Lock className="h-3.5 w-3.5" />
          Re-encrypted per chat
        </span>
      </header>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
        <div className="max-w-3xl w-full mx-auto space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] p-3.5 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                From {message.senderName}
              </span>
              <span className="inline-flex sm:hidden items-center gap-1 font-mono text-[11px] text-emerald-600 dark:text-emerald-400 shrink-0">
                <Lock className="h-3 w-3" />
                Re-encrypted
              </span>
            </div>
            <p dir="auto" className="text-sm text-slate-800 dark:text-slate-100 line-clamp-3">
              {message.kind === 'image'
                ? `Photo: ${message.mediaName || message.text}`
                : message.kind === 'audio'
                ? message.text || 'Voice note'
                : message.kind === 'file'
                ? `Attachment: ${message.mediaName || message.text}`
                : message.text}
            </p>
          </div>

          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats or participants..."
              className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-10 pr-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
            />
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-800 max-h-64 overflow-y-auto">
            {filteredChats.length === 0 ? (
              <p className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No matching conversations found.
              </p>
            ) : (
              filteredChats.map((chat) => {
                const selected = selectedIds.includes(chat.id);
                const isArchived = archivedChatIds.includes(chat.id);
                const participants = participantNamesMap[chat.id] || [];
                const displayTitle = chatTitleMap[chat.id] || chat.title;
                const peerUid = getDirectChatPeerUid(chat, currentUserId);
                const peerVerified = Boolean(peerUid && peerDirectories?.[peerUid]?.verifiedBadge);
                return (
                  <button
                    key={chat.id}
                    type="button"
                    onClick={() => toggleChat(chat.id)}
                    className={`w-full min-h-[52px] px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-emerald-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-[#171F2B]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 text-xs font-semibold ${
                          chat.type === 'self'
                            ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400'
                            : chat.type === 'group'
                            ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {chat.type === 'self' ? (
                          <Bookmark className="h-4 w-4" />
                        ) : chat.type === 'group' ? (
                          <Users className="h-4 w-4" />
                        ) : (
                          displayTitle.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white truncate inline-flex items-center gap-1 max-w-full">
                          <span className="truncate">{displayTitle}</span>
                          {peerVerified && <VerifiedBadge size="xs" />}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {isArchived ? 'Archived · ' : ''}
                          {participants.length > 0
                            ? participants.join(', ')
                            : chat.type === 'self'
                            ? 'Personal cloud notes'
                            : `${chat.memberUids.length} members`}
                        </p>
                      </div>
                    </div>

                    <div
                      className={`h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        selected
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {error && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
        </div>
      </div>

      <footer className="px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md shrink-0">
        <div className="max-w-3xl w-full mx-auto flex items-center justify-between gap-3">
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {selectedIds.length} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selectedIds.length === 0 || sending}
              onClick={() => void handleSubmit()}
              className="min-h-[44px] px-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-45 cursor-pointer"
            >
              <Forward className="h-4 w-4" />
              {sending ? 'Forwarding...' : `Forward (${selectedIds.length})`}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
