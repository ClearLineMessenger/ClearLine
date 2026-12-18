import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  Bold,
  BookmarkPlus,
  Bot,
  Calendar,
  CalendarClock,
  Camera,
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
  Eye,
  FileText,
  Flag,
  Forward,
  Globe,
  Image as ImageIcon,
  Italic,
  Keyboard,
  Languages,
  List,
  ListPlus,
  Loader2,
  LocateFixed,
  Lock,
  MapPin,
  Maximize2,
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
  RefreshCw,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Smile,
  SmilePlus,
  Sparkles,
  Strikethrough,
  Trash2,
  Type,
  Upload,
  User as UserIcon,
  Users,
  Video,
  WifiOff,
  X,
} from 'lucide-react';
import { ActionMenu, type ActionMenuItem } from './ActionMenu';
import {
  AnimatedEmojiReactionsBar,
  AnimatedSoloEmojis,
  EmojiAndStickerPicker,
  MessageReactionBurst,
} from './AnimatedEmojiReactions';
import { AnimatedGifCard } from './AnimatedGifCard';
import { StickerGraphic } from './StickerGraphic';
import {
  MessageActionsPopover,
  type AnchorRectSnapshot,
} from './MessageActionsPopover';
import { LanguagePicker } from './LanguagePicker';
import { LiveLocationModal } from './LiveLocationModal';
import { VoiceMessagePlayer } from './VoiceMessagePlayer';
import {
  AnimatedPresenceBadge,
  AnimatedPresenceStatus,
  AnimatedWatchingEye,
} from './PresenceIndicator';
import { getLocaleOption } from '../lib/locales';
import { canViewerSeeOnlineStatus, resolveEffectivePresence } from '../lib/presence';
import { useTranslation } from '../lib/i18n';
import { playReactionPop, playVoiceRecordTone } from '../lib/notifications';
import { translateBatchTexts, translateSingleText } from '../lib/translator';
import { resolveChatWallpaperStyle } from '../lib/chatWallpapers';
import {
  buildEncryptedLocationMessageText,
  buildOsmDirectionsUrl,
  buildOsmEmbedUrl,
  buildOsmMapUrl,
  computeHaversineKm,
  detectDeviceGpsLocation,
  formatDistanceKm,
  parseSharedLocationText,
  searchWorldwidePlaces,
  type GeoLocationResult,
  type WorldwidePlaceSuggestion,
} from '../lib/geolocation';
import type {
  CallMode,
  ChatCustomization,
  ChatRoom,
  DecryptedMessage,
  GifMessageMeta,
  GlobalFeedPost,
  LiveLocationPrecisionMode,
  LiveLocationShare,
  LiveLocationTransportMode,
  MessageKind,
  ReportTargetInput,
  StickerMessageMeta,
  ThemePreference,
  TypingActivity,
  UserContact,
  UserDirectoryEntry,
  WorkspaceSettings,
} from '../types/chat';
import { compressImageToFit, readBlobAsDataUrl } from '../lib/crypto';
import {
  extractVideoMetadataAndPoster,
  isVideoFileLike,
  prepareVideoAttachmentFromFile,
} from '../lib/videoUploadUtils';
import { ProfileAvatar } from './ProfileMediaVisuals';
import { VerifiedBadge } from './VerifiedBadge';
import { resolveChatDisplayTitle, resolveSenderDisplayName } from '../lib/chatDisplay';
import { sanitizeSafeExternalUrl, sanitizeSafeImageSrc } from '../lib/urlSafety';
import { parseSoloEmojiMessage, type StickerDefinition } from '../lib/stickers';
import type { GifDefinition } from '../lib/animatedGifs';
import {
  AddToListModal,
  ContactSharePickerModal,
  EventComposerModal,
  MediaLinksDocsModal,
  PollComposerModal,
  WhatsAppAiImageModal,
  WhatsAppAttachmentSheet,
  WhatsAppCameraModal,
  WhatsAppMediaPreviewEditor,
  type StagedMediaItem,
} from './WhatsAppAttachmentFlow';
import {
  EVENT_RSVP_EMOJIS,
  POLL_OPTION_EMOJIS,
  buildExportChatTranscript,
  parseContactCardPayload,
  parseEventPayload,
  parsePollPayload,
} from '../lib/whatsappChatUtils';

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

interface StagedAttachment {
  id: string;
  kind: 'image' | 'file';
  dataUrl: string;
  mimeType: string;
  name: string;
  size: number;
  isVideo?: boolean;
  mediaWidth?: number;
  mediaHeight?: number;
  mediaDurationSec?: number;
  videoPosterDataUrl?: string;
}

const DEFAULT_LIVE_LEVELS = [18, 22, 16, 26, 20, 18, 24, 16, 20, 25, 18, 22, 16, 20];

function extractImageDimensions(dataUrl: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => resolve(null), 1800);
    img.onload = () => {
      window.clearTimeout(timer);
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      } else {
        resolve(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = dataUrl;
  });
}

function normalizeWaveformBars(samples: number[], targetCount = 22): number[] {
  if (samples.length === 0) return [];
  const bars: number[] = [];
  for (let i = 0; i < targetCount; i += 1) {
    const start = Math.floor((i * samples.length) / targetCount);
    const end = Math.max(start + 1, Math.floor(((i + 1) * samples.length) / targetCount));
    let sum = 0;
    for (let j = start; j < end; j += 1) {
      sum += samples[j] ?? 18;
    }
    bars.push(Math.max(14, Math.min(100, Math.round(sum / (end - start)))));
  }
  return bars;
}

function formatMediaDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getDocumentBadgeMeta(name?: string, mime?: string): { extLabel: string; badgeClass: string } {
  const lowerName = (name || '').toLowerCase();
  const lowerMime = (mime || '').toLowerCase();
  if (lowerMime.includes('pdf') || lowerName.endsWith('.pdf')) {
    return {
      extLabel: 'PDF',
      badgeClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
    };
  }
  if (/\.(docx?|odt|rtf)$/i.test(lowerName) || lowerMime.includes('word')) {
    return {
      extLabel: 'DOC',
      badgeClass: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
    };
  }
  if (/\.(xlsx?|ods)$/i.test(lowerName) || lowerMime.includes('spreadsheet') || lowerMime.includes('excel')) {
    return {
      extLabel: 'XLS',
      badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
    };
  }
  if (/\.(pptx?|odp)$/i.test(lowerName) || lowerMime.includes('presentation')) {
    return {
      extLabel: 'PPT',
      badgeClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
    };
  }
  if (/\.(zip|rar|7z|tar|gz)$/i.test(lowerName) || lowerMime.includes('zip')) {
    return {
      extLabel: 'ZIP',
      badgeClass: 'bg-purple-500/15 text-purple-600 dark:text-purple-300 border-purple-500/30',
    };
  }
  if (lowerName.endsWith('.json') || lowerMime.includes('json')) {
    return {
      extLabel: 'JSON',
      badgeClass: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30',
    };
  }
  if (lowerName.endsWith('.csv') || lowerMime.includes('csv')) {
    return {
      extLabel: 'CSV',
      badgeClass: 'bg-teal-500/15 text-teal-600 dark:text-teal-300 border-teal-500/30',
    };
  }
  if (/\.(txt|md|log)$/i.test(lowerName) || lowerMime.startsWith('text/')) {
    return {
      extLabel: 'TXT',
      badgeClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
    };
  }
  if (lowerMime.startsWith('audio/') || /\.(mp3|wav|m4a|ogg)$/i.test(lowerName)) {
    return {
      extLabel: 'AUD',
      badgeClass: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-500/30',
    };
  }
  return {
    extLabel: 'FILE',
    badgeClass: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
  };
}

function isPreviewableDocument(name?: string, mime?: string): 'pdf' | 'text' | 'audio' | null {
  const lowerName = (name || '').toLowerCase();
  const lowerMime = (mime || '').toLowerCase();
  if (lowerMime.includes('pdf') || lowerName.endsWith('.pdf')) return 'pdf';
  if (
    lowerMime.startsWith('text/') ||
    lowerMime.includes('json') ||
    lowerMime.includes('csv') ||
    /\.(txt|md|json|csv|log|xml|yaml|yml)$/i.test(lowerName)
  ) {
    return 'text';
  }
  if (lowerMime.startsWith('audio/') || /\.(mp3|wav|m4a|ogg)$/i.test(lowerName)) {
    return 'audio';
  }
  return null;
}

function decodeDataUrlText(dataUrl: string): string {
  try {
    const comma = dataUrl.indexOf(',');
    if (comma === -1) return '';
    const header = dataUrl.slice(0, comma);
    const body = dataUrl.slice(comma + 1);
    if (header.includes(';base64')) {
      const binStr = atob(body);
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i += 1) {
        bytes[i] = binStr.charCodeAt(i);
      }
      return new TextDecoder('utf-8', { fatal: false }).decode(bytes).slice(0, 60_000);
    }
    return decodeURIComponent(body).slice(0, 60_000);
  } catch {
    return 'Preview unavailable for this encoding. Please download the file to view it.';
  }
}

interface ChatViewportProps {
  chat: ChatRoom | null;
  messages: DecryptedMessage[];
  currentUserId: string;
  locale: string;
  theme: ThemePreference;
  customization?: ChatCustomization;
  typingPeers: string[];
  recordingPeers?: string[];
  isOnline?: boolean;
  voicePlaybackSpeed?: 1 | 1.5 | 2;
  voiceAutoPlayNext?: boolean;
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
  onTypingActivity: (isTyping: boolean, activity?: TypingActivity) => void;
  onBackMobile: () => void;
  onCloseChat?: () => void;
  onSendMessage: (input: {
    kind: MessageKind;
    text: string;
    mediaDataUrl?: string;
    mediaMimeType?: string;
    mediaName?: string;
    mediaSize?: number;
    mediaDurationSec?: number;
    mediaWidth?: number;
    mediaHeight?: number;
    videoPosterDataUrl?: string;
    waveform?: number[];
    replyToId?: string;
    sticker?: StickerMessageMeta;
    gif?: GifMessageMeta;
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
  onOpenQuickCall?: () => void;
  onStartDirectCall?: (peer: UserDirectoryEntry, mode: CallMode) => Promise<void>;
  onStartDirectChat?: (peer: UserDirectoryEntry) => Promise<void>;
  currentUserName?: string;
  homePeers?: UserDirectoryEntry[];
  homeFeedPosts?: GlobalFeedPost[];
  savedContactUidSet?: Set<string>;
  nowMs?: number;
  hasMoreMessages?: boolean;
  loadingOlderMessages?: boolean;
  onLoadMoreMessages?: () => void;
  onUpdateDisappearingTimer?: (timerSec: number) => Promise<void>;
  peerDirectories?: Record<string, UserDirectoryEntry>;
  onRetryFailedMessage?: (messageId: string) => void | Promise<void>;
  onDismissFailedMessage?: (messageId: string) => void | Promise<void>;
  onResyncChatKey?: () => void | Promise<void>;
  onRetryMediaChunks?: (messageId: string) => void;
  chunkUploadProgress?: Record<string, { completed: number; total: number }>;
  isChatMuted?: boolean;
  isChatPinned?: boolean;
  onToggleMuteChat?: () => void;
  onTogglePinChat?: () => void;
  onOpenNewGroup?: () => void;
  savedContacts?: UserContact[];
  customContactLists?: string[];
  onSaveContactListTags?: (peer: UserDirectoryEntry, tags: string[]) => Promise<void>;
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
  const date = new Date(ms);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return 'Today';
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: 'medium',
    }).format(date);
  } catch {
    return date.toLocaleDateString();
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

function formatRecordingLabel(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return `${names[0]} is recording audio...`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are recording audio...`;
  const extra = names.length - 2;
  return `${names[0]}, ${names[1]} and ${extra} other${extra === 1 ? '' : 's'} are recording audio...`;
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
  /(https?:\/\/[^\s<>"]+|```[^`\n]+```|`[^`\n]+`|\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g;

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
                ? 'text-[#027EB5] dark:text-[#53BDEB] hover:opacity-80'
                : 'text-[#027EB5] dark:text-[#53BDEB] hover:opacity-80'
            }`}
          >
            {renderHighlightedText(cleanUrl, query)}
          </a>
          {trailing}
        </React.Fragment>
      );
    }
    if (part.startsWith('```') && part.endsWith('```') && part.length >= 6) {
      return (
        <code
          key={idx}
          className={`rounded px-1.5 py-0.5 font-mono text-[0.86em] ${
            isMine
              ? 'bg-black/[0.08] dark:bg-black/30 text-[#111B21] dark:text-[#E9EDEF]'
              : 'bg-[#F0F2F5] dark:bg-[#111B21] text-[#111B21] dark:text-[#E9EDEF] border border-[#E9EDEF] dark:border-[#2A3942]'
          }`}
        >
          {renderHighlightedText(part.slice(3, -3), query)}
        </code>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className={`rounded px-1.5 py-0.5 font-mono text-[0.86em] ${
            isMine
              ? 'bg-black/[0.08] dark:bg-black/30 text-[#008069] dark:text-[#80E5D0]'
              : 'bg-[#F0F2F5] dark:bg-[#111B21] text-[#008069] dark:text-[#00A884] border border-[#E9EDEF] dark:border-[#2A3942]'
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
    if (part.startsWith('~') && part.endsWith('~') && part.length >= 3) {
      return (
        <del key={idx} className="line-through opacity-85">
          {renderHighlightedText(part.slice(1, -1), query)}
        </del>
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
  const hasBlockFormatting = lines.some(
    (line) =>
      line.startsWith('> ') ||
      /^\s*[-•]\s+/.test(line) ||
      /^\s*\d+\.\s+/.test(line)
  );
  if (!hasBlockFormatting) {
    return renderInlineMarkdownAndLinks(content, query, isMine);
  }
  return (
    <span className="block space-y-0.5">
      {lines.map((line, idx) => {
        if (line.startsWith('> ')) {
          return (
            <span
              key={idx}
              className={`block rounded-lg border-l-[3px] px-2.5 py-1 text-[0.94em] italic ${
                isMine
                  ? 'border-[#008069] dark:border-[#00A884] bg-black/[0.06] dark:bg-black/25 text-[#111B21] dark:text-[#E9EDEF]'
                  : 'border-[#008069] dark:border-[#00A884] bg-[#F0F2F5] dark:bg-[#111B21] text-[#111B21] dark:text-[#E9EDEF]'
              }`}
            >
              {renderInlineMarkdownAndLinks(line.slice(2), query, isMine)}
            </span>
          );
        }
        const bulletMatch = line.match(/^\s*[-•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <span key={idx} className="flex items-start gap-2 pl-1">
              <span aria-hidden="true" className="font-bold opacity-75 select-none">
                •
              </span>
              <span className="min-w-0 flex-1">
                {renderInlineMarkdownAndLinks(bulletMatch[1], query, isMine)}
              </span>
            </span>
          );
        }
        const numMatch = line.match(/^\s*(\d+\.)\s+(.*)$/);
        if (numMatch) {
          return (
            <span key={idx} className="flex items-start gap-1.5 pl-1">
              <span aria-hidden="true" className="font-semibold opacity-80 tabular-nums select-none">
                {numMatch[1]}
              </span>
              <span className="min-w-0 flex-1">
                {renderInlineMarkdownAndLinks(numMatch[2], query, isMine)}
              </span>
            </span>
          );
        }
        return (
          <span key={idx} className="block">
            {line.length > 0 ? renderInlineMarkdownAndLinks(line, query, isMine) : '\u00A0'}
          </span>
        );
      })}
    </span>
  );
}

interface MessageListActionHandlers {
  setSwipeReplyState: React.Dispatch<React.SetStateAction<{ msgId: string; offsetX: number } | null>>;
  activateReply: (msg: DecryptedMessage) => void;
  handleReactionSelect: (messageId: string, emoji: string) => void | Promise<void>;
  handleMessageBubbleClick: (e: React.MouseEvent<HTMLDivElement>, msg: DecryptedMessage) => void;
  handleMessageBubbleContextMenu: (e: React.MouseEvent<HTMLDivElement>, msg: DecryptedMessage) => void;
  openMessageOptionsMenu: (msg: DecryptedMessage, el: HTMLElement | null) => void;
  onOpenUserProfile?: (uid: string) => void;
  scrollToMessage: (messageId: string) => void;
  onRetryMediaChunks?: (messageId: string) => void;
  setLightboxImage: React.Dispatch<React.SetStateAction<string | null>>;
  setLightboxVideo: React.Dispatch<React.SetStateAction<{ src: string; name?: string; poster?: string } | null>>;
  setQueuedAutoPlay: React.Dispatch<React.SetStateAction<{ msgId: string; nonce: number } | null>>;
  setPreviewDocument: React.Dispatch<
    React.SetStateAction<{
      name: string;
      mimeType?: string;
      dataUrl: string;
      size?: number;
      previewMode: 'pdf' | 'text' | 'audio';
    } | null>
  >;
  setLightboxGif: React.Dispatch<React.SetStateAction<GifMessageMeta | null>>;
  onStartDirectChat?: (entry: UserDirectoryEntry) => void | Promise<void>;
  setEditingMessageId: React.Dispatch<React.SetStateAction<string | null>>;
  setEditingMessageText: React.Dispatch<React.SetStateAction<string>>;
  handleSaveEditedMessage: (messageId: string) => void | Promise<void>;
  setTranslatedMsgs: React.Dispatch<
    React.SetStateAction<
      Record<string, { text: string; detectedLang: string; targetLocale: string; showOriginal?: boolean }>
    >
  >;
  onRetryFailedMessage?: (messageId: string) => void | Promise<void>;
  onDismissFailedMessage?: (messageId: string) => void | Promise<void>;
  onForwardMessage: (msg: DecryptedMessage) => void;
}

interface MemoizedMessageListProps {
  messages: DecryptedMessage[];
  messageMap: Map<string, DecryptedMessage>;
  currentUserId: string;
  currentUserName?: string;
  chatType: ChatRoom['type'];
  locale: string;
  peerDirectories?: Record<string, UserDirectoryEntry>;
  peerEntry?: UserDirectoryEntry | null;
  searchQuery: string;
  activeMatchId: string | null;
  highlightedMsgId: string | null;
  editingMessageId: string | null;
  editingMessageText: string;
  savingMessageEdit: boolean;
  swipeReplyState: { msgId: string; offsetX: number } | null;
  reactionBurst: { msgId: string; emoji: string; seq: number } | null;
  selectedMessageMenuId: string | null;
  translatedMsgs: Record<
    string,
    { text: string; detectedLang: string; targetLocale: string; showOriginal?: boolean }
  >;
  translatingMsgIds: Record<string, boolean>;
  readingLocale: string;
  liveNowMs: number;
  viewerCoords: { lat: number; lng: number } | null;
  chunkUploadProgress?: Record<string, { completed: number; total: number }>;
  readReceiptsEnabled: boolean;
  voicePlaybackSpeed: 1 | 1.5 | 2;
  voiceAutoPlayNext: boolean;
  queuedAutoPlay: { msgId: string; nonce: number } | null;
  animatedReactionsEnabled: boolean;
  allowStickersAndReactions: boolean;
  maintenanceBlocked: boolean;
  bubbleStyle: string;
  bubbleRadiusClass: string;
  bubblePaddingClass: string;
  canRetryMediaChunks: boolean;
  canOpenUserProfile: boolean;
  canStartDirectChat: boolean;
  txLabels: {
    translating: string;
    translatedFrom: string;
    showOriginal: string;
    translate: string;
  };
  chatOpenedAtMsRef: React.MutableRefObject<number>;
  messageRefs: React.MutableRefObject<Record<string, HTMLDivElement | null>>;
  touchSwipeRef: React.MutableRefObject<{ msgId: string; startX: number; startY: number } | null>;
  handlersRef: React.MutableRefObject<MessageListActionHandlers>;
}

const MemoizedMessageList = React.memo<MemoizedMessageListProps>(({
  messages,
  messageMap,
  currentUserId,
  currentUserName,
  chatType,
  locale,
  peerDirectories,
  peerEntry,
  searchQuery,
  activeMatchId,
  highlightedMsgId,
  editingMessageId,
  editingMessageText,
  savingMessageEdit,
  swipeReplyState,
  reactionBurst,
  selectedMessageMenuId,
  translatedMsgs,
  translatingMsgIds,
  readingLocale,
  liveNowMs,
  viewerCoords,
  chunkUploadProgress,
  readReceiptsEnabled,
  voicePlaybackSpeed,
  voiceAutoPlayNext,
  queuedAutoPlay,
  animatedReactionsEnabled,
  allowStickersAndReactions,
  maintenanceBlocked,
  bubbleStyle,
  bubbleRadiusClass,
  bubblePaddingClass,
  canRetryMediaChunks,
  canOpenUserProfile,
  canStartDirectChat,
  txLabels,
  chatOpenedAtMsRef,
  messageRefs,
  touchSwipeRef,
  handlersRef,
}) => {
  return (
    <>
      {messages.map((msg, index) => {
        const isMine = msg.senderId === currentUserId;
        const replied = msg.replyToId ? messageMap.get(msg.replyToId) : undefined;
        const prevMsg = index > 0 ? messages[index - 1] : null;
        const showDayDivider =
          !prevMsg ||
          new Date(prevMsg.createdAtMs).toDateString() !==
            new Date(msg.createdAtMs).toDateString();
        const isGroupedWithPrev = Boolean(
          prevMsg &&
            !showDayDivider &&
            prevMsg.senderId === msg.senderId &&
            msg.createdAtMs - prevMsg.createdAtMs < 180_000
        );

        const reactionEntries = msg.reactions
          ? Object.entries(msg.reactions).filter(([, uids]) => uids && uids.length > 0)
          : [];
        const soloEmojis =
          msg.kind === 'text' &&
          !msg.sticker &&
          !msg.decryptionError &&
          editingMessageId !== msg.id
            ? parseSoloEmojiMessage(msg.text)
            : null;
        const isTranslationShown = Boolean(
          translatedMsgs[msg.id] && !translatedMsgs[msg.id]?.showOriginal
        );
        const isBorderlessExpressive = Boolean(
          (msg.sticker && !msg.decryptionError && !replied) ||
            (soloEmojis && !replied && !isTranslationShown)
        );
        const isMenuSelected = selectedMessageMenuId === msg.id;
        const isHighlighted =
          highlightedMsgId === msg.id || activeMatchId === msg.id || isMenuSelected;
        const swipeOffset = swipeReplyState?.msgId === msg.id ? swipeReplyState.offsetX : 0;
        const isFreshMessage = msg.createdAtMs > chatOpenedAtMsRef.current;

        const isStandalonePhoto = Boolean(
          msg.kind === 'image' &&
            msg.mediaDataUrl &&
            !msg.decryptionError &&
            !replied &&
            !msg.forwarded &&
            (!msg.text || msg.text.trim() === (msg.mediaName || '').trim()) &&
            msg.status !== 'failed'
        );
        const hasVideoPlayer = Boolean(
          msg.kind === 'file' &&
            msg.mediaDataUrl &&
            !msg.decryptionError &&
            (msg.mediaMimeType?.startsWith('video/') ||
              msg.mediaDataUrl.startsWith('data:video/'))
        );
        const isCompactMediaFrame = isStandalonePhoto || (hasVideoPlayer && !replied && !msg.forwarded);
        const showCornerTail = !isGroupedWithPrev && !isBorderlessExpressive;

        return (
          <React.Fragment key={msg.id}>
            {showDayDivider && (
              <div className="sticky top-2 z-20 flex justify-center py-2 pointer-events-none">
                <span className="rounded-lg bg-white/95 dark:bg-[#182229]/95 px-3 py-1 text-[11.5px] font-medium text-[#54656F] dark:text-[#8696A0] shadow-[0_1px_1px_rgba(11,20,26,0.13)] backdrop-blur-xs">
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
                  handlersRef.current.setSwipeReplyState({
                    msgId: msg.id,
                    offsetX: Math.min(72, Math.round(dx * 0.7)),
                  });
                }
              }}
              onTouchEnd={() => {
                if (swipeReplyState?.msgId === msg.id && swipeReplyState.offsetX >= 38) {
                  handlersRef.current.activateReply(msg);
                }
                touchSwipeRef.current = null;
                handlersRef.current.setSwipeReplyState(null);
              }}
              onTouchCancel={() => {
                touchSwipeRef.current = null;
                handlersRef.current.setSwipeReplyState(null);
              }}
              style={
                swipeOffset > 0
                  ? { transform: `translateX(${swipeOffset}px)`, transition: 'none' }
                  : { transition: 'transform 160ms ease-out' }
              }
              className={`group relative flex flex-col px-2 ${
                isFreshMessage ? 'clearline-msg-enter ' : ''
              }${
                isGroupedWithPrev
                  ? bubbleStyle === 'compact'
                    ? 'mt-[2px]'
                    : 'mt-[3px]'
                  : bubbleStyle === 'compact'
                  ? 'mt-2'
                  : 'mt-2.5'
              } ${isMine ? 'items-end' : 'items-start'}`}
            >
              {swipeOffset > 14 && (
                <span
                  aria-hidden="true"
                  className={`absolute left-1 top-1/2 -translate-y-1/2 -translate-x-7 h-8 w-8 rounded-full flex items-center justify-center shadow-sm transition-colors ${
                    swipeOffset >= 38
                      ? 'bg-[#008069] dark:bg-[#00A884] text-white scale-105'
                      : 'bg-black/25 dark:bg-white/20 text-white'
                  }`}
                >
                  <Reply className="h-4 w-4" />
                </span>
              )}
              <div className={`flex items-center gap-2 max-w-full ${isMine ? 'flex-row-reverse' : 'flex-row'}`}>
              <div
                onClick={(e) => handlersRef.current.handleMessageBubbleClick(e, msg)}
                onDoubleClick={(e) => {
                  if (
                    editingMessageId === msg.id ||
                    !allowStickersAndReactions ||
                    maintenanceBlocked
                  ) {
                    return;
                  }
                  const target = e.target as HTMLElement | null;
                  if (target?.closest('a, button, input, textarea, video, audio')) return;
                  e.stopPropagation();
                  void handlersRef.current.handleReactionSelect(msg.id, '❤️');
                }}
                onContextMenu={(e) => handlersRef.current.handleMessageBubbleContextMenu(e, msg)}
                className={`relative max-w-[86%] sm:max-w-[68%] ${
                  isBorderlessExpressive
                    ? 'bg-transparent p-1 shadow-none'
                    : `${bubbleRadiusClass} ${
                        isCompactMediaFrame ? 'p-1 text-[14.2px]' : bubblePaddingClass
                      } shadow-[0_1px_0.5px_rgba(11,20,26,0.14)] ${
                        isMine
                          ? `bg-[#D9FDD3] dark:bg-[#005C4B] text-[#111B21] dark:text-[#E9EDEF] ${
                              isGroupedWithPrev ? '' : 'rounded-tr-none'
                            }`
                          : `bg-white dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] ${
                              isGroupedWithPrev ? '' : 'rounded-tl-none'
                            }`
                      }`
                } transition-shadow ${
                  editingMessageId === msg.id ? '' : 'cursor-pointer'
                } ${
                  isMenuSelected
                    ? 'ring-2 ring-[#00A884] ring-offset-2 dark:ring-offset-[#0B141A]'
                    : isHighlighted
                    ? 'ring-2 ring-amber-400 ring-offset-2 dark:ring-offset-[#0B141A]'
                    : ''
                }`}
              >
                {showCornerTail && (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 8 13"
                    width="8"
                    height="13"
                    className={`pointer-events-none absolute top-0 ${
                      isMine
                        ? '-right-[7px] text-[#D9FDD3] dark:text-[#005C4B]'
                        : '-left-[7px] text-white dark:text-[#202C33]'
                    }`}
                  >
                    {isMine ? (
                      <path
                        fill="currentColor"
                        d="M5.188 1H0v11.193l6.467-8.625C7.526 2.156 6.958 1 5.188 1z"
                      />
                    ) : (
                      <path
                        fill="currentColor"
                        d="M1.533 3.568L8 12.193V1H2.812C1.042 1 .474 2.156 1.533 3.568z"
                      />
                    )}
                  </svg>
                )}
                {editingMessageId !== msg.id && (
                  <div
                    className={`hidden sm:flex items-center gap-0.5 absolute -top-8 z-20 opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-within:opacity-100 focus-within:pointer-events-auto transition-all duration-150 ${
                      isMine ? 'right-0' : 'left-0'
                    }`}
                  >
                    {allowStickersAndReactions &&
                      !maintenanceBlocked &&
                      msg.status === 'sent' && (
                        <div className="flex items-center gap-0.5 rounded-full border border-slate-200/90 dark:border-slate-700 bg-white/95 dark:bg-[#182229]/95 px-1.5 py-0.5 shadow-lg backdrop-blur-xs">
                          {['👍', '❤️', '😂', '🔥', '🎉'].map((quickEmoji) => {
                            const already = msg.reactions?.[quickEmoji]?.includes(currentUserId);
                            return (
                              <button
                                key={quickEmoji}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handlersRef.current.handleReactionSelect(msg.id, quickEmoji);
                                }}
                                aria-label={`React with ${quickEmoji}`}
                                className={`h-6 w-6 flex items-center justify-center rounded-full text-sm transition-transform hover:scale-125 active:scale-90 cursor-pointer ${
                                  already ? 'bg-[#00A884]/20 ring-1 ring-[#00A884]/50' : ''
                                }`}
                              >
                                {quickEmoji}
                              </button>
                            );
                          })}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handlersRef.current.openMessageOptionsMenu(
                                msg,
                                e.currentTarget.closest('[data-msg-bubble]') ||
                                  e.currentTarget.parentElement?.parentElement?.parentElement ||
                                  null
                              );
                            }}
                            aria-label="More reactions"
                            title="More reactions & actions"
                            className="h-6 w-6 flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <SmilePlus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlersRef.current.openMessageOptionsMenu(
                          msg,
                          e.currentTarget.parentElement?.parentElement || null
                        );
                      }}
                      aria-label="Message options"
                      title="Message options"
                      className="h-7 w-7 flex items-center justify-center rounded-full border border-slate-200/90 dark:border-slate-700 bg-white/95 dark:bg-[#182229]/95 text-[#54656F] dark:text-[#AEBAC1] hover:text-[#111B21] dark:hover:text-white cursor-pointer shadow-md"
                    >
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                <MessageReactionBurst
                  visible={reactionBurst?.msgId === msg.id}
                  emoji={reactionBurst?.msgId === msg.id ? reactionBurst.emoji : '❤️'}
                  burstKey={reactionBurst?.msgId === msg.id ? reactionBurst.seq : 'idle'}
                />
                {msg.forwarded && (
                  <p
                    className={`mb-1 flex items-center gap-1 text-[11px] italic ${
                      isMine ? 'text-[#54656F] dark:text-[#8696A0]' : 'text-[#54656F] dark:text-[#8696A0]'
                    }`}
                  >
                    <Forward className="h-3 w-3 shrink-0" />
                    <span>Forwarded</span>
                  </p>
                )}

                {!isMine && chatType === 'group' && !isGroupedWithPrev && (
                  <button
                    type="button"
                    onClick={() => handlersRef.current.onOpenUserProfile?.(msg.senderId)}
                    disabled={!canOpenUserProfile}
                    className="text-[11px] font-semibold text-[#008069] dark:text-[#00A884] mb-1 hover:underline cursor-pointer disabled:cursor-default inline-flex items-center gap-1 text-left max-w-full"
                  >
                    <span className="truncate">
                      {resolveSenderDisplayName(
                        msg.senderId,
                        msg.senderName,
                        currentUserId,
                        peerDirectories,
                        currentUserName
                      )}
                    </span>
                    {peerDirectories?.[msg.senderId]?.verifiedBadge && (
                      <VerifiedBadge size="xs" />
                    )}
                  </button>
                )}

                {replied && (
                  <button
                    type="button"
                    onClick={() => handlersRef.current.scrollToMessage(replied.id)}
                    className={`w-full text-left mb-2 rounded-lg border-l-4 px-2.5 py-1.5 text-xs transition-opacity hover:opacity-90 cursor-pointer ${
                      isMine
                        ? 'border-[#008069] dark:border-[#00A884] bg-black/[0.06] dark:bg-black/25 text-[#111B21] dark:text-[#E9EDEF]'
                        : 'border-[#008069] dark:border-[#00A884] bg-[#F0F2F5] dark:bg-[#111B21] text-[#111B21] dark:text-[#E9EDEF]'
                    }`}
                  >
                    <p className="font-semibold text-[11px] text-[#008069] dark:text-[#00A884]">
                      {resolveSenderDisplayName(
                        replied.senderId,
                        replied.senderName,
                        currentUserId,
                        peerDirectories,
                        currentUserName
                      )}
                    </p>
                    <p dir="auto" className="truncate opacity-80">
                      {replied.text}
                    </p>
                  </button>
                )}

                {msg.kind !== 'text' &&
                  !msg.mediaDataUrl &&
                  !msg.decryptionError &&
                  (msg.chunkCount || 0) > 0 && (
                    <div
                      className={`mb-1.5 rounded-xl px-3 py-2 text-xs border flex items-center justify-between gap-2 ${
                        isMine
                          ? 'bg-black/[0.06] dark:bg-black/25 border-black/10 dark:border-white/15 text-[#111B21] dark:text-[#E9EDEF]'
                          : 'bg-[#F0F2F5] dark:bg-[#111B21] border-[#E9EDEF] dark:border-[#2A3942] text-[#54656F] dark:text-[#8696A0]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0 text-[#00A884]" />
                        <span className="truncate">
                          Loading {msg.chunkCount} encrypted media chunks...
                        </span>
                      </span>
                      {canRetryMediaChunks && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handlersRef.current.onRetryMediaChunks?.(msg.id);
                          }}
                          className="min-h-[26px] px-2 rounded-lg bg-[#008069] dark:bg-[#00A884] text-white text-[11px] font-semibold shrink-0 hover:opacity-90 cursor-pointer"
                        >
                          Retry
                        </button>
                      )}
                    </div>
                  )}

                {msg.kind === 'image' && msg.mediaDataUrl && (() => {
                  const safeImgSrc = sanitizeSafeImageSrc(msg.mediaDataUrl);
                  if (!safeImgSrc) return null;
                  const hasCaption = Boolean(
                    msg.text && msg.text.trim() !== (msg.mediaName || '').trim()
                  );
                  return (
                    <div className={isStandalonePhoto ? '' : 'mb-1.5 space-y-1.5'}>
                      <div className="relative group/img inline-block max-w-full">
                        <button
                          type="button"
                          onClick={() => handlersRef.current.setLightboxImage(safeImgSrc)}
                          className="block overflow-hidden rounded-[9px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A884]"
                        >
                          <img
                            src={safeImgSrc}
                            alt={msg.mediaName || 'Encrypted shared photo'}
                            referrerPolicy="no-referrer"
                            className="max-h-72 w-auto max-w-full object-cover rounded-[9px]"
                          />
                        </button>
                        {msg.mediaWidth && msg.mediaHeight && (
                          <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/55 backdrop-blur-xs px-1.5 py-0.5 text-[10px] font-mono text-white opacity-0 group-hover/img:opacity-100 transition-opacity">
                            {msg.mediaWidth}×{msg.mediaHeight}
                          </span>
                        )}
                      </div>
                      {hasCaption && (
                        <p
                          dir="auto"
                          className={`whitespace-pre-wrap break-words leading-relaxed ${
                            isCompactMediaFrame ? 'px-2 pt-1.5' : ''
                          }`}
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
                    messageId={msg.id}
                    mediaName={msg.mediaName}
                    waveform={msg.waveform}
                    durationSec={msg.mediaDurationSec}
                    languageName={getLocaleOption(readingLocale)?.englishName}
                    senderName={resolveSenderDisplayName(
                      msg.senderId,
                      msg.senderName,
                      currentUserId,
                      peerDirectories,
                      currentUserName
                    )}
                    senderPhotoUrl={
                      !isMine && peerEntry?.uid === msg.senderId
                        ? peerEntry.avatarDataUrl || peerEntry.photoURL
                        : undefined
                    }
                    defaultPlaybackSpeed={voicePlaybackSpeed}
                    autoPlayTrigger={
                      queuedAutoPlay?.msgId === msg.id ? queuedAutoPlay.nonce : 0
                    }
                    onPlaybackEnded={() => {
                      if (!voiceAutoPlayNext) return;
                      const nextAudio = messages
                        .slice(index + 1)
                        .find((cand) => cand.kind === 'audio' && cand.mediaDataUrl);
                      if (nextAudio) {
                        handlersRef.current.setQueuedAutoPlay((prev) => ({
                          msgId: nextAudio.id,
                          nonce: (prev?.nonce || 0) + 1,
                        }));
                      }
                    }}
                  />
                )}

                {msg.kind === 'file' && msg.mediaDataUrl && (() => {
                  const isVid = Boolean(
                    msg.mediaMimeType?.startsWith('video/') ||
                      msg.mediaDataUrl.startsWith('data:video/')
                  );
                  const docBadge = getDocumentBadgeMeta(msg.mediaName, msg.mediaMimeType);
                  const docPreviewMode = isVid
                    ? null
                    : isPreviewableDocument(msg.mediaName, msg.mediaMimeType);
                  const durLabel = formatMediaDuration(msg.mediaDurationSec);
                  const uploadProg =
                    msg.status === 'queued' ? chunkUploadProgress?.[msg.id] : undefined;
                  const uploadPct = uploadProg && uploadProg.total > 0
                    ? Math.min(100, Math.round((uploadProg.completed / uploadProg.total) * 100))
                    : null;
                  return (
                    <div className="mb-1.5 space-y-1.5">
                      {isVid ? (
                        <div className="relative overflow-hidden rounded-xl bg-black border border-black/15 dark:border-white/10">
                          <video
                            controls
                            playsInline
                            preload="metadata"
                            poster={msg.videoPosterDataUrl}
                            src={msg.mediaDataUrl}
                            className="max-h-72 w-full rounded-xl bg-black object-contain"
                          />
                          <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1.5 rounded-md bg-black/70 backdrop-blur-xs px-2 py-0.5 text-[10px] font-mono text-white">
                            <Video className="h-3 w-3 text-[#25D366]" />
                            {durLabel && <span>{durLabel}</span>}
                            {durLabel && msg.mediaSize ? <span>·</span> : null}
                            {msg.mediaSize ? <span>{formatBytes(msg.mediaSize)}</span> : null}
                          </div>
                          <div className="absolute top-2 right-2 flex items-center gap-1.5">
                            <a
                              href={msg.mediaDataUrl}
                              download={msg.mediaName || 'clearline-video.mp4'}
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Download ${msg.mediaName || 'video'}`}
                              title="Save video"
                              className="h-8 w-8 rounded-lg bg-black/70 text-white hover:bg-black/90 flex items-center justify-center"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handlersRef.current.setLightboxVideo({
                                  src: msg.mediaDataUrl!,
                                  name: msg.mediaName,
                                  poster: msg.videoPosterDataUrl,
                                });
                              }}
                              aria-label="Expand video"
                              title="Full Screen Video"
                              className="h-8 w-8 rounded-lg bg-black/70 text-white hover:bg-black/90 flex items-center justify-center cursor-pointer"
                            >
                              <Maximize2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {uploadProg && (
                            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/60 to-transparent px-3 pt-5 pb-2.5">
                              <div className="flex items-center justify-between text-[11px] font-medium text-white mb-1">
                                <span className="inline-flex items-center gap-1.5">
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#25D366]" />
                                  Uploading encrypted video ({uploadProg.completed}/{uploadProg.total})
                                </span>
                                <span className="font-mono font-semibold">{uploadPct}%</span>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-white/25 overflow-hidden">
                                <div
                                  className="h-full bg-[#25D366] transition-all duration-200"
                                  style={{ width: `${uploadPct ?? 0}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div
                          className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium border ${
                            isMine
                              ? 'bg-black/[0.06] dark:bg-black/25 border-black/10 dark:border-white/15 text-[#111B21] dark:text-[#E9EDEF]'
                              : 'bg-[#F0F2F5] dark:bg-[#111B21] border-[#E9EDEF] dark:border-[#2A3942] text-[#111B21] dark:text-[#E9EDEF]'
                          }`}
                        >
                          <span
                            className={`h-9 min-w-[38px] px-1.5 rounded-lg border flex items-center justify-center text-[10px] font-extrabold tracking-wide shrink-0 ${docBadge.badgeClass}`}
                          >
                            {docBadge.extLabel}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold leading-tight">
                              {renderHighlightedText(msg.mediaName || 'Attachment', searchQuery)}
                            </p>
                            <p className="text-[10px] font-mono opacity-75 mt-0.5 tabular-nums">
                              {formatBytes(msg.mediaSize)}
                              {durLabel ? ` · ${durLabel}` : ''}
                              {msg.mediaWidth && msg.mediaHeight
                                ? ` · ${msg.mediaWidth}×${msg.mediaHeight}`
                                : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {docPreviewMode && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlersRef.current.setPreviewDocument({
                                    name: msg.mediaName || 'Document',
                                    mimeType: msg.mediaMimeType,
                                    dataUrl: msg.mediaDataUrl!,
                                    size: msg.mediaSize,
                                    previewMode: docPreviewMode,
                                  });
                                }}
                                aria-label={`Preview ${msg.mediaName || 'file'}`}
                                title="Preview File"
                                className="min-h-[32px] px-2 rounded-lg bg-white/80 dark:bg-slate-800/80 border border-black/10 dark:border-white/10 text-[11px] font-semibold inline-flex items-center gap-1 hover:opacity-90 cursor-pointer"
                              >
                                <Eye className="h-3.5 w-3.5 text-[#00A884]" />
                                <span className="hidden sm:inline">Preview</span>
                              </button>
                            )}
                            <a
                              href={msg.mediaDataUrl}
                              download={msg.mediaName || 'encrypted-attachment'}
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`Download ${msg.mediaName || 'file'}`}
                              title="Download File"
                              className="min-h-[32px] min-w-[32px] px-2 rounded-lg bg-[#008069] dark:bg-[#00A884] text-white inline-flex items-center justify-center hover:opacity-90"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </a>
                          </div>
                        </div>
                      )}
                      {msg.text &&
                        msg.text.trim() !== (msg.mediaName || '').trim() && (
                          <p
                            dir="auto"
                            className={`whitespace-pre-wrap break-words leading-relaxed ${
                              isCompactMediaFrame ? 'px-2 pt-1.5' : ''
                            }`}
                          >
                            {renderRichMessageText(msg.text, searchQuery, isMine)}
                          </p>
                        )}
                    </div>
                  );
                })()}

                {(msg.kind === 'text' || msg.decryptionError) && (() => {
                  if (msg.gif && !msg.decryptionError) {
                    return (
                      <div className="flex flex-col items-start py-0.5">
                        <AnimatedGifCard
                          gif={msg.gif}
                          size="bubble"
                          animated={animatedReactionsEnabled}
                          onReplayClick={() => handlersRef.current.setLightboxGif(msg.gif!)}
                        />
                      </div>
                    );
                  }
                  if (msg.sticker && !msg.decryptionError) {
                    return (
                      <div className="flex flex-col items-center py-0.5">
                        <StickerGraphic
                          stickerId={msg.sticker.id}
                          size="lg"
                          labelFallback={msg.sticker.label}
                          animated={animatedReactionsEnabled}
                          interactive
                        />
                      </div>
                    );
                  }
                  const structuredPoll =
                    msg.kind === 'text' && !msg.decryptionError
                      ? parsePollPayload(msg.text)
                      : null;
                  if (structuredPoll) {
                    const voteCounts = structuredPoll.options.map((_, idx) => {
                      const emoji = POLL_OPTION_EMOJIS[idx];
                      return emoji ? (msg.reactions?.[emoji]?.length || 0) : 0;
                    });
                    const maxVotes = Math.max(1, ...voteCounts);
                    const totalVotes = voteCounts.reduce((acc, n) => acc + n, 0);
                    return (
                      <div className="min-w-[230px] max-w-[290px] space-y-2.5 py-0.5">
                        <p className="text-sm font-bold leading-snug">
                          {structuredPoll.question}
                        </p>
                        <div className="space-y-2">
                          {structuredPoll.options.map((opt, idx) => {
                            const emoji = POLL_OPTION_EMOJIS[idx] || '✅';
                            const voters = msg.reactions?.[emoji] || [];
                            const count = voters.length;
                            const votedByMe = voters.includes(currentUserId);
                            const pct = totalVotes > 0 ? Math.round((count / maxVotes) * 100) : 0;
                            return (
                              <button
                                key={`${structuredPoll.id}_${idx}`}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handlersRef.current.handleReactionSelect(msg.id, emoji);
                                }}
                                className="w-full text-left space-y-1 cursor-pointer group/poll"
                              >
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="inline-flex items-center gap-2 min-w-0 font-medium">
                                    <span
                                      className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${
                                        votedByMe
                                          ? 'bg-[#00A884] border-[#00A884] text-white'
                                          : 'border-slate-400 dark:border-slate-500'
                                      }`}
                                    >
                                      {votedByMe && <Check className="h-2.5 w-2.5" />}
                                    </span>
                                    <span className="truncate">{opt}</span>
                                  </span>
                                  <span className="text-[11px] font-semibold opacity-75 tabular-nums shrink-0">
                                    {count}
                                  </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                                  <div
                                    style={{ width: `${pct}%` }}
                                    className="h-full rounded-full bg-[#00A884] transition-all duration-300"
                                  />
                                </div>
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-[11px] opacity-70">
                          {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'} · Tap option to vote
                        </p>
                      </div>
                    );
                  }

                  const structuredEvent =
                    msg.kind === 'text' && !msg.decryptionError
                      ? parseEventPayload(msg.text)
                      : null;
                  if (structuredEvent) {
                    const goingCount = msg.reactions?.[EVENT_RSVP_EMOJIS.going]?.length || 0;
                    const maybeCount = msg.reactions?.[EVENT_RSVP_EMOJIS.maybe]?.length || 0;
                    const cantCount = msg.reactions?.[EVENT_RSVP_EMOJIS.cantGo]?.length || 0;
                    return (
                      <div className="min-w-[230px] max-w-[290px] rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.04] dark:bg-black/25 p-3 space-y-2.5">
                        <div className="flex items-start gap-2.5">
                          <span className="h-10 w-10 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                            <Calendar className="h-5 w-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold leading-snug">
                              {structuredEvent.title}
                            </p>
                            <p className="text-xs opacity-80 mt-0.5">
                              {structuredEvent.dateIso} · {structuredEvent.timeText}
                            </p>
                            {structuredEvent.location && (
                              <p className="text-[11px] opacity-75 flex items-center gap-1 mt-0.5 truncate">
                                <MapPin className="h-3 w-3 shrink-0" />
                                <span className="truncate">{structuredEvent.location}</span>
                              </p>
                            )}
                          </div>
                        </div>
                        {structuredEvent.description && (
                          <p className="text-xs opacity-85 leading-snug">
                            {structuredEvent.description}
                          </p>
                        )}
                        <div className="grid grid-cols-3 gap-1.5 pt-1">
                          {[
                            { label: 'Going', emoji: EVENT_RSVP_EMOJIS.going, count: goingCount },
                            { label: 'Maybe', emoji: EVENT_RSVP_EMOJIS.maybe, count: maybeCount },
                            { label: "Can't go", emoji: EVENT_RSVP_EMOJIS.cantGo, count: cantCount },
                          ].map((rsvp) => {
                            const active = msg.reactions?.[rsvp.emoji]?.includes(currentUserId);
                            return (
                              <button
                                key={rsvp.label}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handlersRef.current.handleReactionSelect(msg.id, rsvp.emoji);
                                }}
                                className={`min-h-[30px] px-1.5 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors ${
                                  active
                                    ? 'bg-[#00A884] border-[#00A884] text-white'
                                    : 'border-black/15 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/10'
                                }`}
                              >
                                {rsvp.label} {rsvp.count > 0 ? `(${rsvp.count})` : ''}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }

                  const structuredContact =
                    msg.kind === 'text' && !msg.decryptionError
                      ? parseContactCardPayload(msg.text)
                      : null;
                  if (structuredContact) {
                    const initial = structuredContact.displayName.slice(0, 1).toUpperCase() || 'C';
                    return (
                      <div className="min-w-[215px] max-w-[270px] rounded-xl border border-black/10 dark:border-white/15 bg-black/[0.04] dark:bg-black/25 p-3 space-y-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="h-10 w-10 rounded-full bg-sky-500/20 text-sky-600 dark:text-sky-300 font-bold text-sm flex items-center justify-center shrink-0">
                            {initial}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-bold truncate">
                              {structuredContact.displayName}
                            </p>
                            <p className="text-[11px] opacity-75 truncate">
                              {structuredContact.phoneNumber ||
                                (structuredContact.username ? `@${structuredContact.username}` : 'ClearLine Contact')}
                            </p>
                          </div>
                        </div>
                        {structuredContact.uid && (canStartDirectChat || canOpenUserProfile) && (
                          <div className="flex items-center gap-1.5 pt-1 border-t border-black/10 dark:border-white/10">
                            {canOpenUserProfile && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlersRef.current.onOpenUserProfile?.(structuredContact.uid!);
                                }}
                                className="flex-1 min-h-[32px] rounded-lg border border-black/15 dark:border-white/15 text-[11px] font-semibold cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
                              >
                                View Info
                              </button>
                            )}
                            {canStartDirectChat && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const matched = peerDirectories?.[structuredContact.uid!];
                                  if (matched) {
                                    void handlersRef.current.onStartDirectChat?.(matched);
                                  } else {
                                    handlersRef.current.onOpenUserProfile?.(structuredContact.uid!);
                                  }
                                }}
                                className="flex-1 min-h-[32px] rounded-lg bg-[#00A884] text-white text-[11px] font-semibold cursor-pointer hover:opacity-95"
                              >
                                Message
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  }

                  const sharedLoc =
                    msg.kind === 'text' && !msg.decryptionError
                      ? parseSharedLocationText(msg.text)
                      : null;
                  if (sharedLoc) {
                    const mapUrl =
                      sanitizeSafeExternalUrl(buildOsmMapUrl(sharedLoc.lat, sharedLoc.lng)) ||
                      '#';
                    const directionsUrl =
                      sanitizeSafeExternalUrl(
                        buildOsmDirectionsUrl(sharedLoc.lat, sharedLoc.lng)
                      ) || mapUrl;
                    const embedUrl = sanitizeSafeExternalUrl(
                      buildOsmEmbedUrl(
                        sharedLoc.lat,
                        sharedLoc.lng,
                        sharedLoc.accuracyMeters ? 0.009 : 0.028
                      )
                    );
                    const distanceKm = viewerCoords
                      ? computeHaversineKm(
                          viewerCoords.lat,
                          viewerCoords.lng,
                          sharedLoc.lat,
                          sharedLoc.lng
                        )
                      : null;
                    return (
                      <div
                        className={`rounded-xl border overflow-hidden w-full min-w-[230px] sm:min-w-[270px] max-w-[320px] ${
                          isMine
                            ? 'bg-black/[0.06] dark:bg-black/25 border-black/10 dark:border-white/15 text-[#111B21] dark:text-[#E9EDEF]'
                            : 'bg-[#F0F2F5] dark:bg-[#111B21] border-[#E9EDEF] dark:border-[#2A3942] text-[#111B21] dark:text-[#E9EDEF]'
                        }`}
                      >
                        {embedUrl && (
                          <div className="relative h-36 sm:h-40 w-full bg-slate-200 dark:bg-[#0B141A] border-b border-black/10 dark:border-white/10">
                            <iframe
                              title={`Map for ${sharedLoc.label}`}
                              src={embedUrl}
                              loading="lazy"
                              className="h-full w-full border-0"
                            />
                            <div className="pointer-events-none absolute top-2 right-2 flex items-center gap-1">
                              {distanceKm !== null && (
                                <span className="rounded-full bg-[#008069]/90 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                                  {formatDistanceKm(distanceKm)} away
                                </span>
                              )}
                              {sharedLoc.accuracyMeters && (
                                <span className="rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-mono text-white backdrop-blur-xs">
                                  ±{sharedLoc.accuracyMeters}m
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                        <div className="p-2.5 space-y-2">
                          <div className="flex items-start gap-2">
                            <MapPin className="h-4 w-4 shrink-0 mt-0.5 text-[#008069] dark:text-[#00A884]" />
                            <div className="min-w-0">
                              <p className="text-xs font-bold leading-snug">
                                {renderHighlightedText(sharedLoc.label, searchQuery)}
                              </p>
                              <p className="font-mono text-[11px] tabular-nums mt-0.5 text-[#54656F] dark:text-[#8696A0]">
                                {sharedLoc.lat.toFixed(4)}, {sharedLoc.lng.toFixed(4)}
                                {sharedLoc.accuracyMeters
                                  ? ` · ±${sharedLoc.accuracyMeters}m`
                                  : ' · Approximate area'}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <a
                              href={mapUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[32px] px-2.5 rounded-lg bg-[#008069] dark:bg-[#00A884] text-white text-[11px] font-semibold inline-flex items-center gap-1 hover:opacity-90"
                            >
                              <ExternalLink className="h-3 w-3" />
                              <span>Open Map</span>
                            </a>
                            <a
                              href={directionsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[32px] px-2.5 rounded-lg border border-black/15 dark:border-white/15 text-[#111B21] dark:text-[#E9EDEF] hover:bg-black/5 dark:hover:bg-white/10 text-[11px] font-medium inline-flex items-center gap-1"
                            >
                              <Navigation className="h-3 w-3 text-[#008069] dark:text-[#00A884]" />
                              <span>Directions</span>
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                void navigator.clipboard.writeText(
                                  `${sharedLoc.lat.toFixed(5)}, ${sharedLoc.lng.toFixed(5)}`
                                )
                              }
                              className="min-h-[32px] px-2.5 rounded-lg border border-black/15 dark:border-white/15 text-[#111B21] dark:text-[#E9EDEF] hover:bg-black/5 dark:hover:bg-white/10 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Copy className="h-3 w-3" />
                              <span>Copy</span>
                            </button>
                          </div>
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
                          onChange={(e) => handlersRef.current.setEditingMessageText(e.target.value)}
                          className={`w-full rounded-xl border p-2 text-xs sm:text-sm focus:outline-none ${
                            isMine
                              ? 'border-black/15 dark:border-white/20 bg-white/80 dark:bg-black/25 text-[#111B21] dark:text-white'
                              : 'border-[#E9EDEF] dark:border-[#2A3942] bg-[#F0F2F5] dark:bg-[#111B21] text-[#111B21] dark:text-white'
                          }`}
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              handlersRef.current.setEditingMessageId(null);
                              handlersRef.current.setEditingMessageText('');
                            }}
                            className="min-h-[28px] px-2.5 rounded-lg border border-black/15 dark:border-white/20 text-[#54656F] dark:text-[#E9EDEF] text-[11px] font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={savingMessageEdit || !editingMessageText.trim()}
                            onClick={() => void handlersRef.current.handleSaveEditedMessage(msg.id)}
                            className="min-h-[28px] px-3 rounded-lg bg-[#008069] dark:bg-[#00A884] text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            {savingMessageEdit ? 'Saving...' : 'Save'}
                          </button>
                        </div>
                      </div>
                    );
                  }
                  if (soloEmojis && !showingTx) {
                    return (
                      <AnimatedSoloEmojis
                        emojis={soloEmojis}
                        animated={animatedReactionsEnabled}
                        align={isMine ? 'end' : 'start'}
                      />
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
                                  ? 'bg-black/[0.06] dark:bg-black/25 border-black/10 dark:border-white/15 text-[#111B21] dark:text-[#E9EDEF] hover:bg-black/10'
                                  : 'bg-[#F0F2F5] dark:bg-[#111B21] border-[#E9EDEF] dark:border-[#2A3942] text-[#111B21] dark:text-[#E9EDEF] hover:border-[#008069]/50'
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
                              ? 'border-black/10 dark:border-white/15 text-[#54656F] dark:text-[#80E5D0]'
                              : 'border-[#E9EDEF] dark:border-[#2A3942] text-[#54656F] dark:text-[#8696A0]'
                          }`}
                        >
                          {translatingMsgIds[msg.id] ? (
                            <span className="inline-flex items-center gap-1">
                              <Languages className="h-3 w-3 animate-pulse" />
                              <span>{txLabels.translating}</span>
                            </span>
                          ) : tx ? (
                            <>
                              <span className="inline-flex items-center gap-1">
                                <Languages className="h-3 w-3 shrink-0" />
                                <span>
                                  {showingTx
                                    ? `${txLabels.translatedFrom} ${tx.detectedLang}`
                                    : tx.detectedLang}
                                </span>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handlersRef.current.setTranslatedMsgs((prev) => ({
                                    ...prev,
                                    [msg.id]: {
                                      ...prev[msg.id],
                                      showOriginal: !prev[msg.id].showOriginal,
                                    },
                                  }))
                                }
                                className="font-semibold underline cursor-pointer"
                              >
                                {showingTx ? txLabels.showOriginal : txLabels.translate}
                              </button>
                            </>
                          ) : null}
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div
                  className={
                    isStandalonePhoto
                      ? 'pointer-events-none absolute bottom-2.5 right-2.5 z-10 flex items-center gap-1 rounded-full bg-black/55 backdrop-blur-xs px-2 py-0.5 text-[10.5px] font-mono tabular-nums text-white shadow-xs'
                      : `mt-1 flex items-center justify-end gap-1 text-[11px] font-mono tabular-nums ${
                          isCompactMediaFrame ? 'px-2 pb-1' : ''
                        } ${
                          isBorderlessExpressive
                            ? 'px-2 py-0.5 rounded-full bg-white/85 dark:bg-[#182229]/90 text-[#54656F] dark:text-[#AEBAC1] shadow-xs w-fit ml-auto'
                            : isMine
                            ? 'text-[#667781] dark:text-white/65'
                            : 'text-[#667781] dark:text-[#8696A0]'
                        }`
                  }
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
                  {isMine &&
                    (() => {
                      if (msg.status === 'failed') {
                        return (
                          <AlertCircle
                            className="h-3.5 w-3.5 text-rose-500 shrink-0"
                            aria-label="Failed to send"
                          />
                        );
                      }
                      if (msg.status === 'queued') {
                        return (
                          <Clock
                            className="h-3 w-3 shrink-0 opacity-85"
                            aria-label="Sending"
                          />
                        );
                      }
                      const deliveredList = msg.deliveredTo || [];
                      const readList = msg.readBy || [];
                      const isRead =
                        readReceiptsEnabled &&
                        (chatType === 'self' ||
                          readList.some((uid) => uid !== currentUserId));
                      const isDelivered =
                        chatType === 'self' ||
                        isRead ||
                        deliveredList.some((uid) => uid !== currentUserId);
                      if (isRead) {
                        return (
                          <CheckCheck
                            className="h-4 w-4 text-[#53BDEB] shrink-0"
                            aria-label="Read"
                          />
                        );
                      }
                      if (isDelivered) {
                        return (
                          <CheckCheck
                            className="h-4 w-4 shrink-0 opacity-85"
                            aria-label="Delivered"
                          />
                        );
                      }
                      return (
                        <Check
                          className="h-3.5 w-3.5 shrink-0 opacity-85"
                          aria-label="Sent"
                        />
                      );
                    })()}
                </div>
                {isMine && msg.status === 'failed' && (
                  <div className="mt-1.5 pt-1.5 border-t border-rose-500/25 flex flex-wrap items-center justify-between gap-2 text-[11px] font-sans">
                    <span className="text-rose-700 dark:text-rose-300 truncate max-w-[200px]">
                      {msg.errorMessage || 'Failed to send'}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      {handlersRef.current.onRetryFailedMessage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handlersRef.current.onRetryFailedMessage?.(msg.id);
                          }}
                          className="font-semibold text-[#008069] dark:text-[#00A884] hover:underline cursor-pointer"
                        >
                          Retry
                        </button>
                      )}
                      {handlersRef.current.onDismissFailedMessage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handlersRef.current.onDismissFailedMessage?.(msg.id);
                          }}
                          className="font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
              {(msg.kind === 'image' ||
                msg.gif ||
                (msg.kind === 'file' &&
                  Boolean(msg.mediaMimeType?.startsWith('video/')))) &&
                msg.status === 'sent' &&
                !msg.decryptionError && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlersRef.current.onForwardMessage(msg);
                    }}
                    aria-label="Forward media"
                    title="Forward"
                    className="h-8 w-8 rounded-full bg-black/15 dark:bg-white/15 hover:bg-black/25 dark:hover:bg-white/25 text-[#54656F] dark:text-[#E9EDEF] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  >
                    <Forward className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Animated Emoji Reactions Row tucked smoothly beneath bubble */}
              {reactionEntries.length > 0 && allowStickersAndReactions && (
                <div className="-mt-1.5 pt-1 relative z-10 max-w-[85%] sm:max-w-[70%]">
                  <AnimatedEmojiReactionsBar
                    reactions={msg.reactions}
                    currentUserId={currentUserId}
                    align={isMine ? 'end' : 'start'}
                    compact
                    animationsEnabled={animatedReactionsEnabled}
                    onToggleReaction={(emoji) => handlersRef.current.handleReactionSelect(msg.id, emoji)}
                  />
                </div>
              )}
            </div>
          </React.Fragment>
        );
      })}
    </>
  );
});

export const ChatViewport: React.FC<ChatViewportProps> = ({
  chat,
  messages,
  currentUserId,
  locale,
  theme,
  customization,
  typingPeers,
  recordingPeers = [],
  isOnline = true,
  voicePlaybackSpeed = 1,
  voiceAutoPlayNext = true,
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
  onCloseChat,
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
  onOpenQuickCall,
  onStartDirectCall,
  onStartDirectChat,
  currentUserName,
  homePeers = [],
  homeFeedPosts = [],
  savedContactUidSet,
  nowMs,
  hasMoreMessages = false,
  loadingOlderMessages = false,
  onLoadMoreMessages,
  onUpdateDisappearingTimer,
  peerDirectories,
  onRetryFailedMessage,
  onDismissFailedMessage,
  onResyncChatKey,
  onRetryMediaChunks,
  chunkUploadProgress,
  isChatMuted = false,
  isChatPinned = false,
  onToggleMuteChat,
  onTogglePinChat,
  onOpenNewGroup,
  savedContacts = [],
  customContactLists = [],
  onSaveContactListTags,
}) => {
  const { t } = useTranslation(locale);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [resyncingKey, setResyncingKey] = useState(false);
  const [replyTo, setReplyTo] = useState<DecryptedMessage | null>(null);
  const [composerError, setComposerError] = useState<string | null>(null);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleDateTime, setScheduleDateTime] = useState('');
  const [scheduleNotice, setScheduleNotice] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [lightboxVideo, setLightboxVideo] = useState<{
    src: string;
    name?: string;
    poster?: string;
  } | null>(null);
  const [lightboxGif, setLightboxGif] = useState<GifMessageMeta | null>(null);
  const [previewDocument, setPreviewDocument] = useState<{
    name: string;
    mimeType?: string;
    dataUrl: string;
    size?: number;
    previewMode: 'pdf' | 'text' | 'audio';
  } | null>(null);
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
  const [reactionBurst, setReactionBurst] = useState<{
    msgId: string;
    emoji: string;
    seq: number;
  } | null>(null);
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
  const [keepEmojiTrayOpen, setKeepEmojiTrayOpen] = useState(true);
  const [formatBarOpen, setFormatBarOpen] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [recordingPaused, setRecordingPaused] = useState(false);
  const [recordingLocked, setRecordingLocked] = useState(true);
  const [micDragOffset, setMicDragOffset] = useState<{ dx: number; dy: number } | null>(null);
  const [recordingLevels, setRecordingLevels] = useState<number[]>(DEFAULT_LIVE_LEVELS);
  const [pendingVoiceNote, setPendingVoiceNote] = useState<{
    dataUrl: string;
    mimeType: string;
    size: number;
    durationSec: number;
    waveform: number[];
  } | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<StagedAttachment[]>([]);
  const [sendingProgress, setSendingProgress] = useState<{ current: number; total: number } | null>(
    null
  );
  const [queuedAutoPlay, setQueuedAutoPlay] = useState<{ msgId: string; nonce: number } | null>(
    null
  );
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [unreadWhileScrolled, setUnreadWhileScrolled] = useState(0);

  const [showLiveLocationModal, setShowLiveLocationModal] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [locationDetecting, setLocationDetecting] = useState(false);
  const [locationDetectError, setLocationDetectError] = useState<string | null>(null);
  const [locationCoarsen, setLocationCoarsen] = useState(false);
  const [locationPreview, setLocationPreview] = useState<GeoLocationResult | null>(null);
  const [locationCustomLabel, setLocationCustomLabel] = useState('');
  const [selectedPickerPlace, setSelectedPickerPlace] = useState<WorldwidePlaceSuggestion | null>(
    null
  );
  const [disappearingPickerOpen, setDisappearingPickerOpen] = useState(false);
  const [savingDisappearingTimer, setSavingDisappearingTimer] = useState(false);
  const [liveNowMs, setLiveNowMs] = useState(() => Date.now());
  const [clearHistoryModalOpen, setClearHistoryModalOpen] = useState(false);
  const [clearOwnMessagesChecked, setClearOwnMessagesChecked] = useState(true);
  const [clearActionBusy, setClearActionBusy] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingMessageText, setEditingMessageText] = useState('');
  const [savingMessageEdit, setSavingMessageEdit] = useState(false);
  const [attachmentSheetMode, setAttachmentSheetMode] = useState<'menu' | 'gallery' | null>(null);
  const [previewEditorState, setPreviewEditorState] = useState<{
    items: StagedMediaItem[];
    hdEnabled: boolean;
  } | null>(null);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [aiImageModalOpen, setAiImageModalOpen] = useState(false);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [contactShareModalOpen, setContactShareModalOpen] = useState(false);
  const [mediaLinksDocsOpen, setMediaLinksDocsOpen] = useState(false);
  const [addToListModalOpen, setAddToListModalOpen] = useState(false);
  const [deletedPlaceholders, setDeletedPlaceholders] = useState<
    Array<{ id: string; createdAtMs: number }>
  >([]);
  const [swipeReplyState, setSwipeReplyState] = useState<{
    msgId: string;
    offsetX: number;
  } | null>(null);
  const [headerPresenceRevealed, setHeaderPresenceRevealed] = useState(false);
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
  const pendingScrollToBottomChatRef = useRef<string | null>(null);
  const dragDepthRef = useRef(0);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number | null>(null);
  const recordingPingTimerRef = useRef<number | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordedWaveformSamplesRef = useRef<number[]>([]);
  const cancelRecordingRef = useRef(false);
  const previewOnStopRef = useRef(false);
  const recordingPausedRef = useRef(false);
  const recordingSecondsRef = useRef(0);
  const recordTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const draftSaveTimerRef = useRef<number | null>(null);
  const chatOpenedAtMsRef = useRef<number>(Date.now());
  const micHoldRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startedAt: number;
    locked: boolean;
    cancelled: boolean;
    active: boolean;
    pendingAction?: 'send' | 'cancel' | null;
  } | null>(null);
  const micHoldCleanupRef = useRef<(() => void) | null>(null);
  const dictationRecRef = useRef<{ stop: () => void } | null>(null);
  const msgActionHandlersRef = useRef<MessageListActionHandlers>({} as MessageListActionHandlers);

  const typingActiveRef = useRef(false);
  const lastTypingEmitRef = useRef(0);
  const typingTimeoutRef = useRef<number | null>(null);

  const cleanupAudioAnalyser = () => {
    if (analyserRafRef.current !== null) {
      window.cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = null;
    }
    if (recordingPingTimerRef.current !== null) {
      window.clearInterval(recordingPingTimerRef.current);
      recordingPingTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setRecordingLevels(DEFAULT_LIVE_LEVELS);
  };

  const clearTypingSignal = () => {
    if (typingTimeoutRef.current !== null) {
      window.clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (typingActiveRef.current) {
      typingActiveRef.current = false;
      onTypingActivity(false, 'typing');
    }
  };

  const activateReply = (msg: DecryptedMessage) => {
    setReplyTo(msg);
    requestAnimationFrame(() => {
      composerInputRef.current?.focus();
    });
  };

  useEffect(() => {
    const currentChatId = chat?.id || null;
    const chatChanged = prevChatIdRef.current !== currentChatId;
    const addedCount = messages.length - prevMsgCountRef.current;
    prevChatIdRef.current = currentChatId;
    prevMsgCountRef.current = messages.length;

    if (searchOpen) return;
    if (chatChanged) {
      chatOpenedAtMsRef.current = Date.now();
      pendingScrollToBottomChatRef.current = currentChatId;
      setIsNearBottom(true);
      setUnreadWhileScrolled(0);
      if (messages.length > 0) {
        pendingScrollToBottomChatRef.current = null;
        requestAnimationFrame(() => {
          const el = scrollContainerRef.current;
          if (el) {
            el.scrollTop = el.scrollHeight;
          } else {
            bottomRef.current?.scrollIntoView({ behavior: 'auto' });
          }
        });
      }
      return;
    }
    if (
      currentChatId &&
      pendingScrollToBottomChatRef.current === currentChatId &&
      messages.length > 0
    ) {
      pendingScrollToBottomChatRef.current = null;
      setIsNearBottom(true);
      setUnreadWhileScrolled(0);
      requestAnimationFrame(() => {
        const el = scrollContainerRef.current;
        if (el) {
          el.scrollTop = el.scrollHeight;
        } else {
          bottomRef.current?.scrollIntoView({ behavior: 'auto' });
        }
      });
      return;
    }
    if (addedCount > 0) {
      const latest = messages[messages.length - 1];
      if (isNearBottom || latest?.senderId === currentUserId) {
        setUnreadWhileScrolled(0);
        requestAnimationFrame(() => {
          bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        });
      } else {
        setUnreadWhileScrolled((prev) => prev + addedCount);
      }
    }
  }, [messages, chat?.id, searchOpen, isNearBottom, currentUserId]);

  useEffect(() => {
    const el = composerInputRef.current;
    if (!el) return;
    const raf = window.requestAnimationFrame(() => {
      if (!text) {
        if (el.style.height !== '38px') {
          el.style.height = '38px';
        }
        return;
      }
      el.style.height = 'auto';
      const targetHeight = `${Math.min(Math.max(el.scrollHeight, 38), 128)}px`;
      if (el.style.height !== targetHeight) {
        el.style.height = targetHeight;
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [text, chat?.id]);

  useEffect(() => {
    chatOpenedAtMsRef.current = Date.now();
    if (draftSaveTimerRef.current !== null) {
      window.clearTimeout(draftSaveTimerRef.current);
      draftSaveTimerRef.current = null;
    }
    micHoldCleanupRef.current?.();
    micHoldCleanupRef.current = null;
    micHoldRef.current = null;
    setMicDragOffset(null);
    setRecordingLocked(true);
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
    setPendingAttachments([]);
    setSendingProgress(null);
    setQueuedAutoPlay(null);
    setIsDraggingFile(false);
    dragDepthRef.current = 0;
    setRecordingPaused(false);
    setEditingMessageId(null);
    setEditingMessageText('');
    setClearHistoryModalOpen(false);
    setShowLiveLocationModal(false);
    setShowLocationPicker(false);
    setLocationDetectError(null);
    setSelectedPickerPlace(null);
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
    cleanupAudioAnalyser();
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

    setDeletedPlaceholders([]);
    setAttachmentSheetMode(null);
    setPreviewEditorState(null);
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
          !parsePollPayload(m.text) &&
          !parseEventPayload(m.text) &&
          !parseContactCardPayload(m.text) &&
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
        } else if (pendingAttachments.length > 0) {
          setPendingAttachments([]);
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
    pendingAttachments.length,
    replyTo,
  ]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) window.clearTimeout(highlightTimerRef.current);
      if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (draftSaveTimerRef.current !== null) window.clearTimeout(draftSaveTimerRef.current);
      if (recordTimerRef.current !== null) window.clearInterval(recordTimerRef.current);
      cleanupAudioAnalyser();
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

  const recordingLabel = useMemo(
    () => (workspaceSettings.allowTypingIndicators ? formatRecordingLabel(recordingPeers) : ''),
    [recordingPeers, workspaceSettings.allowTypingIndicators]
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
                <p className="text-xs font-medium text-emerald-300">
                  Private Chats · HD Calls · 125+ Languages
                </p>
              </div>
            </div>

            <div className="p-5 sm:p-6 lg:col-span-7 flex flex-col justify-between gap-4 text-left">
              <div>
                <h2
                  className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight"
                  style={{ textWrap: 'balance' }}
                >
                  {firstName ? `Welcome back, ${firstName}` : 'Welcome to ClearLine'}
                </h2>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Call a friend in one tap, open a private chat, or see what people are sharing
                  in the Global Feed.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {onOpenQuickCall && (
                  <button
                    type="button"
                    onClick={onOpenQuickCall}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-[#008069] dark:bg-[#00A884] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#017561] dark:hover:bg-[#06CF9C] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Phone className="h-4 w-4 shrink-0" />
                    <span>Call Someone</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenNewChat}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full border border-[#E9EDEF] dark:border-[#222E35] bg-[#F0F2F5] dark:bg-[#202C33] px-5 py-2.5 text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF] hover:border-[#008069]/50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="h-4 w-4 text-[#008069] dark:text-[#00A884] shrink-0" />
                  <span>New Chat</span>
                </button>
                {onOpenGlobalFeed && (
                  <button
                    type="button"
                    onClick={onOpenGlobalFeed}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-full bg-[#E7FCE3] dark:bg-[#0A332C] px-4 py-2.5 text-xs font-semibold text-[#008069] dark:text-[#00A884] hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                  >
                    <Globe className="h-4 w-4 shrink-0" />
                    <span>Explore Feed</span>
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
                    Tap once to call a contact or search anyone by name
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
                    const showPresence = canViewerSeeOnlineStatus(peer, currentUserId, {
                      isSavedContact: Boolean(savedContactUidSet?.has(peer.uid)),
                    });
                    const peerPresence = showPresence
                      ? resolveEffectivePresence(peer, nowMs ?? Date.now())
                      : undefined;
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
                              photoFrameId={peer.photoFrameId}
                              photoFrameExpiresAtMs={peer.photoFrameExpiresAtMs}
                              className="h-9 w-9 rounded-full"
                              textClassName="text-xs font-bold"
                              iconClassName="h-4 w-4"
                              emojiClassName="text-base leading-none"
                              fallbackBgClassName="bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                            />
                            {peerPresence && (
                              <AnimatedPresenceBadge
                                presence={peerPresence}
                                size="xs"
                                showOffline
                                ringClassName="ring-white dark:ring-[#171F2B]"
                                className="absolute bottom-0 right-0"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate inline-flex items-center gap-1 max-w-full">
                              <span className="truncate">{peer.displayName}</span>
                              {peer.verifiedBadge && <VerifiedBadge size="xs" />}
                            </p>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {peerPresence ? (
                                <AnimatedPresenceStatus
                                  presence={peerPresence}
                                  statusLabel={
                                    peerPresence === 'online'
                                      ? 'online'
                                      : peerPresence === 'away'
                                      ? 'away'
                                      : peer.username
                                      ? `@${peer.username}`
                                      : 'offline'
                                  }
                                  className="text-[11px]"
                                />
                              ) : (
                                <span className="truncate">
                                  {peer.username ? `@${peer.username}` : 'ClearLine'}
                                </span>
                              )}
                            </div>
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
                              className="font-semibold text-slate-900 dark:text-white hover:text-emerald-500 truncate cursor-pointer inline-flex items-center gap-1 min-w-0"
                            >
                              <span className="truncate">{post.authorName}</span>
                              {peerDirectories?.[post.authorId]?.verifiedBadge && (
                                <VerifiedBadge size="xs" />
                              )}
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
            </div>
          </div>
        </div>
      </div>
    );
  }

  const directPeerBlocked = chat.type === 'direct' && isPeerBlocked;
  const maintenanceBlocked = (workspaceSettings.maintenanceMode && !isAdmin) || directPeerBlocked;
  const mediaAllowed = workspaceSettings.allowMediaSharing && !maintenanceBlocked;
  const voiceNotesAllowed =
    workspaceSettings.allowVoiceNotes !== false && !maintenanceBlocked;
  const stickersReactionsAllowed =
    workspaceSettings.allowStickersAndReactions !== false && !maintenanceBlocked;
  const locationSharingAllowed =
    workspaceSettings.allowLocationSharing !== false && !maintenanceBlocked;
  const voiceAllowed = workspaceSettings.allowVoiceCalls && !maintenanceBlocked;
  const videoAllowed =
    workspaceSettings.allowVideoCalls !== false && !maintenanceBlocked;

  const bubbleStyle = customization?.bubbleStyle || 'default';
  const bubbleRadiusClass = bubbleStyle === 'classic' ? 'rounded-[8px]' : 'rounded-[12px]';
  const bubblePaddingClass =
    bubbleStyle === 'compact' ? 'px-2.5 py-1.5 text-[13.5px]' : 'px-3 py-2 text-[14.2px]';

  const persistDraftForChat = (draftVal: string, immediate = false) => {
    if (!chat?.id || typeof localStorage === 'undefined') return;
    const chatIdSnap = chat.id;
    const writeNow = () => {
      try {
        if (draftVal.trim().length > 0) {
          localStorage.setItem(`clearline_draft_v1_${chatIdSnap}`, draftVal);
        } else {
          localStorage.removeItem(`clearline_draft_v1_${chatIdSnap}`);
        }
      } catch {
        // Ignore storage quota errors
      }
    };
    if (draftSaveTimerRef.current !== null) {
      window.clearTimeout(draftSaveTimerRef.current);
      draftSaveTimerRef.current = null;
    }
    if (immediate || draftVal.trim().length === 0) {
      writeNow();
      return;
    }
    draftSaveTimerRef.current = window.setTimeout(() => {
      draftSaveTimerRef.current = null;
      writeNow();
    }, 240);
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
    if ((!trimmed && pendingAttachments.length === 0) || !roomKeyReady || maintenanceBlocked)
      return;
    clearTypingSignal();
    setComposerError(null);

    if (pendingAttachments.length === 0) {
      const prevText = text;
      const replyId = replyTo?.id;
      setText('');
      persistDraftForChat('', true);
      setReplyTo(null);
      setScheduleOpen(false);
      try {
        await onSendMessage({
          kind: 'text',
          text: trimmed,
          replyToId: replyId,
        });
      } catch (err) {
        setText(prevText);
        persistDraftForChat(prevText, true);
        setComposerError(err instanceof Error ? err.message : 'Unable to encrypt and send message.');
      }
      return;
    }

    if (sending) return;
    setSending(true);
    try {
      const snapshot = [...pendingAttachments];
      setPendingAttachments([]);
      setText('');
      persistDraftForChat('', true);
      setEmojiOpen(false);
      const replyId = replyTo?.id;
      setReplyTo(null);
      setScheduleOpen(false);
      for (let i = 0; i < snapshot.length; i += 1) {
        const item = snapshot[i];
        setSendingProgress({ current: i + 1, total: snapshot.length });
        await onSendMessage({
          kind: item.kind,
          text: i === 0 && trimmed ? trimmed : item.name,
          mediaDataUrl: item.dataUrl,
          mediaMimeType: item.mimeType,
          mediaName: item.name,
          mediaSize: item.size,
          mediaDurationSec: item.mediaDurationSec,
          mediaWidth: item.mediaWidth,
          mediaHeight: item.mediaHeight,
          videoPosterDataUrl: item.videoPosterDataUrl,
          replyToId: i === 0 ? replyId : undefined,
        });
      }
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to encrypt and send message.');
    } finally {
      setSending(false);
      setSendingProgress(null);
    }
  };

  const handleSendSticker = async (sticker: StickerDefinition) => {
    if (!roomKeyReady || maintenanceBlocked || !stickersReactionsAllowed) return;
    clearTypingSignal();
    setComposerError(null);
    const replyId = replyTo?.id;
    setReplyTo(null);
    setScheduleOpen(false);
    if (!keepEmojiTrayOpen) setEmojiOpen(false);
    try {
      await onSendMessage({
        kind: 'text',
        text: `Sticker: ${sticker.label}`,
        sticker: {
          id: sticker.id,
          packId: sticker.packId,
          label: sticker.label,
        },
        replyToId: replyId,
      });
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to send encrypted sticker.');
    }
  };

  const handleSendGif = async (gif: GifDefinition) => {
    if (!roomKeyReady || maintenanceBlocked || !stickersReactionsAllowed) return;
    clearTypingSignal();
    setComposerError(null);
    const replyId = replyTo?.id;
    setReplyTo(null);
    setScheduleOpen(false);
    if (!keepEmojiTrayOpen) setEmojiOpen(false);
    try {
      await onSendMessage({
        kind: 'text',
        text: `[GIF] ${gif.title}`,
        gif: {
          id: gif.id,
          title: gif.title,
          category: gif.category,
        },
        replyToId: replyId,
      });
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to send animated GIF.');
    }
  };

  const handleSendAnimatedEmoji = async (emojiText: string) => {
    if (!roomKeyReady || maintenanceBlocked || !emojiText.trim()) return;
    clearTypingSignal();
    setComposerError(null);
    const replyId = replyTo?.id;
    setReplyTo(null);
    setScheduleOpen(false);
    if (!keepEmojiTrayOpen) setEmojiOpen(false);
    try {
      await onSendMessage({
        kind: 'text',
        text: emojiText.trim(),
        replyToId: replyId,
      });
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to send animated emoji.');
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
      persistDraftForChat('');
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
    if (!roomKeyReady || maintenanceBlocked || !smartReplyTarget) return;
    clearTypingSignal();
    setComposerError(null);
    setReplyTo(null);
    try {
      await onSendMessage({
        kind: 'text',
        text: suggestion,
        replyToId: smartReplyTarget.id,
      });
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to send smart reply.');
    }
  };

  const refreshPickerCurrentLocation = async (coarsen: boolean) => {
    setLocationDetecting(true);
    setLocationDetectError(null);
    try {
      const geo = await detectDeviceGpsLocation({
        highAccuracy: !coarsen,
        coarsenForPrivacy: coarsen,
        resolveAddress: true,
      });
      setLocationPreview(geo);
    } catch (err) {
      setLocationDetectError(
        err instanceof Error
          ? err.message
          : 'Unable to detect GPS location. Search any place below instead.'
      );
    } finally {
      setLocationDetecting(false);
    }
  };

  const openLocationPickerSheet = () => {
    setShowLocationPicker(true);
    setSelectedPickerPlace(null);
    setLocationCustomLabel('');
    setPlaceQuery('');
    setPlaceResults([]);
    void refreshPickerCurrentLocation(locationCoarsen);
  };

  const handleSendGpsLocation = async (coarsenForPrivacy: boolean, preloaded?: GeoLocationResult | null) => {
    if (!roomKeyReady || sending || maintenanceBlocked) return;
    clearTypingSignal();
    setComposerError(null);
    setSending(true);
    try {
      const geo =
        preloaded ||
        (await detectDeviceGpsLocation({
          highAccuracy: !coarsenForPrivacy,
          coarsenForPrivacy,
          resolveAddress: true,
        }));
      const customNote = locationCustomLabel.trim().slice(0, 80);
      const resolvedLabel = customNote ? `${customNote} · ${geo.label}` : geo.label;
      const locText = buildEncryptedLocationMessageText({
        label: resolvedLabel,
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
      setLocationCustomLabel('');
      setShowLocationPicker(false);
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to send GPS location.');
    } finally {
      setSending(false);
    }
  };

  const handleReactionSelect = async (messageId: string, emoji: string) => {
    const targetMsg = messageMap.get(messageId);
    const alreadyReacted = Boolean(targetMsg?.reactions?.[emoji]?.includes(currentUserId));
    if (!alreadyReacted) {
      playReactionPop();
    }
    if (!alreadyReacted && animatedReactionsEnabled) {
      setReactionBurst({ msgId: messageId, emoji, seq: Date.now() });
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
      burstTimerRef.current = window.setTimeout(() => {
        setReactionBurst((curr) => (curr?.msgId === messageId ? null : curr));
      }, 760);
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
    const resolvedTitle = resolveChatDisplayTitle(chat, currentUserId, {
      peerDirectories,
      currentUserDisplayName: currentUserName,
    });
    const resolvedSender = resolveSenderDisplayName(
      msg.senderId,
      msg.senderName,
      currentUserId,
      peerDirectories,
      currentUserName
    );
    const shareTitle = `${resolvedTitle || 'ClearLine'} — ${resolvedSender}`;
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
      const customNote = locationCustomLabel.trim().slice(0, 80);
      const resolvedLabel = customNote ? `${customNote} · ${place.label}` : place.label;
      const locText = buildEncryptedLocationMessageText({
        label: resolvedLabel,
        lat: place.lat,
        lng: place.lng,
      });
      await onSendMessage({
        kind: 'text',
        text: locText,
        replyToId: replyTo?.id,
      });
      setReplyTo(null);
      setLocationCustomLabel('');
      setPlaceSearchOpen(false);
      setShowLocationPicker(false);
      setSelectedPickerPlace(null);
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
          persistDraftForChat('');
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
    const remainingSlots = Math.max(0, 8 - pendingAttachments.length);
    if (remainingSlots === 0) {
      setComposerError('You can stage up to 8 attachments per batch. Send or remove one first.');
      return;
    }
    setComposerError(null);
    setSending(true);
    try {
      const nextStaged: StagedAttachment[] = [];
      for (const file of files.slice(0, remainingSlots)) {
        const safeName = (file.name || 'attachment').slice(0, 128);
        const isImageFile =
          file.type.startsWith('image/') ||
          /\.(jpe?g|png|webp|gif|bmp|avif|svg)$/i.test(file.name);
        const isVideoFile = isVideoFileLike(file);
        if (isImageFile) {
          const compressed = await compressImageToFit(file, {
            maxDataUrlLength: imageQualityPreset === 'saver' ? 320000 : 1200000,
            maxDim: imageQualityPreset === 'saver' ? 960 : 1920,
            minDim: 320,
            initialQuality: imageQualityPreset === 'saver' ? 0.72 : 0.88,
            minQuality: 0.45,
          });
          const dims = await extractImageDimensions(compressed);
          nextStaged.push({
            id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            kind: 'image',
            dataUrl: compressed,
            mimeType: 'image/jpeg',
            name: safeName,
            size: compressed.length,
            isVideo: false,
            mediaWidth: dims?.width,
            mediaHeight: dims?.height,
          });
        } else if (isVideoFile) {
          const prepared = await prepareVideoAttachmentFromFile(file, {
            hdEnabled: imageQualityPreset !== 'saver',
          });
          nextStaged.push({
            id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            kind: 'file',
            dataUrl: prepared.dataUrl,
            mimeType: prepared.mimeType,
            name: safeName,
            size: prepared.sizeBytes,
            isVideo: true,
            mediaDurationSec: prepared.durationSec,
            mediaWidth: prepared.width,
            mediaHeight: prepared.height,
            videoPosterDataUrl: prepared.posterDataUrl,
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
          nextStaged.push({
            id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            kind: 'file',
            dataUrl,
            mimeType: (file.type || 'application/octet-stream').slice(0, 100),
            name: safeName,
            size: file.size,
            isVideo: false,
          });
        }
      }
      if (nextStaged.length > 0) {
        setPendingAttachments((prev) => [...prev, ...nextStaged].slice(0, 8));
      }
    } catch (err) {
      setComposerError(
        err instanceof Error ? err.message : 'Failed to prepare encrypted attachments.'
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

  const startVoiceRecording = async (opts?: { locked?: boolean }) => {
    if (!voiceNotesAllowed || recording) return;
    const startLocked = opts?.locked ?? true;
    setComposerError(null);
    setPendingVoiceNote(null);
    setRecordingLocked(startLocked);
    cancelRecordingRef.current = false;
    previewOnStopRef.current = false;
    recordingPausedRef.current = false;
    recordedWaveformSamplesRef.current = [];
    setRecordingPaused(false);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setComposerError('Voice note recording is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          sampleRate: { ideal: 48000 },
          channelCount: { ideal: 1 },
        },
      });
      if (cancelRecordingRef.current || micHoldRef.current?.cancelled || micHoldRef.current?.pendingAction === 'cancel') {
        stream.getTracks().forEach((t) => t.stop());
        micHoldCleanupRef.current?.();
        micHoldCleanupRef.current = null;
        micHoldRef.current = null;
        setMicDragOffset(null);
        setRecording(false);
        setRecordingLocked(true);
        return;
      }
      recordingStreamRef.current = stream;

      // Live audio frequency visualizer while recording + waveform capture
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          const bins = new Uint8Array(analyser.frequencyBinCount);
          let frameTick = 0;
          const tickLevels = () => {
            if (!audioCtxRef.current) return;
            if (!recordingPausedRef.current) {
              analyser.getByteFrequencyData(bins);
              const sampled: number[] = [];
              let sumBar = 0;
              for (let i = 0; i < 14; i += 1) {
                const val = bins[Math.min(bins.length - 1, Math.floor((i * bins.length) / 16))];
                const h = Math.max(16, Math.min(100, Math.round((val / 255) * 100)));
                sampled.push(h);
                sumBar += h;
              }
              setRecordingLevels(sampled);
              frameTick += 1;
              if (frameTick % 6 === 0 && recordedWaveformSamplesRef.current.length < 300) {
                recordedWaveformSamplesRef.current.push(Math.round(sumBar / 14));
              }
            }
            analyserRafRef.current = window.requestAnimationFrame(tickLevels);
          };
          analyserRafRef.current = window.requestAnimationFrame(tickLevels);
        }
      } catch {
        // Fallback smoothly if Web Audio analyser is unavailable
      }

      const audioCandidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const supportedAudioMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? audioCandidates.find((m) => MediaRecorder.isTypeSupported(m))
          : undefined;
      let recorder: MediaRecorder;
      try {
        recorder = supportedAudioMime
          ? new MediaRecorder(stream, { mimeType: supportedAudioMime, audioBitsPerSecond: 64000 })
          : new MediaRecorder(stream, { audioBitsPerSecond: 64000 });
      } catch {
        recorder = new MediaRecorder(stream);
      }

      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        cleanupAudioAnalyser();
        stream.getTracks().forEach((t) => t.stop());
        if (recordingStreamRef.current === stream) {
          recordingStreamRef.current = null;
        }
        if (cancelRecordingRef.current) {
          audioChunksRef.current = [];
          recordedWaveformSamplesRef.current = [];
          return;
        }
        const resolvedMime = recorder.mimeType || supportedAudioMime || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: resolvedMime });
        if (blob.size < 200 || blob.size > 3_400_000) {
          setComposerError(
            blob.size > 3_400_000
              ? 'Voice note exceeded maximum 3.4 MB encrypted duration limit.'
              : 'Voice note was too short.'
          );
          return;
        }
        const capturedWaveform = normalizeWaveformBars(recordedWaveformSamplesRef.current, 22);
        const durationSec = Math.max(1, recordingSecondsRef.current);
        const replyId = replyTo?.id;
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
              durationSec,
              waveform: capturedWaveform,
            });
            return;
          }
          setReplyTo(null);
          const ext = resolvedMime.includes('mp4') ? 'm4a' : resolvedMime.includes('ogg') ? 'ogg' : 'webm';
          await onSendMessage({
            kind: 'audio',
            text: `Voice note (${durationSec}s)`,
            mediaDataUrl: dataUrl,
            mediaMimeType: (blob.type || resolvedMime).slice(0, 100),
            mediaName: `voice-note-${Date.now()}.${ext}`,
            mediaSize: blob.size,
            mediaDurationSec: durationSec,
            waveform: capturedWaveform,
            replyToId: replyId,
          });
        } catch (err) {
          setComposerError(err instanceof Error ? err.message : 'Failed to process voice note.');
        }
      };

      recordingSecondsRef.current = 0;
      setRecordingSeconds(0);
      recorder.start(160);
      setRecording(true);
      playVoiceRecordTone('start');
      if (canSendTyping && !maintenanceBlocked && roomKeyReady && chat.type !== 'self') {
        onTypingActivity(true, 'recording');
        recordingPingTimerRef.current = window.setInterval(() => {
          if (!recordingPausedRef.current) {
            onTypingActivity(true, 'recording');
          }
        }, 2500);
      }
      recordTimerRef.current = window.setInterval(() => {
        if (!recordingPausedRef.current) {
          recordingSecondsRef.current += 1;
          setRecordingSeconds(recordingSecondsRef.current);
        }
      }, 1000);
      if (micHoldRef.current?.pendingAction === 'send') {
        window.setTimeout(() => {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            stopVoiceRecording('send');
          }
        }, 180);
      }
    } catch {
      cleanupAudioAnalyser();
      micHoldCleanupRef.current?.();
      micHoldCleanupRef.current = null;
      micHoldRef.current = null;
      setMicDragOffset(null);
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
      if (canSendTyping && chat.type !== 'self') {
        onTypingActivity(false, 'typing');
      }
    } else if (rec.state === 'paused' && typeof rec.resume === 'function') {
      rec.resume();
      recordingPausedRef.current = false;
      setRecordingPaused(false);
      if (canSendTyping && !maintenanceBlocked && roomKeyReady && chat.type !== 'self') {
        onTypingActivity(true, 'recording');
      }
    }
  };

  const stopVoiceRecording = (mode: 'cancel' | 'send' | 'preview') => {
    cancelRecordingRef.current = mode === 'cancel';
    previewOnStopRef.current = mode === 'preview';
    if (mode === 'cancel') {
      playVoiceRecordTone('cancel');
    }
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    cleanupAudioAnalyser();
    if (canSendTyping && chat.type !== 'self') {
      onTypingActivity(false, 'typing');
    }
    micHoldCleanupRef.current?.();
    micHoldCleanupRef.current = null;
    micHoldRef.current = null;
    setMicDragOffset(null);
    setRecording(false);
    setRecordingPaused(false);
    setRecordingLocked(true);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const startMicHoldGesture = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!roomKeyReady || !voiceNotesAllowed || e.button > 0) return;
    micHoldCleanupRef.current?.();
    const pointerId = e.pointerId;
    micHoldRef.current = {
      pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startedAt: Date.now(),
      locked: false,
      cancelled: false,
      active: true,
      pendingAction: null,
    };

    const cleanup = () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerCancel);
      if (micHoldCleanupRef.current === cleanup) {
        micHoldCleanupRef.current = null;
      }
    };

    const onWindowPointerMove = (ev: PointerEvent) => {
      const hold = micHoldRef.current;
      if (!hold || !hold.active || hold.pointerId !== ev.pointerId || hold.locked || hold.cancelled) {
        return;
      }
      const dx = ev.clientX - hold.startX;
      const dy = ev.clientY - hold.startY;
      setMicDragOffset({
        dx: Math.max(-110, Math.min(0, dx)),
        dy: Math.max(-85, Math.min(0, dy)),
      });
      if (dx <= -78) {
        hold.cancelled = true;
        hold.active = false;
        hold.pendingAction = 'cancel';
        cleanup();
        stopVoiceRecording('cancel');
        showFeedbackToast('Voice note cancelled');
      } else if (dy <= -52) {
        hold.locked = true;
        setRecordingLocked(true);
        setMicDragOffset(null);
        playVoiceRecordTone('lock');
      }
    };

    const onWindowPointerUp = (ev: PointerEvent) => {
      const hold = micHoldRef.current;
      if (!hold || hold.pointerId !== ev.pointerId) return;
      cleanup();
      setMicDragOffset(null);
      if (!hold.active) return;
      const heldMs = Date.now() - hold.startedAt;
      hold.active = false;
      if (hold.cancelled || hold.locked) return;
      if (heldMs < 320) {
        hold.locked = true;
        setRecordingLocked(true);
        playVoiceRecordTone('lock');
      } else if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        stopVoiceRecording('send');
      } else {
        hold.pendingAction = 'send';
      }
    };

    const onWindowPointerCancel = (ev: PointerEvent) => {
      const hold = micHoldRef.current;
      if (!hold || hold.pointerId !== ev.pointerId) return;
      cleanup();
      setMicDragOffset(null);
      if (hold.active && !hold.locked) {
        hold.cancelled = true;
        hold.active = false;
        hold.pendingAction = 'cancel';
        stopVoiceRecording('cancel');
      }
    };

    micHoldCleanupRef.current = cleanup;
    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerCancel);
    void startVoiceRecording({ locked: false });
  };

  const sendPendingVoiceNote = async () => {
    if (!pendingVoiceNote || !roomKeyReady) return;
    const note = pendingVoiceNote;
    const replyId = replyTo?.id;
    setComposerError(null);
    setPendingVoiceNote(null);
    setReplyTo(null);
    try {
      const ext = note.mimeType.includes('mp4')
        ? 'm4a'
        : note.mimeType.includes('ogg')
        ? 'ogg'
        : 'webm';
      await onSendMessage({
        kind: 'audio',
        text: `Voice note (${note.durationSec}s)`,
        mediaDataUrl: note.dataUrl,
        mediaMimeType: note.mimeType,
        mediaName: `voice-note-${Date.now()}.${ext}`,
        mediaSize: note.size,
        mediaDurationSec: note.durationSec,
        waveform: note.waveform,
        replyToId: replyId,
      });
    } catch (err) {
      setPendingVoiceNote(note);
      setComposerError(err instanceof Error ? err.message : 'Failed to send voice note.');
    }
  };

  const viewerCoords = useMemo(
    () =>
      myLiveShare
        ? { lat: myLiveShare.lat, lng: myLiveShare.lng }
        : locationPreview
        ? { lat: locationPreview.lat, lng: locationPreview.lng }
        : null,
    [myLiveShare, locationPreview]
  );

  const messageMap = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const txLabels = useMemo(
    () => ({
      translating: t('translating'),
      translatedFrom: t('translatedFrom'),
      showOriginal: t('showOriginal'),
      translate: t('translate'),
    }),
    [t]
  );
  msgActionHandlersRef.current = {
    setSwipeReplyState,
    activateReply,
    handleReactionSelect,
    handleMessageBubbleClick,
    handleMessageBubbleContextMenu,
    openMessageOptionsMenu,
    onOpenUserProfile,
    scrollToMessage,
    onRetryMediaChunks,
    setLightboxImage,
    setLightboxVideo,
    setQueuedAutoPlay,
    setPreviewDocument,
    setLightboxGif,
    onStartDirectChat,
    setEditingMessageId,
    setEditingMessageText,
    handleSaveEditedMessage,
    setTranslatedMsgs,
    onRetryFailedMessage,
    onDismissFailedMessage,
    onForwardMessage,
  };
  const chatDisplayTitle = useMemo(
    () =>
      resolveChatDisplayTitle(chat, currentUserId, {
        peerDirectories,
        currentUserDisplayName: currentUserName,
      }),
    [chat, currentUserId, peerDirectories, currentUserName]
  );
  const isHeaderVerified =
    chat.type === 'direct'
      ? Boolean(peerEntry?.verifiedBadge)
      : chat.type === 'self'
      ? Boolean(peerDirectories?.[currentUserId]?.verifiedBadge)
      : false;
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

  const activeChatIdValue = chat?.id;
  const activeChatType = chat?.type;

  useEffect(() => {
    if (!activeChatIdValue || activeChatType !== 'direct') {
      setHeaderPresenceRevealed(true);
      return;
    }
    setHeaderPresenceRevealed(false);
    const timer = window.setTimeout(() => {
      setHeaderPresenceRevealed(true);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [activeChatIdValue, activeChatType]);

  const headerTargetUid =
    chat.type === 'direct'
      ? peerEntry?.uid || chat.memberUids.find((u) => u !== currentUserId)
      : chat.type === 'self'
      ? currentUserId
      : undefined;

  const headerAvatarEntry =
    chat.type === 'direct'
      ? peerEntry
      : chat.type === 'self'
      ? peerDirectories?.[currentUserId]
      : undefined;

  const headerPresence: 'online' | 'away' | 'offline' | undefined = !peerOnlineStatusLabel
    ? undefined
    : peerOnlineStatusLabel === 'online'
    ? 'online'
    : peerOnlineStatusLabel.toLowerCase().startsWith('away')
    ? 'away'
    : 'offline';

  const effectiveHeaderStatusLabel =
    chat.type === 'direct' &&
    peerOnlineStatusLabel &&
    !headerPresenceRevealed &&
    !typingLabel &&
    !recordingLabel
      ? undefined
      : peerOnlineStatusLabel || undefined;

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
      className="relative flex flex-1 flex-col h-full bg-[#EFEAE2] dark:bg-[#0B141A] min-w-0"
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
      {/* Chat Header */}
      <header className="relative z-30 flex items-center justify-between gap-2 px-2.5 sm:px-4 py-2 border-b border-[#E9EDEF] dark:border-[#222E35] bg-[#F0F2F5] dark:bg-[#202C33]">
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => {
              clearTypingSignal();
              onBackMobile();
            }}
            aria-label="Back to chats"
            className="md:hidden min-h-[44px] min-w-[40px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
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
            title={headerTargetUid ? `View ${chatDisplayTitle}'s profile` : undefined}
            className="flex items-center gap-2.5 min-w-0 flex-1 text-left rounded-2xl px-1.5 py-1 hover:bg-black/5 dark:hover:bg-white/5 transition-colors cursor-pointer disabled:cursor-default disabled:hover:bg-transparent"
          >
            <div className="relative h-10 w-10 shrink-0">
              <ProfileAvatar
                avatarDataUrl={headerAvatarEntry?.avatarDataUrl}
                photoURL={headerAvatarEntry?.photoURL}
                displayName={chatDisplayTitle}
                photoFrameId={headerAvatarEntry?.photoFrameId}
                photoFrameExpiresAtMs={headerAvatarEntry?.photoFrameExpiresAtMs}
                className="h-10 w-10 rounded-full border border-[#D1D7DB] dark:border-[#2A3942]"
                textClassName="text-xs font-semibold"
                iconClassName="h-4 w-4"
                emojiClassName="text-base leading-none"
                fallbackBgClassName="bg-[#DFE5E7] dark:bg-[#2A3942] text-[#54656F] dark:text-[#E9EDEF]"
              />
              <AnimatedPresenceBadge
                presence={headerPresence}
                isWatching={Boolean(peerActiveLive)}
                showOffline={Boolean(headerPresence)}
                size="sm"
                ringClassName="ring-[#F0F2F5] dark:ring-[#202C33]"
                className="absolute bottom-0 right-0"
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1 min-w-0">
                <h2 className="text-[15px] sm:text-base font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                  {chatDisplayTitle}
                </h2>
                {isHeaderVerified && <VerifiedBadge size="sm" />}
                {(chat.disappearingTimerSec || 0) > 0 && (
                  <Clock
                    aria-label={`Disappearing messages (${formatDisappearingTimerShort(chat.disappearingTimerSec)})`}
                    className="h-3.5 w-3.5 text-amber-500 shrink-0"
                  />
                )}
              </div>
              <div className="min-w-0 truncate leading-tight min-h-[16px] flex items-center">
                <AnimatedPresenceStatus
                  presence={effectiveHeaderStatusLabel ? headerPresence : undefined}
                  statusLabel={effectiveHeaderStatusLabel}
                  isRecording={Boolean(recordingLabel)}
                  recordingText={recordingLabel || undefined}
                  isTyping={Boolean(typingLabel)}
                  typingText={typingLabel || undefined}
                  watchingText={peerActiveLive ? 'watching live location' : undefined}
                  fallbackText={
                    chat.type === 'self'
                      ? 'Message yourself · Private notes'
                      : chat.type === 'group'
                      ? `${chat.memberUids.length} participant${chat.memberUids.length === 1 ? '' : 's'}`
                      : 'tap here for contact info'
                  }
                />
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          {onStartLiveLocation && activeLiveShares.length > 0 && (
            <button
              type="button"
              disabled={maintenanceBlocked}
              onClick={() => setShowLiveLocationModal(true)}
              aria-label="Live Mutual Location Tracker"
              title="Live location active — tap to view map"
              className="min-h-[40px] px-2.5 inline-flex items-center justify-center gap-1 rounded-full bg-[#E7FCE3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884] text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <Navigation className="h-4 w-4 animate-pulse" />
              <span className="hidden sm:inline">Live ({activeLiveShares.length})</span>
            </button>
          )}

          {(autoTranslateChat || showTranslationBar) && (
            <button
              type="button"
              onClick={() => setShowTranslationBar((prev) => !prev)}
              aria-label={t('languageAndTranslation')}
              title={t('chatInAnyLanguageHint')}
              className="min-h-[40px] min-w-[40px] px-2 inline-flex items-center justify-center gap-1 rounded-full bg-[#E7FCE3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884] text-xs font-semibold cursor-pointer"
            >
              <Languages className="h-4 w-4" />
            </button>
          )}

          <motion.button
            whileTap={{ scale: 0.92 }}
            type="button"
            disabled={!videoAllowed}
            onClick={() => onStartCall(chat, 'video')}
            aria-label={chat.type === 'self' ? 'Test camera and video' : 'Start video call'}
            title={
              !videoAllowed
                ? 'Video calls disabled by workspace policy'
                : chat.type === 'self'
                ? 'Camera, Screen Share & Video Preview'
                : 'Video Call & Screen Share'
            }
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10 hover:text-[#008069] dark:hover:text-[#00A884] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <Video className="h-5 w-5" />
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.92 }}
            type="button"
            disabled={!voiceAllowed}
            onClick={() => onStartCall(chat, 'voice')}
            aria-label={chat.type === 'self' ? 'Test microphone and audio' : 'Start voice call'}
            title={
              !voiceAllowed
                ? 'Voice calls disabled by workspace policy'
                : chat.type === 'self'
                ? 'Mic & Audio Check'
                : 'Voice Call'
            }
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10 hover:text-[#008069] dark:hover:text-[#00A884] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <Phone className="h-5 w-5" />
          </motion.button>

          <button
            type="button"
            onClick={() => setSearchOpen((prev) => !prev)}
            aria-label="Search in chat"
            title="Search in chat"
            className="hidden sm:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Search className="h-[18px] w-[18px]" />
          </button>

          <ActionMenu
            ariaLabel="Chat menu"
            title="More options"
            menuWidthClass="w-64"
            items={[
              {
                id: 'new-group',
                label: 'New group',
                icon: <Users className="h-4 w-4 text-slate-500 dark:text-slate-300" />,
                onSelect: () => (onOpenNewGroup ? onOpenNewGroup() : onOpenNewChat()),
              },
              ...(headerTargetUid && onOpenUserProfile
                ? [
                    {
                      id: 'view-contact',
                      label: chat.type === 'group' ? 'Group info' : 'View contact',
                      icon: <UserIcon className="h-4 w-4 text-slate-500 dark:text-slate-300" />,
                      onSelect: () => onOpenUserProfile(headerTargetUid),
                    } as ActionMenuItem,
                  ]
                : []),
              {
                id: 'search-messages',
                label: searchOpen ? 'Close search' : 'Search',
                icon: <Search className="h-4 w-4 text-slate-500 dark:text-slate-300" />,
                onSelect: () => setSearchOpen((prev) => !prev),
              },
              {
                id: 'media-links-docs',
                label: 'Media, links and docs',
                icon: <ImageIcon className="h-4 w-4 text-slate-500 dark:text-slate-300" />,
                onSelect: () => setMediaLinksDocsOpen(true),
              },
              ...(onToggleMuteChat
                ? [
                    {
                      id: 'mute-notifications',
                      label: 'Mute notifications',
                      icon: isChatMuted ? (
                        <BellOff className="h-4 w-4 text-amber-500" />
                      ) : (
                        <Bell className="h-4 w-4 text-slate-500 dark:text-slate-300" />
                      ),
                      toggleValue: isChatMuted,
                      onSelect: onToggleMuteChat,
                    } as ActionMenuItem,
                  ]
                : []),
              ...(onUpdateDisappearingTimer
                ? [
                    {
                      id: 'disappearing-messages',
                      label: 'Disappearing messages',
                      badgeText:
                        (chat.disappearingTimerSec || 0) > 0
                          ? formatDisappearingTimerShort(chat.disappearingTimerSec)
                          : 'Off',
                      icon: <Clock className="h-4 w-4 text-slate-500 dark:text-slate-300" />,
                      onSelect: () => setDisappearingPickerOpen((prev) => !prev),
                    } as ActionMenuItem,
                  ]
                : []),
              {
                id: 'chat-theme',
                label: 'Chat theme',
                sublabel: wallpaperResolved.presetLabel,
                icon: <Palette className="h-4 w-4 text-slate-500 dark:text-slate-300" />,
                onSelect: onOpenChatCustomization,
              },
              {
                id: 'more-submenu',
                label: 'More',
                icon: <MoreVertical className="h-4 w-4 text-slate-500 dark:text-slate-300" />,
                submenuItems: [
                  ...(chat.type === 'direct' && headerTargetUid && onReportTarget
                    ? [
                        {
                          id: 'report-peer',
                          label: 'Report',
                          icon: <Flag className="h-4 w-4 text-rose-500" />,
                          danger: true,
                          onSelect: () =>
                            onReportTarget({
                              targetType: 'user',
                              targetId: headerTargetUid,
                              targetTitle: chatDisplayTitle,
                              targetOwnerId: headerTargetUid,
                              targetOwnerName: chatDisplayTitle,
                            }),
                        } as ActionMenuItem,
                      ]
                    : []),
                  ...(chat.type === 'direct' && (onBlockPeer || onUnblockPeer)
                    ? [
                        {
                          id: 'block-toggle-peer',
                          label: isPeerBlocked ? 'Unblock' : 'Block',
                          icon: (
                            <Ban
                              className={`h-4 w-4 ${
                                isPeerBlocked ? 'text-emerald-500' : 'text-rose-500'
                              }`}
                            />
                          ),
                          danger: !isPeerBlocked,
                          onSelect: () => (isPeerBlocked ? onUnblockPeer?.() : onBlockPeer?.()),
                        } as ActionMenuItem,
                      ]
                    : []),
                  ...(onClearChatHistory
                    ? [
                        {
                          id: 'clear-chat-history',
                          label: 'Clear chat',
                          icon: <Eraser className="h-4 w-4 text-amber-500" />,
                          onSelect: () => setClearHistoryModalOpen(true),
                        } as ActionMenuItem,
                      ]
                    : []),
                  {
                    id: 'export-chat',
                    label: 'Export chat',
                    icon: <Download className="h-4 w-4 text-emerald-500" />,
                    onSelect: () => {
                      const transcript = buildExportChatTranscript({
                        chatTitle: chatDisplayTitle,
                        messages,
                        currentUserId,
                        currentUserName: currentUserName || 'You',
                        peerDirectories: peerDirectories || {},
                      });
                      const blob = new Blob([transcript], {
                        type: 'text/plain;charset=utf-8',
                      });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `ClearLine-${chatDisplayTitle.replace(/[^a-z0-9_-]+/gi, '_')}.txt`;
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                      showFeedbackToast('Exported chat transcript (.txt)');
                    },
                  },
                  {
                    id: 'add-shortcut',
                    label: isChatPinned ? 'Remove shortcut (Unpin)' : 'Add shortcut',
                    icon: <BookmarkPlus className="h-4 w-4 text-sky-500" />,
                    onSelect: () => {
                      onTogglePinChat?.();
                      if (typeof window !== 'undefined' && navigator.clipboard) {
                        const url = `${window.location.origin}/?chat=${encodeURIComponent(chat.id)}`;
                        void navigator.clipboard.writeText(url).catch(() => undefined);
                      }
                      showFeedbackToast(
                        isChatPinned
                          ? 'Removed chat pin shortcut'
                          : 'Pinned chat & copied quick link'
                      );
                    },
                  },
                  ...(peerEntry
                    ? [
                        {
                          id: 'add-to-list',
                          label: 'Add to list',
                          icon: <ListPlus className="h-4 w-4 text-emerald-500" />,
                          onSelect: () => setAddToListModalOpen(true),
                        } as ActionMenuItem,
                      ]
                    : []),
                  ...(onToggleArchiveChat
                    ? [
                        {
                          id: 'archive-chat',
                          label: isChatArchived ? 'Unarchive chat' : 'Archive chat',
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
                    label: 'Verify encryption',
                    icon: <ShieldCheck className="h-4 w-4 text-emerald-500" />,
                    onSelect: onOpenSafetyModal,
                  },
                  ...(onDeleteOrLeaveChat
                    ? [
                        {
                          id: 'delete-or-leave-chat',
                          label:
                            chat.type === 'group' && chat.createdBy !== currentUserId
                              ? 'Leave group'
                              : 'Delete chat',
                          icon: <Trash2 className="h-4 w-4 text-rose-500" />,
                          danger: true,
                          onSelect: () => setClearHistoryModalOpen(true),
                        } as ActionMenuItem,
                      ]
                    : []),
                ],
              },
              {
                id: 'translate-and-tools',
                label: 'Translate & Tools',
                icon: <Languages className="h-4 w-4 text-emerald-500" />,
                submenuItems: [
                  {
                    id: 'auto-translate-chat',
                    label: t('autoTranslateChat'),
                    sublabel: getLocaleOption(readingLocale)?.nativeName || readingLocale,
                    icon: <Languages className="h-4 w-4 text-emerald-500" />,
                    toggleValue: autoTranslateChat,
                    onSelect: handleToggleAutoTranslateChat,
                  },
                  {
                    id: 'reading-language',
                    label: t('readingLanguage'),
                    icon: <Globe className="h-4 w-4 text-sky-500" />,
                    onSelect: () => setTranslationPickerMode('reading'),
                  },
                  {
                    id: 'compose-translate-toggle',
                    label: t('writeInLanguageSendTranslated'),
                    icon: <Languages className="h-4 w-4 text-amber-500" />,
                    toggleValue: composeTranslateOpen,
                    onSelect: () => setComposeTranslateOpen((prev) => !prev),
                  },
                  {
                    id: 'format-tools',
                    label: 'Text Formatting Bar',
                    icon: <Type className="h-4 w-4 text-emerald-500" />,
                    toggleValue: formatBarOpen,
                    onSelect: () => setFormatBarOpen((prev) => !prev),
                  },
                  ...(onScheduleMessage
                    ? [
                        {
                          id: 'schedule-picker',
                          label: 'Schedule Message',
                          icon: <CalendarClock className="h-4 w-4 text-amber-500" />,
                          onSelect: openSchedulePicker,
                        } as ActionMenuItem,
                      ]
                    : []),
                  ...(onOpenScheduledMessages
                    ? [
                        {
                          id: 'scheduled-messages',
                          label: 'Scheduled Queue',
                          badgeText:
                            pendingScheduledCount > 0 ? String(pendingScheduledCount) : undefined,
                          icon: <Calendar className="h-4 w-4 text-emerald-500" />,
                          onSelect: onOpenScheduledMessages,
                        } as ActionMenuItem,
                      ]
                    : []),
                  ...(onStartLiveLocation
                    ? [
                        {
                          id: 'live-location-tracker',
                          label: 'Live Location Map',
                          icon: <Navigation className="h-4 w-4 text-emerald-500" />,
                          onSelect: () => setShowLiveLocationModal(true),
                        } as ActionMenuItem,
                      ]
                    : []),
                  ...(onToggleSmartReplies
                    ? [
                        {
                          id: 'toggle-smart-replies',
                          label: 'Quick Reply Suggestions',
                          icon: <Sparkles className="h-4 w-4 text-emerald-500" />,
                          toggleValue: showSmartReplies,
                          onSelect: onToggleSmartReplies,
                        } as ActionMenuItem,
                      ]
                    : []),
                  ...(onOpenUniversalSearch
                    ? [
                        {
                          id: 'universal-search',
                          label: 'Explore Everything (⌘K)',
                          icon: <Sparkles className="h-4 w-4 text-sky-500" />,
                          onSelect: onOpenUniversalSearch,
                        } as ActionMenuItem,
                      ]
                    : []),
                  ...(onCloseChat
                    ? [
                        {
                          id: 'close-chat',
                          label: 'Close chat',
                          icon: <X className="h-4 w-4 text-slate-500" />,
                          onSelect: () => {
                            clearTypingSignal();
                            onCloseChat();
                          },
                        } as ActionMenuItem,
                      ]
                    : []),
                ],
              },
            ]}
            trigger={<MoreVertical className="h-5 w-5" />}
            triggerClassName="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          />
        </div>
      </header>

      {/* Inline Offline & Queued Auto-Sync Banner */}
      {!isOnline && (
        <div
          role="status"
          className="px-4 py-2 bg-amber-500/12 border-b border-amber-500/25 flex items-center justify-center gap-2 text-xs font-medium text-amber-800 dark:text-amber-200 shrink-0"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            You&apos;re offline · Messages are encrypted &amp; queued to send automatically once reconnected
          </span>
        </div>
      )}

      {/* Active Mutual Live Location Tracker Banner */}
      {activeLiveShares.length > 0 && (
        <div className="px-3 sm:px-5 py-2 bg-emerald-500/10 border-b border-emerald-500/25 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <button
            type="button"
            onClick={() => setShowLiveLocationModal(true)}
            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
          >
            <AnimatedWatchingEye className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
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
              You blocked {chatDisplayTitle}. Outbound messages & calls are paused.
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
                Pinned ·{' '}
                {resolveSenderDisplayName(
                  messageMap.get(pinnedMsgId)!.senderId,
                  messageMap.get(pinnedMsgId)!.senderName,
                  currentUserId,
                  peerDirectories,
                  currentUserName
                )}
                :{' '}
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
          className="relative z-10 flex-1 overflow-y-auto px-3 sm:px-6 py-4"
        >
          <div className="mx-auto mb-3 max-w-md rounded-xl bg-[#FFEECD]/95 dark:bg-[#182229]/95 px-3.5 py-2 text-center text-[11px] text-[#54656F] dark:text-[#FFD279] shadow-xs flex items-center justify-center gap-1.5">
            <Lock className="h-3 w-3 text-[#008069] dark:text-[#FFD279] shrink-0" />
            <span>Messages &amp; calls are end-to-end encrypted · Tap any message to react or reply</span>
          </div>

          {!roomKeyReady && (
            <div className="mx-auto mb-3 max-w-md rounded-xl border border-amber-500/30 bg-amber-500/15 backdrop-blur-md px-4 py-3 text-center text-xs text-amber-800 dark:text-amber-200 space-y-2">
              <p>Unlocking private chat on this device...</p>
              {onResyncChatKey && (
                <button
                  type="button"
                  disabled={resyncingKey}
                  onClick={async () => {
                    setResyncingKey(true);
                    try {
                      await onResyncChatKey();
                    } finally {
                      setResyncingKey(false);
                    }
                  }}
                  className="min-h-[30px] px-3 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${resyncingKey ? 'animate-spin' : ''}`} />
                  <span>{resyncingKey ? 'Syncing Key...' : 'Sync Encryption Key'}</span>
                </button>
              )}
            </div>
          )}

          {hasMoreMessages && onLoadMoreMessages && (
            <div className="flex justify-center pb-2">
              <button
                type="button"
                disabled={loadingOlderMessages}
                onClick={onLoadMoreMessages}
                className="min-h-[34px] px-4 rounded-xl bg-white/95 dark:bg-[#182229]/95 text-xs font-semibold text-[#008069] dark:text-[#00A884] hover:opacity-90 disabled:opacity-50 cursor-pointer shadow-xs"
              >
                {loadingOlderMessages ? 'Loading older messages...' : 'Load Older Messages'}
              </button>
            </div>
          )}

          <MemoizedMessageList
            messages={messages}
            messageMap={messageMap}
            currentUserId={currentUserId}
            currentUserName={currentUserName}
            chatType={chat.type}
            locale={locale}
            peerDirectories={peerDirectories}
            peerEntry={peerEntry}
            searchQuery={searchQuery}
            activeMatchId={activeMatchId}
            highlightedMsgId={highlightedMsgId}
            editingMessageId={editingMessageId}
            editingMessageText={editingMessageText}
            savingMessageEdit={savingMessageEdit}
            swipeReplyState={swipeReplyState}
            reactionBurst={reactionBurst}
            selectedMessageMenuId={selectedMessageMenu?.msg.id || null}
            translatedMsgs={translatedMsgs}
            translatingMsgIds={translatingMsgIds}
            readingLocale={readingLocale}
            liveNowMs={liveNowMs}
            viewerCoords={viewerCoords}
            chunkUploadProgress={chunkUploadProgress}
            readReceiptsEnabled={readReceiptsEnabled}
            voicePlaybackSpeed={voicePlaybackSpeed}
            voiceAutoPlayNext={voiceAutoPlayNext}
            queuedAutoPlay={queuedAutoPlay}
            animatedReactionsEnabled={animatedReactionsEnabled}
            allowStickersAndReactions={workspaceSettings.allowStickersAndReactions !== false}
            maintenanceBlocked={maintenanceBlocked}
            bubbleStyle={bubbleStyle}
            bubbleRadiusClass={bubbleRadiusClass}
            bubblePaddingClass={bubblePaddingClass}
            canRetryMediaChunks={Boolean(onRetryMediaChunks)}
            canOpenUserProfile={Boolean(onOpenUserProfile)}
            canStartDirectChat={Boolean(onStartDirectChat)}
            txLabels={txLabels}
            chatOpenedAtMsRef={chatOpenedAtMsRef}
            messageRefs={messageRefs}
            touchSwipeRef={touchSwipeRef}
            handlersRef={msgActionHandlersRef}
          />
          {deletedPlaceholders.map((del) => (
            <div key={del.id} className="flex justify-end my-1 px-2">
              <div className="inline-flex items-center gap-1.5 rounded-[12px] rounded-tr-none bg-[#D9FDD3]/80 dark:bg-[#005C4B]/70 px-3 py-1.5 text-xs italic text-[#54656F] dark:text-[#AEBAC1] shadow-xs">
                <Ban className="h-3.5 w-3.5 opacity-80 shrink-0" />
                <span>You deleted this message</span>
                <span className="ml-1 text-[10px] opacity-70 tabular-nums">
                  {formatMessageTime(del.createdAtMs, locale)}
                </span>
              </div>
            </div>
          ))}

          {/* Live WhatsApp-style incoming typing bubble */}
          <AnimatePresence>
            {workspaceSettings.allowTypingIndicators && typingPeers.length > 0 && (
              <motion.div
                key="live-typing-bubble"
                initial={{ opacity: 0, y: 6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.96 }}
                transition={{ duration: 0.16 }}
                className="flex flex-col items-start px-2 mt-2"
                aria-live="polite"
              >
                <div className="relative rounded-[12px] rounded-tl-none bg-white dark:bg-[#202C33] px-3.5 py-2.5 shadow-[0_1px_0.5px_rgba(11,20,26,0.14)]">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 8 13"
                    width="8"
                    height="13"
                    className="pointer-events-none absolute top-0 -left-[7px] text-white dark:text-[#202C33]"
                  >
                    <path
                      fill="currentColor"
                      d="M1.533 3.568L8 12.193V1H2.812C1.042 1 .474 2.156 1.533 3.568z"
                    />
                  </svg>
                  {chat.type === 'group' && (
                    <p className="text-[11px] font-semibold text-[#008069] dark:text-[#00A884] mb-1">
                      {typingPeers.slice(0, 2).join(', ')}
                    </p>
                  )}
                  <div className="flex items-center gap-1.5 h-3.5" aria-label={typingLabel}>
                    <span className="h-2 w-2 rounded-full bg-[#667781] dark:bg-[#8696A0] animate-bounce [animation-delay:0ms]" />
                    <span className="h-2 w-2 rounded-full bg-[#667781] dark:bg-[#8696A0] animate-bounce [animation-delay:150ms]" />
                    <span className="h-2 w-2 rounded-full bg-[#667781] dark:bg-[#8696A0] animate-bounce [animation-delay:300ms]" />
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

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
              className="absolute bottom-3 right-4 z-20 h-10 w-10 rounded-full border border-[#E9EDEF] dark:border-[#2A3942] bg-white/95 dark:bg-[#202C33]/95 text-[#54656F] dark:text-[#AEBAC1] shadow-md hover:border-[#00A884]/60 flex items-center justify-center cursor-pointer transition-colors"
            >
              <ArrowDown className="h-4 w-4" />
              {unreadWhileScrolled > 0 && (
                <span className="absolute -top-2 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#25D366] text-[10px] font-bold text-[#111B21] flex items-center justify-center tabular-nums shadow-sm">
                  {unreadWhileScrolled > 99 ? '99+' : unreadWhileScrolled}
                </span>
              )}
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Composer */}
      <div className="border-t border-[#E9EDEF] dark:border-[#222E35] bg-[#F0F2F5] dark:bg-[#202C33] px-2.5 sm:px-4 py-2.5">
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
              className="mb-2 flex items-center justify-between gap-2.5 rounded-xl border-l-4 border-[#00A884] bg-white dark:bg-[#2A3942] px-3 py-2 text-xs shadow-xs"
            >
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-[#008069] dark:text-[#00A884]">
                  {resolveSenderDisplayName(
                    replyTo.senderId,
                    replyTo.senderName,
                    currentUserId,
                    peerDirectories,
                    currentUserName
                  )}
                </p>
                <p dir="auto" className="text-[#54656F] dark:text-[#D1D7DB] truncate">
                  {replyTo.kind === 'image'
                    ? `📷 ${replyTo.text && replyTo.text !== replyTo.mediaName ? replyTo.text : 'Photo'}`
                    : replyTo.kind === 'audio'
                    ? '🎤 Voice message'
                    : replyTo.kind === 'file' && replyTo.mediaMimeType?.startsWith('video/')
                    ? `🎥 ${replyTo.text && replyTo.text !== replyTo.mediaName ? replyTo.text : 'Video'}`
                    : replyTo.text}
                </p>
              </div>
              {replyTo.kind === 'image' && replyTo.mediaDataUrl && (() => {
                const safeThumb = sanitizeSafeImageSrc(replyTo.mediaDataUrl);
                if (!safeThumb) return null;
                return (
                  <img
                    src={safeThumb}
                    alt=""
                    className="h-10 w-10 rounded-lg object-cover shrink-0 border border-black/10 dark:border-white/10"
                  />
                );
              })()}
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                aria-label="Cancel reply"
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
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
                  title={`Smart reply to ${resolveSenderDisplayName(
                    smartReplyTarget.senderId,
                    smartReplyTarget.senderName,
                    currentUserId,
                    peerDirectories,
                    currentUserName
                  )}`}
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

        {pendingAttachments.length > 0 && !recording && (
          <div className="mb-2.5 rounded-2xl border border-emerald-500/35 bg-slate-50 dark:bg-[#161E29] p-2.5 sm:p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {sendingProgress
                  ? `Encrypting & Sending ${sendingProgress.current}/${sendingProgress.total}...`
                  : `Staged Attachments (${pendingAttachments.length}/8)`}
              </span>
              <div className="flex items-center gap-2">
                {pendingAttachments.length < 8 && mediaAllowed && (
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => fileInputRef.current?.click()}
                    className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add More</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setPendingAttachments([])}
                  className="text-rose-600 dark:text-rose-400 font-semibold hover:underline cursor-pointer disabled:opacity-50"
                >
                  Clear All
                </button>
              </div>
            </div>

            <div className="flex gap-2.5 overflow-x-auto pb-1">
              {pendingAttachments.map((att) => (
                <div
                  key={att.id}
                  className="relative w-44 shrink-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111722] p-2 space-y-1.5"
                >
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() =>
                      setPendingAttachments((prev) => prev.filter((item) => item.id !== att.id))
                    }
                    aria-label={`Remove ${att.name}`}
                    className="absolute top-1.5 right-1.5 z-10 h-7 w-7 rounded-full bg-black/65 text-white hover:bg-rose-600 flex items-center justify-center cursor-pointer disabled:opacity-40"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>

                  {att.kind === 'image' ? (
                    <img
                      src={att.dataUrl}
                      alt={att.name}
                      referrerPolicy="no-referrer"
                      className="h-24 w-full rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                    />
                  ) : att.isVideo ? (
                    <div className="relative h-24 w-full rounded-lg overflow-hidden bg-black border border-slate-200 dark:border-slate-700">
                      <video
                        src={att.dataUrl}
                        poster={att.videoPosterDataUrl}
                        muted
                        playsInline
                        className="h-24 w-full object-cover"
                      />
                      {att.mediaDurationSec && (
                        <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1.5 py-0.5 text-[10px] font-mono text-white">
                          {formatMediaDuration(att.mediaDurationSec)}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="h-24 w-full rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex flex-col items-center justify-center gap-1">
                      <FileText className="h-7 w-7" />
                      <span className="text-[10px] font-extrabold tracking-wide">
                        {getDocumentBadgeMeta(att.name, att.mimeType).extLabel}
                      </span>
                    </div>
                  )}

                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">
                      {att.name}
                    </p>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                      {formatBytes(att.size)}
                      {att.mediaWidth && att.mediaHeight ? ` · ${att.mediaWidth}×${att.mediaHeight}` : ''}
                    </p>
                  </div>

                  {onOpenMediaEditor && (att.kind === 'image' || att.isVideo) && (
                    <button
                      type="button"
                      disabled={sending}
                      onClick={() => {
                        setPendingAttachments((prev) => prev.filter((item) => item.id !== att.id));
                        onOpenMediaEditor({
                          kind: att.isVideo ? 'video' : 'image',
                          dataUrl: att.dataUrl,
                          mimeType: att.mimeType,
                          name: att.name,
                          caption: text.trim() || undefined,
                        });
                      }}
                      className="w-full min-h-[30px] px-2 rounded-lg border border-emerald-500/45 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold hover:bg-emerald-500/20 inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Edit in Studio</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
              Add an optional caption below or edit any photo/video in Studio before sending
            </p>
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
              onClick={() => void sendPendingVoiceNote()}
              className="w-full min-h-[38px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Send Encrypted Voice Note</span>
            </button>
          </div>
        )}

        {emojiOpen && !recording && (
          <EmojiAndStickerPicker
            allowStickers={stickersReactionsAllowed}
            animationsEnabled={animatedReactionsEnabled}
            keepOpen={keepEmojiTrayOpen}
            onToggleKeepOpen={setKeepEmojiTrayOpen}
            onSelectEmoji={(em) => handleTextChange(`${text}${em}`)}
            onBackspace={
              text.length > 0
                ? () => handleTextChange(Array.from(text).slice(0, -1).join(''))
                : undefined
            }
            onSendAnimatedEmoji={(em) => void handleSendAnimatedEmoji(em)}
            onSelectSticker={(sticker) => void handleSendSticker(sticker)}
            onSelectGif={(gif) => void handleSendGif(gif)}
            onClose={() => {
              setEmojiOpen(false);
              composerInputRef.current?.focus();
            }}
          />
        )}

        {formatBarOpen && !recording && (
          <div className="mb-2 rounded-xl border border-[#E9EDEF] dark:border-[#2A3942] bg-white dark:bg-[#182229] px-2.5 py-1.5 flex flex-wrap items-center gap-1.5 text-xs shadow-xs">
            <button
              type="button"
              onClick={() => applyComposerFormat('*', '*')}
              className="min-h-[30px] px-2.5 rounded-lg border border-[#E9EDEF] dark:border-[#2A3942] bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] inline-flex items-center gap-1 font-bold cursor-pointer hover:border-[#00A884]/50"
            >
              <Bold className="h-3 w-3" />
              <span>Bold</span>
            </button>
            <button
              type="button"
              onClick={() => applyComposerFormat('_', '_')}
              className="min-h-[30px] px-2.5 rounded-lg border border-[#E9EDEF] dark:border-[#2A3942] bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] inline-flex items-center gap-1 italic cursor-pointer hover:border-[#00A884]/50"
            >
              <Italic className="h-3 w-3" />
              <span>Italic</span>
            </button>
            <button
              type="button"
              onClick={() => applyComposerFormat('~', '~')}
              className="min-h-[30px] px-2.5 rounded-lg border border-[#E9EDEF] dark:border-[#2A3942] bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] inline-flex items-center gap-1 line-through cursor-pointer hover:border-[#00A884]/50"
            >
              <Strikethrough className="h-3 w-3" />
              <span>Strike</span>
            </button>
            <button
              type="button"
              onClick={() => applyComposerFormat('`', '`')}
              className="min-h-[30px] px-2.5 rounded-lg border border-[#E9EDEF] dark:border-[#2A3942] bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] inline-flex items-center gap-1 font-mono cursor-pointer hover:border-[#00A884]/50"
            >
              <Code className="h-3 w-3" />
              <span>Code</span>
            </button>
            <button
              type="button"
              onClick={() => applyComposerFormat('- ', '')}
              className="min-h-[30px] px-2.5 rounded-lg border border-[#E9EDEF] dark:border-[#2A3942] bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] inline-flex items-center gap-1 cursor-pointer hover:border-[#00A884]/50"
            >
              <List className="h-3 w-3" />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => applyComposerFormat('> ', '')}
              className="min-h-[30px] px-2.5 rounded-lg border border-[#E9EDEF] dark:border-[#2A3942] bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] inline-flex items-center gap-1 cursor-pointer hover:border-[#00A884]/50"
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
                  : 'border-[#00A884]/40 bg-[#E7FCE3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
              }`}
            >
              {dictating ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
              <span>{dictating ? 'Stop Dictation' : 'Voice-to-Text'}</span>
            </button>
          </div>
        )}

        {recording ? (
          <div className="relative flex items-center gap-2">
            {!recordingLocked && micDragOffset && (
              <div className="pointer-events-none absolute -top-11 right-0 flex items-center gap-2 rounded-full border border-[#E9EDEF] dark:border-[#2A3942] bg-white/95 dark:bg-[#182229]/95 px-3 py-1.5 text-[11px] font-semibold text-[#54656F] dark:text-[#E9EDEF] shadow-lg backdrop-blur-xs">
                <Lock
                  className={`h-3.5 w-3.5 transition-transform ${
                    micDragOffset.dy < -25 ? 'text-[#00A884] scale-125' : 'text-[#54656F] dark:text-[#AEBAC1]'
                  }`}
                />
                <span>↑ Slide up to lock</span>
              </div>
            )}
            <div className="flex-1 min-w-0 min-h-[46px] flex items-center justify-between gap-2 rounded-[24px] bg-white dark:bg-[#2A3942] px-2.5 py-1 text-xs font-medium text-[#111B21] dark:text-[#E9EDEF] shadow-xs">
              <button
                type="button"
                onClick={() => stopVoiceRecording('cancel')}
                aria-label="Discard voice recording"
                title="Discard recording"
                className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-full text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
              >
                <Trash2 className="h-[19px] w-[19px]" />
              </button>

              <div className="flex items-center gap-2 min-w-0 flex-1">
                <span
                  className={`h-2.5 w-2.5 rounded-full bg-rose-500 shrink-0 ${
                    recordingPaused ? '' : 'animate-pulse'
                  }`}
                />
                <span className="font-mono text-[13px] font-semibold tabular-nums shrink-0">
                  {formatRecordingTimer(recordingSeconds)}
                </span>
                {/* Live GPU-Scaled Microphone Waveform Bars */}
                <div
                  aria-hidden="true"
                  className="hidden xs:flex sm:flex items-center gap-[3px] h-5 flex-1 max-w-[160px] overflow-hidden"
                >
                  {recordingLevels.map((lvl, idx) => (
                    <span
                      key={idx}
                      style={{ transform: `scaleY(${Math.max(0.18, lvl / 100)})` }}
                      className="flex-1 h-full min-w-[3px] origin-center rounded-full bg-[#008069]/80 dark:bg-[#00A884] transition-transform duration-75 will-change-transform"
                    />
                  ))}
                </div>
                {!recordingLocked ? (
                  <span
                    className={`truncate font-medium ${
                      micDragOffset && micDragOffset.dx < -38
                        ? 'text-rose-500 font-semibold'
                        : 'text-[#667781] dark:text-[#8696A0]'
                    }`}
                  >
                    ‹ Slide left to cancel
                  </span>
                ) : (
                  <span className="hidden md:inline truncate text-[#667781] dark:text-[#8696A0]">
                    {recordingPaused ? 'Paused' : 'Recording audio'}
                  </span>
                )}
              </div>

              {recordingLocked && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={togglePauseVoiceRecording}
                    aria-label={recordingPaused ? 'Resume voice recording' : 'Pause voice recording'}
                    className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-full bg-[#F0F2F5] dark:bg-[#202C33] text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:opacity-85 cursor-pointer"
                  >
                    {recordingPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                    <span className="hidden sm:inline">{recordingPaused ? 'Resume' : 'Pause'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => stopVoiceRecording('preview')}
                    className="min-h-[34px] px-2.5 inline-flex items-center justify-center rounded-full bg-[#F0F2F5] dark:bg-[#202C33] text-[11px] font-semibold text-[#54656F] dark:text-[#E9EDEF] hover:opacity-85 cursor-pointer"
                  >
                    Review
                  </button>
                </div>
              )}
            </div>

            {recordingLocked ? (
              <motion.button
                whileTap={{ scale: 0.92 }}
                type="button"
                onClick={() => stopVoiceRecording('send')}
                aria-label="Send encrypted voice note"
                className="h-[46px] w-[46px] flex items-center justify-center rounded-full bg-[#008069] dark:bg-[#00A884] text-white hover:bg-[#017561] dark:hover:bg-[#06CF9C] transition-colors shrink-0 cursor-pointer shadow-sm"
              >
                <Send className="h-[18px] w-[18px] ml-0.5" />
              </motion.button>
            ) : (
              <button
                type="button"
                aria-label="Recording voice note — release to send"
                style={{
                  transform: micDragOffset
                    ? `translate(${micDragOffset.dx * 0.45}px, ${micDragOffset.dy * 0.45}px) scale(1.14)`
                    : 'scale(1.12)',
                }}
                className="h-[46px] w-[46px] flex items-center justify-center rounded-full bg-rose-500 text-white shrink-0 shadow-lg touch-none select-none cursor-grabbing"
              >
                <Mic className="h-5 w-5 animate-pulse" />
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,video/*,audio/*,.pdf,.txt,.md,.log,.json,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.zip"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />

            <div className="flex-1 min-w-0 flex items-end gap-1 rounded-[24px] bg-white dark:bg-[#2A3942] px-1.5 py-1 focus-within:ring-2 focus-within:ring-[#008069]/50 dark:focus-within:ring-[#00A884]/50 shadow-xs">
              <button
                type="button"
                onClick={() => {
                  setEmojiOpen((prev) => {
                    const next = !prev;
                    if (!next) {
                      window.setTimeout(() => composerInputRef.current?.focus(), 0);
                    }
                    return next;
                  });
                }}
                disabled={!roomKeyReady || maintenanceBlocked}
                aria-label={
                  emojiOpen
                    ? 'Close emoji, GIF, and stickers tray'
                    : 'Open emoji, animated icons, GIFs, and stickers'
                }
                title={
                  emojiOpen
                    ? 'Back to keyboard'
                    : stickersReactionsAllowed
                    ? 'Emoji, Animated, GIF & Stickers'
                    : 'Emoji & Animated'
                }
                className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full transition-colors shrink-0 cursor-pointer disabled:opacity-40 ${
                  emojiOpen
                    ? 'bg-[#008069]/15 text-[#008069] dark:text-[#00A884]'
                    : 'text-[#54656F] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-white'
                }`}
              >
                {emojiOpen ? (
                  <Keyboard className="h-[21px] w-[21px]" />
                ) : (
                  <Smile className="h-[21px] w-[21px]" />
                )}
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
                    : pendingAttachments.length > 0
                    ? 'Add a caption...'
                    : 'Message'
                }
                disabled={!roomKeyReady || maintenanceBlocked}
                className="flex-1 min-w-0 min-h-[38px] max-h-32 resize-none bg-transparent px-1 py-2 text-[15px] leading-snug text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] focus:outline-none disabled:opacity-50"
              />

              {text.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => setFormatBarOpen((prev) => !prev)}
                  disabled={!roomKeyReady || maintenanceBlocked}
                  aria-label={formatBarOpen ? 'Hide formatting toolbar' : 'Show text formatting toolbar'}
                  title="Text formatting (*bold*, _italic_, ~strike~)"
                  className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full transition-colors shrink-0 cursor-pointer disabled:opacity-40 ${
                    formatBarOpen
                      ? 'bg-[#008069]/15 text-[#008069] dark:text-[#00A884]'
                      : 'text-[#54656F] dark:text-[#8696A0] hover:text-[#008069] dark:hover:text-[#00A884]'
                  }`}
                >
                  <Type className="h-[18px] w-[18px]" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setAttachmentSheetMode('menu')}
                disabled={!roomKeyReady || sending || maintenanceBlocked}
                aria-label="Attach media, location, poll, event or AI image"
                title="Attachments"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#8696A0] hover:text-[#008069] dark:hover:text-[#00A884] disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
              >
                <Paperclip className="h-[19px] w-[19px]" />
              </button>

              {!(text.trim() || pendingAttachments.length > 0) && (
                <button
                  type="button"
                  onClick={() => setAttachmentSheetMode('gallery')}
                  disabled={!roomKeyReady || sending || !mediaAllowed}
                  aria-label="Open photo and video gallery"
                  title="Gallery & Camera"
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#8696A0] hover:text-[#008069] dark:hover:text-[#00A884] disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
                >
                  <Camera className="h-[19px] w-[19px]" />
                </button>
              )}
            </div>

            {text.trim() || pendingAttachments.length > 0 ? (
              <motion.button
                key="composer-send-btn"
                initial={{ scale: 0.88 }}
                animate={{ scale: 1 }}
                whileTap={{ scale: 0.9 }}
                type="submit"
                disabled={!roomKeyReady || maintenanceBlocked || (pendingAttachments.length > 0 && sending)}
                aria-label="Send encrypted message"
                className="h-[46px] w-[46px] flex items-center justify-center rounded-full bg-[#008069] dark:bg-[#00A884] text-white hover:bg-[#017561] dark:hover:bg-[#06CF9C] disabled:opacity-40 transition-colors shrink-0 cursor-pointer shadow-sm"
              >
                <Send className="h-[18px] w-[18px] ml-0.5" />
              </motion.button>
            ) : (
              <motion.button
                key="composer-mic-btn"
                initial={{ scale: 0.88 }}
                animate={{ scale: 1 }}
                whileTap={{ scale: 0.92 }}
                type="button"
                onPointerDown={startMicHoldGesture}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void startVoiceRecording({ locked: true });
                  }
                }}
                disabled={!roomKeyReady || !voiceNotesAllowed}
                aria-label="Hold or tap to record encrypted voice note"
                title={
                  workspaceSettings.allowVoiceNotes === false
                    ? 'Voice notes disabled by workspace policy'
                    : 'Hold to record & release to send, slide left to cancel, or tap to lock'
                }
                className="h-[46px] w-[46px] flex items-center justify-center rounded-full bg-[#008069] dark:bg-[#00A884] text-white hover:bg-[#017561] dark:hover:bg-[#06CF9C] disabled:opacity-40 transition-colors shrink-0 cursor-pointer shadow-sm touch-none select-none"
              >
                <Mic className="h-5 w-5" />
              </motion.button>
            )}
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
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/88 p-4"
          >
            <div className="absolute top-4 right-4 flex items-center gap-2">
              <a
                href={safeLightboxSrc}
                download={`clearline-photo-${Date.now()}.jpg`}
                onClick={(e) => e.stopPropagation()}
                aria-label="Download image"
                title="Download Image"
                className="min-h-[44px] min-w-[44px] px-3 flex items-center justify-center gap-1.5 rounded-full bg-white/15 text-white hover:bg-white/25 text-xs font-semibold"
              >
                <Download className="h-4 w-4" />
                <span className="hidden sm:inline">Download</span>
              </a>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Close preview"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={safeLightboxSrc}
              alt="Full size encrypted attachment"
              referrerPolicy="no-referrer"
              onClick={(e) => e.stopPropagation()}
              className="max-h-[88vh] max-w-[92vw] rounded-xl object-contain"
            />
          </div>
        );
      })()}

      {/* Lightbox for encrypted videos */}
      {lightboxVideo && (
        <div
          onClick={() => setLightboxVideo(null)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4"
        >
          <div className="absolute top-4 right-4 flex items-center gap-2">
            <a
              href={lightboxVideo.src}
              download={lightboxVideo.name || 'clearline-video.mp4'}
              onClick={(e) => e.stopPropagation()}
              className="min-h-[44px] px-3 flex items-center gap-1.5 rounded-full bg-white/15 text-white hover:bg-white/25 text-xs font-semibold"
            >
              <Download className="h-4 w-4" />
              <span>Download</span>
            </a>
            <button
              type="button"
              onClick={() => setLightboxVideo(null)}
              aria-label="Close video preview"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <video
            controls
            autoPlay
            playsInline
            poster={lightboxVideo.poster}
            src={lightboxVideo.src}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[84vh] max-w-[92vw] rounded-2xl bg-black shadow-2xl"
          />
          {lightboxVideo.name && (
            <p className="mt-2 text-xs text-slate-300 font-medium truncate max-w-md">
              {lightboxVideo.name}
            </p>
          )}
        </div>
      )}

      {/* Lightbox for animated GIF cards */}
      {lightboxGif && (
        <div
          onClick={() => setLightboxGif(null)}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/80 backdrop-blur-xs p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxGif(null)}
            aria-label="Close GIF view"
            className="absolute top-4 right-4 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <div onClick={(e) => e.stopPropagation()}>
            <AnimatedGifCard gif={lightboxGif} size="lightbox" animated={animatedReactionsEnabled} />
          </div>
        </div>
      )}

      {/* Document / File Preview Modal */}
      {previewDocument && (
        <div
          onClick={() => setPreviewDocument(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewDocument.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[88dvh] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111B21] shadow-2xl flex flex-col overflow-hidden"
          >
            <header className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-[#F0F2F5] dark:bg-[#202C33]">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {previewDocument.name}
                </p>
                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {getDocumentBadgeMeta(previewDocument.name, previewDocument.mimeType).extLabel}
                  {previewDocument.size ? ` · ${formatBytes(previewDocument.size)}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDocument.dataUrl}
                  download={previewDocument.name}
                  className="min-h-[36px] px-3 rounded-xl bg-[#008069] dark:bg-[#00A884] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDocument(null)}
                  aria-label="Close document preview"
                  className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-black/10 dark:text-slate-300 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>
            <div className="flex-1 overflow-auto p-3 sm:p-4 bg-slate-50 dark:bg-[#0B141A]">
              {previewDocument.previewMode === 'pdf' ? (
                <iframe
                  title={previewDocument.name}
                  src={previewDocument.dataUrl}
                  className="w-full h-[65vh] rounded-xl border border-slate-200 dark:border-slate-700 bg-white"
                />
              ) : previewDocument.previewMode === 'audio' ? (
                <div className="py-10 flex flex-col items-center justify-center gap-3">
                  <FileText className="h-10 w-10 text-[#00A884]" />
                  <audio controls src={previewDocument.dataUrl} className="w-full max-w-md" />
                </div>
              ) : (
                <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-200 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B21]">
                  {decodeDataUrlText(previewDocument.dataUrl)}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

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

      {showLocationPicker && (() => {
        const previewTarget = selectedPickerPlace
          ? {
              label: selectedPickerPlace.label,
              detail: selectedPickerPlace.detail,
              lat: selectedPickerPlace.lat,
              lng: selectedPickerPlace.lng,
              accuracyMeters: undefined as number | undefined,
            }
          : locationPreview
          ? {
              label: locationPreview.label,
              detail: locationCoarsen
                ? 'General city/neighborhood (~10 km)'
                : 'Your current GPS coordinates',
              lat: locationPreview.lat,
              lng: locationPreview.lng,
              accuracyMeters: locationCoarsen ? undefined : locationPreview.accuracyMeters,
            }
          : null;
        const previewEmbed = previewTarget
          ? sanitizeSafeExternalUrl(
              buildOsmEmbedUrl(
                previewTarget.lat,
                previewTarget.lng,
                locationCoarsen && !selectedPickerPlace ? 0.04 : 0.012
              )
            )
          : null;
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Share location in chat"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowLocationPicker(false);
            }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <div className="w-full sm:max-w-lg max-h-[92dvh] rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#111B21] border border-[#E9EDEF] dark:border-[#222E35] shadow-2xl flex flex-col overflow-hidden">
              <header className="px-4 py-3.5 border-b border-[#E9EDEF] dark:border-[#222E35] bg-[#F0F2F5] dark:bg-[#202C33] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-full bg-[#008069]/15 dark:bg-[#00A884]/20 text-[#008069] dark:text-[#00A884] flex items-center justify-center shrink-0">
                    <MapPin className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#111B21] dark:text-[#E9EDEF] truncate">
                      Send Location to {chatDisplayTitle}
                    </h3>
                    <p className="text-[11px] text-[#667781] dark:text-[#8696A0] truncate">
                      Encrypted map pin, live sharing, or any worldwide place
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLocationPicker(false)}
                  aria-label="Close location picker"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
                >
                  <X className="h-5 w-5" />
                </button>
              </header>

              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {/* Embedded Map Preview */}
                <div className="rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#0B141A] overflow-hidden">
                  <div className="relative h-48 sm:h-52 w-full bg-slate-200 dark:bg-[#0E161C] flex items-center justify-center">
                    {locationDetecting && !previewTarget ? (
                      <div className="flex flex-col items-center gap-2 text-xs text-[#667781] dark:text-[#8696A0]">
                        <Loader2 className="h-6 w-6 animate-spin text-[#00A884]" />
                        <span>Detecting your location...</span>
                      </div>
                    ) : previewEmbed && previewTarget ? (
                      <iframe
                        title="Selected location preview"
                        src={previewEmbed}
                        className="h-full w-full border-0"
                      />
                    ) : (
                      <div className="p-4 text-center space-y-2 max-w-xs">
                        <MapPin className="h-7 w-7 mx-auto text-[#00A884]/70" />
                        <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                          {locationDetectError ||
                            'Tap Refresh GPS or search any city, neighborhood, or landmark below.'}
                        </p>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPickerPlace(null);
                        void refreshPickerCurrentLocation(locationCoarsen);
                      }}
                      disabled={locationDetecting}
                      title="Refresh GPS location"
                      className="absolute bottom-2.5 right-2.5 min-h-[34px] px-2.5 rounded-full bg-white/95 dark:bg-[#202C33]/95 border border-[#E9EDEF] dark:border-[#2A3942] shadow-md text-[11px] font-semibold text-[#111B21] dark:text-[#E9EDEF] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {locationDetecting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00A884]" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5 text-[#00A884]" />
                      )}
                      <span>GPS</span>
                    </button>
                  </div>

                  {previewTarget && (
                    <div className="p-3 border-t border-[#E9EDEF] dark:border-[#222E35] flex items-center justify-between gap-2 bg-white dark:bg-[#111B21]">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#111B21] dark:text-[#E9EDEF] truncate">
                          {previewTarget.label}
                        </p>
                        <p className="text-[11px] text-[#667781] dark:text-[#8696A0] truncate font-mono">
                          {previewTarget.lat.toFixed(4)}, {previewTarget.lng.toFixed(4)}
                          {previewTarget.accuracyMeters
                            ? ` · ±${previewTarget.accuracyMeters}m`
                            : ' · Area'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={sending || !roomKeyReady || maintenanceBlocked}
                        onClick={() =>
                          selectedPickerPlace
                            ? void handleSendWorldwidePlace(selectedPickerPlace)
                            : void handleSendGpsLocation(locationCoarsen, locationPreview)
                        }
                        className="min-h-[38px] px-3.5 rounded-xl bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95 disabled:opacity-45 cursor-pointer shrink-0"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{sending ? 'Sending...' : 'Send Pin'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Optional Custom Pin Label / Meeting Note */}
                <div className="rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-3 space-y-1.5">
                  <label className="text-xs font-bold text-[#111B21] dark:text-[#E9EDEF] block">
                    Optional Pin Title / Meeting Note
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={locationCustomLabel}
                    onChange={(e) => setLocationCustomLabel(e.target.value)}
                    placeholder="e.g., Main Entrance, Coffee Table, Gate 2..."
                    className="w-full min-h-[38px] rounded-xl border border-[#E9EDEF] dark:border-[#2A3942] bg-white dark:bg-[#111B21] px-3 text-xs text-[#111B21] dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#008069]/50"
                  />
                </div>

                {/* Current Location Options */}
                <div className="rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#111B21] dark:text-[#E9EDEF]">
                      Send Current Location
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !locationCoarsen;
                        setLocationCoarsen(next);
                        setSelectedPickerPlace(null);
                        void refreshPickerCurrentLocation(next);
                      }}
                      className={`min-h-[28px] px-2.5 rounded-full text-[11px] font-semibold cursor-pointer ${
                        locationCoarsen
                          ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-500/30'
                          : 'bg-emerald-500/15 text-[#008069] dark:text-[#00A884] border border-emerald-500/30'
                      }`}
                    >
                      {locationCoarsen ? 'City Area (~10 km)' : 'Exact GPS Pin'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={sending || !roomKeyReady || maintenanceBlocked}
                      onClick={() => void handleSendGpsLocation(false)}
                      className="min-h-[42px] px-3 rounded-xl bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-45 cursor-pointer"
                    >
                      <LocateFixed className="h-4 w-4 shrink-0" />
                      <span>Send Exact Pin</span>
                    </button>
                    <button
                      type="button"
                      disabled={sending || !roomKeyReady || maintenanceBlocked}
                      onClick={() => void handleSendGpsLocation(true)}
                      className="min-h-[42px] px-3 rounded-xl border border-[#E9EDEF] dark:border-[#2A3942] bg-white dark:bg-[#111B21] text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] inline-flex items-center justify-center gap-1.5 hover:bg-black/5 dark:hover:bg-white/5 disabled:opacity-45 cursor-pointer"
                    >
                      <MapPin className="h-4 w-4 text-sky-500 shrink-0" />
                      <span>Send Area Only</span>
                    </button>
                  </div>
                </div>

                {/* Live Location Quick Start */}
                {onStartLiveLocation && (
                  <div className="rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Navigation className="h-4 w-4 text-[#00A884]" />
                        <span className="text-xs font-bold text-[#111B21] dark:text-[#E9EDEF]">
                          Share Live Location
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowLocationPicker(false);
                          setShowLiveLocationModal(true);
                        }}
                        className="text-[11px] font-semibold text-[#008069] dark:text-[#00A884] hover:underline cursor-pointer"
                      >
                        Full Live Map →
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { mins: 15, label: '15 mins' },
                          { mins: 60, label: '1 hour' },
                          { mins: 480, label: '8 hours' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.mins}
                          type="button"
                          disabled={sending || !roomKeyReady || maintenanceBlocked}
                          onClick={async () => {
                            await onStartLiveLocation({
                              durationMinutes: opt.mins,
                              precisionMode: locationCoarsen ? 'city' : 'exact',
                              transportMode: 'walking',
                              pingIntervalSec: 15,
                              notifyChat: true,
                            });
                            setShowLocationPicker(false);
                            setShowLiveLocationModal(true);
                          }}
                          className="min-h-[38px] px-2 rounded-xl border border-[#E9EDEF] dark:border-[#2A3942] bg-white dark:bg-[#111B21] text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] hover:border-[#00A884]/60 cursor-pointer disabled:opacity-45"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Search Worldwide Places */}
                <div className="rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-3 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-[#00A884]" />
                    <span className="text-xs font-bold text-[#111B21] dark:text-[#E9EDEF]">
                      Search Nearby or Worldwide Places
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: '☕ Coffee', query: 'coffee shop' },
                      { label: '🍽️ Food', query: 'restaurant' },
                      { label: '🌳 Park', query: 'park' },
                      { label: '🚉 Station', query: 'train station' },
                      { label: '🏥 Hospital', query: 'hospital' },
                      { label: '🛍️ Mall', query: 'shopping mall' },
                    ].map((chip) => (
                      <button
                        key={chip.query}
                        type="button"
                        onClick={() => void handleSearchWorldwidePlaces(chip.query)}
                        className="min-h-[28px] px-2.5 rounded-lg border border-[#E9EDEF] dark:border-[#2A3942] bg-white dark:bg-[#111B21] text-[11px] font-medium text-[#111B21] dark:text-[#E9EDEF] hover:border-[#00A884]/60 cursor-pointer"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                  <div className="relative">
                    <Search className="h-4 w-4 text-[#667781] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={placeQuery}
                      onChange={(e) => void handleSearchWorldwidePlaces(e.target.value)}
                      placeholder="Search address, cafe, city, village, or country..."
                      className="w-full min-h-[40px] rounded-xl border border-[#E9EDEF] dark:border-[#2A3942] bg-white dark:bg-[#111B21] pl-9 pr-3 text-xs text-[#111B21] dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#008069]/50"
                    />
                  </div>
                  {searchingPlaces && (
                    <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                      Searching places...
                    </p>
                  )}
                  {placeResults.length > 0 && (
                    <div className="max-h-44 overflow-y-auto divide-y divide-[#E9EDEF] dark:divide-[#222E35] rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#111B21]">
                      {placeResults.map((place) => {
                        const isPicked = selectedPickerPlace?.id === place.id;
                        return (
                          <div
                            key={place.id}
                            className={`px-3 py-2 flex items-center justify-between gap-2 ${
                              isPicked ? 'bg-[#00A884]/10' : 'hover:bg-black/5 dark:hover:bg-white/5'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedPickerPlace(place)}
                              className="min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <p className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                                {place.label}
                              </p>
                              <p className="text-[11px] text-[#667781] dark:text-[#8696A0] truncate">
                                {place.detail}
                              </p>
                            </button>
                            <button
                              type="button"
                              disabled={sending}
                              onClick={() => void handleSendWorldwidePlace(place)}
                              className="min-h-[32px] px-2.5 rounded-lg bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21] text-[11px] font-semibold shrink-0 cursor-pointer disabled:opacity-45"
                            >
                              Send
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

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
            displayTitle={chatDisplayTitle}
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
                    {chatDisplayTitle}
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
        reactionsEnabled={workspaceSettings.allowStickersAndReactions !== false}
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
        onDelete={(msgId) => {
          setDeletedPlaceholders((prev) => [
            ...prev.filter((d) => d.id !== msgId),
            { id: msgId, createdAtMs: Date.now() },
          ]);
          void onDeleteMessage(msgId);
        }}
      />

      {/* WhatsApp Attachment Sheet & Multi-Select Gallery Flow */}
      <WhatsAppAttachmentSheet
        isOpen={Boolean(attachmentSheetMode)}
        initialMode={attachmentSheetMode === 'gallery' ? 'gallery' : 'menu'}
        recipientName={chatDisplayTitle}
        messages={messages}
        onClose={() => setAttachmentSheetMode(null)}
        onOpenCamera={() => setCameraModalOpen(true)}
        onSendLocation={openLocationPickerSheet}
        onOpenContactShare={() => setContactShareModalOpen(true)}
        onPickDocuments={() => fileInputRef.current?.click()}
        onOpenPollComposer={() => setPollModalOpen(true)}
        onOpenEventComposer={() => setEventModalOpen(true)}
        onOpenAiImageGenerator={() => setAiImageModalOpen(true)}
        onOpenMediaPreviewEditor={(items, hdEnabled) => {
          setAttachmentSheetMode(null);
          setPreviewEditorState({ items, hdEnabled });
        }}
        onSendBatchDirect={async (items, sharedCaption) => {
          for (let i = 0; i < items.length; i += 1) {
            const it = items[i];
            const itemCaption = it.caption || (i === 0 ? sharedCaption : '') || it.name;
            let videoPosterDataUrl = it.videoPosterDataUrl;
            let mediaWidth = it.width;
            let mediaHeight = it.height;
            let mediaDurationSec = it.durationSec;
            if (it.kind === 'video' && (!videoPosterDataUrl || !mediaDurationSec)) {
              const meta = await extractVideoMetadataAndPoster(it.dataUrl);
              videoPosterDataUrl = videoPosterDataUrl ?? meta?.posterDataUrl;
              mediaWidth = mediaWidth ?? meta?.width;
              mediaHeight = mediaHeight ?? meta?.height;
              mediaDurationSec = mediaDurationSec ?? meta?.durationSec;
            }
            await onSendMessage({
              kind: it.kind === 'image' ? 'image' : 'file',
              text: itemCaption,
              mediaDataUrl: it.dataUrl,
              mediaMimeType: it.mimeType,
              mediaName: it.name,
              mediaSize: it.sizeBytes,
              mediaDurationSec,
              mediaWidth,
              mediaHeight,
              videoPosterDataUrl,
            });
          }
        }}
      />

      <WhatsAppMediaPreviewEditor
        isOpen={Boolean(previewEditorState)}
        initialItems={previewEditorState?.items || []}
        initialHd={Boolean(previewEditorState?.hdEnabled)}
        recipientName={chatDisplayTitle}
        onClose={() => setPreviewEditorState(null)}
        onSendAll={async (preparedItems) => {
          for (const it of preparedItems) {
            await onSendMessage({
              kind: it.kind === 'image' ? 'image' : 'file',
              text: it.caption || it.name,
              mediaDataUrl: it.dataUrl,
              mediaMimeType: it.mimeType,
              mediaName: it.name,
              mediaSize: it.sizeBytes,
              mediaDurationSec: it.durationSec,
              mediaWidth: it.width,
              mediaHeight: it.height,
              videoPosterDataUrl: it.videoPosterDataUrl,
            });
          }
        }}
      />

      <WhatsAppCameraModal
        isOpen={cameraModalOpen}
        onClose={() => setCameraModalOpen(false)}
        onCaptured={(item) => setPreviewEditorState({ items: [item], hdEnabled: false })}
      />

      <WhatsAppAiImageModal
        isOpen={aiImageModalOpen}
        onClose={() => setAiImageModalOpen(false)}
        onGenerated={(item) => setPreviewEditorState({ items: [item], hdEnabled: true })}
      />

      <PollComposerModal
        isOpen={pollModalOpen}
        onClose={() => setPollModalOpen(false)}
        onSendPollPayload={(encodedText) =>
          onSendMessage({
            kind: 'text',
            text: encodedText,
          })
        }
      />

      <EventComposerModal
        isOpen={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        onSendEventPayload={(encodedText) =>
          onSendMessage({
            kind: 'text',
            text: encodedText,
          })
        }
      />

      <ContactSharePickerModal
        isOpen={contactShareModalOpen}
        onClose={() => setContactShareModalOpen(false)}
        savedContacts={savedContacts}
        peerDirectories={peerDirectories || {}}
        currentUserId={currentUserId}
        onSendContactPayload={(encodedText) =>
          onSendMessage({
            kind: 'text',
            text: encodedText,
          })
        }
      />

      <MediaLinksDocsModal
        isOpen={mediaLinksDocsOpen}
        onClose={() => setMediaLinksDocsOpen(false)}
        chatTitle={chatDisplayTitle}
        messages={messages}
        onJumpToMessage={(messageId) => scrollToMessage(messageId)}
        onPreviewMedia={(m) => {
          if (m.kind === 'image' && m.mediaDataUrl) {
            setLightboxImage(m.mediaDataUrl);
          } else if (m.mediaDataUrl) {
            setLightboxVideo({
              src: m.mediaDataUrl,
              name: m.mediaName,
              poster: m.videoPosterDataUrl,
            });
          }
        }}
      />

      {peerEntry && (
        <AddToListModal
          isOpen={addToListModalOpen}
          onClose={() => setAddToListModalOpen(false)}
          peerName={peerEntry.displayName}
          availableLists={customContactLists}
          selectedTags={
            savedContacts.find((c) => c.contactUid === peerEntry.uid)?.listTags || []
          }
          onSaveTags={async (tags) => {
            if (onSaveContactListTags) {
              await onSaveContactListTags(peerEntry, tags);
              showFeedbackToast(`Updated lists for ${peerEntry.displayName}`);
            }
          }}
        />
      )}
    </section>
  );
};
