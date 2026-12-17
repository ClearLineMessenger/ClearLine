import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Bookmark,
  Copy,
  Download,
  FileText,
  Forward,
  Image as ImageIcon,
  Languages,
  Mic,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Reply,
  Search,
  Share2,
  Sticker,
  Trash2,
  X,
} from 'lucide-react';
import {
  EMOJI_PICKER_CATEGORIES,
  REACTION_CATEGORIES,
  getRecentEmojis,
  recordRecentEmoji,
} from './AnimatedEmojiReactions';
import { getEmojiAnimationClass } from '../lib/stickers';
import type { DecryptedMessage } from '../types/chat';

const QUICK_REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

export interface AnchorRectSnapshot {
  top: number;
  left: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

interface MessageActionsPopoverProps {
  message: DecryptedMessage | null;
  anchorRect: AnchorRectSnapshot | null;
  isMine: boolean;
  currentUserId: string;
  maintenanceBlocked: boolean;
  isPinned: boolean;
  readingLocaleLabel: string;
  isTranslatedShowing: boolean;
  isTranslating: boolean;
  animatedReactionsEnabled?: boolean;
  reactionsEnabled?: boolean;
  canEdit: boolean;
  canDelete: boolean;
  replyLabel: string;
  translateLabel: string;
  showOriginalLabel: string;
  onClose: () => void;
  onToggleReaction: (messageId: string, emoji: string) => void | Promise<void>;
  onReply: (message: DecryptedMessage) => void;
  onCopy: (message: DecryptedMessage) => void;
  onTranslate: (message: DecryptedMessage) => void;
  onForward: (message: DecryptedMessage) => void;
  onTogglePin: (messageId: string) => void;
  onSaveToVault: (message: DecryptedMessage) => void;
  onShare: (message: DecryptedMessage) => void;
  onDownloadMedia: (message: DecryptedMessage) => void;
  onEdit: (message: DecryptedMessage) => void;
  onDelete: (messageId: string) => void;
}

function getPreviewMeta(msg: DecryptedMessage): {
  icon: React.ReactNode;
  label: string;
} {
  if (msg.sticker) {
    return {
      icon: <Sticker className="h-3.5 w-3.5 text-emerald-500 shrink-0" />,
      label: `Sticker · ${msg.sticker.label}`,
    };
  }
  if (msg.kind === 'audio') {
    return {
      icon: <Mic className="h-3.5 w-3.5 text-emerald-500 shrink-0" />,
      label: msg.text || 'Voice message',
    };
  }
  if (msg.kind === 'image') {
    return {
      icon: <ImageIcon className="h-3.5 w-3.5 text-sky-500 shrink-0" />,
      label: msg.text || msg.mediaName || 'Photo message',
    };
  }
  if (msg.kind === 'file') {
    return {
      icon: <FileText className="h-3.5 w-3.5 text-amber-500 shrink-0" />,
      label: msg.mediaName || msg.text || 'File attachment',
    };
  }
  return {
    icon: null,
    label: msg.text || 'Message',
  };
}

export const MessageActionsPopover: React.FC<MessageActionsPopoverProps> = ({
  message,
  anchorRect,
  isMine,
  currentUserId,
  maintenanceBlocked,
  isPinned,
  readingLocaleLabel,
  isTranslatedShowing,
  isTranslating,
  animatedReactionsEnabled = true,
  reactionsEnabled = true,
  canEdit,
  canDelete,
  replyLabel,
  translateLabel,
  showOriginalLabel,
  onClose,
  onToggleReaction,
  onReply,
  onCopy,
  onTranslate,
  onForward,
  onTogglePin,
  onSaveToVault,
  onShare,
  onDownloadMedia,
  onEdit,
  onDelete,
}) => {
  const prefersReduced = useReducedMotion();
  const animateRich = animatedReactionsEnabled && !prefersReduced;
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [showMoreEmojis, setShowMoreEmojis] = useState(false);
  const [reactionSearch, setReactionSearch] = useState('');
  const [recentReactionEmojis, setRecentReactionEmojis] = useState<string[]>(() => getRecentEmojis());
  const [isMobileSheet, setIsMobileSheet] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    maxHeight: number;
  }>({ top: 120, left: 24, maxHeight: 460 });

  useEffect(() => {
    setShowMoreEmojis(false);
    setReactionSearch('');
  }, [message?.id]);

  const recomputePosition = useCallback(() => {
    if (typeof window === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const mobile = vw < 640;
    setIsMobileSheet(mobile);
    if (mobile || !anchorRect) return;

    const cardEl = cardRef.current;
    const width = Math.min(cardEl?.offsetWidth || 284, vw - 24);
    const height = cardEl?.scrollHeight || 360;
    const margin = 12;
    const gap = 8;

    let left = isMine ? anchorRect.right - width : anchorRect.left;
    if (left + width > vw - margin) left = vw - width - margin;
    if (left < margin) left = margin;

    const spaceBelow = vh - anchorRect.bottom - margin - gap;
    const spaceAbove = anchorRect.top - margin - gap;
    const placeAbove = spaceBelow < Math.min(height, 260) && spaceAbove > spaceBelow;
    const availableHeight = Math.max(220, placeAbove ? spaceAbove : spaceBelow);
    const clampedHeight = Math.min(height, availableHeight);

    let top = placeAbove ? anchorRect.top - gap - clampedHeight : anchorRect.bottom + gap;
    if (top < margin) top = margin;
    if (top + clampedHeight > vh - margin) {
      top = Math.max(margin, vh - margin - clampedHeight);
    }

    setCoords({
      top: Math.round(top),
      left: Math.round(left),
      maxHeight: Math.round(vh - margin * 2),
    });
  }, [anchorRect, isMine]);

  useLayoutEffect(() => {
    if (!message) return;
    recomputePosition();
    const raf = window.requestAnimationFrame(() => recomputePosition());
    return () => window.cancelAnimationFrame(raf);
  }, [message, showMoreEmojis, recomputePosition]);

  useEffect(() => {
    if (!message) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey, true);
    window.addEventListener('resize', recomputePosition);
    return () => {
      window.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('resize', recomputePosition);
    };
  }, [message, onClose, recomputePosition]);

  if (typeof document === 'undefined') return null;

  const previewMeta = message ? getPreviewMeta(message) : null;
  const canReact = Boolean(
    message && message.status === 'sent' && !maintenanceBlocked && reactionsEnabled
  );
  const canTranslate = Boolean(
    message && message.kind === 'text' && !message.sticker && !message.decryptionError
  );
  const canCopy = Boolean(message && !message.decryptionError && (message.text || message.mediaName));
  const canForward = Boolean(message && !message.decryptionError && !maintenanceBlocked);
  const canPinOrVault = Boolean(message && message.status === 'sent' && !message.decryptionError);
  const canShare = Boolean(message && !message.decryptionError);
  const canDownload = Boolean(message && message.mediaDataUrl);

  const actionItems: Array<{
    id: string;
    label: string;
    icon: React.ReactNode;
    danger?: boolean;
    disabled?: boolean;
    onClick: () => void;
  }> = message
    ? [
        {
          id: 'reply',
          label: replyLabel || 'Reply',
          icon: <Reply className="h-4 w-4 text-emerald-500" />,
          onClick: () => {
            onClose();
            onReply(message);
          },
        },
        ...(canCopy
          ? [
              {
                id: 'copy',
                label: 'Copy',
                icon: <Copy className="h-4 w-4 text-slate-500 dark:text-slate-300" />,
                onClick: () => {
                  onClose();
                  onCopy(message);
                },
              },
            ]
          : []),
        ...(canEdit
          ? [
              {
                id: 'edit',
                label: 'Edit Message',
                icon: <Pencil className="h-4 w-4 text-emerald-500" />,
                onClick: () => {
                  onClose();
                  onEdit(message);
                },
              },
            ]
          : []),
        ...(canTranslate
          ? [
              {
                id: 'translate',
                label: isTranslating
                  ? 'Translating...'
                  : isTranslatedShowing
                  ? showOriginalLabel || 'Show Original'
                  : `${translateLabel || 'Translate'} (${readingLocaleLabel})`,
                icon: <Languages className="h-4 w-4 text-sky-500" />,
                disabled: isTranslating,
                onClick: () => {
                  onClose();
                  onTranslate(message);
                },
              },
            ]
          : []),
        ...(canForward
          ? [
              {
                id: 'forward',
                label: 'Forward',
                icon: <Forward className="h-4 w-4 text-emerald-500" />,
                onClick: () => {
                  onClose();
                  onForward(message);
                },
              },
            ]
          : []),
        ...(canPinOrVault
          ? [
              {
                id: 'pin',
                label: isPinned ? 'Unpin from Top' : 'Pin to Top',
                icon: isPinned ? (
                  <PinOff className="h-4 w-4 text-amber-500" />
                ) : (
                  <Pin className="h-4 w-4 text-emerald-500" />
                ),
                onClick: () => {
                  onClose();
                  onTogglePin(message.id);
                },
              },
              {
                id: 'vault',
                label: 'Save to Vault',
                icon: <Bookmark className="h-4 w-4 text-amber-500" />,
                onClick: () => {
                  onClose();
                  onSaveToVault(message);
                },
              },
            ]
          : []),
        ...(canShare
          ? [
              {
                id: 'share',
                label: 'Share',
                icon: <Share2 className="h-4 w-4 text-sky-500" />,
                onClick: () => {
                  onClose();
                  onShare(message);
                },
              },
            ]
          : []),
        ...(canDownload
          ? [
              {
                id: 'download',
                label: message.kind === 'audio' ? 'Download Voice Note' : 'Download Media',
                icon: <Download className="h-4 w-4 text-emerald-500" />,
                onClick: () => {
                  onClose();
                  onDownloadMedia(message);
                },
              },
            ]
          : []),
        ...(canDelete
          ? [
              {
                id: 'delete',
                label: 'Delete',
                icon: <Trash2 className="h-4 w-4 text-rose-500" />,
                danger: true,
                onClick: () => {
                  onClose();
                  onDelete(message.id);
                },
              },
            ]
          : []),
      ]
    : [];

  const quickActionIds = new Set(['reply', 'copy', canTranslate ? 'translate' : 'edit', 'forward']);
  const quickActionItems = actionItems.filter((item) => quickActionIds.has(item.id)).slice(0, 4);
  const usedQuickIds = new Set(quickActionItems.map((item) => item.id));
  const secondaryActionItems = actionItems.filter((item) => !usedQuickIds.has(item.id));

  return createPortal(
    <AnimatePresence>
      {message && (
        <div
          className="fixed inset-0 z-[9990]"
          role="dialog"
          aria-modal="true"
          aria-label="Message options"
        >
          {/* Dimmed backdrop - click anywhere outside to close */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="absolute inset-0 bg-slate-950/30 dark:bg-black/55 backdrop-blur-[1.5px]"
          />

          <motion.div
            ref={cardRef}
            onClick={(e) => e.stopPropagation()}
            style={
              isMobileSheet
                ? undefined
                : {
                    position: 'fixed',
                    top: `${coords.top}px`,
                    left: `${coords.left}px`,
                    maxHeight: `${coords.maxHeight}px`,
                  }
            }
            initial={
              isMobileSheet
                ? { opacity: 0, y: 24 }
                : { opacity: 0, scale: 0.94, y: 6 }
            }
            animate={
              isMobileSheet
                ? { opacity: 1, y: 0 }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              isMobileSheet
                ? { opacity: 0, y: 20 }
                : { opacity: 0, scale: 0.95, y: 4 }
            }
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className={
              isMobileSheet
                ? 'fixed inset-x-3 bottom-3 z-10 max-h-[82dvh] overflow-y-auto space-y-2 pb-[env(safe-area-inset-bottom)]'
                : 'z-10 w-[296px] max-w-[calc(100vw-24px)] overflow-y-auto space-y-2'
            }
          >
            {/* Floating Quick Emoji Reaction Bar */}
            {canReact && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#171F2B] p-2 shadow-2xl">
                <div className="flex items-center justify-between gap-1">
                  {QUICK_REACTION_EMOJIS.map((emoji, idx) => {
                    const already = message.reactions?.[emoji]?.includes(currentUserId);
                    return (
                      <motion.button
                        key={emoji}
                        type="button"
                        initial={animateRich ? { opacity: 0, scale: 0.7 } : false}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: animateRich ? idx * 0.02 : 0 }}
                        whileHover={animateRich ? { scale: 1.28, y: -3 } : undefined}
                        whileTap={animateRich ? { scale: 0.85 } : undefined}
                        onClick={() => {
                          setRecentReactionEmojis(recordRecentEmoji(emoji));
                          onClose();
                          void onToggleReaction(message.id, emoji);
                        }}
                        aria-label={`React with ${emoji}`}
                        className={`h-10 w-10 flex items-center justify-center rounded-xl text-xl transition-colors cursor-pointer ${
                          already
                            ? 'bg-emerald-500/20 ring-1 ring-emerald-500/60'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className={animateRich && already ? getEmojiAnimationClass(emoji) : ''}>
                          {emoji}
                        </span>
                      </motion.button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setShowMoreEmojis((prev) => !prev)}
                    aria-label={showMoreEmojis ? 'Show fewer reactions' : 'More emoji reactions'}
                    aria-expanded={showMoreEmojis}
                    className={`h-10 w-10 flex items-center justify-center rounded-xl border transition-colors cursor-pointer ${
                      showMoreEmojis
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Plus
                      className={`h-4 w-4 transition-transform ${
                        showMoreEmojis ? 'rotate-45' : ''
                      }`}
                    />
                  </button>
                </div>

                {showMoreEmojis && (
                  <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700/80 space-y-2">
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={reactionSearch}
                        onChange={(e) => setReactionSearch(e.target.value)}
                        placeholder="Search any reaction emoji..."
                        className="w-full h-8 pl-8 pr-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111722] text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                      />
                      {reactionSearch && (
                        <button
                          type="button"
                          onClick={() => setReactionSearch('')}
                          aria-label="Clear reaction search"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    <div className="max-h-52 overflow-y-auto space-y-2 pr-0.5">
                      {!reactionSearch.trim() ? (
                        <>
                          {recentReactionEmojis.length > 0 && (
                            <div className="space-y-1">
                              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 px-1">
                                Recent
                              </p>
                              <div className="flex flex-wrap gap-1">
                                {recentReactionEmojis.slice(0, 10).map((emoji) => {
                                  const already = message.reactions?.[emoji]?.includes(currentUserId);
                                  return (
                                    <motion.button
                                      key={`rec-${emoji}`}
                                      type="button"
                                      whileHover={animateRich ? { scale: 1.22, y: -2 } : undefined}
                                      whileTap={animateRich ? { scale: 0.85 } : undefined}
                                      onClick={() => {
                                        setRecentReactionEmojis(recordRecentEmoji(emoji));
                                        onClose();
                                        void onToggleReaction(message.id, emoji);
                                      }}
                                      aria-label={`React with ${emoji}`}
                                      className={`h-8 w-8 flex items-center justify-center rounded-lg text-lg cursor-pointer ${
                                        already
                                          ? 'bg-emerald-500/20 ring-1 ring-emerald-500/60'
                                          : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                                      }`}
                                    >
                                      {emoji}
                                    </motion.button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                          {REACTION_CATEGORIES.map((cat) => (
                            <div key={cat.label} className="space-y-1">
                              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 px-1">
                                {cat.label}
                              </p>
                              <div className="flex flex-wrap gap-1">
                                {cat.emojis.map((emoji) => {
                                  const already = message.reactions?.[emoji]?.includes(currentUserId);
                                  return (
                                    <motion.button
                                      key={`${cat.label}-${emoji}`}
                                      type="button"
                                      whileHover={animateRich ? { scale: 1.22, y: -2 } : undefined}
                                      whileTap={animateRich ? { scale: 0.85 } : undefined}
                                      onClick={() => {
                                        setRecentReactionEmojis(recordRecentEmoji(emoji));
                                        onClose();
                                        void onToggleReaction(message.id, emoji);
                                      }}
                                      aria-label={`React with ${emoji}`}
                                      className={`h-8 w-8 flex items-center justify-center rounded-lg text-lg cursor-pointer ${
                                        already
                                          ? 'bg-emerald-500/20 ring-1 ring-emerald-500/60'
                                          : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                                      }`}
                                    >
                                      {emoji}
                                    </motion.button>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </>
                      ) : (
                        (() => {
                          const q = reactionSearch.trim().toLowerCase();
                          const matches = EMOJI_PICKER_CATEGORIES.flatMap((c) => c.items).filter(
                            (it) => it.name.toLowerCase().includes(q) || it.char.includes(q)
                          );
                          if (matches.length === 0) {
                            return (
                              <p className="text-xs text-slate-400 py-3 text-center">
                                No matching emoji found.
                              </p>
                            );
                          }
                          return (
                            <div className="flex flex-wrap gap-1">
                              {matches.slice(0, 48).map((item) => {
                                const already =
                                  message.reactions?.[item.char]?.includes(currentUserId);
                                return (
                                  <motion.button
                                    key={`srch-${item.char}`}
                                    type="button"
                                    title={item.name}
                                    whileHover={animateRich ? { scale: 1.22, y: -2 } : undefined}
                                    whileTap={animateRich ? { scale: 0.85 } : undefined}
                                    onClick={() => {
                                      setRecentReactionEmojis(recordRecentEmoji(item.char));
                                      onClose();
                                      void onToggleReaction(message.id, item.char);
                                    }}
                                    aria-label={`React with ${item.char}`}
                                    className={`h-8 w-8 flex items-center justify-center rounded-lg text-lg cursor-pointer ${
                                      already
                                        ? 'bg-emerald-500/20 ring-1 ring-emerald-500/60'
                                        : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                                    }`}
                                  >
                                    {item.char}
                                  </motion.button>
                                );
                              })}
                            </div>
                          );
                        })()
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Message Actions Sheet */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#171F2B] shadow-2xl overflow-hidden">
              {previewMeta && (
                <div className="px-3.5 py-2.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-[#121822] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {previewMeta.icon}
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 truncate">
                        {isMine ? 'You' : message.senderName}
                      </p>
                      <p
                        dir="auto"
                        className="text-xs text-slate-700 dark:text-slate-200 truncate"
                      >
                        {previewMeta.label}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close message options"
                    className="h-9 w-9 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* 1-Tap Quick Actions Row */}
              {quickActionItems.length > 0 && (
                <div
                  style={{
                    gridTemplateColumns: `repeat(${quickActionItems.length}, minmax(0, 1fr))`,
                  }}
                  className="grid gap-1.5 p-2 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#141B26]"
                >
                  {quickActionItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={item.disabled}
                      onClick={item.onClick}
                      className="min-h-[54px] px-1.5 py-2 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#192230] hover:border-emerald-500/50 flex flex-col items-center justify-center gap-1 text-center cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      <span className="shrink-0">{item.icon}</span>
                      <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate max-w-full">
                        {item.id === 'translate'
                          ? isTranslatedShowing
                            ? 'Original'
                            : 'Translate'
                          : item.label}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {secondaryActionItems.length > 0 && (
                <div className="py-1 divide-y divide-slate-100 dark:divide-slate-800/70">
                  {secondaryActionItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={item.disabled}
                      onClick={item.onClick}
                      className={`w-full min-h-[44px] px-4 py-2 flex items-center justify-between gap-3 text-left text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                        item.danger
                          ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                          : 'text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                      }`}
                    >
                      <span className="truncate">{item.label}</span>
                      <span className="shrink-0 opacity-90">{item.icon}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
