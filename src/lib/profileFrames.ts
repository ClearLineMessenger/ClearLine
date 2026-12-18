export type ProfileFrameCategory = 'season' | 'mood';

export interface ProfileFrameDefinition {
  id: string;
  label: string;
  shortLabel: string;
  category: ProfileFrameCategory;
  emoji: string;
  ringGradientClass: string;
  glowClass: string;
  badgeBgClass: string;
  animationStyle: 'spin' | 'pulse';
  description: string;
}

export const MAX_CUSTOM_FRAME_DAYS = 3650;
export const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const PROFILE_FRAME_DAY_PRESETS: readonly number[] = [
  1, 2, 3, 4, 5, 6, 7, 14, 30,
];

export const PROFILE_FRAMES: readonly ProfileFrameDefinition[] = [
  // Seasons
  {
    id: 'season:spring',
    label: 'Spring Blossom',
    shortLabel: 'Spring',
    category: 'season',
    emoji: '🌸',
    ringGradientClass: 'bg-gradient-to-tr from-pink-400 via-rose-300 via-emerald-400 to-pink-500',
    glowClass: 'shadow-[0_0_12px_rgba(244,114,182,0.45)]',
    badgeBgClass: 'bg-pink-500 text-white',
    animationStyle: 'spin',
    description: 'Fresh cherry blossom & mint breeze',
  },
  {
    id: 'season:summer',
    label: 'Summer Sunburst',
    shortLabel: 'Summer',
    category: 'season',
    emoji: '☀️',
    ringGradientClass: 'bg-gradient-to-tr from-amber-400 via-yellow-300 via-orange-500 to-rose-500',
    glowClass: 'shadow-[0_0_12px_rgba(251,191,36,0.5)]',
    badgeBgClass: 'bg-amber-500 text-slate-950',
    animationStyle: 'spin',
    description: 'Warm golden sunshine glow',
  },
  {
    id: 'season:autumn',
    label: 'Autumn Harvest',
    shortLabel: 'Autumn',
    category: 'season',
    emoji: '🍁',
    ringGradientClass: 'bg-gradient-to-tr from-orange-600 via-amber-500 via-red-600 to-yellow-500',
    glowClass: 'shadow-[0_0_12px_rgba(234,88,12,0.45)]',
    badgeBgClass: 'bg-orange-600 text-white',
    animationStyle: 'pulse',
    description: 'Crisp maple & sunset amber ring',
  },
  {
    id: 'season:winter',
    label: 'Winter Frost',
    shortLabel: 'Winter',
    category: 'season',
    emoji: '❄️',
    ringGradientClass: 'bg-gradient-to-tr from-cyan-300 via-sky-400 via-indigo-400 to-white',
    glowClass: 'shadow-[0_0_12px_rgba(56,189,248,0.5)]',
    badgeBgClass: 'bg-sky-500 text-white',
    animationStyle: 'spin',
    description: 'Crystal snow & glacial shimmer',
  },
  {
    id: 'season:monsoon',
    label: 'Monsoon Rain',
    shortLabel: 'Monsoon',
    category: 'season',
    emoji: '🌧️',
    ringGradientClass: 'bg-gradient-to-tr from-teal-500 via-sky-600 via-emerald-400 to-indigo-600',
    glowClass: 'shadow-[0_0_12px_rgba(20,184,166,0.45)]',
    badgeBgClass: 'bg-teal-600 text-white',
    animationStyle: 'pulse',
    description: 'Electric rain & lush monsoon green',
  },
  {
    id: 'season:aurora',
    label: 'Aurora Night',
    shortLabel: 'Aurora',
    category: 'season',
    emoji: '🌌',
    ringGradientClass: 'bg-gradient-to-tr from-emerald-400 via-cyan-400 via-violet-500 to-fuchsia-500',
    glowClass: 'shadow-[0_0_12px_rgba(52,211,153,0.45)]',
    badgeBgClass: 'bg-indigo-600 text-white',
    animationStyle: 'spin',
    description: 'Northern lights cosmic orbit',
  },

  // Moods
  {
    id: 'mood:happy',
    label: 'Happy & Joy',
    shortLabel: 'Happy',
    category: 'mood',
    emoji: '😊',
    ringGradientClass: 'bg-gradient-to-tr from-yellow-400 via-emerald-400 via-lime-400 to-amber-500',
    glowClass: 'shadow-[0_0_12px_rgba(250,204,21,0.45)]',
    badgeBgClass: 'bg-amber-400 text-slate-950',
    animationStyle: 'pulse',
    description: 'Bright upbeat happy aura',
  },
  {
    id: 'mood:love',
    label: 'In Love',
    shortLabel: 'Love',
    category: 'mood',
    emoji: '❤️',
    ringGradientClass: 'bg-gradient-to-tr from-rose-500 via-pink-500 via-red-500 to-fuchsia-500',
    glowClass: 'shadow-[0_0_12px_rgba(244,63,94,0.5)]',
    badgeBgClass: 'bg-rose-600 text-white',
    animationStyle: 'pulse',
    description: 'Warm heartglow & rose aura',
  },
  {
    id: 'mood:cool',
    label: 'Cool Vibes',
    shortLabel: 'Cool',
    category: 'mood',
    emoji: '😎',
    ringGradientClass: 'bg-gradient-to-tr from-cyan-400 via-blue-500 via-indigo-500 to-teal-400',
    glowClass: 'shadow-[0_0_12px_rgba(14,165,233,0.45)]',
    badgeBgClass: 'bg-sky-600 text-white',
    animationStyle: 'spin',
    description: 'Chill electric cobalt ring',
  },
  {
    id: 'mood:fire',
    label: 'Hype / On Fire',
    shortLabel: 'On Fire',
    category: 'mood',
    emoji: '🔥',
    ringGradientClass: 'bg-gradient-to-tr from-amber-500 via-orange-500 via-rose-600 to-yellow-400',
    glowClass: 'shadow-[0_0_12px_rgba(249,115,22,0.5)]',
    badgeBgClass: 'bg-orange-600 text-white',
    animationStyle: 'spin',
    description: 'High-energy blaze frame',
  },
  {
    id: 'mood:party',
    label: 'Celebrate',
    shortLabel: 'Party',
    category: 'mood',
    emoji: '🥳',
    ringGradientClass: 'bg-gradient-to-tr from-fuchsia-500 via-amber-400 via-emerald-400 to-cyan-500',
    glowClass: 'shadow-[0_0_12px_rgba(217,70,239,0.45)]',
    badgeBgClass: 'bg-fuchsia-600 text-white',
    animationStyle: 'spin',
    description: 'Festive rainbow celebration ring',
  },
  {
    id: 'mood:focus',
    label: 'Deep Focus',
    shortLabel: 'Focus',
    category: 'mood',
    emoji: '🎯',
    ringGradientClass: 'bg-gradient-to-tr from-emerald-500 via-teal-400 via-cyan-500 to-emerald-600',
    glowClass: 'shadow-[0_0_12px_rgba(16,185,129,0.45)]',
    badgeBgClass: 'bg-emerald-600 text-white',
    animationStyle: 'pulse',
    description: 'Clean productivity emerald halo',
  },
  {
    id: 'mood:calm',
    label: 'Calm & Peace',
    shortLabel: 'Calm',
    category: 'mood',
    emoji: '🧘',
    ringGradientClass: 'bg-gradient-to-tr from-violet-400 via-teal-300 via-sky-300 to-indigo-400',
    glowClass: 'shadow-[0_0_12px_rgba(167,139,250,0.42)]',
    badgeBgClass: 'bg-violet-500 text-white',
    animationStyle: 'pulse',
    description: 'Mindful lavender & sage glow',
  },
  {
    id: 'mood:sad',
    label: 'Emotional / Rainy',
    shortLabel: 'Emotional',
    category: 'mood',
    emoji: '🥺',
    ringGradientClass: 'bg-gradient-to-tr from-indigo-500 via-slate-500 via-sky-600 to-blue-700',
    glowClass: 'shadow-[0_0_12px_rgba(99,102,241,0.4)]',
    badgeBgClass: 'bg-indigo-700 text-white',
    animationStyle: 'pulse',
    description: 'Quiet twilight & blue mood',
  },
  {
    id: 'mood:sleepy',
    label: 'Do Not Disturb',
    shortLabel: 'Sleepy',
    category: 'mood',
    emoji: '😴',
    ringGradientClass: 'bg-gradient-to-tr from-slate-700 via-indigo-700 via-purple-700 to-sky-800',
    glowClass: 'shadow-[0_0_12px_rgba(91,33,182,0.45)]',
    badgeBgClass: 'bg-slate-800 text-white',
    animationStyle: 'pulse',
    description: 'Quiet midnight & crescent rest',
  },
  {
    id: 'mood:strong',
    label: 'Motivated',
    shortLabel: 'Strong',
    category: 'mood',
    emoji: '💪',
    ringGradientClass: 'bg-gradient-to-tr from-amber-500 via-yellow-400 via-emerald-500 to-amber-600',
    glowClass: 'shadow-[0_0_12px_rgba(245,158,11,0.45)]',
    badgeBgClass: 'bg-amber-600 text-white',
    animationStyle: 'spin',
    description: 'Championship gold & emerald',
  },
  {
    id: 'mood:blessed',
    label: 'Blessed / Sparkle',
    shortLabel: 'Blessed',
    category: 'mood',
    emoji: '✨',
    ringGradientClass: 'bg-gradient-to-tr from-amber-300 via-rose-300 via-violet-400 to-teal-300',
    glowClass: 'shadow-[0_0_12px_rgba(253,224,71,0.45)]',
    badgeBgClass: 'bg-violet-600 text-white',
    animationStyle: 'spin',
    description: 'Luminous gold & pearl shimmer',
  },
  {
    id: 'mood:travel',
    label: 'Traveling',
    shortLabel: 'Travel',
    category: 'mood',
    emoji: '✈️',
    ringGradientClass: 'bg-gradient-to-tr from-sky-400 via-cyan-400 via-amber-400 to-rose-400',
    glowClass: 'shadow-[0_0_12px_rgba(56,189,248,0.45)]',
    badgeBgClass: 'bg-sky-600 text-white',
    animationStyle: 'spin',
    description: 'Skyline horizon adventure ring',
  },
  {
    id: 'mood:gaming',
    label: 'Gaming Mode',
    shortLabel: 'Gaming',
    category: 'mood',
    emoji: '🎮',
    ringGradientClass: 'bg-gradient-to-tr from-violet-600 via-fuchsia-500 via-lime-400 to-cyan-400',
    glowClass: 'shadow-[0_0_12px_rgba(168,85,247,0.5)]',
    badgeBgClass: 'bg-purple-600 text-white',
    animationStyle: 'spin',
    description: 'Neon RGB cyber gamer ring',
  },
  {
    id: 'mood:coffee',
    label: 'Coffee Break',
    shortLabel: 'Coffee',
    category: 'mood',
    emoji: '☕',
    ringGradientClass: 'bg-gradient-to-tr from-amber-700 via-amber-500 via-orange-400 to-yellow-600',
    glowClass: 'shadow-[0_0_12px_rgba(180,83,9,0.45)]',
    badgeBgClass: 'bg-amber-800 text-white',
    animationStyle: 'pulse',
    description: 'Warm espresso & crema swirl',
  },
] as const;

const PROFILE_FRAME_MAP = new Map<string, ProfileFrameDefinition>(
  PROFILE_FRAMES.map((frame) => [frame.id, frame])
);

export const VALID_PROFILE_FRAME_IDS: readonly string[] = PROFILE_FRAMES.map((f) => f.id);

export function isValidProfileFrameId(id?: string | null): id is string {
  if (!id || typeof id !== 'string') return false;
  return PROFILE_FRAME_MAP.has(id.trim());
}

export function getProfileFrameById(id?: string | null): ProfileFrameDefinition | null {
  if (!id || typeof id !== 'string') return null;
  return PROFILE_FRAME_MAP.get(id.trim()) || null;
}

export function clampFrameDurationDays(days: number): number {
  if (!Number.isFinite(days)) return 1;
  return Math.max(1, Math.min(MAX_CUSTOM_FRAME_DAYS, Math.round(days)));
}

export function computeFrameExpiryMs(days: number | null, nowMs = Date.now()): number | null {
  if (days === null || days <= 0) return null;
  const clamped = clampFrameDurationDays(days);
  return Math.max(1, Math.floor(nowMs)) + clamped * MS_PER_DAY;
}

export function resolveActiveProfileFrame(
  frameId?: string | null,
  expiresAtMs?: number | null,
  nowMs = Date.now()
): ProfileFrameDefinition | null {
  const frame = getProfileFrameById(frameId);
  if (!frame) return null;
  if (typeof expiresAtMs === 'number' && Number.isFinite(expiresAtMs) && expiresAtMs > 0) {
    if (nowMs > expiresAtMs) {
      return null;
    }
  }
  return frame;
}

export function formatFrameRemainingLabel(
  expiresAtMs?: number | null,
  nowMs = Date.now()
): string {
  if (typeof expiresAtMs !== 'number' || !Number.isFinite(expiresAtMs) || expiresAtMs <= 0) {
    return 'Always active';
  }
  const diffMs = expiresAtMs - nowMs;
  if (diffMs <= 0) return 'Expired';
  const totalMinutes = Math.max(1, Math.ceil(diffMs / 60_000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days >= 1) {
    return hours > 0 ? `${days}d ${hours}h left` : `${days}d left`;
  }
  if (hours >= 1) {
    return mins > 0 ? `${hours}h ${mins}m left` : `${hours}h left`;
  }
  return `${mins}m left`;
}

export function inferRemainingDaysFromExpiry(
  expiresAtMs?: number | null,
  nowMs = Date.now()
): number | null {
  if (typeof expiresAtMs !== 'number' || !Number.isFinite(expiresAtMs) || expiresAtMs <= 0) {
    return null;
  }
  const diffMs = expiresAtMs - nowMs;
  if (diffMs <= 0) return 1;
  return clampFrameDurationDays(Math.ceil(diffMs / MS_PER_DAY));
}
