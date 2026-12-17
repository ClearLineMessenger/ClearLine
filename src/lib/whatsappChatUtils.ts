import type { DecryptedMessage, UserDirectoryEntry } from '../types/chat';

export interface StructuredPollData {
  id: string;
  question: string;
  options: string[];
  allowMultiple: boolean;
}

export interface StructuredEventData {
  id: string;
  title: string;
  dateIso: string;
  timeText: string;
  location?: string;
  description?: string;
  callLink?: boolean;
}

export interface StructuredContactCardData {
  uid?: string;
  displayName: string;
  username?: string;
  phoneNumber?: string;
  email?: string;
  about?: string;
}

const POLL_PREFIX = '__CL_POLL_V1__:';
const EVENT_PREFIX = '__CL_EVENT_V1__:';
const CONTACT_PREFIX = '__CL_CONTACT_V1__:';

export const POLL_OPTION_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣'] as const;
export const EVENT_RSVP_EMOJIS = {
  going: '✅',
  maybe: '🤔',
  cantGo: '❌',
} as const;

export function encodePollPayload(poll: StructuredPollData): string {
  const cleanOptions = poll.options
    .map((o) => o.trim())
    .filter(Boolean)
    .slice(0, 6);
  return `${POLL_PREFIX}${JSON.stringify({
    id: poll.id || `poll_${Date.now()}`,
    question: poll.question.trim().slice(0, 240),
    options: cleanOptions,
    allowMultiple: Boolean(poll.allowMultiple),
  })}`;
}

export function parsePollPayload(text: string): StructuredPollData | null {
  if (!text || !text.startsWith(POLL_PREFIX)) return null;
  try {
    const parsed = JSON.parse(text.slice(POLL_PREFIX.length)) as Partial<StructuredPollData>;
    if (!parsed || typeof parsed.question !== 'string' || !Array.isArray(parsed.options)) {
      return null;
    }
    const options = parsed.options
      .filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
      .slice(0, 6);
    if (!parsed.question.trim() || options.length < 2) return null;
    return {
      id: typeof parsed.id === 'string' && parsed.id ? parsed.id : 'poll',
      question: parsed.question.trim(),
      options,
      allowMultiple: Boolean(parsed.allowMultiple),
    };
  } catch {
    return null;
  }
}

export function encodeEventPayload(event: StructuredEventData): string {
  return `${EVENT_PREFIX}${JSON.stringify({
    id: event.id || `evt_${Date.now()}`,
    title: event.title.trim().slice(0, 160),
    dateIso: event.dateIso.trim().slice(0, 32),
    timeText: event.timeText.trim().slice(0, 32),
    location: event.location?.trim().slice(0, 180) || '',
    description: event.description?.trim().slice(0, 400) || '',
    callLink: Boolean(event.callLink),
  })}`;
}

export function parseEventPayload(text: string): StructuredEventData | null {
  if (!text || !text.startsWith(EVENT_PREFIX)) return null;
  try {
    const parsed = JSON.parse(text.slice(EVENT_PREFIX.length)) as Partial<StructuredEventData>;
    if (!parsed || typeof parsed.title !== 'string' || !parsed.title.trim()) return null;
    return {
      id: typeof parsed.id === 'string' && parsed.id ? parsed.id : 'event',
      title: parsed.title.trim(),
      dateIso: typeof parsed.dateIso === 'string' ? parsed.dateIso : '',
      timeText: typeof parsed.timeText === 'string' ? parsed.timeText : '',
      location: typeof parsed.location === 'string' ? parsed.location : '',
      description: typeof parsed.description === 'string' ? parsed.description : '',
      callLink: Boolean(parsed.callLink),
    };
  } catch {
    return null;
  }
}

export function encodeContactCardPayload(card: StructuredContactCardData): string {
  return `${CONTACT_PREFIX}${JSON.stringify({
    uid: card.uid?.trim() || '',
    displayName: card.displayName.trim().slice(0, 100),
    username: card.username?.trim().slice(0, 40) || '',
    phoneNumber: card.phoneNumber?.trim().slice(0, 40) || '',
    email: card.email?.trim().slice(0, 120) || '',
    about: card.about?.trim().slice(0, 180) || '',
  })}`;
}

export function parseContactCardPayload(text: string): StructuredContactCardData | null {
  if (!text || !text.startsWith(CONTACT_PREFIX)) return null;
  try {
    const parsed = JSON.parse(text.slice(CONTACT_PREFIX.length)) as Partial<StructuredContactCardData>;
    if (!parsed || typeof parsed.displayName !== 'string' || !parsed.displayName.trim()) {
      return null;
    }
    return {
      uid: typeof parsed.uid === 'string' && parsed.uid.trim() ? parsed.uid.trim() : undefined,
      displayName: parsed.displayName.trim(),
      username: typeof parsed.username === 'string' && parsed.username.trim() ? parsed.username.trim() : undefined,
      phoneNumber: typeof parsed.phoneNumber === 'string' && parsed.phoneNumber.trim() ? parsed.phoneNumber.trim() : undefined,
      email: typeof parsed.email === 'string' && parsed.email.trim() ? parsed.email.trim() : undefined,
      about: typeof parsed.about === 'string' && parsed.about.trim() ? parsed.about.trim() : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Computes a deterministic 60-digit security code (12 blocks of 5 digits)
 * from two parties' safety fingerprints so both sides see the exact same 60 digits.
 */
export function formatSixtyDigitSecurityCode(
  fingerprintA: string,
  fingerprintB?: string | null
): string[] {
  const parts = [fingerprintA.trim(), (fingerprintB || fingerprintA).trim()].sort();
  const seed = `${parts[0]}::${parts[1]}`;

  // Derive 60 deterministic decimal digits using two independent mixing passes
  let digits = '';
  let state1 = 0x811c9dc5;
  let state2 = 0x9e3779b9;
  for (let round = 0; round < 16; round += 1) {
    for (let i = 0; i < seed.length; i += 1) {
      const code = seed.charCodeAt(i);
      state1 = Math.imul(state1 ^ (code + round * 17), 0x01000193) >>> 0;
      state2 = Math.imul(state2 ^ (code * 31 + round), 0x85ebca6b) >>> 0;
    }
    state1 = (state1 ^ (state2 >>> 13)) >>> 0;
    state2 = (state2 ^ (state1 << 7)) >>> 0;
    const mixed = ((state1 >>> 0) + (state2 >>> 0)) % 100000;
    digits += String(mixed).padStart(5, '0');
  }

  const sixty = digits.slice(0, 60);
  const blocks: string[] = [];
  for (let i = 0; i < 60; i += 5) {
    blocks.push(sixty.slice(i, i + 5));
  }
  return blocks;
}

export interface ExtractedChatLink {
  id: string;
  url: string;
  messageId: string;
  senderId: string;
  createdAtMs: number;
  contextText: string;
}

export interface ExtractedMediaLinksDocs {
  media: DecryptedMessage[];
  links: ExtractedChatLink[];
  docs: DecryptedMessage[];
}

export function extractMediaLinksDocs(messages: DecryptedMessage[]): ExtractedMediaLinksDocs {
  const media: DecryptedMessage[] = [];
  const links: ExtractedChatLink[] = [];
  const docs: DecryptedMessage[] = [];

  const urlRegex = /https?:\/\/[^\s<>"')]+/gi;

  for (const msg of messages) {
    if (msg.decryptionError) continue;

    const isVideoFile =
      msg.kind === 'file' &&
      Boolean(msg.mediaMimeType?.startsWith('video/') || msg.mediaDataUrl?.startsWith('data:video/'));

    if (msg.kind === 'image' || isVideoFile) {
      if (msg.mediaDataUrl) {
        media.push(msg);
      }
    } else if (msg.kind === 'file') {
      docs.push(msg);
    }

    if (msg.kind === 'text' && msg.text) {
      const poll = parsePollPayload(msg.text);
      const evt = parseEventPayload(msg.text);
      const card = parseContactCardPayload(msg.text);
      if (!poll && !evt && !card) {
        const matches = msg.text.match(urlRegex);
        if (matches) {
          for (let idx = 0; idx < matches.length; idx += 1) {
            links.push({
              id: `${msg.id}_link_${idx}`,
              url: matches[idx],
              messageId: msg.id,
              senderId: msg.senderId,
              createdAtMs: msg.createdAtMs,
              contextText: msg.text.slice(0, 140),
            });
          }
        }
      }
    }
  }

  return {
    media: media.slice().reverse(),
    links: links.slice().reverse(),
    docs: docs.slice().reverse(),
  };
}

export function buildExportChatTranscript(params: {
  chatTitle: string;
  messages: DecryptedMessage[];
  currentUserId: string;
  currentUserName: string;
  peerDirectories: Record<string, UserDirectoryEntry>;
}): string {
  const { chatTitle, messages, currentUserId, currentUserName, peerDirectories } = params;
  const header = [
    `ClearLine Messenger — Encrypted Chat Export`,
    `Chat: ${chatTitle}`,
    `Exported: ${new Date().toLocaleString()}`,
    `Messages: ${messages.length}`,
    `--------------------------------------------------`,
  ];

  const lines = messages.map((msg) => {
    const dt = new Date(msg.createdAtMs || Date.now()).toLocaleString();
    const sender =
      msg.senderId === currentUserId
        ? currentUserName || 'You'
        : peerDirectories[msg.senderId]?.displayName || msg.senderId;

    if (msg.decryptionError) {
      return `[${dt}] ${sender}: <encrypted message unavailable>`;
    }

    if (msg.kind === 'image') {
      return `[${dt}] ${sender}: [Photo] ${msg.text || msg.mediaName || ''}`.trim();
    }
    if (msg.kind === 'audio') {
      const dur = msg.mediaDurationSec ? `${Math.round(msg.mediaDurationSec)}s` : 'voice note';
      return `[${dt}] ${sender}: [Voice message (${dur})]`;
    }
    if (msg.kind === 'file') {
      const isVid = msg.mediaMimeType?.startsWith('video/');
      return `[${dt}] ${sender}: [${isVid ? 'Video' : 'Document'}: ${msg.mediaName || 'file'}] ${
        msg.text && msg.text !== msg.mediaName ? msg.text : ''
      }`.trim();
    }

    const poll = parsePollPayload(msg.text);
    if (poll) {
      return `[${dt}] ${sender}: [Poll: "${poll.question}" — ${poll.options.join(' / ')}]`;
    }
    const evt = parseEventPayload(msg.text);
    if (evt) {
      return `[${dt}] ${sender}: [Event: "${evt.title}" on ${evt.dateIso} ${evt.timeText}${
        evt.location ? ` @ ${evt.location}` : ''
      }]`;
    }
    const card = parseContactCardPayload(msg.text);
    if (card) {
      return `[${dt}] ${sender}: [Shared Contact: ${card.displayName}${
        card.phoneNumber ? ` (${card.phoneNumber})` : ''
      }]`;
    }

    return `[${dt}] ${sender}: ${msg.text}`;
  });

  return [...header, ...lines].join('\n');
}

export type PreviewMediaBadgeKind =
  | 'photo'
  | 'video'
  | 'voice'
  | 'sticker'
  | 'gif'
  | 'location'
  | 'poll'
  | 'event'
  | 'contact'
  | 'document'
  | null;

export function classifyPreviewMediaType(previewText: string): {
  kind: PreviewMediaBadgeKind;
  label: string;
} {
  const raw = (previewText || '').trim();
  if (!raw) return { kind: null, label: '' };

  if (raw.startsWith(POLL_PREFIX)) {
    const parsed = parsePollPayload(raw);
    return {
      kind: 'poll',
      label: parsed ? `Poll: ${parsed.question}` : 'Poll',
    };
  }
  if (raw.startsWith(EVENT_PREFIX)) {
    const parsed = parseEventPayload(raw);
    return {
      kind: 'event',
      label: parsed ? `Event: ${parsed.title}` : 'Event',
    };
  }
  if (raw.startsWith(CONTACT_PREFIX)) {
    const parsed = parseContactCardPayload(raw);
    return {
      kind: 'contact',
      label: parsed ? `Contact: ${parsed.displayName}` : 'Contact',
    };
  }

  const lower = raw.toLowerCase();
  if (lower.startsWith('📷') || lower === 'photo' || lower.startsWith('[photo]') || lower.startsWith('photo:')) {
    const clean = raw.replace(/^📷\s*/u, '').replace(/^\[photo\]\s*/i, '').trim();
    return { kind: 'photo', label: clean || 'Photo' };
  }
  if (lower.startsWith('🎥') || lower.startsWith('🎬') || lower === 'video' || lower.startsWith('[video]') || lower.startsWith('video:')) {
    const clean = raw.replace(/^[🎥🎬]\s*/u, '').replace(/^\[video\]\s*/i, '').trim();
    return { kind: 'video', label: clean || 'Video' };
  }
  if (
    lower.startsWith('🎤') ||
    lower === 'voice message' ||
    lower.startsWith('voice note') ||
    lower.startsWith('[voice')
  ) {
    const clean = raw.replace(/^🎤\s*/u, '').replace(/^\[voice[^\]]*\]\s*/i, '').trim();
    return { kind: 'voice', label: clean || 'Voice message' };
  }
  if (lower.startsWith('gif') || lower.startsWith('[gif]')) {
    return { kind: 'gif', label: raw.replace(/^\[gif\]\s*/i, '').trim() || 'GIF' };
  }
  if (lower.startsWith('sticker:') || lower.startsWith('[sticker')) {
    return { kind: 'sticker', label: raw.replace(/^sticker:\s*/i, '').trim() || 'Sticker' };
  }
  if (lower.startsWith('📍') || lower.startsWith('live location') || lower.startsWith('shared location')) {
    return { kind: 'location', label: raw.replace(/^📍\s*/u, '').trim() || 'Location' };
  }
  if (lower.startsWith('📎') || lower.startsWith('[document') || lower.startsWith('file:')) {
    const clean = raw.replace(/^📎\s*/u, '').replace(/^\[document[:\s]*/i, '').replace(/\]$/, '').trim();
    return { kind: 'document', label: clean || 'Document' };
  }

  return { kind: null, label: raw };
}

export function formatSidebarChatTimestamp(
  tsMs: number | undefined,
  locale: string,
  nowMs: number = Date.now()
): string {
  if (!tsMs || !Number.isFinite(tsMs)) return '';
  const date = new Date(tsMs);
  const now = new Date(nowMs);
  if (date.toDateString() === now.toDateString()) {
    try {
      return new Intl.DateTimeFormat(locale, {
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
    } catch {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }
  const diffDays = Math.floor((nowMs - tsMs) / 86_400_000);
  if (diffDays >= 0 && diffDays < 7) {
    try {
      return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
    } catch {
      // Fallback below
    }
  }
  try {
    return new Intl.DateTimeFormat(locale, {
      month: 'numeric',
      day: 'numeric',
      year: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleDateString();
  }
}

export function readChatDraftPreview(chatId: string): string {
  if (!chatId || typeof localStorage === 'undefined') return '';
  try {
    return (localStorage.getItem(`clearline_draft_v1_${chatId}`) || '').trim();
  } catch {
    return '';
  }
}

