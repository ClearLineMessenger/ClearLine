import type { StickerMessageMeta } from '../types/chat';

export interface StickerPack {
  id: 'greetings' | 'vibes' | 'love' | 'celebrate';
  title: string;
  badgeEmoji: string;
}

export interface StickerDefinition extends StickerMessageMeta {
  packId: StickerPack['id'];
  keywords: string[];
  accentBg: string;
  accentStroke: string;
  caption: string;
}

export const STICKER_PACKS: StickerPack[] = [
  { id: 'greetings', title: 'Greetings', badgeEmoji: '👋' },
  { id: 'vibes', title: 'Reactions', badgeEmoji: '😎' },
  { id: 'love', title: 'Love & Care', badgeEmoji: '💚' },
  { id: 'celebrate', title: 'Celebrate', badgeEmoji: '🎉' },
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
  },
  {
    id: 'good_morning',
    packId: 'greetings',
    label: 'Good Morning',
    caption: 'MORNING',
    keywords: ['morning', 'sun', 'coffee', 'wake', 'hello'],
    accentBg: '#f59e0b',
    accentStroke: '#78350f',
  },
  {
    id: 'good_night',
    packId: 'greetings',
    label: 'Good Night',
    caption: 'NIGHT',
    keywords: ['night', 'sleep', 'moon', 'stars', 'bye'],
    accentBg: '#4f46e5',
    accentStroke: '#1e1b4b',
  },
  {
    id: 'on_my_way',
    packId: 'greetings',
    label: 'On My Way',
    caption: 'OMW!',
    keywords: ['omw', 'coming', 'fast', 'run', 'way'],
    accentBg: '#0ea5e9',
    accentStroke: '#0c4a6e',
  },
  {
    id: 'call_me',
    packId: 'greetings',
    label: 'Call Me',
    caption: 'CALL?',
    keywords: ['call', 'phone', 'ring', 'talk', 'voice'],
    accentBg: '#14b8a6',
    accentStroke: '#134e4a',
  },
  {
    id: 'be_right_back',
    packId: 'greetings',
    label: 'Be Right Back',
    caption: 'BRB',
    keywords: ['brb', 'wait', 'pause', 'soon', 'clock'],
    accentBg: '#6366f1',
    accentStroke: '#312e81',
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
  },
  {
    id: 'haha_lol',
    packId: 'vibes',
    label: 'Crack Up',
    caption: 'HAHA!',
    keywords: ['lol', 'haha', 'laugh', 'funny', 'joke'],
    accentBg: '#eab308',
    accentStroke: '#713f12',
  },
  {
    id: 'mind_blown',
    packId: 'vibes',
    label: 'Mind Blown',
    caption: 'WHOA!',
    keywords: ['wow', 'whoa', 'mind', 'shock', 'amazing'],
    accentBg: '#ec4899',
    accentStroke: '#831843',
  },
  {
    id: 'thumbs_ok',
    packId: 'vibes',
    label: 'All Good',
    caption: 'OKAY',
    keywords: ['ok', 'yes', 'thumbs', 'good', 'sure', 'agree'],
    accentBg: '#22c55e',
    accentStroke: '#14532d',
  },
  {
    id: 'hmm_think',
    packId: 'vibes',
    label: 'Thinking...',
    caption: 'HMM?',
    keywords: ['hmm', 'think', 'wonder', 'question', 'maybe'],
    accentBg: '#a855f7',
    accentStroke: '#581c87',
  },
  {
    id: 'oops_sweat',
    packId: 'vibes',
    label: 'Oops!',
    caption: 'OOPS',
    keywords: ['oops', 'sorry', 'uhoh', 'mistake', 'awkward'],
    accentBg: '#f97316',
    accentStroke: '#7c2d12',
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
  },
  {
    id: 'warm_hug',
    packId: 'love',
    label: 'Sending Hug',
    caption: 'HUGS',
    keywords: ['hug', 'warm', 'comfort', 'care', 'friend'],
    accentBg: '#fb7185',
    accentStroke: '#881337',
  },
  {
    id: 'thank_you',
    packId: 'love',
    label: 'Thank You',
    caption: 'THANKS',
    keywords: ['thanks', 'thank', 'grateful', 'appreciate', 'please'],
    accentBg: '#10b981',
    accentStroke: '#064e3b',
  },
  {
    id: 'miss_you',
    packId: 'love',
    label: 'Miss You',
    caption: 'MISS U',
    keywords: ['miss', 'heart', 'wish', 'you'],
    accentBg: '#f43f5e',
    accentStroke: '#881337',
  },
  {
    id: 'peace_vibe',
    packId: 'love',
    label: 'Peace & Chill',
    caption: 'PEACE',
    keywords: ['peace', 'calm', 'zen', 'relax', 'vibe'],
    accentBg: '#06b6d4',
    accentStroke: '#164e63',
  },
  {
    id: 'star_eyes',
    packId: 'love',
    label: 'Love This!',
    caption: 'ADORE',
    keywords: ['star', 'adore', 'best', 'love', 'awesome'],
    accentBg: '#d946ef',
    accentStroke: '#701a75',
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
  },
  {
    id: 'hundred_win',
    packId: 'celebrate',
    label: '100% Nailed It',
    caption: '100%',
    keywords: ['100', 'win', 'perfect', 'done', 'nailed'],
    accentBg: '#ef4444',
    accentStroke: '#7f1d1d',
  },
  {
    id: 'trophy_champ',
    packId: 'celebrate',
    label: 'Champion',
    caption: 'WIN!',
    keywords: ['trophy', 'winner', 'champ', 'goal', 'first'],
    accentBg: '#f59e0b',
    accentStroke: '#78350f',
  },
  {
    id: 'rocket_go',
    packId: 'celebrate',
    label: 'Let’s Go!',
    caption: 'GO!',
    keywords: ['rocket', 'launch', 'go', 'fast', 'ship'],
    accentBg: '#3b82f6',
    accentStroke: '#1e3a8a',
  },
  {
    id: 'fire_hot',
    packId: 'celebrate',
    label: 'On Fire!',
    caption: 'FIRE',
    keywords: ['fire', 'lit', 'hot', 'amazing', 'lit'],
    accentBg: '#ea580c',
    accentStroke: '#7c2d12',
  },
  {
    id: 'cheers_coffee',
    packId: 'celebrate',
    label: 'Cheers!',
    caption: 'CHEERS',
    keywords: ['cheers', 'coffee', 'tea', 'break', 'toast'],
    accentBg: '#0d9488',
    accentStroke: '#134e4a',
  },
];

export function getStickerById(id?: string): StickerDefinition | undefined {
  if (!id) return undefined;
  return STICKER_CATALOG.find((s) => s.id === id);
}

const RECENT_STICKERS_KEY = 'clearline_recent_stickers_v1';

export function getRecentStickerIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_STICKERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string').slice(0, 8)
      : [];
  } catch {
    return [];
  }
}

export function recordRecentStickerId(stickerId: string): string[] {
  if (typeof window === 'undefined' || !stickerId) return [];
  const next = [stickerId, ...getRecentStickerIds().filter((id) => id !== stickerId)].slice(0, 8);
  try {
    window.localStorage.setItem(RECENT_STICKERS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}
