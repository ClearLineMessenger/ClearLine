import type { StickerMessageMeta } from '../types/chat';

export type StickerPackId =
  | 'greetings'
  | 'vibes'
  | 'love'
  | 'couples'
  | 'kids'
  | 'adults'
  | 'celebrate'
  | 'moods'
  | 'cute';

export type StickerMotionStyle =
  | 'wave'
  | 'bounce'
  | 'heartbeat'
  | 'spin-pop'
  | 'rocket'
  | 'flame'
  | 'laugh'
  | 'float'
  | 'wobble'
  | 'twinkle';

export interface StickerPack {
  id: StickerPackId;
  title: string;
  badgeEmoji: string;
}

export interface StickerDefinition extends StickerMessageMeta {
  packId: StickerPack['id'];
  keywords: string[];
  accentBg: string;
  accentStroke: string;
  caption: string;
  motionStyle: StickerMotionStyle;
}

export const STICKER_PACKS: StickerPack[] = [
  { id: 'couples', title: 'Couples & Love', badgeEmoji: '💞' },
  { id: 'kids', title: 'Kids & Play', badgeEmoji: '🧸' },
  { id: 'adults', title: 'Adults & Work', badgeEmoji: '💼' },
  { id: 'vibes', title: 'Youth & Hype', badgeEmoji: '😎' },
  { id: 'greetings', title: 'Greetings', badgeEmoji: '👋' },
  { id: 'love', title: 'Care & Hugs', badgeEmoji: '💚' },
  { id: 'celebrate', title: 'Celebrate', badgeEmoji: '🎉' },
  { id: 'moods', title: 'Moods', badgeEmoji: '⚡' },
  { id: 'cute', title: 'Cute Pals', badgeEmoji: '🐱' },
];

export const STICKER_CATALOG: StickerDefinition[] = [
  // Greetings
  {
    id: 'wave_hi',
    packId: 'greetings',
    label: 'Hey there!',
    caption: 'HEY!',
    keywords: ['hi', 'hello', 'hey', 'wave', 'morning', 'greet'],
    accentBg: '#10b981',
    accentStroke: '#064e3b',
    motionStyle: 'wave',
  },
  {
    id: 'good_morning',
    packId: 'greetings',
    label: 'Good Morning',
    caption: 'MORNING',
    keywords: ['morning', 'sun', 'coffee', 'wake', 'hello'],
    accentBg: '#f59e0b',
    accentStroke: '#78350f',
    motionStyle: 'twinkle',
  },
  {
    id: 'good_night',
    packId: 'greetings',
    label: 'Good Night',
    caption: 'NIGHT',
    keywords: ['night', 'sleep', 'moon', 'stars', 'bye'],
    accentBg: '#4f46e5',
    accentStroke: '#1e1b4b',
    motionStyle: 'float',
  },
  {
    id: 'on_my_way',
    packId: 'greetings',
    label: 'On My Way',
    caption: 'OMW!',
    keywords: ['omw', 'coming', 'fast', 'run', 'way'],
    accentBg: '#0ea5e9',
    accentStroke: '#0c4a6e',
    motionStyle: 'rocket',
  },
  {
    id: 'call_me',
    packId: 'greetings',
    label: 'Call Me',
    caption: 'CALL?',
    keywords: ['call', 'phone', 'ring', 'talk', 'voice'],
    accentBg: '#14b8a6',
    accentStroke: '#134e4a',
    motionStyle: 'wave',
  },
  {
    id: 'be_right_back',
    packId: 'greetings',
    label: 'Be Right Back',
    caption: 'BRB',
    keywords: ['brb', 'wait', 'pause', 'soon', 'clock'],
    accentBg: '#6366f1',
    accentStroke: '#312e81',
    motionStyle: 'wobble',
  },

  // Vibes / Reactions
  {
    id: 'cool_shades',
    packId: 'vibes',
    label: 'So Cool',
    caption: 'COOL',
    keywords: ['cool', 'sunglasses', 'boss', 'chill', 'nice'],
    accentBg: '#0284c7',
    accentStroke: '#082f49',
    motionStyle: 'bounce',
  },
  {
    id: 'haha_lol',
    packId: 'vibes',
    label: 'Crack Up',
    caption: 'HAHA!',
    keywords: ['lol', 'haha', 'laugh', 'funny', 'joke'],
    accentBg: '#eab308',
    accentStroke: '#713f12',
    motionStyle: 'laugh',
  },
  {
    id: 'mind_blown',
    packId: 'vibes',
    label: 'Mind Blown',
    caption: 'WHOA!',
    keywords: ['wow', 'whoa', 'mind', 'shock', 'amazing'],
    accentBg: '#ec4899',
    accentStroke: '#831843',
    motionStyle: 'spin-pop',
  },
  {
    id: 'thumbs_ok',
    packId: 'vibes',
    label: 'All Good',
    caption: 'OKAY',
    keywords: ['ok', 'yes', 'thumbs', 'good', 'sure', 'agree'],
    accentBg: '#22c55e',
    accentStroke: '#14532d',
    motionStyle: 'bounce',
  },
  {
    id: 'hmm_think',
    packId: 'vibes',
    label: 'Thinking...',
    caption: 'HMM?',
    keywords: ['hmm', 'think', 'wonder', 'question', 'maybe'],
    accentBg: '#a855f7',
    accentStroke: '#581c87',
    motionStyle: 'wobble',
  },
  {
    id: 'oops_sweat',
    packId: 'vibes',
    label: 'Oops!',
    caption: 'OOPS',
    keywords: ['oops', 'sorry', 'uhoh', 'mistake', 'awkward'],
    accentBg: '#f97316',
    accentStroke: '#7c2d12',
    motionStyle: 'wobble',
  },

  // Love & Care
  {
    id: 'big_heart',
    packId: 'love',
    label: 'Big Love',
    caption: 'LOVE',
    keywords: ['love', 'heart', 'miss', 'care', 'sweet'],
    accentBg: '#e11d48',
    accentStroke: '#881337',
    motionStyle: 'heartbeat',
  },
  {
    id: 'warm_hug',
    packId: 'love',
    label: 'Sending Hug',
    caption: 'HUGS',
    keywords: ['hug', 'warm', 'comfort', 'care', 'friend'],
    accentBg: '#fb7185',
    accentStroke: '#881337',
    motionStyle: 'float',
  },
  {
    id: 'thank_you',
    packId: 'love',
    label: 'Thank You',
    caption: 'THANKS',
    keywords: ['thanks', 'thank', 'grateful', 'appreciate', 'please'],
    accentBg: '#10b981',
    accentStroke: '#064e3b',
    motionStyle: 'bounce',
  },
  {
    id: 'miss_you',
    packId: 'love',
    label: 'Miss You',
    caption: 'MISS U',
    keywords: ['miss', 'heart', 'wish', 'you'],
    accentBg: '#f43f5e',
    accentStroke: '#881337',
    motionStyle: 'heartbeat',
  },
  {
    id: 'peace_vibe',
    packId: 'love',
    label: 'Peace & Chill',
    caption: 'PEACE',
    keywords: ['peace', 'calm', 'zen', 'relax', 'vibe'],
    accentBg: '#06b6d4',
    accentStroke: '#164e63',
    motionStyle: 'float',
  },
  {
    id: 'star_eyes',
    packId: 'love',
    label: 'Love This!',
    caption: 'ADORE',
    keywords: ['star', 'adore', 'best', 'love', 'awesome'],
    accentBg: '#d946ef',
    accentStroke: '#701a75',
    motionStyle: 'twinkle',
  },

  // Celebrate
  {
    id: 'party_pop',
    packId: 'celebrate',
    label: 'Congrats!',
    caption: 'YAY!',
    keywords: ['party', 'congrats', 'celebrate', 'birthday', 'yay'],
    accentBg: '#8b5cf6',
    accentStroke: '#4c1d95',
    motionStyle: 'laugh',
  },
  {
    id: 'hundred_win',
    packId: 'celebrate',
    label: '100% Nailed It',
    caption: '100%',
    keywords: ['100', 'win', 'perfect', 'done', 'nailed'],
    accentBg: '#ef4444',
    accentStroke: '#7f1d1d',
    motionStyle: 'heartbeat',
  },
  {
    id: 'trophy_champ',
    packId: 'celebrate',
    label: 'Champion',
    caption: 'WIN!',
    keywords: ['trophy', 'winner', 'champ', 'goal', 'first'],
    accentBg: '#f59e0b',
    accentStroke: '#78350f',
    motionStyle: 'bounce',
  },
  {
    id: 'rocket_go',
    packId: 'celebrate',
    label: 'Let’s Go!',
    caption: 'GO!',
    keywords: ['rocket', 'launch', 'go', 'fast', 'ship'],
    accentBg: '#3b82f6',
    accentStroke: '#1e3a8a',
    motionStyle: 'rocket',
  },
  {
    id: 'fire_hot',
    packId: 'celebrate',
    label: 'On Fire!',
    caption: 'FIRE',
    keywords: ['fire', 'lit', 'hot', 'amazing', 'lit'],
    accentBg: '#ea580c',
    accentStroke: '#7c2d12',
    motionStyle: 'flame',
  },
  {
    id: 'cheers_coffee',
    packId: 'celebrate',
    label: 'Cheers!',
    caption: 'CHEERS',
    keywords: ['cheers', 'coffee', 'tea', 'break', 'toast'],
    accentBg: '#0d9488',
    accentStroke: '#134e4a',
    motionStyle: 'wave',
  },

  // Moods & Quick Replies
  {
    id: 'yes_boss',
    packId: 'moods',
    label: 'Yes! Done',
    caption: 'YES!',
    keywords: ['yes', 'deal', 'check', 'done', 'agree', 'sure'],
    accentBg: '#16a34a',
    accentStroke: '#14532d',
    motionStyle: 'bounce',
  },
  {
    id: 'no_way',
    packId: 'moods',
    label: 'No Way!',
    caption: 'NO WAY',
    keywords: ['no', 'stop', 'nope', 'wait', 'shock', 'cant'],
    accentBg: '#dc2626',
    accentStroke: '#7f1d1d',
    motionStyle: 'laugh',
  },
  {
    id: 'sleepy_zzz',
    packId: 'moods',
    label: 'So Sleepy',
    caption: 'ZZZ...',
    keywords: ['sleep', 'tired', 'nap', 'zzz', 'bed', 'night'],
    accentBg: '#4338ca',
    accentStroke: '#1e1b4b',
    motionStyle: 'float',
  },
  {
    id: 'sorry_plead',
    packId: 'moods',
    label: 'Please Forgive',
    caption: 'SORRY',
    keywords: ['sorry', 'please', 'apology', 'sad', 'forgive'],
    accentBg: '#0284c7',
    accentStroke: '#0c4a6e',
    motionStyle: 'wobble',
  },
  {
    id: 'clap_bravo',
    packId: 'moods',
    label: 'Bravo!',
    caption: 'BRAVO',
    keywords: ['clap', 'bravo', 'amazing', 'applause', 'proud'],
    accentBg: '#d97706',
    accentStroke: '#78350f',
    motionStyle: 'wave',
  },
  {
    id: 'ghost_peek',
    packId: 'moods',
    label: 'Peekaboo!',
    caption: 'BOO!',
    keywords: ['boo', 'ghost', 'peek', 'hi', 'spooky', 'playful'],
    accentBg: '#7c3aed',
    accentStroke: '#3b0764',
    motionStyle: 'float',
  },

  // Cute Pals
  {
    id: 'happy_cat',
    packId: 'cute',
    label: 'Purrfect!',
    caption: 'MEOW',
    keywords: ['cat', 'kitty', 'cute', 'meow', 'purr', 'happy'],
    accentBg: '#f43f5e',
    accentStroke: '#881337',
    motionStyle: 'bounce',
  },
  {
    id: 'cool_frog',
    packId: 'cute',
    label: 'Chill Frog',
    caption: 'RIBBIT',
    keywords: ['frog', 'chill', 'cute', 'vibing', 'happy'],
    accentBg: '#10b981',
    accentStroke: '#064e3b',
    motionStyle: 'float',
  },
  {
    id: 'love_bear',
    packId: 'cute',
    label: 'Bear Hugs',
    caption: 'BEARY',
    keywords: ['bear', 'hug', 'teddy', 'love', 'cute'],
    accentBg: '#b45309',
    accentStroke: '#451a03',
    motionStyle: 'heartbeat',
  },
  {
    id: 'cheeky_fox',
    packId: 'cute',
    label: 'Clever Fox',
    caption: 'SNEAKY',
    keywords: ['fox', 'clever', 'smart', 'cheeky', 'cute'],
    accentBg: '#ea580c',
    accentStroke: '#7c2d12',
    motionStyle: 'wobble',
  },
  {
    id: 'sparkle_star',
    packId: 'cute',
    label: 'Shining Star',
    caption: 'SHINE',
    keywords: ['star', 'sparkle', 'magic', 'cute', 'shine'],
    accentBg: '#c026d3',
    accentStroke: '#701a75',
    motionStyle: 'twinkle',
  },
  {
    id: 'lucky_clover',
    packId: 'cute',
    label: 'Good Luck!',
    caption: 'LUCK',
    keywords: ['luck', 'clover', 'wish', 'best', 'exam', 'hope'],
    accentBg: '#059669',
    accentStroke: '#064e3b',
    motionStyle: 'twinkle',
  },

  // Youth & Hype additions
  {
    id: 'vibing_music',
    packId: 'vibes',
    label: 'Just Vibing',
    caption: 'VIBING',
    keywords: ['music', 'headphones', 'vibes', 'youth', 'chill', 'beats'],
    accentBg: '#6366f1',
    accentStroke: '#1e1b4b',
    motionStyle: 'bounce',
  },
  {
    id: 'goat_icon',
    packId: 'vibes',
    label: 'Simply the Best',
    caption: 'ICONIC',
    keywords: ['crown', 'queen', 'king', 'goat', 'youth', 'slay', 'boss'],
    accentBg: '#eab308',
    accentStroke: '#713f12',
    motionStyle: 'twinkle',
  },

  // Kids & Play
  {
    id: 'dino_roar',
    packId: 'kids',
    label: 'Happy Dino Roar!',
    caption: 'ROAR!',
    keywords: ['dino', 'dinosaur', 'kids', 'child', 'roar', 'play', 'fun'],
    accentBg: '#10b981',
    accentStroke: '#064e3b',
    motionStyle: 'bounce',
  },
  {
    id: 'unicorn_magic',
    packId: 'kids',
    label: 'Unicorn Magic',
    caption: 'MAGIC',
    keywords: ['unicorn', 'magic', 'rainbow', 'kids', 'child', 'sparkle'],
    accentBg: '#ec4899',
    accentStroke: '#831843',
    motionStyle: 'twinkle',
  },
  {
    id: 'super_hero',
    packId: 'kids',
    label: 'Super Hero!',
    caption: 'HERO',
    keywords: ['hero', 'super', 'cape', 'kids', 'strong', 'brave'],
    accentBg: '#ef4444',
    accentStroke: '#7f1d1d',
    motionStyle: 'rocket',
  },
  {
    id: 'rainbow_smile',
    packId: 'kids',
    label: 'Happy Rainbow',
    caption: 'SUNNY',
    keywords: ['rainbow', 'happy', 'kids', 'sun', 'smile', 'bright'],
    accentBg: '#0ea5e9',
    accentStroke: '#0c4a6e',
    motionStyle: 'float',
  },
  {
    id: 'space_astronaut',
    packId: 'kids',
    label: 'Space Explorer',
    caption: 'SPACE',
    keywords: ['space', 'astronaut', 'moon', 'kids', 'planet', 'stars'],
    accentBg: '#4338ca',
    accentStroke: '#1e1b4b',
    motionStyle: 'float',
  },
  {
    id: 'happy_puppy',
    packId: 'kids',
    label: 'Happy Puppy!',
    caption: 'WOOF!',
    keywords: ['puppy', 'dog', 'kids', 'cute', 'woof', 'pet'],
    accentBg: '#d97706',
    accentStroke: '#78350f',
    motionStyle: 'bounce',
  },

  // Couples & Lovers
  {
    id: 'forever_us',
    packId: 'couples',
    label: 'Forever Us',
    caption: 'US ♥',
    keywords: ['couple', 'lover', 'forever', 'two', 'hearts', 'love', 'bae'],
    accentBg: '#e11d48',
    accentStroke: '#881337',
    motionStyle: 'heartbeat',
  },
  {
    id: 'date_night',
    packId: 'couples',
    label: 'Date Night!',
    caption: 'DATE',
    keywords: ['date', 'night', 'dinner', 'couple', 'lover', 'romance'],
    accentBg: '#9333ea',
    accentStroke: '#581c87',
    motionStyle: 'twinkle',
  },
  {
    id: 'kiss_mwah',
    packId: 'couples',
    label: 'Mwah! Sweet Kiss',
    caption: 'MWAH!',
    keywords: ['kiss', 'lips', 'mwah', 'lover', 'couple', 'romance'],
    accentBg: '#db2777',
    accentStroke: '#831843',
    motionStyle: 'heartbeat',
  },
  {
    id: 'thinking_of_u',
    packId: 'couples',
    label: 'Thinking of You',
    caption: 'U & ME',
    keywords: ['thinking', 'you', 'miss', 'couple', 'lover', 'care'],
    accentBg: '#f43f5e',
    accentStroke: '#881337',
    motionStyle: 'float',
  },
  {
    id: 'cuddle_time',
    packId: 'couples',
    label: 'Cuddle Time',
    caption: 'COZY',
    keywords: ['cuddle', 'cozy', 'hug', 'couple', 'lover', 'night'],
    accentBg: '#ec4899',
    accentStroke: '#831843',
    motionStyle: 'float',
  },
  {
    id: 'my_valentine',
    packId: 'couples',
    label: 'Sweet Rose for You',
    caption: 'MY LOVE',
    keywords: ['rose', 'flower', 'valentine', 'love', 'couple', 'lover'],
    accentBg: '#be123c',
    accentStroke: '#4c0519',
    motionStyle: 'heartbeat',
  },

  // Adults & Work
  {
    id: 'on_a_call',
    packId: 'adults',
    label: 'On a Call',
    caption: 'IN CALL',
    keywords: ['call', 'busy', 'work', 'adult', 'meeting', 'headset'],
    accentBg: '#0284c7',
    accentStroke: '#0c4a6e',
    motionStyle: 'wobble',
  },
  {
    id: 'working_late',
    packId: 'adults',
    label: 'Locked In at Work',
    caption: 'FOCUS',
    keywords: ['work', 'laptop', 'adult', 'focus', 'office', 'desk'],
    accentBg: '#1e293b',
    accentStroke: '#0f172a',
    motionStyle: 'float',
  },
  {
    id: 'got_it_pro',
    packId: 'adults',
    label: 'Received & Noted',
    caption: 'NOTED',
    keywords: ['noted', 'confirm', 'adult', 'office', 'done', 'check'],
    accentBg: '#0d9488',
    accentStroke: '#134e4a',
    motionStyle: 'bounce',
  },
  {
    id: 'meeting_soon',
    packId: 'adults',
    label: 'Quick Sync?',
    caption: 'SYNC?',
    keywords: ['meeting', 'calendar', 'sync', 'adult', 'work', 'time'],
    accentBg: '#4f46e5',
    accentStroke: '#1e1b4b',
    motionStyle: 'wave',
  },
  {
    id: 'weekend_vibes',
    packId: 'adults',
    label: 'Weekend Mode',
    caption: 'RELAX',
    keywords: ['weekend', 'relax', 'off', 'adult', 'vacation', 'chill'],
    accentBg: '#059669',
    accentStroke: '#064e3b',
    motionStyle: 'float',
  },
  {
    id: 'coffee_run',
    packId: 'adults',
    label: 'Need Coffee First',
    caption: 'COFFEE',
    keywords: ['coffee', 'morning', 'adult', 'tired', 'office', 'cafe'],
    accentBg: '#78350f',
    accentStroke: '#451a03',
    motionStyle: 'wave',
  },
];

export function getStickerById(id?: string): StickerDefinition | undefined {
  if (!id) return undefined;
  return STICKER_CATALOG.find((s) => s.id === id);
}

const RECENT_STICKERS_KEY = 'clearline_recent_stickers_v1';
const FAVORITE_STICKERS_KEY = 'clearline_favorite_stickers_v1';

export function getRecentStickerIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_STICKERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 10)
      : [];
  } catch {
    return [];
  }
}

export function recordRecentStickerId(stickerId: string): string[] {
  if (typeof window === 'undefined' || !stickerId) return [];
  const next = [stickerId, ...getRecentStickerIds().filter((id) => id !== stickerId)].slice(0, 10);
  try {
    window.localStorage.setItem(RECENT_STICKERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function getFavoriteStickerIds(): string[] {
  if (typeof window === 'undefined') return ['wave_hi', 'big_heart', 'haha_lol', 'party_pop'];
  try {
    const raw = window.localStorage.getItem(FAVORITE_STICKERS_KEY);
    if (!raw) return ['wave_hi', 'big_heart', 'haha_lol', 'party_pop'];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string').slice(0, 16);
    }
  } catch {
    // Ignore
  }
  return ['wave_hi', 'big_heart', 'haha_lol', 'party_pop'];
}

export function toggleFavoriteStickerId(stickerId: string): string[] {
  if (typeof window === 'undefined' || !stickerId) return [];
  const current = getFavoriteStickerIds();
  const next = current.includes(stickerId)
    ? current.filter((id) => id !== stickerId)
    : [stickerId, ...current].slice(0, 16);
  try {
    window.localStorage.setItem(FAVORITE_STICKERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

const SINGLE_EMOJI_SEGMENT_RE = /\p{Extended_Pictographic}/u;
const HAS_ALPHANUM_RE = /[\p{L}\p{N}]/u;

/**
 * Returns an array of 1–3 grapheme emojis if `text` consists exclusively of 1–3 emojis
 * (plus optional whitespace), so chat bubbles can render them large and animated.
 */
export function parseSoloEmojiMessage(text?: string | null): string[] | null {
  if (!text) return null;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 36) return null;
  if (HAS_ALPHANUM_RE.test(trimmed)) return null;

  const compact = trimmed.replace(/\s+/g, '');
  if (!compact) return null;

  let segments: string[];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const SegmenterCtor = (Intl as unknown as {
      Segmenter: new (locale: string, opts: { granularity: 'grapheme' }) => {
        segment: (input: string) => Iterable<{ segment: string }>;
      };
    }).Segmenter;
    const segmenter = new SegmenterCtor('en', { granularity: 'grapheme' });
    segments = Array.from(segmenter.segment(compact), (s) => s.segment).filter(Boolean);
  } else {
    segments = Array.from(compact);
  }

  if (segments.length < 1 || segments.length > 3) return null;
  if (!segments.every((seg) => SINGLE_EMOJI_SEGMENT_RE.test(seg))) {
    return null;
  }
  return segments;
}

export function getEmojiAnimationClass(emoji: string): string {
  if (/^(❤️|♥️|💖|💗|💓|💞|💕|💘|💚|🩵|💙|💜|🩷|🖤|🤍|😍|🥰|😘|🫶|💋|🌹|💑|🫂)$/.test(emoji)) {
    return 'clearline-emoji-heartbeat';
  }
  if (/^(😂|🤣|😹|😆|😝|😜|🤪|🤡)$/.test(emoji)) {
    return 'clearline-emoji-laugh';
  }
  if (/^(🔥|⚡|💥|🚀|💯|🤯|✨|🌟|🤩|👑|🎧)$/.test(emoji)) {
    return 'clearline-emoji-flame';
  }
  if (/^(🎉|🎊|🥳|🎂|🏆|🥇|👏|🙌|💐|🥂|🦄|🦖|🎈|🌈)$/.test(emoji)) {
    return 'clearline-emoji-celebrate';
  }
  return 'clearline-emoji-bounce';
}

