import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  Lock,
  MessageSquare,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import { decryptPayload } from '../lib/crypto';
import {
  cancelScheduledMessage,
  deleteScheduledMessage,
  rescheduleScheduledMessage,
  sendScheduledMessageNow,
} from '../lib/chatService';
import type { ScheduledMessage, ScheduledMessageStatus } from '../types/chat';

interface ScheduledMessagesModalProps {
  isOpen: boolean;
  onClose: () => void;
  locale: string;
  scheduledMessages: ScheduledMessage[];
  roomKeys: Record<string, CryptoKey>;
  onOpenChat: (chatId: string) => void;
}

type QueueFilter = 'pending' | 'sent' | 'archive';

function toLocalDateTimeInputValue(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatCountdown(targetMs: number, nowMs: number): string {
  const diff = targetMs - nowMs;
  if (diff <= 0) return 'Due now';
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `in ${days}d ${hours}h`;
  if (hours > 0) return `in ${hours}h ${mins}m`;
  if (mins > 0) return `in ${mins}m ${secs}s`;
  return `in ${secs}s`;
}

export const ScheduledMessagesModal: React.FC<ScheduledMessagesModalProps> = ({
  isOpen,
  onClose,
  locale,
  scheduledMessages,
  roomKeys,
  onOpenChat,
}) => {
  const [filter, setFilter] = useState<QueueFilter>('pending');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [decryptedPreviews, setDecryptedPreviews] = useState<Record<string, string>>({});
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleValue, setRescheduleValue] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const run = async () => {
      const next: Record<string, string> = {};
      await Promise.all(
        scheduledMessages.map(async (item) => {
          const key = roomKeys[item.chatId];
          if (!key) {
            next[item.id] = 'Encrypted message (unlock chat key to preview)';
            return;
          }
          try {
            const dec = await decryptPayload(key, item.ciphertext, item.iv);
            next[item.id] =
              dec.text ||
              (item.kind === 'image'
                ? 'Photo attachment'
                : item.kind === 'audio'
                ? 'Voice note'
                : item.mediaName || 'Attachment');
          } catch {
            try {
              const prev = await decryptPayload(key, item.previewCiphertext, item.previewIv);
              next[item.id] = prev.text || 'Encrypted message';
            } catch {
              next[item.id] = 'Encrypted message';
            }
          }
        })
      );
      if (!cancelled) setDecryptedPreviews(next);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [isOpen, scheduledMessages, roomKeys]);

  if (!isOpen) return null;

  const pendingItems = scheduledMessages
    .filter((m) => m.status === 'pending' || m.status === 'processing')
    .sort((a, b) => a.scheduledForMs - b.scheduledForMs);
  const sentItems = scheduledMessages
    .filter((m) => m.status === 'sent')
    .sort((a, b) => b.scheduledForMs - a.scheduledForMs);
  const archiveItems = scheduledMessages
    .filter((m) => m.status === 'cancelled' || m.status === 'failed')
    .sort((a, b) => b.scheduledForMs - a.scheduledForMs);

  const visibleItems =
    filter === 'pending' ? pendingItems : filter === 'sent' ? sentItems : archiveItems;

  const handleSendNow = async (item: ScheduledMessage) => {
    setBusyId(item.id);
    setErrorMsg(null);
    try {
      const ok = await sendScheduledMessageNow(item.id);
      if (!ok) {
        setErrorMsg('Could not dispatch scheduled message right now.');
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (item: ScheduledMessage) => {
    setBusyId(item.id);
    setErrorMsg(null);
    try {
      await cancelScheduledMessage(item.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to cancel scheduled message.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (item: ScheduledMessage) => {
    setBusyId(item.id);
    setErrorMsg(null);
    try {
      await deleteScheduledMessage(item.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to remove scheduled record.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveReschedule = async (item: ScheduledMessage) => {
    const parsedMs = new Date(rescheduleValue).getTime();
    if (!Number.isFinite(parsedMs) || parsedMs <= Date.now() + 15_000) {
      setErrorMsg('Pick a future date & time at least 30 seconds from now.');
      return;
    }
    setBusyId(item.id);
    setErrorMsg(null);
    try {
      await rescheduleScheduledMessage(item.id, parsedMs);
      setRescheduleId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reschedule.');
    } finally {
      setBusyId(null);
    }
  };

  const formatDate = (ms: number) => {
    try {
      return new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ms));
    } catch {
      return new Date(ms).toLocaleString();
    }
  };

  const statusMeta = (status: ScheduledMessageStatus) => {
    switch (status) {
      case 'pending':
        return { label: 'Queued', color: 'text-emerald-600 dark:text-emerald-400' };
      case 'processing':
        return { label: 'Sending', color: 'text-sky-600 dark:text-sky-400' };
      case 'sent':
        return { label: 'Delivered', color: 'text-emerald-600 dark:text-emerald-400' };
      case 'cancelled':
        return { label: 'Cancelled', color: 'text-slate-500 dark:text-slate-400' };
      case 'failed':
        return { label: 'Failed', color: 'text-rose-500 dark:text-rose-400' };
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Scheduled Encrypted Messages"
    >
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Header */}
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
            <div className="h-9 w-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                Scheduled Messages
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
                <Lock className="h-3 w-3 text-emerald-500 shrink-0" />
                <span>End-to-end encrypted queue · auto-delivers when due</span>
              </p>
            </div>
          </div>
        </header>

        {/* Filter Tabs */}
        <div className="px-4 sm:px-6 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0E141C] shrink-0">
          <div className="max-w-4xl w-full mx-auto grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14]">
            {(
              [
                { id: 'pending', label: `Pending (${pendingItems.length})` },
                { id: 'sent', label: `Delivered (${sentItems.length})` },
                { id: 'archive', label: `Cancelled (${archiveItems.length})` },
              ] as { id: QueueFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-white dark:bg-[#192230] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-4xl w-full mx-auto space-y-3">
          {errorMsg && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-600 dark:text-rose-300">
              {errorMsg}
            </div>
          )}
          {visibleItems.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Clock className="h-8 w-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {filter === 'pending'
                  ? 'No scheduled messages waiting'
                  : filter === 'sent'
                  ? 'No delivered scheduled messages yet'
                  : 'No cancelled or failed items'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                Inside any encrypted chat, tap the Schedule clock icon next to the composer to queue
                a message for future delivery.
              </p>
            </div>
          ) : (
            visibleItems.map((item) => {
              const meta = statusMeta(item.status);
              const isBusy = busyId === item.id;
              const isEditingTime = rescheduleId === item.id;

              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          onOpenChat(item.chatId);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
                      >
                        <MessageSquare className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                        <span className="truncate">{item.chatTitle}</span>
                      </button>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className={`font-semibold ${meta.color}`}>{meta.label}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatDate(item.scheduledForMs)}
                        </span>
                        {item.status === 'pending' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                              {formatCountdown(item.scheduledForMs, nowMs)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {item.status === 'sent' && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    )}
                    {item.status === 'cancelled' && (
                      <XCircle className="h-4 w-4 text-slate-400 shrink-0" />
                    )}
                  </div>

                  <p
                    dir="auto"
                    className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words bg-white dark:bg-[#131922] border border-slate-200/80 dark:border-slate-800 rounded-xl px-3.5 py-2.5"
                  >
                    {decryptedPreviews[item.id] || 'Decrypting preview...'}
                  </p>

                  {item.errorMessage && (
                    <p className="text-xs text-rose-500 dark:text-rose-400">{item.errorMessage}</p>
                  )}

                  {isEditingTime && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="datetime-local"
                        value={rescheduleValue}
                        min={toLocalDateTimeInputValue(Date.now() + 60_000)}
                        onChange={(e) => setRescheduleValue(e.target.value)}
                        className="flex-1 min-w-[200px] min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-3 text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveReschedule(item)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                      >
                        Save Time
                      </button>
                      <button
                        type="button"
                        onClick={() => setRescheduleId(null)}
                        className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {(item.status === 'pending' || item.status === 'failed') && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setRescheduleId(item.id);
                            setRescheduleValue(
                              toLocalDateTimeInputValue(
                                Math.max(item.scheduledForMs, Date.now() + 5 * 60_000)
                              )
                            );
                          }}
                          className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Reschedule
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSendNow(item)}
                          className="min-h-[38px] px-3 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Send Now
                        </button>
                      </>
                    )}
                    {item.status === 'pending' ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCancel(item)}
                        className="min-h-[38px] px-3 rounded-xl border border-rose-500/30 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        Cancel Schedule
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(item)}
                        aria-label="Remove scheduled item"
                        className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-500 hover:text-rose-500 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
          </div>
        </div>
      </div>
    </div>
  );
};
