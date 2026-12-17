import type { GifMessageMeta } from '../types/chat';

export type GifCategoryId =
  | 'kids'
  | 'youth'
  | 'couples'
  | 'adults'
  | 'celebrate'
  | 'moods';

export type GifSceneType =
  | 'confetti'
  | 'hearts'
  | 'kiss'
  | 'rainbow'
  | 'rocket'
  | 'coffee'
  | 'flame'
  | 'music'
  | 'puppy'
  | 'dino'
  | 'moon'
  | 'trophy'
  | 'sparkle'
  | 'laugh'
  | 'focus'
  | 'hug';

export interface GifCategory {
  id: GifCategoryId;
  title: string;
  badgeEmoji: string;
}

export interface GifDefinition extends GifMessageMeta {
  category: GifCategoryId;
  badgeEmoji: string;
  subtitle: string;
  paletteFrom: string;
  paletteVia: string;
  paletteTo: string;
  accentColor: string;
  sceneType: GifSceneType;
  keywords: string[];
}

export const GIF_CATEGORIES: GifCategory[] = [
  { id: 'couples', title: 'Couples & Love', badgeEmoji: '💞' },
  { id: 'kids', title: 'Kids & Play', badgeEmoji: '🧸' },
  { id: 'youth', title: 'Youth & Hype', badgeEmoji: '🔥' },
  { id: 'adults', title: 'Adults & Daily', badgeEmoji: '☕' },
  { id: 'celebrate', title: 'Celebrate', badgeEmoji: '🎉' },
  { id: 'moods', title: 'Cozy & Moods', badgeEmoji: '🌙' },
];

export const GIF_CATALOG: GifDefinition[] = [
  // Couples & Lovers
  {
    id: 'gif_forever_hearts',
    category: 'couples',
    title: 'I Love You',
    subtitle: 'Hearts blooming nonstop',
    badgeEmoji: '❤️',
    paletteFrom: '#be123c',
    paletteVia: '#e11d48',
    paletteTo: '#fb7185',
    accentColor: '#ffe4e6',
    sceneType: 'hearts',
    keywords: ['love', 'heart', 'couple', 'lover', 'romance', 'forever', 'bae'],
  },
  {
    id: 'gif_midnight_kiss',
    category: 'couples',
    title: 'Mwah! Big Kiss',
    subtitle: 'Sending sweet kisses',
    badgeEmoji: '💋',
    paletteFrom: '#9d174d',
    paletteVia: '#db2777',
    paletteTo: '#f472b6',
    accentColor: '#fce7f3',
    sceneType: 'kiss',
    keywords: ['kiss', 'mwah', 'lover', 'couple', 'romance', 'flirt', 'date'],
  },
  {
    id: 'gif_date_night',
    category: 'couples',
    title: 'Date Night Ready',
    subtitle: 'You & me tonight',
    badgeEmoji: '🥂',
    paletteFrom: '#701a75',
    paletteVia: '#a21caf',
    paletteTo: '#ec4899',
    accentColor: '#fae8ff',
    sceneType: 'sparkle',
    keywords: ['date', 'dinner', 'evening', 'couple', 'romance', 'special'],
  },
  {
    id: 'gif_warm_hug',
    category: 'couples',
    title: 'Tight Warm Hug',
    subtitle: 'Holding you close',
    badgeEmoji: '🫂',
    paletteFrom: '#c2410c',
    paletteVia: '#ea580c',
    paletteTo: '#fb7185',
    accentColor: '#ffedd5',
    sceneType: 'hug',
    keywords: ['hug', 'cuddle', 'miss', 'love', 'comfort', 'couple'],
  },

  // Kids & Children
  {
    id: 'gif_dino_dance',
    category: 'kids',
    title: 'Dino Happy Dance!',
    subtitle: 'Rawr means yay!',
    badgeEmoji: '🦖',
    paletteFrom: '#047857',
    paletteVia: '#10b981',
    paletteTo: '#84cc16',
    accentColor: '#ecfccb',
    sceneType: 'dino',
    keywords: ['dino', 'kids', 'child', 'dance', 'play', 'fun', 'roar'],
  },
  {
    id: 'gif_rainbow_unicorn',
    category: 'kids',
    title: 'Rainbow Magic!',
    subtitle: 'Sparkles & smiles',
    badgeEmoji: '🦄',
    paletteFrom: '#7c3aed',
    paletteVia: '#ec4899',
    paletteTo: '#f59e0b',
    accentColor: '#fef3c7',
    sceneType: 'rainbow',
    keywords: ['unicorn', 'rainbow', 'kids', 'magic', 'pretty', 'happy'],
  },
  {
    id: 'gif_space_blastoff',
    category: 'kids',
    title: '3..2..1 Blast Off!',
    subtitle: 'To the moon & back',
    badgeEmoji: '🚀',
    paletteFrom: '#1e1b4b',
    paletteVia: '#2563eb',
    paletteTo: '#06b6d4',
    accentColor: '#e0f2fe',
    sceneType: 'rocket',
    keywords: ['rocket', 'space', 'kids', 'moon', 'fast', 'adventure'],
  },
  {
    id: 'gif_puppy_zoomies',
    category: 'kids',
    title: 'Happy Puppy Wag!',
    subtitle: 'So excited to see u!',
    badgeEmoji: '🐶',
    paletteFrom: '#b45309',
    paletteVia: '#f59e0b',
    paletteTo: '#fde047',
    accentColor: '#fef9c3',
    sceneType: 'puppy',
    keywords: ['dog', 'puppy', 'kids', 'cute', 'happy', 'pet'],
  },

  // Youth & Hype
  {
    id: 'gif_hype_fire',
    category: 'youth',
    title: 'Absolute Fire!',
    subtitle: 'Unmatched energy',
    badgeEmoji: '🔥',
    paletteFrom: '#991b1b',
    paletteVia: '#ea580c',
    paletteTo: '#f59e0b',
    accentColor: '#fef3c7',
    sceneType: 'flame',
    keywords: ['fire', 'lit', 'hype', 'youth', 'amazing', 'epic', 'slay'],
  },
  {
    id: 'gif_lol_chaos',
    category: 'youth',
    title: 'Can’t Stop Laughing',
    subtitle: 'Hahaha tears!',
    badgeEmoji: '🤣',
    paletteFrom: '#ca8a04',
    paletteVia: '#eab308',
    paletteTo: '#f97316',
    accentColor: '#fefce8',
    sceneType: 'laugh',
    keywords: ['lol', 'haha', 'funny', 'laugh', 'rofl', 'meme', 'joke'],
  },
  {
    id: 'gif_music_vibes',
    category: 'youth',
    title: 'Just Vibing',
    subtitle: 'Good tunes & chill',
    badgeEmoji: '🎧',
    paletteFrom: '#4338ca',
    paletteVia: '#7c3aed',
    paletteTo: '#06b6d4',
    accentColor: '#e0e7ff',
    sceneType: 'music',
    keywords: ['music', 'vibe', 'chill', 'headphones', 'youth', 'beats'],
  },
  {
    id: 'gif_main_character',
    category: 'youth',
    title: '100% Iconic!',
    subtitle: 'Main character energy',
    badgeEmoji: '✨',
    paletteFrom: '#0f172a',
    paletteVia: '#6d28d9',
    paletteTo: '#ec4899',
    accentColor: '#f5d0fe',
    sceneType: 'sparkle',
    keywords: ['iconic', 'slay', 'shine', 'youth', 'cool', 'wow'],
  },

  // Adults & Daily
  {
    id: 'gif_morning_coffee',
    category: 'adults',
    title: 'Morning Coffee Fuel',
    subtitle: 'Starting the day right',
    badgeEmoji: '☕',
    paletteFrom: '#451a03',
    paletteVia: '#92400e',
    paletteTo: '#d97706',
    accentColor: '#fef3c7',
    sceneType: 'coffee',
    keywords: ['coffee', 'morning', 'adult', 'work', 'tea', 'break'],
  },
  {
    id: 'gif_focus_locked',
    category: 'adults',
    title: 'On It Right Now',
    subtitle: 'Locked in & handling it',
    badgeEmoji: '💼',
    paletteFrom: '#0f172a',
    paletteVia: '#0284c7',
    paletteTo: '#0d9488',
    accentColor: '#ccfbf1',
    sceneType: 'focus',
    keywords: ['work', 'focus', 'adult', 'office', 'done', 'busy', 'meeting'],
  },
  {
    id: 'gif_weekend_chill',
    category: 'adults',
    title: 'Weekend Unlocked',
    subtitle: 'Zero alarms tomorrow',
    badgeEmoji: '🌴',
    paletteFrom: '#065f46',
    paletteVia: '#059669',
    paletteTo: '#0ea5e9',
    accentColor: '#d1fae5',
    sceneType: 'rainbow',
    keywords: ['weekend', 'relax', 'vacation', 'adult', 'chill', 'done'],
  },

  // Celebrate
  {
    id: 'gif_confetti_party',
    category: 'celebrate',
    title: 'Congratulations!',
    subtitle: 'Time to celebrate big!',
    badgeEmoji: '🎉',
    paletteFrom: '#5b21b6',
    paletteVia: '#c026d3',
    paletteTo: '#f43f5e',
    accentColor: '#fce7f3',
    sceneType: 'confetti',
    keywords: ['congrats', 'party', 'birthday', 'celebrate', 'yay'],
  },
  {
    id: 'gif_champ_trophy',
    category: 'celebrate',
    title: 'Big Winner!',
    subtitle: 'Nailed every goal',
    badgeEmoji: '🏆',
    paletteFrom: '#78350f',
    paletteVia: '#d97706',
    paletteTo: '#facc15',
    accentColor: '#fef9c3',
    sceneType: 'trophy',
    keywords: ['trophy', 'winner', 'champ', 'goal', '100', 'success'],
  },

  // Cozy & Moods
  {
    id: 'gif_sweet_dreams',
    category: 'moods',
    title: 'Good Night & Dreams',
    subtitle: 'Rest peacefully tonight',
    badgeEmoji: '🌙',
    paletteFrom: '#0f172a',
    paletteVia: '#312e81',
    paletteTo: '#4f46e5',
    accentColor: '#e0e7ff',
    sceneType: 'moon',
    keywords: ['night', 'sleep', 'moon', 'stars', 'rest', 'dreams'],
  },
];

export function getGifById(id?: string | null): GifDefinition | undefined {
  if (!id) return undefined;
  return GIF_CATALOG.find((g) => g.id === id);
}

const RECENT_GIFS_KEY = 'clearline_recent_gifs_v1';

export function getRecentGifIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_GIFS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 8)
      : [];
  } catch {
    return [];
  }
}

export function recordRecentGifId(gifId: string): string[] {
  if (typeof window === 'undefined' || !gifId) return [];
  const next = [gifId, ...getRecentGifIds().filter((id) => id !== gifId)].slice(0, 8);
  try {
    window.localStorage.setItem(RECENT_GIFS_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}
