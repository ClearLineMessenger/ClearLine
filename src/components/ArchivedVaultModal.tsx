import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  MessageSquare,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import type { ArchivedMessage, ChatRoom } from '../types/chat';

interface ArchivedVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  locale: string;
  archivedChats: ChatRoom[];
  archivedMessages: ArchivedMessage[];
  decryptedPreviews: Record<string, string>;
  onOpenChat: (chatId: string) => void;
  onUnarchiveChat: (chatId: string) => Promise<void>;
  onUnarchiveMessage: (archiveId: string) => Promise<void>;
}

function formatArchivedDate(ms: number, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

export const ArchivedVaultModal: React.FC<ArchivedVaultModalProps> = ({
  isOpen,
  onClose,
  locale,
  archivedChats,
  archivedMessages,
  decryptedPreviews,
  onOpenChat,
  onUnarchiveChat,
  onUnarchiveMessage,
}) => {
  const [tab, setTab] = useState<'chats' | 'messages'>('chats');
  const [query, setQuery] = useState('');

  const filteredChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return archivedChats;
    return archivedChats.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        (decryptedPreviews[c.id] || '').toLowerCase().includes(q)
    );
  }, [archivedChats, decryptedPreviews, query]);

  const filteredMessages = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [...archivedMessages].sort(
      (a, b) => (b.archivedAt?.toMillis?.() ?? 0) - (a.archivedAt?.toMillis?.() ?? 0)
    );
    if (!q) return list;
    return list.filter(
      (m) =>
        m.text.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        m.chatTitle.toLowerCase().includes(q) ||
        (m.mediaName || '').toLowerCase().includes(q)
    );
  }, [archivedMessages, query]);

  const [copiedId, setCopiedId] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleShareArchived = async (msg: ArchivedMessage) => {
    const shareText = `${msg.senderName} (${msg.chatTitle}): ${msg.text || msg.mediaName || `[${msg.kind}]`}`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: msg.chatTitle, text: shareText });
      } else {
        await navigator.clipboard.writeText(shareText);
      }
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1800);
    } catch {
      // ignore cancel
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        <header className="sticky top-0 z-30 px-3 sm:px-6 min-h-[56px] py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md shrink-0">
          <div className="max-w-4xl w-full mx-auto flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to chats"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <Archive className="h-5 w-5 text-emerald-500 shrink-0" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              Saved &amp; Archived Vault
            </h2>
          </div>
        </header>

        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E141C] shrink-0">
          <div className="max-w-4xl w-full mx-auto space-y-3">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14]">
              <button
                type="button"
                onClick={() => setTab('chats')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'chats'
                    ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Archived Chats ({archivedChats.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('messages')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  tab === 'messages'
                    ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Saved Messages ({archivedMessages.length})
              </button>
            </div>

            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search saved & archived items..."
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F14] pl-10 pr-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
              />
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-4xl w-full mx-auto space-y-2.5">
          {tab === 'chats' ? (
            filteredChats.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No archived conversations. Use the archive button in a chat header to move threads here.
              </p>
            ) : (
              filteredChats.map((chat) => (
                <div
                  key={chat.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {chat.title}
                    </p>
                    <p dir="auto" className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {decryptedPreviews[chat.id] || 'Encrypted conversation'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onOpenChat(chat.id);
                        onClose();
                      }}
                      className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => void onUnarchiveChat(chat.id)}
                      className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                    >
                      <ArchiveRestore className="h-3.5 w-3.5" />
                      Unarchive
                    </button>
                  </div>
                </div>
              ))
            )
          ) : filteredMessages.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No individually archived messages yet. Click the Archive icon on any message to save it here.
            </p>
          ) : (
            filteredMessages.map((msg) => (
              <div
                key={msg.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {msg.senderName} · <span className="text-emerald-600 dark:text-emerald-400">{msg.chatTitle}</span>
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono text-[11px] tabular-nums text-slate-400">
                      {formatArchivedDate(msg.originalCreatedAtMs, locale)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleShareArchived(msg)}
                      aria-label="Share saved message"
                      title={copiedId === msg.id ? 'Shared / Copied' : 'Share'}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-sky-500 cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onUnarchiveMessage(msg.id)}
                      aria-label="Remove from archived messages"
                      title="Remove from archive"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p dir="auto" className="text-sm text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words">
                  {msg.text || msg.mediaName || `[${msg.kind}]`}
                </p>
              </div>
            ))
          )}
          </div>
        </div>
      </div>
    </div>
  );
};
