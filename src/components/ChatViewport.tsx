import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  Ban,
  Bold,
  BookUser,
  Bot,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  Code,
  Copy,
  Download,
  Eraser,
  ExternalLink,
  FileText,
  Flag,
  Forward,
  Globe,
  Italic,
  Languages,
  Layers,
  LocateFixed,
  Lock,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  MoreVertical,
  Navigation,
  Palette,
  Paperclip,
  Pause,
  Phone,
  Pin,
  Play,
  Plus,
  Quote,
  Radio,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  Trash2,
  Type,
  Upload,
  User as UserIcon,
  Video,
  X,
} from 'lucide-react';
import { ActionMenu, type ActionMenuItem } from './ActionMenu';
import {
  AnimatedEmojiReactionsBar,
  DoubleTapHeartBurst,
} from './AnimatedEmojiReactions';
import {
  MessageActionsPopover,
  type AnchorRectSnapshot,
} from './MessageActionsPopover';
import { LanguagePicker } from './LanguagePicker';
import { LiveLocationModal } from './LiveLocationModal';
import { VoiceMessagePlayer } from './VoiceMessagePlayer';
import { getLocaleOption } from '../lib/locales';
import { useTranslation } from '../lib/i18n';
import { translateBatchTexts, translateSingleText } from '../lib/translator';
import { resolveChatWallpaperStyle } from '../lib/chatWallpapers';
import {
  buildEncryptedLocationMessageText,
  buildOsmMapUrl,
  computeHaversineKm,
  detectDeviceGpsLocation,
  parseSharedLocationText,
  searchWorldwidePlaces,
  type WorldwidePlaceSuggestion,
} from '../lib/geolocation';
import type {
  CallMode,
  ChatCustomization,
  ChatRoom,
  DecryptedMessage,
  GlobalFeedPost,
  LiveLocationPrecisionMode,
  LiveLocationShare,
  LiveLocationTransportMode,
  MessageKind,
  ReportTargetInput,
  ThemePreference,
  UserDirectoryEntry,
  WorkspaceSettings,
} from '../types/chat';
import { compressImageToFit, readBlobAsDataUrl } from '../lib/crypto';
import { ProfileAvatar } from './ProfileMediaVisuals';
import { sanitizeSafeExternalUrl, sanitizeSafeImageSrc } from '../lib/urlSafety';

const DISAPPEARING_TIMER_OPTIONS: Array<{ sec: number; shortLabel: string; label: string }> = [
  { sec: 0, shortLabel: 'Off', label: 'Off' },
  { sec: 300, shortLabel: '5m', label: '5 minutes' },
  { sec: 3600, shortLabel: '1h', label: '1 hour' },
  { sec: 86400, shortLabel: '24h', label: '24 hours' },
  { sec: 604800, shortLabel: '7d', label: '7 days' },
  { sec: 2592000, shortLabel: '30d', label: '30 days' },
];

function formatDisappearingTimerShort(sec?: number): string {
  const match = DISAPPEARING_TIMER_OPTIONS.find((o) => o.sec === (sec || 0));
  return match ? match.shortLabel : sec && sec > 0 ? `${Math.round(sec / 60)}m` : 'Off';
}

function formatMessageExpiresIn(expiresAtMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((expiresAtMs - nowMs) / 1000));
  if (diffSec < 60) return `${Math.max(1, diffSec)}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h`;
  return `${Math.ceil(diffHrs / 24)}d`;
}

const COMPOSER_EMOJI_SET = [
  '😀', '😂', '😍', '🥳', '🙏', '👍', '🔥', '❤️',
  '🎉', '🤔', '😎', '😭', '🙌', '✅', '🚀', '✨',
];

interface ChatViewportProps {
  chat: ChatRoom | null;
  messages: DecryptedMessage[];
  currentUserId: string;
  locale: string;
  theme: ThemePreference;
  customization?: ChatCustomization;
  typingPeers: string[];
  peerEntry?: UserDirectoryEntry;
  peerOnlineStatusLabel?: string;
  isChatArchived?: boolean;
  isPeerBlocked?: boolean;
  canSendTyping: boolean;
  isAdmin: boolean;
  workspaceSettings: Omit<WorkspaceSettings, 'updatedBy' | 'updatedAt'>;
  enterToSend?: boolean;
  imageQualityPreset?: 'standard' | 'saver';
  onOpenUserProfile?: (uid: string) => void;
  onTypingActivity: (isTyping: boolean) => void;
  onBackMobile: () => void;
  onSendMessage: (input: {
    kind: MessageKind;
    text: string;
    mediaDataUrl?: string;
    mediaMimeType?: string;
    mediaName?: string;
    mediaSize?: number;
    replyToId?: string;
  }) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onToggleReaction: (messageId: string, emoji: string) => Promise<void>;
  onForwardMessage: (message: DecryptedMessage) => void;
  onArchiveMessage: (message: DecryptedMessage) => Promise<void>;
  onToggleArchiveChat?: () => void;
  onStartCall: (chat: ChatRoom, mode: CallMode) => void;
  onOpenChatCustomization: () => void;
  onOpenSafetyModal: () => void;
  onBlockPeer?: () => void;
  onUnblockPeer?: () => void;
  onReportTarget?: (target: ReportTargetInput) => void;
  onOpenNewChat: () => void;
  pendingScheduledCount?: number;
  onScheduleMessage?: (input: {
    kind: MessageKind;
    text: string;
    replyToId?: string;
    scheduledForMs: number;
  }) => Promise<void>;
  onOpenScheduledMessages?: () => void;
  roomKeyReady: boolean;
  readReceiptsEnabled?: boolean;
  showSmartReplies?: boolean;
  onToggleSmartReplies?: () => void;
  onOpenDemoAiCall?: (mode: CallMode) => void;
  liveShares?: LiveLocationShare[];
  myLiveShare?: LiveLocationShare | null;
  isWatchingLiveGps?: boolean;
  liveGpsError?: string | null;
  defaultLiveDurationMins?: number;
  livePingIntervalSec?: number;
  distanceUnit?: 'km' | 'mi';
  onOpenUniversalSearch?: () => void;
  onEditMessage?: (messageId: string, newText: string) => Promise<void>;
  onClearChatHistory?: (deleteOwnMessages: boolean) => Promise<void>;
  onDeleteOrLeaveChat?: () => Promise<void>;
  onStartLiveLocation?: (opts: {
    durationMinutes: number;
    precisionMode: LiveLocationPrecisionMode;
    transportMode: LiveLocationTransportMode;
    label?: string;
    pingIntervalSec: number;
    notifyChat: boolean;
  }) => Promise<void>;
  onPingLiveLocationNow?: () => Promise<void>;
  onExtendLiveLocation?: (addMinutes: number) => Promise<void>;
  onTogglePauseLiveLocation?: () => Promise<void>;
  onStopLiveLocation?: () => Promise<void>;
  onChangeLivePingIntervalSec?: (sec: number) => void;
  onChangeDistanceUnit?: (unit: 'km' | 'mi') => void;
  animatedReactionsEnabled?: boolean;
  onOpenMediaEditor?: (
    media?: {
      kind: 'image' | 'video';
      dataUrl: string;
      mimeType: string;
      name?: string;
      caption?: string;
    } | null
  ) => void;
  onOpenGlobalFeed?: () => void;
  onOpenGlobalFeedComposer?: () => void;
  onOpenPagesGroups?: () => void;
  onOpenQuickCall?: () => void;
  onStartDirectCall?: (peer: UserDirectoryEntry, mode: CallMode) => Promise<void>;
  onStartDirectChat?: (peer: UserDirectoryEntry) => Promise<void>;
  onOpenContacts?: () => void;
  currentUserName?: string;
  homePeers?: UserDirectoryEntry[];
  homeFeedPosts?: GlobalFeedPost[];
  draftsCount?: number;
  hasMoreMessages?: boolean;
  loadingOlderMessages?: boolean;
  onLoadMoreMessages?: () => void;
  onUpdateDisappearingTimer?: (timerSec: number) => Promise<void>;
}

function formatMessageTime(ms: number, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
}

function formatDayDivider(ms: number, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString();
  }
}

function formatBytes(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}

function formatRecordingTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatTypingLabel(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return `${names[0]} is typing...`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing...`;
  const extra = names.length - 2;
  return `${names[0]}, ${names[1]} and ${extra} other${extra === 1 ? '' : 's'} are typing...`;
}

function getSmartReplySuggestions(target: DecryptedMessage | null): string[] {
  if (!target || target.decryptionError) return [];
  if (target.kind === 'image') {
    return ['Nice photo!', 'Thanks for sharing 🙌', 'Looks great!'];
  }
  if (target.kind === 'audio') {
    return ['Got your voice note!', 'Listening now 🎧', 'Thanks for the update'];
  }
  if (target.kind === 'file') {
    return ['Received, thanks!', 'Reviewing it now', 'Got the attachment 👍'];
  }

  const lower = target.text.toLowerCase();
  if (
    lower.includes('?') ||
    /\b(what|when|where|who|how|can you|could you|did you|are you|will you)\b/.test(lower)
  ) {
    return ['Yes, sounds good', 'Let me check on that', 'Give me a few minutes'];
  }
  if (/\b(meet|call|time|today|tomorrow|schedule|pm|am|sync)\b/.test(lower)) {
    return ['Works for me 👍', 'Can we do later?', 'Confirmed on my end'];
  }
  if (/\b(thank|thanks|thx|appreciate)\b/.test(lower)) {
    return ['You are welcome!', 'Anytime! 🙌', 'Happy to help'];
  }
  if (/^(hi|hello|hey|good morning|good afternoon|good evening)\b/.test(lower)) {
    return ['Hey! How is it going?', 'Hello! All good here', 'Hi there 👋'];
  }
  return ['Sounds good 👍', 'Got it, thanks!', 'Let me follow up shortly'];
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderHighlightedText(content: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return content;
  const regex = new RegExp(`(${escapeRegExp(q)})`, 'gi');
  const parts = content.split(regex);
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark
        key={idx}
        className="rounded bg-amber-300/95 text-slate-950 px-0.5 font-medium"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function extractPreviewUrls(
  rawText: string
): Array<{ href: string; host: string; path: string }> {
  const matches = rawText.match(/https?:\/\/[^\s<>"]+/gi);
  if (!matches) return [];
  const seen = new Set<string>();
  const list: Array<{ href: string; host: string; path: string }> = [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,!?;:)\]]+$/, '');
    const safeHref = sanitizeSafeExternalUrl(cleaned);
    if (!safeHref) continue;
    try {
      const parsed = new URL(safeHref);
      if (seen.has(parsed.href)) continue;
      seen.add(parsed.href);
      const pathDisplay = `${parsed.pathname}${parsed.search}`.slice(0, 48);
      list.push({
        href: parsed.href,
        host: parsed.hostname.replace(/^www\./i, ''),
        path: pathDisplay === '/' ? '' : pathDisplay,
      });
      if (list.length >= 2) break;
    } catch {
      // Ignore malformed URLs
    }
  }
  return list;
}

const INLINE_TOKEN_REGEX =
  /(https?:\/\/[^\s<>"]+|`[^`\n]+`|\*[^*\n]+\*|_[^_\n]+_)/g;

function renderInlineMarkdownAndLinks(
  text: string,
  query: string,
  isMine: boolean
): React.ReactNode {
  if (!text) return null;
  const parts = text.split(INLINE_TOKEN_REGEX);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (/^https?:\/\//i.test(part)) {
      const cleanUrl = part.replace(/[.,!?;:)\]]+$/, '');
      const safeHref = sanitizeSafeExternalUrl(cleanUrl);
      if (!safeHref) {
        return (
          <React.Fragment key={idx}>
            {renderHighlightedText(part, query)}
          </React.Fragment>
        );
      }
      const trailing = part.slice(cleanUrl.length);
      return (
        <React.Fragment key={idx}>
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={`underline underline-offset-2 break-all ${
              isMine
                ? 'text-emerald-100 hover:text-white'
                : 'text-emerald-600 dark:text-emerald-400 hover:text-emerald-500'
            }`}
          >
            {renderHighlightedText(cleanUrl, query)}
          </a>
          {trailing}
        </React.Fragment>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className={`rounded px-1.5 py-0.5 font-mono text-[0.86em] ${
            isMine
              ? 'bg-emerald-800/70 text-emerald-50'
              : 'bg-slate-100 dark:bg-[#0B0F14] text-emerald-700 dark:text-emerald-300 border border-slate-200/80 dark:border-slate-700/80'
          }`}
        >
          {renderHighlightedText(part.slice(1, -1), query)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length >= 3) {
      return (
        <strong key={idx} className="font-bold">
          {renderHighlightedText(part.slice(1, -1), query)}
        </strong>
      );
    }
    if (part.startsWith('_') && part.endsWith('_') && part.length >= 3) {
      return (
        <em key={idx} className="italic">
          {renderHighlightedText(part.slice(1, -1), query)}
        </em>
      );
    }
    return (
      <React.Fragment key={idx}>
        {renderHighlightedText(part, query)}
      </React.Fragment>
    );
  });
}

function renderRichMessageText(
  content: string,
  query: string,
  isMine: boolean
): React.ReactNode {
  const lines = content.split('\n');
  if (!lines.some((line) => line.startsWith('> '))) {
    return renderInlineMarkdownAndLinks(content, query, isMine);
  }
  return (
    <span className="block space-y-1">
      {lines.map((line, idx) =>
        line.startsWith('> ') ? (
          <span
            key={idx}
            className={`block rounded-lg px-2.5 py-1 text-[0.94em] italic ${
              isMine
                ? 'bg-emerald-700/55 text-emerald-50'
                : 'bg-slate-100 dark:bg-[#0E141C] text-slate-700 dark:text-slate-200'
            }`}
          >
            {renderInlineMarkdownAndLinks(line.slice(2), query, isMine)}
          </span>
        ) : (
          <span key={idx} className="block">
            {line.length > 0 ? renderInlineMarkdownAndLinks(line, query, isMine) : '\u00A0'}
          </span>
        )
      )}
    </span>
  );
}

export const ChatViewport: React.FC<ChatViewportProps> = ({
  chat,
  messages,
  currentUserId,
  locale,
  theme,
  customization,
  typingPeers,
  peerEntry,
  peerOnlineStatusLabel,
  isChatArchived = false,
  isPeerBlocked = false,
  canSendTyping,
  isAdmin,
  workspaceSettings,
  enterToSend = true,
  imageQualityPreset = 'standard',
  onOpenUserProfile,
  onTypingActivity,
  onBackMobile,
  onSendMessage,
  onDeleteMessage,
  onToggleReaction,
  onForwardMessage,
  onArchiveMessage,
  onToggleArchiveChat,
  onStartCall,
  onOpenChatCustomization,
  onOpenSafetyModal,
  onBlockPeer,
  onUnblockPeer,
  onReportTarget,
  onOpenNewChat,
  pendingScheduledCount = 0,
  onScheduleMessage,
  onOpenScheduledMessages,
  roomKeyReady,
  readReceiptsEnabled = true,
  showSmartReplies = true,
  onToggleSmartReplies,
  onOpenDemoAiCall,
  liveShares = [],
  myLiveShare = null,
  isWatchingLiveGps = false,
  liveGpsError = null,
  defaultLiveDurationMins = 30,
  livePingIntervalSec = 10,
  distanceUnit = 'km',
  onOpenUniversalSearch,
  onEditMessage,
  onClearChatHistory,
  onDeleteOrLeaveChat,
  onStartLiveLocation,
  onPingLiveLocationNow,
  onExtendLiveLocation,
  onTogglePauseLiveLocation,
  onStopLiveLocation,
  onChangeLivePingIntervalSec,
  onChangeDistanceUnit,
  animatedReactionsEnabled = true,
  onOpenMediaEditor,
  onOpenGlobalFeed,
  onOpenGlobalFeedComposer,
  onOpenPagesGroups,
  onOpenQuickCall,
  onStartDirectCall,
  onStartDirectChat,
  onOpenContacts,
  currentUserName,
  homePeers = [],
  homeFeedPosts = [],
  draftsCount = 0,
  hasMoreMessages = false,
  loadingOlderMessages = false,
  onLoadMoreMessages,
  onUpdateDisappearingTimer,
}) => {
  const { t } = useTranslation(locale);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<DecryptedMessage | null>(null);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleDateTime, setScheduleDateTime] = useState('');
  const [scheduleNotice, setScheduleNotice] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [emptyImgLoaded, setEmptyImgLoaded] = useState(true);

  // Real-time Multilingual Translation state
  const [showTranslationBar, setShowTranslationBar] = useState(false);
  const [autoTranslateChat, setAutoTranslateChat] = useState(false);
  const [readingLocale, setReadingLocale] = useState(locale);
  const [composeTranslateOpen, setComposeTranslateOpen] = useState(false);
  const [composeTargetLocale, setComposeTargetLocale] = useState<string>('es-ES');
  const [includeOriginalOnSend, setIncludeOriginalOnSend] = useState(false);
  const [translatingDraft, setTranslatingDraft] = useState(false);
  const [translationPickerMode, setTranslationPickerMode] = useState<'reading' | 'compose' | null>(
    null
  );
  const [translatedMsgs, setTranslatedMsgs] = useState<
    Record<
      string,
      { text: string; detectedLang: string; targetLocale: string; showOriginal?: boolean }
    >
  >({});
  const [translatingMsgIds, setTranslatingMsgIds] = useState<Record<string, boolean>>({});
  const [translationError, setTranslationError] = useState<string | null>(null);

  const [selectedMessageMenu, setSelectedMessageMenu] = useState<{
    msg: DecryptedMessage;
    anchorRect: AnchorRectSnapshot;
  } | null>(null);
  const [doubleTapMsgId, setDoubleTapMsgId] = useState<string | null>(null);
  const [actionFeedbackToast, setActionFeedbackToast] = useState<string | null>(null);
  const [placeSearchOpen, setPlaceSearchOpen] = useState(false);
  const [placeQuery, setPlaceQuery] = useState('');
  const [placeResults, setPlaceResults] = useState<WorldwidePlaceSuggestion[]>([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  const [pinnedMsgId, setPinnedMsgId] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [formatBarOpen, setFormatBarOpen] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [recordingPaused, setRecordingPaused] = useState(false);
  const [pendingVoiceNote, setPendingVoiceNote] = useState<{
    dataUrl: string;
    mimeType: string;
    size: number;
    durationSec: number;
  } | null>(null);
  const [pendingAttachment, setPendingAttachment] = useState<{
    kind: 'image' | 'file';
    dataUrl: string;
    mimeType: string;
    name: string;
    size: number;
    isVideo?: boolean;
  } | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [unreadWhileScrolled, setUnreadWhileScrolled] = useState(0);

  const [showLiveLocationModal, setShowLiveLocationModal] = useState(false);
  const [disappearingPickerOpen, setDisappearingPickerOpen] = useState(false);
  const [savingDisappearingTimer, setSavingDisappearingTimer] = useState(false);
  const [liveNowMs, setLiveNowMs] = useState(() => Date.now());
  const [clearHistoryModalOpen, setClearHistoryModalOpen] = useState(false);
  const [clearOwnMessagesChecked, setClearOwnMessagesChecked] = useState(true);
  const [clearActionBusy, setClearActionBusy] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingMessageText, setEditingMessageText] = useState('');
  const [savingMessageEdit, setSavingMessageEdit] = useState(false);
  const [swipeReplyState, setSwipeReplyState] = useState<{
    msgId: string;
    offsetX: number;
  } | null>(null);
  const touchSwipeRef = useRef<{
    msgId: string;
    startX: number;
    startY: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const prevChatIdRef = useRef<string | null>(null);
  const prevMsgCountRef = useRef(0);
  const dragDepthRef = useRef(0);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const cancelRecordingRef = useRef(false);
  const previewOnStopRef = useRef(false);
  const recordingPausedRef = useRef(false);
  const recordingSecondsRef = useRef(0);
  const recordTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const dictationRecRef = useRef<{ stop: () => void } | null>(null);

  const typingActiveRef = useRef(false);
  const lastTypingEmitRef = useRef(0);
  const typingTimeoutRef = useRef<number | null>(null);

  const clearTypingSignal = () => {
    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (typingActiveRef.current) {
      typingActiveRef.current = false;
      onTypingActivity(false);
    }
  };

  const activateReply = (msg: DecryptedMessage) => {
    setReplyTo(msg);
    requestAnimationFrame(() => {
      composerInputRef.current?.focus();
    });
  };

  useEffect(() => {
    const chatChanged = prevChatIdRef.current !== (chat?.id || null);
    const addedCount = messages.length - prevMsgCountRef.current;
    prevChatIdRef.current = chat?.id || null;
    prevMsgCountRef.current = messages.length;

    if (searchOpen) return;
    if (chatChanged) {
      setIsNearBottom(true);
      setUnreadWhileScrolled(0);
      bottomRef.current?.scrollIntoView({ behavior: 'auto' });
      return;
    }
    if (addedCount > 0) {
      const latest = messages[messages.length - 1];
      if (isNearBottom || latest?.senderId === currentUserId) {
        setUnreadWhileScrolled(0);
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
      } else {
        setUnreadWhileScrolled((prev) => prev + addedCount);
      }
    }
  }, [messages, chat?.id, searchOpen, isNearBottom, currentUserId]);

  useEffect(() => {
    const el = composerInputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(Math.max(el.scrollHeight, 38), 128)}px`;
  }, [text, chat?.id]);

  useEffect(() => {
    setReplyTo(null);
    setComposerError(null);
    setScheduleOpen(false);
    setScheduleNotice(null);
    setSelectedMessageMenu(null);
    setActionFeedbackToast(null);
    setSearchOpen(false);
    setSearchQuery('');
    setActiveMatchIdx(0);
    setHighlightedMsgId(null);
    setTranslatedMsgs({});
    setTranslatingMsgIds({});
    setTranslationError(null);
    setEmojiOpen(false);
    setFormatBarOpen(false);
    setPendingVoiceNote(null);
    setPendingAttachment(null);
    setIsDraggingFile(false);
    dragDepthRef.current = 0;
    setRecordingPaused(false);
    setEditingMessageId(null);
    setEditingMessageText('');
    setClearHistoryModalOpen(false);
    setShowLiveLocationModal(false);
    setDisappearingPickerOpen(false);
    if (dictationRecRef.current) {
      try {
        dictationRecRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      dictationRecRef.current = null;
      setDictating(false);
    }
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    cancelRecordingRef.current = true;
    setRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors
      }
    }
    if (recordingStreamRef.current) {
      recordingStreamRef.current.getTracks().forEach((t) => t.stop());
      recordingStreamRef.current = null;
    }

    if (chat?.id && typeof localStorage !== 'undefined') {
      try {
        const savedDraft = localStorage.getItem(`clearline_draft_v1_${chat.id}`) || '';
        setText(savedDraft);
      } catch {
        setText('');
      }
      try {
        const savedPin = localStorage.getItem(`clearline_pinned_msg_v1_${chat.id}`);
        setPinnedMsgId(savedPin || null);
      } catch {
        setPinnedMsgId(null);
      }
      try {
        const raw = localStorage.getItem(`clearline_chat_tx_prefs_v1_${chat.id}`);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            autoTranslateChat?: boolean;
            readingLocale?: string;
            composeTargetLocale?: string;
            includeOriginalOnSend?: boolean;
          };
          setAutoTranslateChat(Boolean(parsed.autoTranslateChat));
          setReadingLocale(parsed.readingLocale || locale);
          setComposeTargetLocale(parsed.composeTargetLocale || 'es-ES');
          setIncludeOriginalOnSend(Boolean(parsed.includeOriginalOnSend));
        } else {
          setAutoTranslateChat(false);
          setReadingLocale(locale);
          setComposeTargetLocale(locale.startsWith('en') ? 'es-ES' : 'en-US');
          setIncludeOriginalOnSend(false);
        }
      } catch {
        setAutoTranslateChat(false);
        setReadingLocale(locale);
      }
    } else {
      setText('');
      setPinnedMsgId(null);
    }

    clearTypingSignal();
    return () => {
      clearTypingSignal();
    };
  }, [chat?.id]);

  // Keep default readingLocale synced if user updates global locale & hasn't customized this chat
  useEffect(() => {
    if (!chat?.id) {
      setReadingLocale(locale);
      return;
    }
    try {
      const raw = localStorage.getItem(`clearline_chat_tx_prefs_v1_${chat.id}`);
      const parsed = raw ? (JSON.parse(raw) as { readingLocale?: string }) : null;
      if (!parsed?.readingLocale) {
        setReadingLocale(locale);
      }
    } catch {
      setReadingLocale(locale);
    }
  }, [locale, chat?.id]);

  // Persist per-chat translation settings
  const saveChatTranslationPrefs = (next: {
    autoTranslateChat?: boolean;
    readingLocale?: string;
    composeTargetLocale?: string;
    includeOriginalOnSend?: boolean;
  }) => {
    if (!chat?.id || typeof localStorage === 'undefined') return;
    try {
      const payload = {
        autoTranslateChat: next.autoTranslateChat ?? autoTranslateChat,
        readingLocale: next.readingLocale ?? readingLocale,
        composeTargetLocale: next.composeTargetLocale ?? composeTargetLocale,
        includeOriginalOnSend: next.includeOriginalOnSend ?? includeOriginalOnSend,
      };
      localStorage.setItem(`clearline_chat_tx_prefs_v1_${chat.id}`, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  };

  // Auto-translate incoming messages when autoTranslateChat is turned ON
  useEffect(() => {
    if (!chat?.id || !autoTranslateChat) return;
    const candidates = messages
      .filter(
        (m) =>
          m.kind === 'text' &&
          !m.decryptionError &&
          m.text.trim().length > 0 &&
          !parseSharedLocationText(m.text) &&
          translatedMsgs[m.id]?.targetLocale !== readingLocale &&
          !translatingMsgIds[m.id]
      )
      .slice(-20);

    if (candidates.length === 0) return;

    let cancelled = false;
    setTranslatingMsgIds((prev) => {
      const next = { ...prev };
      candidates.forEach((m) => {
        next[m.id] = true;
      });
      return next;
    });

    void translateBatchTexts({
      texts: candidates.map((m) => m.text),
      targetLocale: readingLocale,
    })
      .then((results) => {
        if (cancelled) return;
        setTranslatedMsgs((prev) => {
          const next = { ...prev };
          candidates.forEach((m, idx) => {
            const res = results[idx];
            if (res) {
              next[m.id] = {
                text: res.translatedText,
                detectedLang: res.detectedSourceLang,
                targetLocale: readingLocale,
                showOriginal: false,
              };
            }
          });
          return next;
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setTranslationError(
            err instanceof Error ? err.message : 'Unable to auto-translate messages.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setTranslatingMsgIds((prev) => {
            const next = { ...prev };
            candidates.forEach((m) => {
              delete next[m.id];
            });
            return next;
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [autoTranslateChat, chat?.id, messages, readingLocale]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        clearTypingSignal();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [searchOpen]);

  const hasExpiringMessages = messages.some((m) => Boolean(m.expiresAtMs));
  useEffect(() => {
    if (liveShares.length === 0 && !hasExpiringMessages) return;
    setLiveNowMs(Date.now());
    const intervalMs = liveShares.length > 0 ? 1000 : 15000;
    const timer = window.setInterval(() => setLiveNowMs(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [liveShares.length, hasExpiringMessages]);

  useEffect(() => {
    if (!chat?.id) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (e.key === 'Escape') {
        if (lightboxImage) {
          setLightboxImage(null);
        } else if (selectedMessageMenu) {
          setSelectedMessageMenu(null);
        } else if (searchOpen) {
          setSearchOpen(false);
          setSearchQuery('');
        } else if (placeSearchOpen) {
          setPlaceSearchOpen(false);
        } else if (scheduleOpen) {
          setScheduleOpen(false);
        } else if (composeTranslateOpen) {
          setComposeTranslateOpen(false);
        } else if (emojiOpen) {
          setEmojiOpen(false);
        } else if (formatBarOpen) {
          setFormatBarOpen(false);
        } else if (editingMessageId) {
          setEditingMessageId(null);
          setEditingMessageText('');
        } else if (pendingAttachment) {
          setPendingAttachment(null);
        } else if (replyTo) {
          setReplyTo(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    chat?.id,
    lightboxImage,
    selectedMessageMenu,
    searchOpen,
    placeSearchOpen,
    scheduleOpen,
    composeTranslateOpen,
    emojiOpen,
    formatBarOpen,
    editingMessageId,
    pendingAttachment,
    replyTo,
  ]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) window.clearTimeout(highlightTimerRef.current);
      if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
      cancelRecordingRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // Ignore stop errors on unmount
        }
      }
      if (recordingStreamRef.current) {
        recordingStreamRef.current.getTracks().forEach((t) => t.stop());
        recordingStreamRef.current = null;
      }
    };
  }, []);

  const typingLabel = useMemo(
    () => (workspaceSettings.allowTypingIndicators ? formatTypingLabel(typingPeers) : ''),
    [typingPeers, workspaceSettings.allowTypingIndicators]
  );

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return messages
      .filter(
        (m) =>
          m.text.toLowerCase().includes(q) ||
          (m.mediaName && m.mediaName.toLowerCase().includes(q)) ||
          m.senderName.toLowerCase().includes(q)
      )
      .map((m) => m.id);
  }, [messages, searchQuery]);

  useEffect(() => {
    if (searchMatches.length === 0) {
      setActiveMatchIdx(0);
      return;
    }
    const nextIdx = searchMatches.length - 1;
    setActiveMatchIdx(nextIdx);
    const targetId = searchMatches[nextIdx];
    messageRefs.current[targetId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [searchQuery, searchMatches.length]);

  const scrollToMessage = (messageId: string) => {
    const el = messageRefs.current[messageId];
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedMsgId(null);
    }, 1800);
  };

  const stepSearchMatch = (delta: -1 | 1) => {
    if (searchMatches.length === 0) return;
    const nextIdx = (activeMatchIdx + delta + searchMatches.length) % searchMatches.length;
    setActiveMatchIdx(nextIdx);
    scrollToMessage(searchMatches[nextIdx]);
  };

  const smartReplyTarget = useMemo(() => {
    if (replyTo) return replyTo;
    if (!chat || chat.type === 'self') return null;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m.senderId !== currentUserId && !m.decryptionError) {
        return m;
      }
    }
    return null;
  }, [replyTo, chat, messages, currentUserId]);

  const smartSuggestions = useMemo(
    () => getSmartReplySuggestions(smartReplyTarget),
    [smartReplyTarget]
  );

  const wallpaperResolved = useMemo(
    () => resolveChatWallpaperStyle(customization, theme),
    [customization, theme]
  );

  if (!chat) {
    const firstName = currentUserName?.trim()?.split(/\s+/)[0] || '';
    const highlightedPosts = homeFeedPosts.slice(0, 3);
    const speedDialPeers = homePeers.slice(0, 6);

    return (
      <div className="hidden md:flex flex-1 flex-col bg-slate-50 dark:bg-[#0B0F14] p-6 lg:p-10 overflow-y-auto">
        <div className="w-full max-w-5xl mx-auto my-auto space-y-5">
          {/* Hero Workspace Banner */}
          <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] shadow-xs grid grid-cols-1 lg:grid-cols-12">
            <div className="relative h-44 lg:h-auto lg:col-span-5 bg-[#0B0F14] overflow-hidden">
              {emptyImgLoaded ? (
                <img
                  src="/src/assets/images/clearline_welcome_visual_1795954727656.jpg"
                  alt="ClearLine encrypted channels"
                  referrerPolicy="no-referrer"
                  onError={() => setEmptyImgLoaded(false)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full flex items-center justify-center">
                  <Lock className="h-10 w-10 text-emerald-500" />
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 px-4 py-3 bg-gradient-to-t from-black/80 via-black/35 to-transparent">
                <p className="text-[11px] font-mono text-emerald-300">
                  AES-256-GCM · ECDH P-256 · WebRTC E2EE
                </p>
              </div>
            </div>

            <div className="p-5 sm:p-6 lg:col-span-7 flex flex-col justify-between gap-4 text-left">
              <div>
                <h2
                  className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight"
                  style={{ textWrap: 'balance' }}
                >
                  {firstName ? `Welcome back, ${firstName}` : 'ClearLine Encrypted Workspace'}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Call anyone instantly, open an end-to-end encrypted chat, or catch live updates
                  from the worldwide Global Feed.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {onOpenQuickCall && (
                  <button
                    type="button"
                    onClick={onOpenQuickCall}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Phone className="h-4 w-4 shrink-0" />
                    <span>Call Someone</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenNewChat}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] px-4 py-2.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:border-emerald-500/50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>New Chat</span>
                </button>
                {onOpenMediaEditor && (
                  <button
                    type="button"
                    onClick={() => onOpenMediaEditor(null)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="h-4 w-4 shrink-0" />
                    <span>Studio</span>
                    {draftsCount > 0 && (
                      <span className="ml-0.5 rounded-full bg-emerald-600 px-1.5 py-0.5 text-[10px] font-mono font-bold text-white tabular-nums">
                        {draftsCount}
                      </span>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 2-Column Interactive Hub: Instant Call Speed-Dial + Live Global Feed */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: Quick Call Speed Dial */}
            <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Instant Voice &amp; Video Call
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Start a 1-tap encrypted call or search anyone worldwide
                  </p>
                </div>
                {onOpenQuickCall && (
                  <button
                    type="button"
                    onClick={onOpenQuickCall}
                    className="min-h-[36px] px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Search className="h-3.5 w-3.5" />
                    <span>Dialer</span>
                  </button>
                )}
              </div>

              {speedDialPeers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center space-y-2">
                  <Phone className="h-7 w-7 text-slate-400 mx-auto" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Your recent contacts and quick-call shortcuts will appear here
                  </p>
                  {onOpenQuickCall && (
                    <button
                      type="button"
                      onClick={onOpenQuickCall}
                      className="min-h-[38px] px-4 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>Find Anyone to Call</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {speedDialPeers.map((peer) => {
                    return (
                      <div
                        key={peer.uid}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#171F2B] p-2.5 flex items-center justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenUserProfile?.(peer.uid)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="relative h-9 w-9 shrink-0">
                            <ProfileAvatar
                              avatarDataUrl={peer.avatarDataUrl}
                              photoURL={peer.photoURL}
                              displayName={peer.displayName}
                              className="h-9 w-9 rounded-full"
                              textClassName="text-xs font-bold"
                              iconClassName="h-4 w-4"
                              emojiClassName="text-base leading-none"
                              fallbackBgClassName="bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                            />
                            {peer.presence === 'online' && (
                              <span
                                aria-label="Online"
                                className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#171F2B]"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {peer.displayName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {peer.username
                                ? `@${peer.username}`
                                : peer.presence === 'online'
                                ? 'Online'
                                : 'ClearLine'}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          {onStartDirectCall && (
                            <>
                              <button
                                type="button"
                                onClick={() => void onStartDirectCall(peer, 'voice')}
                                title={`Voice call ${peer.displayName}`}
                                aria-label={`Voice call ${peer.displayName}`}
                                className="min-h-[34px] min-w-[34px] rounded-lg bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-600 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Phone className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void onStartDirectCall(peer, 'video')}
                                title={`Video call ${peer.displayName}`}
                                aria-label={`Video call ${peer.displayName}`}
                                className="min-h-[34px] min-w-[34px] rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 hover:bg-sky-500 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Video className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                          {onStartDirectChat && (
                            <button
                              type="button"
                              onClick={() => void onStartDirectChat(peer)}
                              title={`Message ${peer.displayName}`}
                              aria-label={`Message ${peer.displayName}`}
                              className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-500/50 flex items-center justify-center cursor-pointer"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {onOpenDemoAiCall && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
                    <Bot className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span>Audio &amp; video check:</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenDemoAiCall('voice')}
                      className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] hover:border-emerald-500/50 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Phone className="h-3.5 w-3.5 text-emerald-500" />
                      <span>AI Voice Test</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDemoAiCall('video')}
                      className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] hover:border-sky-500/50 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Video className="h-3.5 w-3.5 text-sky-500" />
                      <span>AI Video Test</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Right: Global Feed Highlights & Quick Navigation */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Globe className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span>Global Feed</span>
                  </h3>
                  <div className="flex items-center gap-2">
                    {onOpenGlobalFeedComposer && (
                      <button
                        type="button"
                        onClick={onOpenGlobalFeedComposer}
                        className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        + Post
                      </button>
                    )}
                    {onOpenGlobalFeed && (
                      <button
                        type="button"
                        onClick={onOpenGlobalFeed}
                        className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                      >
                        View All
                      </button>
                    )}
                  </div>
                </div>

                {highlightedPosts.length === 0 ? (
                  <div className="py-4 text-center space-y-2">
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Share worldwide or neighborhood updates in Global Feed.
                    </p>
                    {onOpenGlobalFeed && (
                      <button
                        type="button"
                        onClick={onOpenGlobalFeed}
                        className="min-h-[36px] px-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer"
                      >
                        Explore Global Feed
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {highlightedPosts.map((post) => {
                      const reactionSum = Object.values(post.reactions || {}).reduce(
                        (s, arr) => s + (Array.isArray(arr) ? arr.length : 0),
                        0
                      );
                      return (
                        <div
                          key={post.id}
                          className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-[#171F2B] p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => onOpenUserProfile?.(post.authorId)}
                              className="font-semibold text-slate-900 dark:text-white hover:text-emerald-500 truncate cursor-pointer"
                            >
                              {post.authorName}
                            </button>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {post.locationLabel || post.category || 'Public'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={onOpenGlobalFeed}
                            className="w-full text-left flex items-start gap-2.5 cursor-pointer"
                          >
                            <p
                              dir="auto"
                              className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 flex-1 leading-relaxed"
                            >
                              {post.text}
                            </p>
                            {post.imageDataUrl && (
                              <img
                                src={post.imageDataUrl}
                                alt="Post thumbnail"
                                className="h-11 w-11 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                              />
                            )}
                          </button>
                          {reactionSum > 0 && (
                            <p className="text-[10px] font-mono tabular-nums text-slate-400">
                              {reactionSum} reaction{reactionSum === 1 ? '' : 's'}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Clean Workspace Quick Links */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                {onOpenPagesGroups && (
                  <button
                    type="button"
                    onClick={onOpenPagesGroups}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] hover:border-emerald-500/50 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Layers className="h-4 w-4 text-sky-500 shrink-0" />
                    <span className="truncate">Pages &amp; Groups</span>
                  </button>
                )}
                {onOpenContacts && (
                  <button
                    type="button"
                    onClick={onOpenContacts}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] hover:border-emerald-500/50 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <BookUser className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span className="truncate">Contacts</span>
                  </button>
                )}
                {onOpenScheduledMessages && (
                  <button
                    type="button"
                    onClick={onOpenScheduledMessages}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] hover:border-emerald-500/50 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <CalendarClock className="h-4 w-4 text-amber-500 shrink-0" />
                    <span className="truncate">
                      Scheduled{pendingScheduledCount > 0 ? ` (${pendingScheduledCount})` : ''}
                    </span>
                  </button>
                )}
                {onOpenUniversalSearch && (
                  <button
                    type="button"
                    onClick={onOpenUniversalSearch}
                    className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] hover:border-emerald-500/50 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Search className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span className="truncate">Explore All</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const directPeerBlocked = chat.type === 'direct' && isPeerBlocked;
  const maintenanceBlocked = (workspaceSettings.maintenanceMode && !isAdmin) || directPeerBlocked;
  const mediaAllowed = workspaceSettings.allowMediaSharing && !maintenanceBlocked;
  const voiceAllowed = workspaceSettings.allowVoiceCalls && !maintenanceBlocked;
  const videoAllowed =
    workspaceSettings.allowVideoCalls !== false && !maintenanceBlocked;

  const bubbleStyle = customization?.bubbleStyle || 'default';
  const bubbleRadiusClass = bubbleStyle === 'classic' ? 'rounded-xl' : 'rounded-2xl';
  const bubblePaddingClass =
    bubbleStyle === 'compact' ? 'px-3 py-1.5 text-[13px]' : 'px-3.5 py-2.5 text-sm';

  const persistDraftForChat = (draftVal: string) => {
    if (!chat?.id || typeof localStorage === 'undefined') return;
    try {
      if (draftVal.trim().length > 0) {
        localStorage.setItem(`clearline_draft_v1_${chat.id}`, draftVal);
      } else {
        localStorage.removeItem(`clearline_draft_v1_${chat.id}`);
      }
    } catch {
      // Ignore storage quota errors
    }
  };

  const showFeedbackToast = (label: string) => {
    setActionFeedbackToast(label);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setActionFeedbackToast(null);
    }, 2000);
  };

  const handleTogglePinMessage = (msgId: string) => {
    if (!chat?.id) return;
    const nextPin = pinnedMsgId === msgId ? null : msgId;
    setPinnedMsgId(nextPin);
    try {
      if (nextPin) {
        localStorage.setItem(`clearline_pinned_msg_v1_${chat.id}`, nextPin);
        showFeedbackToast('Message pinned to top');
      } else {
        localStorage.removeItem(`clearline_pinned_msg_v1_${chat.id}`);
        showFeedbackToast('Message unpinned');
      }
    } catch {
      // Ignore storage errors
    }
  };

  const applyComposerFormat = (prefix: string, suffix: string) => {
    const el = composerInputRef.current;
    if (!el) {
      const next = `${text}${prefix}text${suffix}`;
      handleTextChange(next);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const selected = text.slice(start, end) || 'text';
    const next = `${text.slice(0, start)}${prefix}${selected}${suffix}${text.slice(end)}`;
    handleTextChange(next);
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    }, 20);
  };

  const handleToggleVoiceDictation = () => {
    if (dictating && dictationRecRef.current) {
      dictationRecRef.current.stop();
      dictationRecRef.current = null;
      setDictating(false);
      return;
    }
    const SpeechCtor =
      (
        window as unknown as {
          SpeechRecognition?: new () => {
            lang: string;
            continuous: boolean;
            interimResults: boolean;
            onresult: ((ev: { results: ArrayLike<{ 0?: { transcript?: string }; isFinal?: boolean }> }) => void) | null;
            onerror: (() => void) | null;
            onend: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
          webkitSpeechRecognition?: new () => {
            lang: string;
            continuous: boolean;
            interimResults: boolean;
            onresult: ((ev: { results: ArrayLike<{ 0?: { transcript?: string }; isFinal?: boolean }> }) => void) | null;
            onerror: (() => void) | null;
            onend: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
        }
      ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => {
            lang: string;
            continuous: boolean;
            interimResults: boolean;
            onresult: ((ev: { results: ArrayLike<{ 0?: { transcript?: string }; isFinal?: boolean }> }) => void) | null;
            onerror: (() => void) | null;
            onend: (() => void) | null;
            start: () => void;
            stop: () => void;
          };
        }
      ).webkitSpeechRecognition;

    if (!SpeechCtor) {
      setComposerError('Live speech dictation is unavailable in this browser; record a voice note instead.');
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.lang = locale || 'en-US';
      rec.continuous = false;
      rec.interimResults = false;
      const baseText = text.trimEnd();
      rec.onresult = (ev) => {
        const spokenParts: string[] = [];
        for (let i = 0; i < ev.results.length; i++) {
          const chunk = ev.results[i]?.[0]?.transcript?.trim();
          if (chunk) spokenParts.push(chunk);
        }
        const joined = spokenParts.join(' ');
        if (joined) {
          handleTextChange(baseText ? `${baseText} ${joined}` : joined);
        }
      };
      rec.onerror = () => {
        setDictating(false);
        dictationRecRef.current = null;
      };
      rec.onend = () => {
        setDictating(false);
        dictationRecRef.current = null;
      };
      rec.start();
      dictationRecRef.current = rec;
      setDictating(true);
      setComposerError(null);
    } catch {
      setComposerError('Unable to start browser voice dictation.');
      setDictating(false);
    }
  };

  const handleTextChange = (nextValue: string) => {
    setText(nextValue);
    persistDraftForChat(nextValue);
    if (!canSendTyping || maintenanceBlocked || !roomKeyReady || chat.type === 'self') {
      return;
    }

    if (nextValue.trim().length === 0) {
      clearTypingSignal();
      return;
    }

    const now = Date.now();
    if (!typingActiveRef.current || now - lastTypingEmitRef.current > 2000) {
      typingActiveRef.current = true;
      lastTypingEmitRef.current = now;
      onTypingActivity(true);
    }

    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = window.setTimeout(() => {
      typingActiveRef.current = false;
      onTypingActivity(false);
      typingTimeoutRef.current = null;
    }, 3500);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if ((!trimmed && !pendingAttachment) || !roomKeyReady || sending || maintenanceBlocked) return;
    clearTypingSignal();
    setComposerError(null);
    setSending(true);
    try {
      if (pendingAttachment) {
        await onSendMessage({
          kind: pendingAttachment.kind,
          text: trimmed || pendingAttachment.name,
          mediaDataUrl: pendingAttachment.dataUrl,
          mediaMimeType: pendingAttachment.mimeType,
          mediaName: pendingAttachment.name,
          mediaSize: pendingAttachment.size,
          replyToId: replyTo?.id,
        });
        setPendingAttachment(null);
      } else {
        await onSendMessage({
          kind: 'text',
          text: trimmed,
          replyToId: replyTo?.id,
        });
      }
      setText('');
      persistDraftForChat('');
      setEmojiOpen(false);
      setReplyTo(null);
      setScheduleOpen(false);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to encrypt and send message.');
    } finally {
      setSending(false);
    }
  };

  const formatLocalDateTimeInput = (ms: number) => {
    const d = new Date(ms);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const openSchedulePicker = () => {
    if (!scheduleOpen) {
      setScheduleDateTime(formatLocalDateTimeInput(Date.now() + 15 * 60 * 1000));
    }
    setScheduleOpen((prev) => !prev);
  };

  const handleConfirmSchedule = async (overrideMs?: number) => {
    const trimmed = text.trim();
    if (!trimmed || !roomKeyReady || sending || maintenanceBlocked || !onScheduleMessage) return;
    const targetMs = overrideMs ?? new Date(scheduleDateTime).getTime();
    if (!Number.isFinite(targetMs) || targetMs <= Date.now() + 15_000) {
      setComposerError('Choose a schedule time at least 30 seconds in the future.');
      return;
    }
    clearTypingSignal();
    setComposerError(null);
    setSending(true);
    try {
      await onScheduleMessage({
        kind: 'text',
        text: trimmed,
        replyToId: replyTo?.id,
        scheduledForMs: targetMs,
      });
      setText('');
      setReplyTo(null);
      setScheduleOpen(false);
      const formatted = new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(targetMs));
      setScheduleNotice(`Encrypted message scheduled for ${formatted}`);
      window.setTimeout(() => setScheduleNotice(null), 5000);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to schedule message.');
    } finally {
      setSending(false);
    }
  };

  const handleSmartReplySend = async (suggestion: string) => {
    if (!roomKeyReady || sending || maintenanceBlocked || !smartReplyTarget) return;
    clearTypingSignal();
    setComposerError(null);
    setSending(true);
    try {
      await onSendMessage({
        kind: 'text',
        text: suggestion,
        replyToId: smartReplyTarget.id,
      });
      setReplyTo(null);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to send smart reply.');
    } finally {
      setSending(false);
    }
  };

  const handleSendGpsLocation = async (coarsenForPrivacy: boolean) => {
    if (!roomKeyReady || sending || maintenanceBlocked) return;
    clearTypingSignal();
    setComposerError(null);
    setSending(true);
    try {
      const geo = await detectDeviceGpsLocation({
        highAccuracy: !coarsenForPrivacy,
        coarsenForPrivacy,
        resolveAddress: true,
      });
      const locText = buildEncryptedLocationMessageText({
        label: geo.label,
        lat: geo.lat,
        lng: geo.lng,
        accuracyMeters: coarsenForPrivacy ? undefined : geo.accuracyMeters,
      });
      await onSendMessage({
        kind: 'text',
        text: locText,
        replyToId: replyTo?.id,
      });
      setReplyTo(null);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to send GPS location.');
    } finally {
      setSending(false);
    }
  };

  const handleReactionSelect = async (messageId: string, emoji: string) => {
    if (emoji === '❤️' && animatedReactionsEnabled) {
      setDoubleTapMsgId(messageId);
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
      burstTimerRef.current = window.setTimeout(() => {
        setDoubleTapMsgId((curr) => (curr === messageId ? null : curr));
      }, 720);
    }
    await onToggleReaction(messageId, emoji);
  };

  const openMessageOptionsMenu = (msg: DecryptedMessage, el: HTMLElement | null) => {
    if (editingMessageId === msg.id) return;
    const rect = el?.getBoundingClientRect();
    const snapshot: AnchorRectSnapshot = rect
      ? {
          top: rect.top,
          left: rect.left,
          right: rect.right,
          bottom: rect.bottom,
          width: rect.width,
          height: rect.height,
        }
      : {
          top: window.innerHeight / 2 - 40,
          left: window.innerWidth / 2 - 120,
          right: window.innerWidth / 2 + 120,
          bottom: window.innerHeight / 2 + 40,
          width: 240,
          height: 80,
        };
    setSelectedMessageMenu({ msg, anchorRect: snapshot });
  };

  const handleMessageBubbleClick = (e: React.MouseEvent<HTMLDivElement>, msg: DecryptedMessage) => {
    if (editingMessageId === msg.id) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('a, button, input, textarea, video, audio, [role="slider"]')) {
      return;
    }
    const sel = typeof window !== 'undefined' ? window.getSelection?.()?.toString() : '';
    if (sel && sel.trim().length > 0) {
      return;
    }
    e.stopPropagation();
    openMessageOptionsMenu(msg, e.currentTarget);
  };

  const handleMessageBubbleContextMenu = (
    e: React.MouseEvent<HTMLDivElement>,
    msg: DecryptedMessage
  ) => {
    if (editingMessageId === msg.id) return;
    e.preventDefault();
    e.stopPropagation();
    openMessageOptionsMenu(msg, e.currentTarget);
  };

  const handleCopyMessageText = async (msg: DecryptedMessage) => {
    const txt = msg.text || msg.mediaName || 'Shared encrypted message';
    try {
      await navigator.clipboard.writeText(txt);
      showFeedbackToast('Copied to clipboard');
    } catch {
      showFeedbackToast('Unable to copy on this browser');
    }
  };

  const handleDownloadMessageMedia = (msg: DecryptedMessage) => {
    if (!msg.mediaDataUrl) return;
    const a = document.createElement('a');
    a.href = msg.mediaDataUrl;
    a.download = msg.mediaName || `clearline-${msg.kind}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleArchiveSingleMessage = async (msg: DecryptedMessage) => {
    await onArchiveMessage(msg);
    showFeedbackToast('Saved to Archived Vault');
  };

  const handleShareSingleMessage = async (msg: DecryptedMessage) => {
    const shareTitle = `${chat?.title || 'ClearLine'} — ${msg.senderName}`;
    const shareText =
      msg.kind === 'image'
        ? `${msg.text || 'Shared photo'}\n${msg.mediaName || ''}`.trim()
        : msg.kind === 'file'
        ? `File: ${msg.mediaName || msg.text}`
        : msg.kind === 'audio'
        ? msg.text || 'Voice message'
        : msg.text;

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: shareTitle,
          text: shareText,
        });
        showFeedbackToast('Shared');
      } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        showFeedbackToast('Copied to clipboard');
      }
    } catch {
      try {
        await navigator.clipboard.writeText(shareText);
        showFeedbackToast('Copied to clipboard');
      } catch {
        // Ignore cancelled share
      }
    }
  };

  const handleSearchWorldwidePlaces = async (rawQuery: string) => {
    setPlaceQuery(rawQuery);
    if (rawQuery.trim().length < 2) {
      setPlaceResults([]);
      return;
    }
    setSearchingPlaces(true);
    try {
      const results = await searchWorldwidePlaces(rawQuery, 6);
      setPlaceResults(results);
    } finally {
      setSearchingPlaces(false);
    }
  };

  const handleSendWorldwidePlace = async (place: WorldwidePlaceSuggestion) => {
    if (!roomKeyReady || sending || maintenanceBlocked) return;
    clearTypingSignal();
    setComposerError(null);
    setSending(true);
    try {
      const locText = buildEncryptedLocationMessageText({
        label: place.label,
        lat: place.lat,
        lng: place.lng,
      });
      await onSendMessage({
        kind: 'text',
        text: locText,
        replyToId: replyTo?.id,
      });
      setReplyTo(null);
      setPlaceSearchOpen(false);
      setPlaceQuery('');
      setPlaceResults([]);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to send selected place.');
    } finally {
      setSending(false);
    }
  };

  const handleRequestPeerLiveLocation = async () => {
    if (!roomKeyReady || sending || maintenanceBlocked) return;
    setSending(true);
    try {
      await onSendMessage({
        kind: 'text',
        text: '📍 Live Location Check-In: Please share your live location with me in this chat so we can track distance in real time.',
      });
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to send location request.');
    } finally {
      setSending(false);
    }
  };

  const handleSaveEditedMessage = async (messageId: string) => {
    if (!onEditMessage || !editingMessageText.trim() || savingMessageEdit) return;
    setSavingMessageEdit(true);
    setComposerError(null);
    try {
      await onEditMessage(messageId, editingMessageText.trim());
      setEditingMessageId(null);
      setEditingMessageText('');
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to save message edit.');
    } finally {
      setSavingMessageEdit(false);
    }
  };

  const handleTranslateMessage = async (msg: DecryptedMessage) => {
    if (!msg.text.trim() || msg.decryptionError) return;
    const existing = translatedMsgs[msg.id];
    if (existing && existing.targetLocale === readingLocale) {
      setTranslatedMsgs((prev) => ({
        ...prev,
        [msg.id]: { ...existing, showOriginal: !existing.showOriginal },
      }));
      return;
    }
    setTranslationError(null);
    setTranslatingMsgIds((prev) => ({ ...prev, [msg.id]: true }));
    try {
      const res = await translateSingleText({
        text: msg.text,
        targetLocale: readingLocale,
      });
      setTranslatedMsgs((prev) => ({
        ...prev,
        [msg.id]: {
          text: res.translatedText,
          detectedLang: res.detectedSourceLang,
          targetLocale: readingLocale,
          showOriginal: false,
        },
      }));
    } catch (err) {
      setTranslationError(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setTranslatingMsgIds((prev) => {
        const next = { ...prev };
        delete next[msg.id];
        return next;
      });
    }
  };

  const handleToggleAutoTranslateChat = () => {
    setAutoTranslateChat((prev) => {
      const next = !prev;
      saveChatTranslationPrefs({ autoTranslateChat: next });
      if (next) setShowTranslationBar(true);
      return next;
    });
  };

  const handleTranslateDraft = async (sendImmediately: boolean) => {
    const trimmed = text.trim();
    if (!trimmed || translatingDraft || sending) return;
    setComposerError(null);
    setTranslationError(null);
    setTranslatingDraft(true);
    try {
      const res = await translateSingleText({
        text: trimmed,
        targetLocale: composeTargetLocale,
      });
      const finalPayload = includeOriginalOnSend
        ? `${res.translatedText}\n\n(${trimmed})`
        : res.translatedText;

      if (sendImmediately && roomKeyReady && !maintenanceBlocked) {
        clearTypingSignal();
        setSending(true);
        try {
          await onSendMessage({
            kind: 'text',
            text: finalPayload,
            replyToId: replyTo?.id,
          });
          setText('');
          setReplyTo(null);
          setScheduleOpen(false);
        } finally {
          setSending(false);
        }
      } else {
        setText(finalPayload);
      }
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to translate draft.');
    } finally {
      setTranslatingDraft(false);
    }
  };

  const processSelectedFiles = async (files: File[]) => {
    if (files.length === 0 || !roomKeyReady || !mediaAllowed) return;
    setComposerError(null);

    if (files.length === 1) {
      const file = files[0];
      const safeName = (file.name || 'attachment').slice(0, 128);
      const isImageFile =
        file.type.startsWith('image/') ||
        /\.(jpe?g|png|webp|gif|bmp|avif|svg)$/i.test(file.name);
      const isVideoFile =
        file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name);
      setSending(true);
      try {
        if (isImageFile) {
          const compressed = await compressImageToFit(file, {
            maxDataUrlLength: imageQualityPreset === 'saver' ? 320000 : 1200000,
            maxDim: imageQualityPreset === 'saver' ? 960 : 1920,
            minDim: 320,
            initialQuality: imageQualityPreset === 'saver' ? 0.72 : 0.88,
            minQuality: 0.45,
          });
          setPendingAttachment({
            kind: 'image',
            dataUrl: compressed,
            mimeType: 'image/jpeg',
            name: safeName,
            size: compressed.length,
            isVideo: false,
          });
        } else {
          if (file.size > 3_500_000) {
            throw new Error(
              `"${safeName}" exceeds the 3.5 MB encrypted attachment limit.`
            );
          }
          const dataUrl = await readBlobAsDataUrl(file);
          if (dataUrl.length > 4_750_000) {
            throw new Error(
              `"${safeName}" exceeds the 4.75 MB encoded encrypted payload limit.`
            );
          }
          setPendingAttachment({
            kind: 'file',
            dataUrl,
            mimeType: (file.type || 'application/octet-stream').slice(0, 100),
            name: safeName,
            size: file.size,
            isVideo: isVideoFile,
          });
        }
      } catch (err) {
        setComposerError(
          err instanceof Error ? err.message : 'Failed to prepare encrypted attachment.'
        );
      } finally {
        setSending(false);
      }
      return;
    }

    setSending(true);
    try {
      for (const file of files.slice(0, 8)) {
        const safeName = (file.name || 'attachment').slice(0, 128);
        const isImageFile =
          file.type.startsWith('image/') ||
          /\.(jpe?g|png|webp|gif|bmp|avif|svg)$/i.test(file.name);
        if (isImageFile) {
          const compressed = await compressImageToFit(file, {
            maxDataUrlLength: imageQualityPreset === 'saver' ? 320000 : 1200000,
            maxDim: imageQualityPreset === 'saver' ? 960 : 1920,
            minDim: 320,
            initialQuality: imageQualityPreset === 'saver' ? 0.72 : 0.88,
            minQuality: 0.45,
          });
          await onSendMessage({
            kind: 'image',
            text: safeName,
            mediaDataUrl: compressed,
            mediaMimeType: 'image/jpeg',
            mediaName: safeName,
            mediaSize: compressed.length,
            replyToId: replyTo?.id,
          });
        } else {
          if (file.size > 3_500_000) {
            throw new Error(
              `"${safeName}" exceeds the 3.5 MB encrypted attachment limit.`
            );
          }
          const dataUrl = await readBlobAsDataUrl(file);
          if (dataUrl.length > 4_750_000) {
            throw new Error(
              `"${safeName}" exceeds the 4.75 MB encoded encrypted payload limit.`
            );
          }
          await onSendMessage({
            kind: 'file',
            text: safeName,
            mediaDataUrl: dataUrl,
            mediaMimeType: (file.type || 'application/octet-stream').slice(0, 100),
            mediaName: safeName,
            mediaSize: file.size,
            replyToId: replyTo?.id,
          });
        }
      }
      setReplyTo(null);
    } catch (err) {
      setComposerError(
        err instanceof Error ? err.message : 'Failed to attach encrypted media.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 8);
    e.target.value = '';
    await processSelectedFiles(files);
  };

  const handleComposerPaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    if (!roomKeyReady || !mediaAllowed || sending) return;
    const files: File[] = [];
    if (e.clipboardData?.files?.length) {
      for (let i = 0; i < e.clipboardData.files.length; i += 1) {
        const f = e.clipboardData.files[i];
        if (f) files.push(f);
      }
    } else if (e.clipboardData?.items?.length) {
      for (let i = 0; i < e.clipboardData.items.length; i += 1) {
        const item = e.clipboardData.items[i];
        if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      void processSelectedFiles(files);
    }
  };

  const handleMessagesScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distanceFromBottom < 180;
    setIsNearBottom(near);
    if (near) {
      setUnreadWhileScrolled(0);
    }
  };

  const startVoiceRecording = async () => {
    if (!mediaAllowed || recording) return;
    setComposerError(null);
    setPendingVoiceNote(null);
    cancelRecordingRef.current = false;
    previewOnStopRef.current = false;
    recordingPausedRef.current = false;
    setRecordingPaused(false);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setComposerError('Voice note recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;
      const audioCandidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const supportedAudioMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? audioCandidates.find((m) => MediaRecorder.isTypeSupported(m))
          : undefined;
      let recorder: MediaRecorder;
      try {
        recorder = supportedAudioMime
          ? new MediaRecorder(stream, { mimeType: supportedAudioMime, audioBitsPerSecond: 32000 })
          : new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
      } catch {
        recorder = new MediaRecorder(stream);
      }

      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recordingStreamRef.current === stream) {
          recordingStreamRef.current = null;
        }
        if (cancelRecordingRef.current) {
          audioChunksRef.current = [];
          return;
        }
        const resolvedMime = recorder.mimeType || supportedAudioMime || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: resolvedMime });
        if (blob.size < 200 || blob.size > 2_000_000) {
          setComposerError(
            blob.size > 2_000_000
              ? 'Voice note exceeded maximum 2 MB encrypted duration limit.'
              : 'Voice note was too short.'
          );
          return;
        }
        try {
          const dataUrl = await readBlobAsDataUrl(blob);
          if (dataUrl.length > 4_750_000) {
            throw new Error('Voice note exceeded encrypted message size limit.');
          }
          if (previewOnStopRef.current) {
            setPendingVoiceNote({
              dataUrl,
              mimeType: (blob.type || resolvedMime).slice(0, 100),
              size: blob.size,
              durationSec: Math.max(1, recordingSecondsRef.current),
            });
            return;
          }
          setSending(true);
          const ext = resolvedMime.includes('mp4') ? 'm4a' : resolvedMime.includes('ogg') ? 'ogg' : 'webm';
          await onSendMessage({
            kind: 'audio',
            text: `Voice note (${Math.max(1, recordingSecondsRef.current)}s)`,
            mediaDataUrl: dataUrl,
            mediaMimeType: (blob.type || resolvedMime).slice(0, 100),
            mediaName: `voice-note-${Date.now()}.${ext}`,
            mediaSize: blob.size,
            replyToId: replyTo?.id,
          });
          setReplyTo(null);
        } catch (err) {
          setComposerError(err instanceof Error ? err.message : 'Failed to process voice note.');
        } finally {
          setSending(false);
        }
      };

      recordingSecondsRef.current = 0;
      setRecordingSeconds(0);
      recorder.start(250);
      setRecording(true);
      recordTimerRef.current = window.setInterval(() => {
        if (!recordingPausedRef.current) {
          recordingSecondsRef.current += 1;
          setRecordingSeconds(recordingSecondsRef.current);
        }
      }, 1000);
    } catch {
      setComposerError('Microphone access is required to record encrypted voice notes.');
    }
  };

  const togglePauseVoiceRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state === 'inactive') return;
    if (rec.state === 'recording' && typeof rec.pause === 'function') {
      rec.pause();
      recordingPausedRef.current = true;
      setRecordingPaused(true);
    } else if (rec.state === 'paused' && typeof rec.resume === 'function') {
      rec.resume();
      recordingPausedRef.current = false;
      setRecordingPaused(false);
    }
  };

  const stopVoiceRecording = (mode: 'cancel' | 'send' | 'preview') => {
    cancelRecordingRef.current = mode === 'cancel';
    previewOnStopRef.current = mode === 'preview';
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    setRecording(false);
    setRecordingPaused(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const sendPendingVoiceNote = async () => {
    if (!pendingVoiceNote || !roomKeyReady || sending) return;
    setSending(true);
    setComposerError(null);
    try {
      const ext = pendingVoiceNote.mimeType.includes('mp4')
        ? 'm4a'
        : pendingVoiceNote.mimeType.includes('ogg')
        ? 'ogg'
        : 'webm';
      await onSendMessage({
        kind: 'audio',
        text: `Voice note (${pendingVoiceNote.durationSec}s)`,
        mediaDataUrl: pendingVoiceNote.dataUrl,
        mediaMimeType: pendingVoiceNote.mimeType,
        mediaName: `voice-note-${Date.now()}.${ext}`,
        mediaSize: pendingVoiceNote.size,
        replyToId: replyTo?.id,
      });
      setPendingVoiceNote(null);
      setReplyTo(null);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Failed to send voice note.');
    } finally {
      setSending(false);
    }
  };

  const messageMap = new Map(messages.map((m) => [m.id, m]));
  const activeMatchId = searchMatches[activeMatchIdx] || null;
  const activeLiveShares = liveShares.filter(
    (s) => s.status !== 'stopped' && s.expiresAtMs > liveNowMs
  );
  const myActiveLive = activeLiveShares.find((s) => s.uid === currentUserId) || null;
  const peerActiveLive = activeLiveShares.find((s) => s.uid !== currentUserId) || null;
  const mutualDistanceLabel = (() => {
    if (!myActiveLive || !peerActiveLive) return null;
    const km = computeHaversineKm(
      myActiveLive.lat,
      myActiveLive.lng,
      peerActiveLive.lat,
      peerActiveLive.lng
    );
    if (distanceUnit === 'mi') {
      const mi = km * 0.621371;
      return mi < 0.25 ? `${Math.round(mi * 5280)} ft` : `${mi.toFixed(mi < 10 ? 2 : 1)} mi`;
    }
    return km < 1 ? `${Math.max(1, Math.round(km * 1000))} m` : `${km.toFixed(km < 10 ? 2 : 1)} km`;
  })();

  const headerTargetUid =
    chat.type === 'direct'
      ? peerEntry?.uid || chat.memberUids.find((u) => u !== currentUserId)
      : chat.type === 'self'
      ? currentUserId
      : undefined;

  return (
    <section
      onClick={() => {
        if (selectedMessageMenu) setSelectedMessageMenu(null);
      }}
      onDragEnter={(e) => {
        if (!mediaAllowed || !roomKeyReady) return;
        if (Array.from(e.dataTransfer?.types || []).includes('Files')) {
          e.preventDefault();
          dragDepthRef.current += 1;
          setIsDraggingFile(true);
        }
      }}
      onDragOver={(e) => {
        if (!mediaAllowed || !roomKeyReady) return;
        if (Array.from(e.dataTransfer?.types || []).includes('Files')) {
          e.preventDefault();
        }
      }}
      onDragLeave={() => {
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) {
          setIsDraggingFile(false);
        }
      }}
      onDrop={(e) => {
        dragDepthRef.current = 0;
        setIsDraggingFile(false);
        if (!mediaAllowed || !roomKeyReady) return;
        const dropped = Array.from(e.dataTransfer?.files || []);
        if (dropped.length > 0) {
          e.preventDefault();
          void processSelectedFiles(dropped);
        }
      }}
      className="relative flex flex-1 flex-col h-full bg-slate-50 dark:bg-[#0B0F14] min-w-0"
    >
      {isDraggingFile && (
        <div className="absolute inset-0 z-40 bg-emerald-950/75 backdrop-blur-xs border-2 border-dashed border-emerald-400 m-3 rounded-2xl flex flex-col items-center justify-center p-6 text-center pointer-events-none">
          <div className="h-14 w-14 rounded-2xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center mb-3">
            <Upload className="h-7 w-7" />
          </div>
          <p className="text-base font-bold text-white">Drop photos, videos, or files to encrypt</p>
          <p className="mt-1 text-xs text-emerald-100/90">
            Single files preview before sending so you can caption or open Photo &amp; Video Studio
          </p>
        </div>
      )}
      {/* Chat Header (relative z-30 ensures backdrop-blur never traps dropdown below message stream) */}
      <header className="relative z-30 flex items-center justify-between gap-2 sm:gap-3 px-3 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBackMobile}
            aria-label="Back to chats"
            className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (headerTargetUid && onOpenUserProfile) {
                onOpenUserProfile(headerTargetUid);
              }
            }}
            disabled={!headerTargetUid || !onOpenUserProfile}
            title={headerTargetUid ? `View ${chat.title}'s profile` : undefined}
            className="flex items-center gap-2.5 min-w-0 text-left rounded-xl px-1.5 py-1 -ml-1 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors cursor-pointer disabled:cursor-default disabled:hover:bg-transparent"
          >
            <ProfileAvatar
              avatarDataUrl={peerEntry?.avatarDataUrl}
              photoURL={peerEntry?.photoURL}
              displayName={chat.title}
              className="h-9 w-9 rounded-full border border-slate-200 dark:border-slate-700 shrink-0"
              textClassName="text-xs font-semibold"
              iconClassName="h-4 w-4"
              emojiClassName="text-base leading-none"
              fallbackBgClassName="bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                  {chat.title}
                </h2>
                {peerEntry?.username && (
                  <span className="hidden sm:inline text-xs font-mono text-emerald-600 dark:text-emerald-400 truncate">
                    @{peerEntry.username}
                  </span>
                )}
              </div>
              {typingLabel ? (
                <p
                  aria-live="polite"
                  className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 truncate"
                >
                  <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
                    {[0, 0.14, 0.28].map((delay, i) => (
                      <motion.span
                        key={i}
                        animate={{ y: [0, -3, 0], opacity: [0.5, 1, 0.5] }}
                        transition={{ duration: 0.75, repeat: Infinity, delay }}
                        className="h-1.5 w-1.5 rounded-full bg-emerald-500"
                      />
                    ))}
                  </span>
                  <span className="truncate">{typingLabel}</span>
                </p>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
                  <Lock className="h-3 w-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>End-to-end encrypted</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {peerOnlineStatusLabel ? (
                      <span className="capitalize text-emerald-600 dark:text-emerald-400 font-medium">
                        {peerOnlineStatusLabel}
                      </span>
                    ) : chat.type === 'self' ? (
                      'Synced to your devices'
                    ) : (
                      `${chat.memberUids.length} participant${chat.memberUids.length === 1 ? '' : 's'}`
                    )}
                  </span>
                </p>
              )}
            </div>
          </button>

          {(chat.disappearingTimerSec || 0) > 0 && (
            <button
              type="button"
              onClick={() => onUpdateDisappearingTimer && setDisappearingPickerOpen((prev) => !prev)}
              disabled={!onUpdateDisappearingTimer}
              title={`Disappearing messages enabled (${formatDisappearingTimerShort(chat.disappearingTimerSec)})`}
              className="hidden sm:inline-flex items-center gap-1 min-h-[28px] px-2 rounded-lg border border-amber-500/35 bg-amber-500/10 text-[11px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 transition-colors shrink-0 cursor-pointer disabled:cursor-default"
            >
              <Clock className="h-3 w-3 shrink-0" />
              <span>{formatDisappearingTimerShort(chat.disappearingTimerSec)}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onStartLiveLocation && (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              type="button"
              disabled={maintenanceBlocked}
              onClick={() => setShowLiveLocationModal(true)}
              aria-label="Live Mutual Location Tracker"
              title="Share & track live location (1 min – 24 hours max)"
              className={`min-h-[44px] min-w-[44px] sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-40 ${
                activeLiveShares.length > 0
                  ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Navigation
                className={`h-4 w-4 ${activeLiveShares.length > 0 ? 'animate-pulse text-emerald-500' : ''}`}
              />
              <span className="hidden xl:inline">
                {activeLiveShares.length > 0 ? `Live (${activeLiveShares.length})` : 'Live'}
              </span>
            </motion.button>
          )}

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={() => setShowTranslationBar((prev) => !prev)}
            aria-label={t('languageAndTranslation')}
            title={t('chatInAnyLanguageHint')}
            className={`min-h-[44px] min-w-[44px] sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              autoTranslateChat || showTranslationBar
                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Languages className="h-4 w-4" />
            <span className="hidden xl:inline">{t('translate')}</span>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            disabled={!voiceAllowed}
            onClick={() => onStartCall(chat, 'voice')}
            aria-label={chat.type === 'self' ? 'Test microphone and audio' : 'Start voice call'}
            title={
              !voiceAllowed
                ? 'Voice calls disabled by workspace policy'
                : chat.type === 'self'
                ? 'Mic & Audio Check'
                : 'Start Encrypted Voice Call'
            }
            className="min-h-[44px] min-w-[44px] sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
          >
            <Phone className="h-4 w-4" />
            <span className="hidden lg:inline">
              {chat.type === 'self' ? 'Voice Check' : t('voice')}
            </span>
          </motion.button>

          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            disabled={!videoAllowed}
            onClick={() => onStartCall(chat, 'video')}
            aria-label={chat.type === 'self' ? 'Test camera and video' : 'Start video call'}
            title={
              !videoAllowed
                ? 'Video calls disabled by workspace policy'
                : chat.type === 'self'
                ? 'Camera & Video Preview'
                : 'Start Encrypted Video Call'
            }
            className="min-h-[44px] min-w-[44px] sm:px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap cursor-pointer"
          >
            <Video className="h-4 w-4" />
            <span className="hidden lg:inline">
              {chat.type === 'self' ? 'Cam Check' : t('video')}
            </span>
          </motion.button>

          <ActionMenu
            ariaLabel="Conversation tools and options"
            title="Translation, Wallpaper, Search, Smart Replies & Safety"
            items={[
              {
                id: 'auto-translate-chat',
                label: t('autoTranslateChat'),
                sublabel: autoTranslateChat
                  ? `Translating messages to ${
                      getLocaleOption(readingLocale)?.nativeName || readingLocale
                    }`
                  : 'Tap to translate incoming messages automatically',
                icon: <Languages className="h-4 w-4 text-emerald-500" />,
                toggleValue: autoTranslateChat,
                onSelect: handleToggleAutoTranslateChat,
              },
              {
                id: 'reading-language',
                label: t('readingLanguage'),
                sublabel: getLocaleOption(readingLocale)?.nativeName || readingLocale,
                icon: <Globe className="h-4 w-4 text-sky-500" />,
                onSelect: () => setTranslationPickerMode('reading'),
              },
              {
                id: 'compose-translate-toggle',
                label: t('writeInLanguageSendTranslated'),
                sublabel: composeTranslateOpen
                  ? `Sending in ${
                      getLocaleOption(composeTargetLocale)?.nativeName || composeTargetLocale
                    }`
                  : 'Write in your language, send in theirs',
                icon: <Languages className="h-4 w-4 text-amber-500" />,
                toggleValue: composeTranslateOpen,
                onSelect: () => setComposeTranslateOpen((prev) => !prev),
              },
              {
                id: 'chat-wallpaper',
                label: 'Chat Wallpaper & Theme',
                sublabel: wallpaperResolved.presetLabel,
                icon: <Palette className="h-4 w-4 text-emerald-500" />,
                onSelect: onOpenChatCustomization,
              },
              ...(onOpenUniversalSearch
                ? [
                    {
                      id: 'universal-search',
                      label: 'Universal Search & Explore (⌘K)',
                      sublabel: 'Find chats, people, pages, groups, posts & places',
                      icon: <Sparkles className="h-4 w-4 text-emerald-500" />,
                      onSelect: onOpenUniversalSearch,
                    } as ActionMenuItem,
                  ]
                : []),
              {
                id: 'search-messages',
                label: searchOpen ? 'Close Message Search' : 'Search Messages',
                sublabel: 'Find text or filenames in chat',
                icon: <Search className="h-4 w-4 text-emerald-500" />,
                onSelect: () => setSearchOpen((prev) => !prev),
              },
              ...(onStartLiveLocation
                ? [
                    {
                      id: 'live-location-tracker',
                      label: 'Live Mutual Location (1m – 24h)',
                      sublabel:
                        activeLiveShares.length > 0
                          ? `${activeLiveShares.length} active tracker(s) · Open Radar & Map`
                          : 'Track distance, updates & duration',
                      icon: <Navigation className="h-4 w-4 text-emerald-500" />,
                      onSelect: () => setShowLiveLocationModal(true),
                    } as ActionMenuItem,
                  ]
                : []),
              {
                id: 'share-gps-exact',
                label: 'Send Live GPS Location',
                sublabel: 'End-to-end encrypted pin',
                icon: <LocateFixed className="h-4 w-4 text-emerald-500" />,
                disabled: !roomKeyReady || sending || maintenanceBlocked,
                onSelect: () => void handleSendGpsLocation(false),
              },
              {
                id: 'share-gps-city',
                label: 'Send City-Level Area (~10km)',
                sublabel: 'Approximate privacy-safe GPS',
                icon: <MapPin className="h-4 w-4 text-sky-500" />,
                disabled: !roomKeyReady || sending || maintenanceBlocked,
                onSelect: () => void handleSendGpsLocation(true),
              },
              {
                id: 'search-worldwide-place',
                label: placeSearchOpen ? 'Close Worldwide Place Search' : 'Search & Send Global Place',
                sublabel: 'Any country, island, state, village or city',
                icon: <Globe className="h-4 w-4 text-emerald-500" />,
                disabled: !roomKeyReady || sending || maintenanceBlocked,
                onSelect: () => setPlaceSearchOpen((prev) => !prev),
              },
              ...(onToggleSmartReplies
                ? [
                    {
                      id: 'toggle-smart-replies',
                      label: 'Smart Reply Suggestions',
                      sublabel: showSmartReplies ? 'Shown above composer' : 'Hidden',
                      icon: <Sparkles className="h-4 w-4 text-emerald-500" />,
                      toggleValue: showSmartReplies,
                      onSelect: onToggleSmartReplies,
                    } as ActionMenuItem,
                  ]
                : []),
              ...(headerTargetUid && onOpenUserProfile
                ? [
                    {
                      id: 'view-profile',
                      label: 'View Profile Card',
                      sublabel: 'Wall cover, bio & follow options',
                      icon: <UserIcon className="h-4 w-4 text-sky-500" />,
                      onSelect: () => onOpenUserProfile(headerTargetUid),
                    } as ActionMenuItem,
                  ]
                : []),
              ...(onToggleArchiveChat
                ? [
                    {
                      id: 'archive-chat',
                      label: isChatArchived ? 'Unarchive Conversation' : 'Archive Conversation',
                      sublabel: isChatArchived ? 'Return to main inbox' : 'Move to archived tab',
                      icon: isChatArchived ? (
                        <ArchiveRestore className="h-4 w-4 text-emerald-500" />
                      ) : (
                        <Archive className="h-4 w-4 text-slate-500" />
                      ),
                      onSelect: onToggleArchiveChat,
                    } as ActionMenuItem,
                  ]
                : []),
              {
                id: 'verify-safety',
                label: 'Verify Safety Numbers',
                sublabel: 'Compare E2EE key fingerprints',
                icon: <ShieldCheck className="h-4 w-4 text-emerald-500" />,
                onSelect: onOpenSafetyModal,
              },
              ...(onUpdateDisappearingTimer
                ? [
                    {
                      id: 'disappearing-messages',
                      label: 'Disappearing Messages',
                      sublabel:
                        (chat.disappearingTimerSec || 0) > 0
                          ? `Auto-delete after ${
                              DISAPPEARING_TIMER_OPTIONS.find(
                                (o) => o.sec === chat.disappearingTimerSec
                              )?.label || formatDisappearingTimerShort(chat.disappearingTimerSec)
                            }`
                          : 'Off · Messages persist until deleted',
                      icon: <Clock className="h-4 w-4 text-amber-500" />,
                      badgeText:
                        (chat.disappearingTimerSec || 0) > 0
                          ? formatDisappearingTimerShort(chat.disappearingTimerSec)
                          : undefined,
                      onSelect: () => setDisappearingPickerOpen((prev) => !prev),
                    } as ActionMenuItem,
                  ]
                : []),
              ...(onOpenDemoAiCall
                ? [
                    {
                      id: 'demo-ai-voice-test',
                      label: 'Demo AI Voice Call Test',
                      sublabel: 'Test mic, echo, voice note & AI reply',
                      icon: <Bot className="h-4 w-4 text-emerald-500" />,
                      onSelect: () => onOpenDemoAiCall('voice'),
                    } as ActionMenuItem,
                    {
                      id: 'demo-ai-video-test',
                      label: 'Demo AI Video Call Test',
                      sublabel: 'Test camera frame & WebRTC call',
                      icon: <Video className="h-4 w-4 text-sky-500" />,
                      onSelect: () => onOpenDemoAiCall('video'),
                    } as ActionMenuItem,
                  ]
                : []),
              ...(onOpenScheduledMessages
                ? [
                    {
                      id: 'scheduled-messages',
                      label: 'Scheduled Messages',
                      sublabel: 'Manage timed E2EE deliveries',
                      icon: <CalendarClock className="h-4 w-4 text-emerald-500" />,
                      badgeText:
                        pendingScheduledCount > 0 ? String(pendingScheduledCount) : undefined,
                      onSelect: onOpenScheduledMessages,
                    } as ActionMenuItem,
                  ]
                : []),
              ...(chat.type === 'direct' && headerTargetUid && onReportTarget
                ? [
                    {
                      id: 'report-peer',
                      label: `Report ${peerEntry?.displayName || chat.title}`,
                      sublabel: 'Report abuse, spam or safety issue',
                      icon: <Flag className="h-4 w-4 text-rose-500" />,
                      danger: true,
                      onSelect: () =>
                        onReportTarget({
                          targetType: 'user',
                          targetId: headerTargetUid,
                          targetTitle: peerEntry?.displayName || chat.title,
                          targetOwnerId: headerTargetUid,
                          targetOwnerName: peerEntry?.displayName || chat.title,
                        }),
                    } as ActionMenuItem,
                  ]
                : []),
              ...(chat.type === 'direct' && (onBlockPeer || onUnblockPeer)
                ? [
                    {
                      id: 'block-toggle-peer',
                      label: isPeerBlocked
                        ? `Unblock ${peerEntry?.displayName || chat.title}`
                        : `Block ${peerEntry?.displayName || chat.title}`,
                      sublabel: isPeerBlocked
                        ? 'Resume DMs, calls & posts'
                        : 'Stop messages, calls & hide posts',
                      icon: <Ban className={`h-4 w-4 ${isPeerBlocked ? 'text-emerald-500' : 'text-rose-500'}`} />,
                      danger: !isPeerBlocked,
                      onSelect: () => (isPeerBlocked ? onUnblockPeer?.() : onBlockPeer?.()),
                    } as ActionMenuItem,
                  ]
                : []),
              ...(onClearChatHistory
                ? [
                    {
                      id: 'clear-chat-history',
                      label: 'Clear Chat History',
                      sublabel: 'Clear view or delete sent messages',
                      icon: <Eraser className="h-4 w-4 text-amber-500" />,
                      onSelect: () => setClearHistoryModalOpen(true),
                    } as ActionMenuItem,
                  ]
                : []),
              ...(onDeleteOrLeaveChat
                ? [
                    {
                      id: 'delete-or-leave-chat',
                      label:
                        chat.type === 'self'
                          ? 'Purge All Saved Notes'
                          : chat.type === 'group' && chat.createdBy !== currentUserId
                          ? 'Leave Group Chat'
                          : 'Delete Chat Forever',
                      sublabel: 'Remove conversation & encrypted messages',
                      icon: <Trash2 className="h-4 w-4 text-rose-500" />,
                      danger: true,
                      onSelect: () => setClearHistoryModalOpen(true),
                    } as ActionMenuItem,
                  ]
                : []),
            ]}
            trigger={<MoreVertical className="h-4 w-4" />}
            triggerClassName="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          />
        </div>
      </header>

      {/* Active Mutual Live Location Tracker Banner */}
      {activeLiveShares.length > 0 && (
        <div className="px-3 sm:px-5 py-2 bg-emerald-500/10 border-b border-emerald-500/25 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setShowLiveLocationModal(true)}
            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
          >
            <Radio className="h-4 w-4 text-emerald-600 dark:text-emerald-400 animate-pulse shrink-0" />
            <div className="min-w-0">
              <span className="font-semibold text-emerald-800 dark:text-emerald-200">
                Live Location ({activeLiveShares.length} active)
              </span>
              {mutualDistanceLabel && (
                <span className="ml-2 font-mono font-semibold text-sky-700 dark:text-sky-300">
                  · {mutualDistanceLabel} apart
                </span>
              )}
              <span className="ml-2 text-slate-600 dark:text-slate-300 truncate">
                {activeLiveShares
                  .map((s) => {
                    const remMin = Math.max(1, Math.ceil((s.expiresAtMs - liveNowMs) / 60_000));
                    return `${s.uid === currentUserId ? 'You' : s.displayName.split(' ')[0]} (${s.updatesCount}×, ${remMin}m left)`;
                  })
                  .join(' · ')}
              </span>
            </div>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowLiveLocationModal(true)}
              className="min-h-[30px] px-2.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold hover:bg-emerald-500 cursor-pointer"
            >
              Open Map &amp; Radar
            </button>
            {myActiveLive && onStopLiveLocation && (
              <button
                type="button"
                onClick={() => void onStopLiveLocation()}
                className="min-h-[30px] px-2.5 rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-[11px] font-semibold cursor-pointer"
              >
                Stop
              </button>
            )}
          </div>
        </div>
      )}

      {/* Expandable Live Chat Translation Bar */}
      <AnimatePresence>
        {(showTranslationBar || autoTranslateChat) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16 }}
            className="overflow-hidden border-b border-slate-200 dark:border-slate-800 bg-emerald-50/80 dark:bg-[#101A1F] shrink-0"
          >
            <div className="px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <Languages className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <button
                  type="button"
                  onClick={handleToggleAutoTranslateChat}
                  aria-pressed={autoTranslateChat}
                  className={`min-h-[32px] px-2.5 rounded-lg border font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    autoTranslateChat
                      ? 'border-emerald-500 bg-emerald-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151D28] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span>{t('autoTranslateChat')}:</span>
                  <span>{autoTranslateChat ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTranslationPickerMode('reading')}
                  className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151D28] text-slate-700 dark:text-slate-200 hover:border-emerald-500/60 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Globe className="h-3.5 w-3.5 text-sky-500" />
                  <span>
                    {t('readingLanguage')}:{' '}
                    <strong>{getLocaleOption(readingLocale)?.nativeName || readingLocale}</strong>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setComposeTranslateOpen((prev) => !prev)}
                  className={`min-h-[32px] px-2.5 rounded-lg border font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                    composeTranslateOpen
                      ? 'border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151D28] text-slate-700 dark:text-slate-200 hover:border-emerald-500/60'
                  }`}
                >
                  <span>{t('writeInLanguageSendTranslated')}</span>
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {translationError && (
                  <span className="text-[11px] text-rose-600 dark:text-rose-400">
                    {translationError}
                  </span>
                )}
                {showTranslationBar && (
                  <button
                    type="button"
                    onClick={() => setShowTranslationBar(false)}
                    aria-label="Hide translation bar"
                    className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Disappearing Messages Timer Picker Bar */}
      <AnimatePresence>
        {disappearingPickerOpen && onUpdateDisappearingTimer && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16 }}
            className="overflow-hidden border-b border-slate-200 dark:border-slate-800 bg-amber-50/85 dark:bg-[#191611] shrink-0"
          >
            <div className="px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-amber-900 dark:text-amber-100">
                    Disappearing Messages
                  </p>
                  <p className="text-[11px] text-amber-800/80 dark:text-amber-200/75 truncate">
                    New encrypted messages in this chat automatically expire and purge
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {DISAPPEARING_TIMER_OPTIONS.map((opt) => {
                  const selected = (chat.disappearingTimerSec || 0) === opt.sec;
                  return (
                    <button
                      key={opt.sec}
                      type="button"
                      disabled={savingDisappearingTimer}
                      onClick={async () => {
                        setSavingDisappearingTimer(true);
                        try {
                          await onUpdateDisappearingTimer(opt.sec);
                        } catch (err) {
                          setComposerError(
                            err instanceof Error
                              ? err.message
                              : 'Unable to update disappearing timer.'
                          );
                        } finally {
                          setSavingDisappearingTimer(false);
                        }
                      }}
                      className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                        selected
                          ? 'border-amber-600 bg-amber-600 text-white'
                          : 'border-amber-500/30 bg-white dark:bg-[#111720] text-slate-700 dark:text-slate-200 hover:border-amber-500'
                      }`}
                    >
                      {opt.shortLabel}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setDisappearingPickerOpen(false)}
                  aria-label="Close disappearing timer bar"
                  className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expandable In-Chat Message Search Bar */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18 }}
            className="overflow-hidden border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#131A24]"
          >
            <div className="px-3 sm:px-5 py-2.5 flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      stepSearchMatch(e.shiftKey ? -1 : 1);
                    } else if (e.key === 'Escape') {
                      setSearchOpen(false);
                      setSearchQuery('');
                    }
                  }}
                  placeholder="Search decrypted messages in this chat..."
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E141C] pl-9 pr-3 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                />
              </div>

              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400 shrink-0 min-w-[46px] text-center">
                {searchQuery.trim()
                  ? searchMatches.length > 0
                    ? `${activeMatchIdx + 1}/${searchMatches.length}`
                    : '0/0'
                  : ''}
              </span>

              <button
                type="button"
                disabled={searchMatches.length === 0}
                onClick={() => stepSearchMatch(-1)}
                aria-label="Previous search match"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <ChevronUp className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={searchMatches.length === 0}
                onClick={() => stepSearchMatch(1)}
                aria-label="Next search match"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery('');
                }}
                aria-label="Close search"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Maintenance Mode Notice */}
      {workspaceSettings.maintenanceMode && (
        <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-center gap-2 text-xs text-amber-700 dark:text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="truncate">
            {workspaceSettings.maintenanceNotice ||
              'Workspace is currently in maintenance mode. Outbound messaging is paused.'}
          </span>
        </div>
      )}

      {/* Blocked User Safety Banner */}
      {directPeerBlocked && (
        <div className="px-4 py-2.5 bg-rose-500/10 border-b border-rose-500/25 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2 min-w-0">
            <Ban className="h-4 w-4 shrink-0" />
            <span className="truncate">
              You blocked {peerEntry?.displayName || chat.title}. Outbound messages & calls are paused.
            </span>
          </div>
          {onUnblockPeer && (
            <button
              type="button"
              onClick={onUnblockPeer}
              className="min-h-[32px] px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer shrink-0"
            >
              Unblock User
            </button>
          )}
        </div>
      )}

      {/* Sticky Pinned Message Banner (Per-Device Encrypted Pointer) */}
      {pinnedMsgId && messageMap.get(pinnedMsgId) && (
        <div className="px-3 sm:px-5 py-2 bg-emerald-500/10 border-b border-emerald-500/20 flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() => scrollToMessage(pinnedMsgId)}
            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
          >
            <Pin className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                Pinned · {messageMap.get(pinnedMsgId)?.senderName}:{' '}
              </span>
              <span className="text-slate-700 dark:text-slate-200 truncate">
                {messageMap.get(pinnedMsgId)?.text}
              </span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => handleTogglePinMessage(pinnedMsgId)}
            aria-label="Unpin message"
            className="text-slate-500 hover:text-rose-500 p-1 cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Message Stream with Custom Per-Chat Wallpaper */}
      <div
        style={wallpaperResolved.backgroundStyle}
        className="relative flex-1 overflow-hidden flex flex-col"
      >
        {wallpaperResolved.hasCustomWallpaper && (
          <div
            style={wallpaperResolved.dimLayerStyle}
            className="absolute inset-0 pointer-events-none"
          />
        )}

        <div
          ref={scrollContainerRef}
          onScroll={handleMessagesScroll}
          className={`relative z-10 flex-1 overflow-y-auto px-3 sm:px-6 py-4 ${
            bubbleStyle === 'compact' ? 'space-y-2' : 'space-y-3'
          }`}
        >
          <div className="mx-auto max-w-md rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#131922]/85 backdrop-blur-md px-4 py-2.5 text-center text-xs text-slate-700 dark:text-slate-300 shadow-xs">
            Messages, voice notes, reactions, and shared files in this chat are encrypted with
            AES-256-GCM before leaving your device.
          </div>

          {!roomKeyReady && (
            <div className="mx-auto max-w-md rounded-xl border border-amber-500/30 bg-amber-500/15 backdrop-blur-md px-4 py-3 text-center text-xs text-amber-800 dark:text-amber-200">
              Unwrapping chat encryption key on this device...
            </div>
          )}

          {hasMoreMessages && onLoadMoreMessages && (
            <div className="flex justify-center pb-1">
              <button
                type="button"
                disabled={loadingOlderMessages}
                onClick={onLoadMoreMessages}
                className="min-h-[34px] px-4 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/90 dark:bg-[#131922]/90 backdrop-blur-md text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:border-emerald-500/60 disabled:opacity-50 cursor-pointer shadow-xs"
              >
                {loadingOlderMessages ? 'Loading older messages...' : 'Load Older Messages'}
              </button>
            </div>
          )}

          {messages.map((msg, index) => {
            const isMine = msg.senderId === currentUserId;
            const replied = msg.replyToId ? messageMap.get(msg.replyToId) : undefined;
            const prevMsg = index > 0 ? messages[index - 1] : null;
            const showDayDivider =
              !prevMsg ||
              new Date(prevMsg.createdAtMs).toDateString() !==
                new Date(msg.createdAtMs).toDateString();

            const reactionEntries = msg.reactions
              ? Object.entries(msg.reactions).filter(([, uids]) => uids && uids.length > 0)
              : [];
            const isMenuSelected = selectedMessageMenu?.msg.id === msg.id;
            const isHighlighted =
              highlightedMsgId === msg.id || activeMatchId === msg.id || isMenuSelected;
            const swipeOffset = swipeReplyState?.msgId === msg.id ? swipeReplyState.offsetX : 0;

            return (
              <React.Fragment key={msg.id}>
                {showDayDivider && (
                  <div className="flex justify-center py-1">
                    <span className="rounded-lg bg-white/85 dark:bg-[#131922]/85 backdrop-blur-md border border-slate-200/70 dark:border-slate-800/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 font-mono tabular-nums shadow-xs">
                      {formatDayDivider(msg.createdAtMs, locale)}
                    </span>
                  </div>
                )}

                <div
                  ref={(el) => {
                    messageRefs.current[msg.id] = el;
                  }}
                  onTouchStart={(e) => {
                    if (e.touches.length !== 1) return;
                    touchSwipeRef.current = {
                      msgId: msg.id,
                      startX: e.touches[0].clientX,
                      startY: e.touches[0].clientY,
                    };
                  }}
                  onTouchMove={(e) => {
                    const active = touchSwipeRef.current;
                    if (!active || active.msgId !== msg.id || e.touches.length !== 1) return;
                    const dx = e.touches[0].clientX - active.startX;
                    const dy = e.touches[0].clientY - active.startY;
                    if (dx > 12 && dx > Math.abs(dy) * 1.4) {
                      setSwipeReplyState({
                        msgId: msg.id,
                        offsetX: Math.min(72, Math.round(dx * 0.7)),
                      });
                    }
                  }}
                  onTouchEnd={() => {
                    if (swipeReplyState?.msgId === msg.id && swipeReplyState.offsetX >= 38) {
                      activateReply(msg);
                    }
                    touchSwipeRef.current = null;
                    setSwipeReplyState(null);
                  }}
                  onTouchCancel={() => {
                    touchSwipeRef.current = null;
                    setSwipeReplyState(null);
                  }}
                  style={
                    swipeOffset > 0
                      ? { transform: `translateX(${swipeOffset}px)`, transition: 'none' }
                      : { transition: 'transform 160ms ease-out' }
                  }
                  className={`group relative flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  {swipeOffset > 14 && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-7 h-7 w-7 rounded-full bg-emerald-500/20 text-emerald-500 flex items-center justify-center"
                    >
                      <Reply className="h-3.5 w-3.5" />
                    </span>
                  )}
                  <div
                    onClick={(e) => handleMessageBubbleClick(e, msg)}
                    onContextMenu={(e) => handleMessageBubbleContextMenu(e, msg)}
                    className={`relative max-w-[85%] sm:max-w-[70%] ${bubbleRadiusClass} ${bubblePaddingClass} shadow-xs transition-shadow ${
                      editingMessageId === msg.id ? '' : 'cursor-pointer'
                    } ${
                      isMine
                        ? 'bg-emerald-600 text-white rounded-br-sm'
                        : 'bg-white/95 dark:bg-[#151D28]/95 backdrop-blur-xs text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-bl-sm'
                    } ${
                      isMenuSelected
                        ? 'ring-2 ring-emerald-400 ring-offset-2 dark:ring-offset-[#0B0F14]'
                        : isHighlighted
                        ? 'ring-2 ring-amber-400 ring-offset-2 dark:ring-offset-[#0B0F14]'
                        : ''
                    }`}
                  >
                    {editingMessageId !== msg.id && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openMessageOptionsMenu(msg, e.currentTarget.parentElement);
                        }}
                        aria-label="Message options"
                        title="Message options"
                        className={`hidden sm:flex absolute top-1.5 right-1.5 z-10 h-6 w-6 items-center justify-center rounded-full opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity cursor-pointer shadow-xs ${
                          isMine
                            ? 'bg-emerald-700/90 text-white hover:bg-emerald-800'
                            : 'bg-slate-100/95 dark:bg-[#1E2736]/95 text-slate-600 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700'
                        }`}
                      >
                        <ChevronDown className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <DoubleTapHeartBurst visible={doubleTapMsgId === msg.id} />
                    {msg.forwarded && (
                      <p
                        className={`mb-1 flex items-center gap-1 text-[11px] italic ${
                          isMine ? 'text-emerald-100/85' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <Forward className="h-3 w-3 shrink-0" />
                        <span>Forwarded</span>
                      </p>
                    )}

                    {!isMine && chat.type === 'group' && (
                      <button
                        type="button"
                        onClick={() => onOpenUserProfile?.(msg.senderId)}
                        disabled={!onOpenUserProfile}
                        className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mb-1 hover:underline cursor-pointer disabled:cursor-default block text-left"
                      >
                        {msg.senderName}
                      </button>
                    )}

                    {replied && (
                      <button
                        type="button"
                        onClick={() => scrollToMessage(replied.id)}
                        className={`w-full text-left mb-2 rounded-lg px-2.5 py-1.5 text-xs border transition-opacity hover:opacity-90 cursor-pointer ${
                          isMine
                            ? 'bg-emerald-700/60 border-emerald-400/30 text-emerald-50'
                            : 'bg-slate-100 dark:bg-[#0E131B] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <p className="font-semibold text-[11px]">{replied.senderName}</p>
                        <p dir="auto" className="truncate">
                          {replied.text}
                        </p>
                      </button>
                    )}

                    {msg.kind !== 'text' &&
                      !msg.mediaDataUrl &&
                      !msg.decryptionError &&
                      (msg.chunkCount || 0) > 0 && (
                        <div
                          className={`mb-1.5 rounded-xl px-3 py-2 text-xs border ${
                            isMine
                              ? 'bg-emerald-700/45 border-emerald-400/30 text-emerald-50'
                              : 'bg-slate-100 dark:bg-[#0E131B] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Decrypting {msg.chunkCount} encrypted media chunks...
                        </div>
                      )}

                    {msg.kind === 'image' && msg.mediaDataUrl && (() => {
                      const safeImgSrc = sanitizeSafeImageSrc(msg.mediaDataUrl);
                      if (!safeImgSrc) return null;
                      return (
                        <div className="mb-1.5 space-y-1.5">
                          <button
                            type="button"
                            onClick={() => setLightboxImage(safeImgSrc)}
                            className="block overflow-hidden rounded-xl cursor-pointer"
                          >
                            <img
                              src={safeImgSrc}
                              alt={msg.mediaName || 'Encrypted shared photo'}
                              referrerPolicy="no-referrer"
                              className="max-h-64 w-auto object-cover rounded-xl"
                            />
                          </button>
                          {msg.text &&
                            msg.text.trim() !== (msg.mediaName || '').trim() && (
                              <p
                                dir="auto"
                                className="whitespace-pre-wrap break-words leading-relaxed"
                              >
                                {renderRichMessageText(msg.text, searchQuery, isMine)}
                              </p>
                            )}
                        </div>
                      );
                    })()}

                    {msg.kind === 'audio' && msg.mediaDataUrl && (
                      <VoiceMessagePlayer
                        src={msg.mediaDataUrl}
                        isMine={isMine}
                        mediaName={msg.mediaName}
                        languageName={getLocaleOption(readingLocale)?.englishName}
                      />
                    )}

                    {msg.kind === 'file' && msg.mediaDataUrl && (
                      <div className="mb-1.5 space-y-1.5">
                        {msg.mediaMimeType?.startsWith('video/') && (
                          <video
                            controls
                            playsInline
                            preload="metadata"
                            src={msg.mediaDataUrl}
                            className="max-h-64 w-full rounded-xl bg-black object-contain"
                          />
                        )}
                        <a
                          href={msg.mediaDataUrl}
                          download={msg.mediaName || 'encrypted-attachment'}
                          className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium border ${
                            isMine
                              ? 'bg-emerald-700/50 border-emerald-400/30 text-white hover:bg-emerald-700'
                              : 'bg-slate-100 dark:bg-[#0E131B] border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {msg.mediaMimeType?.startsWith('video/') ? (
                            <Video className="h-4 w-4 shrink-0" />
                          ) : (
                            <FileText className="h-4 w-4 shrink-0" />
                          )}
                          <span className="truncate flex-1">
                            {renderHighlightedText(msg.mediaName || 'Attachment', searchQuery)}
                          </span>
                          <span className="font-mono text-[11px] opacity-80">
                            {formatBytes(msg.mediaSize)}
                          </span>
                          <Download className="h-3.5 w-3.5 shrink-0" />
                        </a>
                        {msg.text &&
                          msg.text.trim() !== (msg.mediaName || '').trim() && (
                            <p
                              dir="auto"
                              className="whitespace-pre-wrap break-words leading-relaxed"
                            >
                              {renderRichMessageText(msg.text, searchQuery, isMine)}
                            </p>
                          )}
                      </div>
                    )}

                    {(msg.kind === 'text' || msg.decryptionError) && (() => {
                      const sharedLoc =
                        msg.kind === 'text' && !msg.decryptionError
                          ? parseSharedLocationText(msg.text)
                          : null;
                      if (sharedLoc) {
                        const mapUrl =
                          sanitizeSafeExternalUrl(buildOsmMapUrl(sharedLoc.lat, sharedLoc.lng)) ||
                          '#';
                        return (
                          <div
                            className={`rounded-xl border p-2.5 space-y-2 ${
                              isMine
                                ? 'bg-emerald-700/55 border-emerald-400/35 text-white'
                                : 'bg-slate-50 dark:bg-[#0E141C] border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            <div className="flex items-start gap-2">
                              <MapPin
                                className={`h-4 w-4 shrink-0 mt-0.5 ${
                                  isMine ? 'text-emerald-200' : 'text-emerald-500'
                                }`}
                              />
                              <div className="min-w-0">
                                <p className="text-xs font-bold leading-snug">
                                  {renderHighlightedText(sharedLoc.label, searchQuery)}
                                </p>
                                <p
                                  className={`font-mono text-[11px] tabular-nums mt-0.5 ${
                                    isMine
                                      ? 'text-emerald-100/85'
                                      : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  {sharedLoc.lat.toFixed(4)}, {sharedLoc.lng.toFixed(4)}
                                  {sharedLoc.accuracyMeters
                                    ? ` · ±${sharedLoc.accuracyMeters}m`
                                    : ''}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <a
                                href={mapUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 ${
                                  isMine
                                    ? 'bg-white text-emerald-700 hover:bg-emerald-50'
                                    : 'bg-emerald-600 text-white hover:bg-emerald-500'
                                }`}
                              >
                                <ExternalLink className="h-3 w-3" />
                                <span>Open Map</span>
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  void navigator.clipboard.writeText(
                                    `${sharedLoc.lat.toFixed(5)}, ${sharedLoc.lng.toFixed(5)}`
                                  )
                                }
                                className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                                  isMine
                                    ? 'border-emerald-300/40 text-emerald-50 hover:bg-emerald-700/50'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                <Copy className="h-3 w-3" />
                                <span>Copy GPS</span>
                              </button>
                            </div>
                          </div>
                        );
                      }
                      const tx = translatedMsgs[msg.id];
                      const showingTx = Boolean(tx && !tx.showOriginal);
                      if (editingMessageId === msg.id) {
                        return (
                          <div className="space-y-2 min-w-[210px]">
                            <textarea
                              rows={2}
                              dir="auto"
                              value={editingMessageText}
                              onChange={(e) => setEditingMessageText(e.target.value)}
                              className={`w-full rounded-xl border p-2 text-xs sm:text-sm focus:outline-none ${
                                isMine
                                  ? 'border-emerald-300/50 bg-emerald-700/60 text-white placeholder:text-emerald-100'
                                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-white'
                              }`}
                            />
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMessageId(null);
                                  setEditingMessageText('');
                                }}
                                className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                                  isMine
                                    ? 'bg-emerald-700/80 text-emerald-50 hover:bg-emerald-800'
                                    : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                disabled={savingMessageEdit || !editingMessageText.trim()}
                                onClick={() => void handleSaveEditedMessage(msg.id)}
                                className={`min-h-[28px] px-3 rounded-lg text-[11px] font-semibold disabled:opacity-50 cursor-pointer ${
                                  isMine
                                    ? 'bg-white text-emerald-700 hover:bg-emerald-50'
                                    : 'bg-emerald-600 text-white hover:bg-emerald-500'
                                }`}
                              >
                                {savingMessageEdit ? 'Saving...' : 'Save'}
                              </button>
                            </div>
                          </div>
                        );
                      }
                      const linkPreviews = !msg.decryptionError ? extractPreviewUrls(msg.text) : [];
                      return (
                        <div className="space-y-1.5">
                          <div dir="auto" className="whitespace-pre-wrap break-words leading-relaxed">
                            {showingTx
                              ? renderRichMessageText(tx!.text, searchQuery, isMine)
                              : renderRichMessageText(msg.text, searchQuery, isMine)}
                          </div>
                          {linkPreviews.length > 0 && (
                            <div className="space-y-1.5 pt-1">
                              {linkPreviews.map((link) => (
                                <a
                                  key={link.href}
                                  href={link.href}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs transition-colors ${
                                    isMine
                                      ? 'bg-emerald-700/55 border-emerald-400/35 text-white hover:bg-emerald-700/75'
                                      : 'bg-slate-50 dark:bg-[#0E141C] border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-emerald-500/50'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <p className="font-semibold truncate flex items-center gap-1">
                                      <Globe className="h-3 w-3 shrink-0 opacity-80" />
                                      <span className="truncate">{link.host}</span>
                                    </p>
                                    {link.path && (
                                      <p className="text-[11px] opacity-75 truncate font-mono">
                                        {link.path}
                                      </p>
                                    )}
                                  </div>
                                  <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-80" />
                                </a>
                              ))}
                            </div>
                          )}
                          {(tx || translatingMsgIds[msg.id]) && (
                            <div
                              className={`flex flex-wrap items-center justify-between gap-2 pt-1 border-t text-[11px] ${
                                isMine
                                  ? 'border-emerald-400/25 text-emerald-100/90'
                                  : 'border-slate-200/80 dark:border-slate-700/80 text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {translatingMsgIds[msg.id] ? (
                                <span className="inline-flex items-center gap-1">
                                  <Languages className="h-3 w-3 animate-pulse" />
                                  <span>{t('translating')}</span>
                                </span>
                              ) : tx ? (
                                <>
                                  <span className="inline-flex items-center gap-1">
                                    <Languages className="h-3 w-3 shrink-0" />
                                    <span>
                                      {showingTx
                                        ? `${t('translatedFrom')} ${tx.detectedLang}`
                                        : tx.detectedLang}
                                    </span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTranslatedMsgs((prev) => ({
                                        ...prev,
                                        [msg.id]: {
                                          ...prev[msg.id],
                                          showOriginal: !prev[msg.id].showOriginal,
                                        },
                                      }))
                                    }
                                    className="font-semibold underline cursor-pointer"
                                  >
                                    {showingTx ? t('showOriginal') : t('translate')}
                                  </button>
                                </>
                              ) : null}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    <div
                      className={`mt-1 flex items-center justify-end gap-1.5 text-[11px] font-mono tabular-nums ${
                        isMine ? 'text-emerald-100/90' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {(msg.editCount || 0) > 0 && (
                        <span
                          title={
                            msg.lastEditedAtMs
                              ? `Edited ${msg.editCount}× · ${new Date(msg.lastEditedAtMs).toLocaleString(locale)}`
                              : `Edited ${msg.editCount}×`
                          }
                          className="font-sans text-[10px] opacity-85"
                        >
                          Edited {msg.editCount}× ·
                        </span>
                      )}
                      {msg.expiresAtMs && msg.expiresAtMs > liveNowMs && (
                        <span
                          title={`Disappears ${new Date(msg.expiresAtMs).toLocaleString(locale)}`}
                          className="inline-flex items-center gap-0.5 text-[10px] font-sans opacity-85"
                        >
                          <Clock className="h-2.5 w-2.5 shrink-0" />
                          <span>{formatMessageExpiresIn(msg.expiresAtMs, liveNowMs)} ·</span>
                        </span>
                      )}
                      <span>{formatMessageTime(msg.createdAtMs, locale)}</span>
                      {isMine && readReceiptsEnabled && (
                        <>
                          {msg.status === 'queued' ? (
                            <Clock className="h-3 w-3" aria-label="Queued offline" />
                          ) : msg.status === 'sent' ? (
                            <CheckCheck className="h-3.5 w-3.5" aria-label="Synced" />
                          ) : (
                            <Check className="h-3 w-3" />
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Animated Emoji Reactions Row beneath bubble (only shown when reactions exist) */}
                  {reactionEntries.length > 0 && (
                    <div className="mt-1.5 max-w-[85%] sm:max-w-[70%]">
                      <AnimatedEmojiReactionsBar
                        reactions={msg.reactions}
                        currentUserId={currentUserId}
                        align={isMine ? 'end' : 'start'}
                        compact
                        animationsEnabled={animatedReactionsEnabled}
                        onToggleReaction={(emoji) => handleReactionSelect(msg.id, emoji)}
                      />
                    </div>
                  )}
                </div>
              </React.Fragment>
            );
          })}
          <div ref={bottomRef} />
        </div>

        {/* Transient Action Confirmation Toast */}
        <AnimatePresence>
          {actionFeedbackToast && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-30 rounded-xl border border-emerald-500/40 bg-slate-900/90 dark:bg-[#171F2B]/95 text-white px-3.5 py-2 text-xs font-semibold shadow-lg backdrop-blur-md"
            >
              {actionFeedbackToast}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {!isNearBottom && messages.length > 0 && (
            <motion.button
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              type="button"
              onClick={() => {
                setIsNearBottom(true);
                setUnreadWhileScrolled(0);
                bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
              }}
              aria-label={
                unreadWhileScrolled > 0
                  ? `Scroll to ${unreadWhileScrolled} new messages`
                  : 'Scroll to latest message'
              }
              className={`absolute bottom-3 right-4 z-20 min-h-[40px] px-3.5 rounded-full border backdrop-blur-md shadow-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                unreadWhileScrolled > 0
                  ? 'border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-500'
                  : 'border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#131922]/95 text-slate-700 dark:text-slate-100 hover:border-emerald-500/60 hover:text-emerald-600 dark:hover:text-emerald-400'
              }`}
            >
              <ArrowDown className="h-3.5 w-3.5" />
              <span className={unreadWhileScrolled > 0 ? 'tabular-nums' : 'hidden sm:inline'}>
                {unreadWhileScrolled > 0
                  ? `${unreadWhileScrolled > 99 ? '99+' : unreadWhileScrolled} new`
                  : 'Latest'}
              </span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Composer */}
      <div className="border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#111720] px-3 sm:px-5 py-3">
        {composerError && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-rose-500/10 border border-rose-500/20 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
            <span>{composerError}</span>
            <button
              type="button"
              onClick={() => setComposerError(null)}
              className="font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <AnimatePresence>
          {replyTo && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Replying to {replyTo.senderName}
                </p>
                <p dir="auto" className="text-slate-600 dark:text-slate-300 truncate">
                  {replyTo.text}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                aria-label="Cancel reply"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Smart Message Reply Bar (100% On-Device Analysis) */}
        <AnimatePresence>
          {showSmartReplies &&
            smartReplyTarget &&
            smartSuggestions.length > 0 &&
            roomKeyReady &&
            !maintenanceBlocked &&
            !recording && (
              <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                className="mb-2.5 flex items-center gap-2 overflow-x-auto pb-0.5"
              >
                <motion.span
                  animate={{ rotate: [0, 8, -8, 0] }}
                  transition={{ duration: 3, repeat: Infinity, repeatDelay: 4 }}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0"
                  title={`Smart reply to ${smartReplyTarget.senderName}`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Smart Reply</span>
                </motion.span>
                {smartSuggestions.map((suggestion) => (
                  <motion.button
                    key={suggestion}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.95 }}
                    type="button"
                    disabled={sending}
                    onClick={() => void handleSmartReplySend(suggestion)}
                    className="min-h-[34px] shrink-0 whitespace-nowrap rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171F2B] px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/60 hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors cursor-pointer"
                  >
                    {suggestion}
                  </motion.button>
                ))}
              </motion.div>
            )}
        </AnimatePresence>

        {scheduleNotice && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="h-4 w-4 shrink-0" />
              <span>{scheduleNotice}</span>
            </span>
            {onOpenScheduledMessages && (
              <button
                type="button"
                onClick={onOpenScheduledMessages}
                className="font-semibold underline shrink-0 cursor-pointer"
              >
                View Queue
              </button>
            )}
          </div>
        )}

        <AnimatePresence>
          {placeSearchOpen && !recording && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="mb-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <Globe className="h-4 w-4 text-emerald-500" />
                  <span>Send Any Worldwide Location (Country, Island, State, Village, City)</span>
                </span>
                <button
                  type="button"
                  onClick={() => setPlaceSearchOpen(false)}
                  aria-label="Close worldwide location search"
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={placeQuery}
                    onChange={(e) => void handleSearchWorldwidePlaces(e.target.value)}
                    placeholder="Type village, island, province, state, city, or country..."
                    className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111720] pl-9 pr-3 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                  />
                </div>
                <button
                  type="button"
                  disabled={!roomKeyReady || sending || maintenanceBlocked}
                  onClick={() => void handleSendGpsLocation(false)}
                  className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                  <span>Live GPS</span>
                </button>
              </div>
              {searchingPlaces && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Searching worldwide places...
                </p>
              )}
              {placeResults.length > 0 && (
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111720]">
                  {placeResults.map((place) => (
                    <button
                      key={place.id}
                      type="button"
                      disabled={sending}
                      onClick={() => void handleSendWorldwidePlace(place)}
                      className="w-full min-h-[40px] px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-emerald-500/10 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {place.label}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {place.detail}
                        </p>
                      </div>
                      <MapPin className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {scheduleOpen && !recording && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="mb-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <CalendarClock className="h-4 w-4 text-emerald-500" />
                  <span>Schedule Encrypted Message</span>
                </span>
                <button
                  type="button"
                  onClick={() => setScheduleOpen(false)}
                  aria-label="Close schedule picker"
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: '+15 min', ms: Date.now() + 15 * 60_000 },
                  { label: '+1 hour', ms: Date.now() + 60 * 60_000 },
                  {
                    label: 'Tomorrow 9 AM',
                    ms: (() => {
                      const d = new Date();
                      d.setDate(d.getDate() + 1);
                      d.setHours(9, 0, 0, 0);
                      return d.getTime();
                    })(),
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={!text.trim() || sending}
                    onClick={() => void handleConfirmSchedule(preset.ms)}
                    className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111720] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/60 disabled:opacity-40 cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="datetime-local"
                  value={scheduleDateTime}
                  min={formatLocalDateTimeInput(Date.now() + 60_000)}
                  onChange={(e) => setScheduleDateTime(e.target.value)}
                  className="flex-1 min-w-[200px] min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111720] px-3 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={!text.trim() || sending || !scheduleDateTime}
                  onClick={() => void handleConfirmSchedule()}
                  className="min-h-[40px] px-4 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
                >
                  Confirm Schedule
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {composeTranslateOpen && !recording && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              className="mb-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-50/90 dark:bg-[#101C22] p-3 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                  <Languages className="h-4 w-4 text-emerald-500" />
                  <span>{t('writeInLanguageSendTranslated')}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setComposeTranslateOpen(false)}
                  aria-label="Close composer translator"
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setTranslationPickerMode('compose')}
                  className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151D28] text-slate-800 dark:text-slate-100 hover:border-emerald-500/60 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Globe className="h-3.5 w-3.5 text-sky-500" />
                  <span>
                    {t('sendTranslatedTo')}:{' '}
                    <strong>
                      {getLocaleOption(composeTargetLocale)?.nativeName || composeTargetLocale}
                    </strong>
                  </span>
                </button>

                <label className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151D28] inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeOriginalOnSend}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setIncludeOriginalOnSend(next);
                      saveChatTranslationPrefs({ includeOriginalOnSend: next });
                    }}
                    className="h-3.5 w-3.5 accent-emerald-600"
                  />
                  <span>{t('sendBilingual')}</span>
                </label>

                <div className="flex items-center gap-1.5 ml-auto">
                  <button
                    type="button"
                    disabled={!text.trim() || translatingDraft || sending}
                    onClick={() => void handleTranslateDraft(false)}
                    className="min-h-[36px] px-3 rounded-xl border border-emerald-500/50 bg-white dark:bg-[#151D28] text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/10 disabled:opacity-40 cursor-pointer"
                  >
                    {translatingDraft ? t('translating') : t('translateNow')}
                  </button>
                  <button
                    type="button"
                    disabled={!text.trim() || translatingDraft || sending || !roomKeyReady || maintenanceBlocked}
                    onClick={() => void handleTranslateDraft(true)}
                    className="min-h-[36px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 disabled:opacity-40 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{translatingDraft ? t('translating') : `${t('translate')} & ${t('send')}`}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {pendingAttachment && !recording && (
          <div className="mb-2.5 rounded-2xl border border-emerald-500/35 bg-slate-50 dark:bg-[#161E29] p-2.5 sm:p-3 flex flex-wrap items-center gap-3">
            {pendingAttachment.kind === 'image' ? (
              <img
                src={pendingAttachment.dataUrl}
                alt={pendingAttachment.name}
                referrerPolicy="no-referrer"
                className="h-16 w-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : pendingAttachment.isVideo ? (
              <video
                src={pendingAttachment.dataUrl}
                muted
                playsInline
                className="h-16 w-24 rounded-xl bg-black object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              />
            ) : (
              <div className="h-14 w-14 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <FileText className="h-6 w-6" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                {pendingAttachment.name}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                {formatBytes(pendingAttachment.size)} · Ready to encrypt
              </p>
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                Add an optional caption below or open Studio before sending
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {onOpenMediaEditor &&
                (pendingAttachment.kind === 'image' || pendingAttachment.isVideo) && (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => {
                      const staged = pendingAttachment;
                      setPendingAttachment(null);
                      onOpenMediaEditor({
                        kind: staged.isVideo ? 'video' : 'image',
                        dataUrl: staged.dataUrl,
                        mimeType: staged.mimeType,
                        name: staged.name,
                        caption: text.trim() || undefined,
                      });
                    }}
                    className="min-h-[34px] px-2.5 rounded-xl border border-emerald-500/45 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-500/20 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Edit in Studio</span>
                  </button>
                )}
              <button
                type="button"
                onClick={() => setPendingAttachment(null)}
                aria-label="Remove staged attachment"
                className="min-h-[34px] min-w-[34px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-500 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {pendingVoiceNote && !recording && (
          <div className="mb-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-50/90 dark:bg-[#101C22] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-emerald-800 dark:text-emerald-200">
                Preview Recorded Voice Note ({pendingVoiceNote.durationSec}s)
              </span>
              <button
                type="button"
                onClick={() => setPendingVoiceNote(null)}
                className="text-rose-600 dark:text-rose-400 font-semibold hover:underline cursor-pointer"
              >
                Discard
              </button>
            </div>
            <audio controls src={pendingVoiceNote.dataUrl} className="w-full h-9" />
            <button
              type="button"
              disabled={sending}
              onClick={() => void sendPendingVoiceNote()}
              className="w-full min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send Encrypted Voice Note</span>
            </button>
          </div>
        )}

        {emojiOpen && !recording && (
          <div className="mb-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] p-2 flex flex-wrap items-center gap-1.5">
            {COMPOSER_EMOJI_SET.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => handleTextChange(`${text}${em}`)}
                className="h-8 w-8 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-base cursor-pointer"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        {formatBarOpen && !recording && (
          <div className="mb-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] px-2.5 py-1.5 flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => applyComposerFormat('*', '*')}
              className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111720] inline-flex items-center gap-1 font-bold cursor-pointer"
            >
              <Bold className="h-3 w-3" />
              <span>Bold</span>
            </button>
            <button
              type="button"
              onClick={() => applyComposerFormat('_', '_')}
              className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111720] inline-flex items-center gap-1 italic cursor-pointer"
            >
              <Italic className="h-3 w-3" />
              <span>Italic</span>
            </button>
            <button
              type="button"
              onClick={() => applyComposerFormat('`', '`')}
              className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111720] inline-flex items-center gap-1 font-mono cursor-pointer"
            >
              <Code className="h-3 w-3" />
              <span>Code</span>
            </button>
            <button
              type="button"
              onClick={() => applyComposerFormat('> ', '')}
              className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111720] inline-flex items-center gap-1 cursor-pointer"
            >
              <Quote className="h-3 w-3" />
              <span>Quote</span>
            </button>
            <button
              type="button"
              onClick={handleToggleVoiceDictation}
              className={`min-h-[30px] px-2.5 rounded-lg border inline-flex items-center gap-1 font-semibold cursor-pointer ml-auto ${
                dictating
                  ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-300 animate-pulse'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {dictating ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
              <span>{dictating ? 'Stop Dictation' : 'Voice-to-Text'}</span>
            </button>
          </div>
        )}

        {recording ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => stopVoiceRecording('cancel')}
              aria-label="Cancel voice recording"
              className="min-h-[44px] px-3 inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer shrink-0"
            >
              <Trash2 className="h-4 w-4" />
              <span className="hidden sm:inline">Cancel</span>
            </button>

            <button
              type="button"
              onClick={togglePauseVoiceRecording}
              aria-label={recordingPaused ? 'Resume voice recording' : 'Pause voice recording'}
              className="min-h-[44px] px-3 inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs font-semibold text-amber-700 dark:text-amber-300 cursor-pointer shrink-0"
            >
              {recordingPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              <span>{recordingPaused ? 'Resume' : 'Pause'}</span>
            </button>

            <div className="flex-1 min-w-[110px] min-h-[44px] flex items-center justify-between rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-medium text-rose-600 dark:text-rose-300">
              <span className="inline-flex items-center gap-1.5 truncate">
                <span
                  className={`h-2.5 w-2.5 rounded-full bg-rose-500 shrink-0 ${
                    recordingPaused ? '' : 'animate-pulse'
                  }`}
                />
                <span className="truncate">{recordingPaused ? 'Paused' : 'Recording'}</span>
              </span>
              <span className="font-mono font-semibold tabular-nums shrink-0">
                {formatRecordingTimer(recordingSeconds)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => stopVoiceRecording('preview')}
              className="min-h-[44px] px-3 inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171F2B] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 shrink-0 cursor-pointer"
            >
              Review
            </button>

            <motion.button
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={() => stopVoiceRecording('send')}
              aria-label="Send encrypted voice note"
              className="min-h-[44px] px-3.5 inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors shrink-0 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span>Send</span>
            </motion.button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="flex items-end gap-1.5 sm:gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,video/*,.pdf,.txt,.doc,.docx,.csv"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />

            <ActionMenu
              ariaLabel="Attachments, GPS location & tools"
              title="Attach files, share GPS location, translate, or schedule"
              align="left"
              direction="up"
              items={[
                {
                  id: 'attach-media',
                  label: 'Attach Photos, Videos or Files',
                  sublabel: workspaceSettings.allowMediaSharing
                    ? 'Multi-file albums up to 3.5 MB encrypted'
                    : 'Disabled by workspace policy',
                  icon: <Paperclip className="h-4 w-4 text-emerald-500" />,
                  disabled: !roomKeyReady || sending || !mediaAllowed,
                  onSelect: () => fileInputRef.current?.click(),
                },
                ...(onOpenMediaEditor
                  ? [
                      {
                        id: 'media-studio-edit',
                        label: 'Photo & Video Studio (Auto-Drafts)',
                        sublabel: 'Filters, crop, trim video & send encrypted',
                        icon: <Sparkles className="h-4 w-4 text-sky-500" />,
                        disabled: !roomKeyReady || sending || !mediaAllowed,
                        onSelect: () => onOpenMediaEditor(null),
                      } as ActionMenuItem,
                    ]
                  : []),
                {
                  id: 'compose-translate',
                  label: t('writeInLanguageSendTranslated'),
                  sublabel: `Send in ${
                    getLocaleOption(composeTargetLocale)?.nativeName || composeTargetLocale
                  }`,
                  icon: <Languages className="h-4 w-4 text-sky-500" />,
                  toggleValue: composeTranslateOpen,
                  onSelect: () => setComposeTranslateOpen((prev) => !prev),
                },
                {
                  id: 'emoji-picker',
                  label: emojiOpen ? 'Hide Emoji Drawer' : 'Emoji & Reactions Drawer',
                  sublabel: 'Quickly insert expressive emojis',
                  icon: <Smile className="h-4 w-4 text-amber-500" />,
                  toggleValue: emojiOpen,
                  onSelect: () => setEmojiOpen((prev) => !prev),
                },
                {
                  id: 'format-tools',
                  label: formatBarOpen ? 'Hide Text Tools & Dictation' : 'Text Formatting & Dictation',
                  sublabel: 'Bold, italic, code, quote & voice-to-text',
                  icon: <Type className="h-4 w-4 text-emerald-500" />,
                  toggleValue: formatBarOpen,
                  onSelect: () => setFormatBarOpen((prev) => !prev),
                },
                ...(onStartLiveLocation
                  ? [
                      {
                        id: 'live-location-share',
                        label: 'Share Live Mutual Location (1m–24h)',
                        sublabel: 'Real-time countdown, distance & updates',
                        icon: <Navigation className="h-4 w-4 text-emerald-500" />,
                        disabled: !roomKeyReady || sending || maintenanceBlocked,
                        onSelect: () => setShowLiveLocationModal(true),
                      } as ActionMenuItem,
                    ]
                  : []),
                {
                  id: 'gps-exact',
                  label: 'Share Single GPS Pin',
                  sublabel: 'One-time encrypted pin + map link',
                  icon: <LocateFixed className="h-4 w-4 text-emerald-500" />,
                  disabled: !roomKeyReady || sending || maintenanceBlocked,
                  onSelect: () => void handleSendGpsLocation(false),
                },
                {
                  id: 'gps-city',
                  label: 'Share City-Level Location',
                  sublabel: 'Approximate (~10 km privacy)',
                  icon: <MapPin className="h-4 w-4 text-sky-500" />,
                  disabled: !roomKeyReady || sending || maintenanceBlocked,
                  onSelect: () => void handleSendGpsLocation(true),
                },
                ...(onScheduleMessage
                  ? [
                      {
                        id: 'schedule-picker',
                        label: scheduleOpen ? 'Hide Schedule Picker' : 'Schedule Message',
                        sublabel: 'Deliver later automatically',
                        icon: <CalendarClock className="h-4 w-4 text-amber-500" />,
                        disabled: !roomKeyReady || sending || maintenanceBlocked,
                        onSelect: openSchedulePicker,
                      } as ActionMenuItem,
                    ]
                  : []),
              ]}
              trigger={<Plus className="h-5 w-5" />}
              triggerClassName="min-h-[46px] min-w-[44px] flex items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
            />

            <div className="flex-1 min-w-0 flex items-end gap-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] px-1.5 py-1 focus-within:ring-2 focus-within:ring-emerald-500/60">
              <button
                type="button"
                onClick={() => setEmojiOpen((prev) => !prev)}
                disabled={!roomKeyReady || maintenanceBlocked}
                aria-label="Toggle emoji picker"
                title="Emoji & Symbols"
                className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl transition-colors shrink-0 cursor-pointer disabled:opacity-40 ${
                  emojiOpen
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                }`}
              >
                <Smile className="h-5 w-5" />
              </button>

              <textarea
                ref={composerInputRef}
                rows={1}
                dir="auto"
                value={text}
                onChange={(e) => handleTextChange(e.target.value)}
                onPaste={handleComposerPaste}
                onBlur={() => clearTypingSignal()}
                onKeyDown={(e) => {
                  if (enterToSend && e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmit(e);
                  }
                }}
                placeholder={
                  directPeerBlocked
                    ? 'You blocked this user. Unblock above to message.'
                    : maintenanceBlocked
                    ? 'Messaging paused during maintenance'
                    : !roomKeyReady
                    ? 'Unlocking chat key...'
                    : pendingAttachment
                    ? 'Add a caption (optional)...'
                    : 'Write a message...'
                }
                disabled={!roomKeyReady || maintenanceBlocked}
                className="flex-1 min-w-0 min-h-[38px] max-h-32 resize-none bg-transparent px-1.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none disabled:opacity-50"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={!roomKeyReady || sending || !mediaAllowed}
                aria-label="Attach photo, video, or file"
                title="Attach Photo, Video or File"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
              >
                <Paperclip className="h-4.5 w-4.5" />
              </button>
            </div>

            <motion.button
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={() => void startVoiceRecording()}
              disabled={!roomKeyReady || sending || !mediaAllowed}
              aria-label="Record encrypted voice note"
              title={
                !workspaceSettings.allowMediaSharing
                  ? 'Voice notes disabled by workspace policy'
                  : 'Record Voice Message'
              }
              className="min-h-[46px] min-w-[46px] flex items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-emerald-600 disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
            >
              <Mic className="h-5 w-5" />
            </motion.button>

            <motion.button
              whileHover={text.trim() || pendingAttachment ? { scale: 1.05 } : undefined}
              whileTap={{ scale: 0.92 }}
              type="submit"
              disabled={
                !roomKeyReady ||
                sending ||
                (!text.trim() && !pendingAttachment) ||
                maintenanceBlocked
              }
              aria-label="Send encrypted message"
              className="min-h-[46px] min-w-[46px] flex items-center justify-center rounded-2xl bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
            >
              <motion.span
                animate={
                  text.trim() || pendingAttachment
                    ? { x: [0, 1.5, 0], y: [0, -1.5, 0] }
                    : { x: 0, y: 0 }
                }
                transition={{ duration: 0.25 }}
                className="inline-flex"
              >
                <Send className="h-4 w-4" />
              </motion.span>
            </motion.button>
          </form>
        )}
      </div>

      {/* Lightbox for decrypted images */}
      {(() => {
        const safeLightboxSrc = sanitizeSafeImageSrc(lightboxImage);
        if (!safeLightboxSrc) return null;
        return (
          <div
            onClick={() => setLightboxImage(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Close preview"
              className="absolute top-4 right-4 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={safeLightboxSrc}
              alt="Full size encrypted attachment"
              referrerPolicy="no-referrer"
              className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain"
            />
          </div>
        );
      })()}

      <LanguagePicker
        isOpen={Boolean(translationPickerMode)}
        selectedLocale={
          translationPickerMode === 'compose' ? composeTargetLocale : readingLocale
        }
        title={
          translationPickerMode === 'compose'
            ? t('sendTranslatedTo')
            : t('readingLanguage')
        }
        subtitle={
          translationPickerMode === 'compose'
            ? 'Pick the recipient language to translate your replies into'
            : 'Messages in this conversation will translate into your selected language'
        }
        onSelect={(code) => {
          if (translationPickerMode === 'compose') {
            setComposeTargetLocale(code);
            saveChatTranslationPrefs({ composeTargetLocale: code });
            setComposeTranslateOpen(true);
          } else {
            setReadingLocale(code);
            saveChatTranslationPrefs({ readingLocale: code });
          }
        }}
        onClose={() => setTranslationPickerMode(null)}
      />

      {onStartLiveLocation &&
        onPingLiveLocationNow &&
        onExtendLiveLocation &&
        onTogglePauseLiveLocation &&
        onStopLiveLocation &&
        onChangeLivePingIntervalSec &&
        onChangeDistanceUnit && (
          <LiveLocationModal
            isOpen={showLiveLocationModal}
            onClose={() => setShowLiveLocationModal(false)}
            chat={chat}
            currentUserId={currentUserId}
            liveShares={liveShares}
            myLiveShare={myLiveShare}
            isWatchingGps={isWatchingLiveGps}
            gpsError={liveGpsError}
            defaultDurationMins={defaultLiveDurationMins}
            pingIntervalSec={livePingIntervalSec}
            distanceUnit={distanceUnit}
            onStartLiveSharing={onStartLiveLocation}
            onPingNow={onPingLiveLocationNow}
            onExtendDuration={onExtendLiveLocation}
            onTogglePause={onTogglePauseLiveLocation}
            onStopSharing={onStopLiveLocation}
            onChangePingIntervalSec={onChangeLivePingIntervalSec}
            onChangeDistanceUnit={onChangeDistanceUnit}
            onSendLocationRequestToChat={handleRequestPeerLiveLocation}
          />
        )}

      {clearHistoryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Clear or Delete Chat History"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Eraser className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Clear or Delete Chat History
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {chat.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setClearHistoryModalOpen(false)}
                aria-label="Close"
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {onClearChatHistory && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  1. Clear Chat History (Keep Conversation Room)
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  Hides all existing messages from your view across all your devices and wipes queued outbox items/drafts.
                </p>
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={clearOwnMessagesChecked}
                    onChange={(e) => setClearOwnMessagesChecked(e.target.checked)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <span>Also permanently delete my own sent messages for everyone</span>
                </label>
                <button
                  type="button"
                  disabled={clearActionBusy}
                  onClick={async () => {
                    setClearActionBusy(true);
                    try {
                      persistDraftForChat('');
                      setText('');
                      setPinnedMsgId(null);
                      await onClearChatHistory(clearOwnMessagesChecked);
                      setClearHistoryModalOpen(false);
                    } finally {
                      setClearActionBusy(false);
                    }
                  }}
                  className="w-full min-h-[40px] rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {clearActionBusy ? 'Clearing History...' : 'Clear Chat History Now'}
                </button>
              </div>
            )}

            {onDeleteOrLeaveChat && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                  2.{' '}
                  {chat.type === 'self'
                    ? 'Purge Saved Notes'
                    : chat.type === 'group' && chat.createdBy !== currentUserId
                    ? 'Leave Group & Clear History'
                    : 'Delete Entire Chat Forever'}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {chat.type === 'group' && chat.createdBy !== currentUserId
                    ? 'Leaves this encrypted group and removes your messages.'
                    : 'Removes the conversation room and deletes encrypted messages from Firestore.'}
                </p>
                <button
                  type="button"
                  disabled={clearActionBusy}
                  onClick={async () => {
                    setClearActionBusy(true);
                    try {
                      persistDraftForChat('');
                      setText('');
                      setPinnedMsgId(null);
                      await onDeleteOrLeaveChat();
                      setClearHistoryModalOpen(false);
                    } finally {
                      setClearActionBusy(false);
                    }
                  }}
                  className="w-full min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {clearActionBusy
                    ? 'Deleting...'
                    : chat.type === 'group' && chat.createdBy !== currentUserId
                    ? 'Leave & Delete My History'
                    : 'Delete Chat Permanently'}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setClearHistoryModalOpen(false)}
              className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      <MessageActionsPopover
        message={selectedMessageMenu?.msg || null}
        anchorRect={selectedMessageMenu?.anchorRect || null}
        isMine={selectedMessageMenu?.msg.senderId === currentUserId}
        currentUserId={currentUserId}
        maintenanceBlocked={maintenanceBlocked}
        isPinned={Boolean(selectedMessageMenu && pinnedMsgId === selectedMessageMenu.msg.id)}
        readingLocaleLabel={getLocaleOption(readingLocale)?.nativeName || readingLocale}
        isTranslatedShowing={Boolean(
          selectedMessageMenu &&
            translatedMsgs[selectedMessageMenu.msg.id] &&
            !translatedMsgs[selectedMessageMenu.msg.id].showOriginal
        )}
        isTranslating={Boolean(
          selectedMessageMenu && translatingMsgIds[selectedMessageMenu.msg.id]
        )}
        animatedReactionsEnabled={animatedReactionsEnabled}
        canEdit={Boolean(
          selectedMessageMenu &&
            selectedMessageMenu.msg.senderId === currentUserId &&
            selectedMessageMenu.msg.kind === 'text' &&
            selectedMessageMenu.msg.status === 'sent' &&
            !selectedMessageMenu.msg.decryptionError &&
            onEditMessage
        )}
        canDelete={Boolean(
          selectedMessageMenu &&
            selectedMessageMenu.msg.senderId === currentUserId &&
            selectedMessageMenu.msg.status === 'sent'
        )}
        replyLabel={t('reply')}
        translateLabel={t('translate')}
        showOriginalLabel={t('showOriginal')}
        onClose={() => setSelectedMessageMenu(null)}
        onToggleReaction={(msgId, emoji) => handleReactionSelect(msgId, emoji)}
        onReply={(msg) => activateReply(msg)}
        onCopy={(msg) => void handleCopyMessageText(msg)}
        onTranslate={(msg) => void handleTranslateMessage(msg)}
        onForward={(msg) => onForwardMessage(msg)}
        onTogglePin={(msgId) => handleTogglePinMessage(msgId)}
        onSaveToVault={(msg) => void handleArchiveSingleMessage(msg)}
        onShare={(msg) => void handleShareSingleMessage(msg)}
        onDownloadMedia={(msg) => handleDownloadMessageMedia(msg)}
        onEdit={(msg) => {
          setEditingMessageId(msg.id);
          setEditingMessageText(msg.text);
        }}
        onDelete={(msgId) => void onDeleteMessage(msgId)}
      />
    </section>
  );
};
