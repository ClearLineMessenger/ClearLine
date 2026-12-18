import avatarAstronautImg from '../assets/images/avatar_astronaut_emblem_1797025470077.jpg';
import avatarFoxImg from '../assets/images/avatar_botanical_fox_1797025467486.jpg';
import avatarMountainImg from '../assets/images/avatar_mountain_prism_1797025468286.jpg';
import coverAlpineImg from '../assets/images/cover_alpine_dawn_1797025470002.jpg';
import coverAuroraImg from '../assets/images/cover_northern_aurora_1797025469388.jpg';
import coverCosmosImg from '../assets/images/cover_serene_cosmos_1797025472742.jpg';
import coverBotanicalImg from '../assets/images/wallpaper_botanical_mist_1796066975931.jpg';
import coverDuneImg from '../assets/images/wallpaper_dune_horizon_1796066977638.jpg';
import coverOceanImg from '../assets/images/wallpaper_ocean_abyss_1796066976405.jpg';
import { compressImageToFit } from './crypto';
import {
  normalizeProfileMediaDataUrl,
  sanitizeSafeExternalUrl,
  sanitizeSafeMediaSrc,
} from './urlSafety';
import type { SocialLinkPlatform } from '../types/chat';
import {
  MAX_AVATAR_VIDEO_DURATION_SEC,
  clampAvatarVideoWindow,
  detectProfileFileKind,
  type ProfileMediaFileKind,
} from './avatarCrop';

export {
  normalizeProfileMediaDataUrl,
  MAX_AVATAR_VIDEO_DURATION_SEC,
  clampAvatarVideoWindow,
  detectProfileFileKind,
  type ProfileMediaFileKind,
};

export const MAX_PROFILE_BIO_WORDS = 5000;
export const MAX_PROFILE_BIO_CHARS = 50000;
export const MAX_PROFILE_AVATAR_DATA_LENGTH = 440000;
export const MAX_PROFILE_COVER_DATA_LENGTH = 440000;

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function truncateToMaxWords(text: string, maxWords = MAX_PROFILE_BIO_WORDS): string {
  if (countWords(text) <= maxWords) return text;
  const matches = Array.from(text.matchAll(/\S+/g));
  if (matches.length <= maxWords) return text;
  const lastKept = matches[maxWords - 1];
  const cutoff = (lastKept.index ?? 0) + lastKept[0].length;
  return text.slice(0, cutoff);
}

export interface WallCoverPreset {
  id: string;
  label: string;
  category: 'gradient' | 'animated' | 'picture';
  className: string;
  imageSrc?: string;
  isAnimated?: boolean;
}

export const WALL_COVER_PRESETS: WallCoverPreset[] = [
  // Curated Static Gradients
  {
    id: 'preset:emerald',
    label: 'Emerald Mesh',
    category: 'gradient',
    className:
      'bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-700',
  },
  {
    id: 'preset:ocean',
    label: 'Midnight Ocean',
    category: 'gradient',
    className:
      'bg-gradient-to-br from-sky-600 via-indigo-700 to-slate-900',
  },
  {
    id: 'preset:slate',
    label: 'Carbon Slate',
    category: 'gradient',
    className:
      'bg-gradient-to-br from-slate-700 via-slate-800 to-zinc-950',
  },
  {
    id: 'preset:amber',
    label: 'Golden Horizon',
    category: 'gradient',
    className:
      'bg-gradient-to-br from-amber-500 via-orange-600 to-rose-700',
  },
  {
    id: 'preset:plum',
    label: 'Twilight Plum',
    category: 'gradient',
    className:
      'bg-gradient-to-br from-fuchsia-600 via-purple-700 to-indigo-900',
  },
  {
    id: 'preset:teal',
    label: 'Northern Aurora',
    category: 'gradient',
    className:
      'bg-gradient-to-br from-teal-500 via-emerald-700 to-slate-900',
  },
  {
    id: 'preset:sunset',
    label: 'Coral Dusk',
    category: 'gradient',
    className:
      'bg-gradient-to-br from-rose-500 via-amber-500 to-violet-700',
  },
  {
    id: 'preset:midnight',
    label: 'Deep Obsidian',
    category: 'gradient',
    className:
      'bg-gradient-to-br from-slate-950 via-cyan-950 to-emerald-950',
  },
  // Free Animated Wall Covers
  {
    id: 'anim:aurora-borealis',
    label: 'Aurora Drift',
    category: 'animated',
    isAnimated: true,
    className:
      'bg-gradient-to-r from-emerald-500 via-cyan-500 via-indigo-600 to-teal-500 clearline-anim-gradient',
  },
  {
    id: 'anim:prism-drift',
    label: 'Prism Silk',
    category: 'animated',
    isAnimated: true,
    className:
      'bg-gradient-to-br from-violet-600 via-fuchsia-500 via-sky-500 to-emerald-500 clearline-anim-gradient-fast',
  },
  {
    id: 'anim:ocean-tide',
    label: 'Ocean Tide',
    category: 'animated',
    isAnimated: true,
    className:
      'bg-gradient-to-r from-slate-900 via-sky-600 via-teal-500 to-indigo-900 clearline-anim-gradient',
  },
  {
    id: 'anim:sunset-pulse',
    label: 'Solar Horizon',
    category: 'animated',
    isAnimated: true,
    className:
      'bg-gradient-to-r from-amber-500 via-rose-500 via-purple-600 to-orange-500 clearline-anim-gradient',
  },
  {
    id: 'anim:emerald-wave',
    label: 'ClearLine Glow',
    category: 'animated',
    isAnimated: true,
    className:
      'bg-gradient-to-tr from-emerald-900 via-emerald-500 via-teal-400 to-slate-900 clearline-anim-gradient-fast',
  },
  {
    id: 'anim:starfield-glow',
    label: 'Nebula Shimmer',
    category: 'animated',
    isAnimated: true,
    className:
      'bg-gradient-to-r from-zinc-950 via-indigo-800 via-emerald-700 to-slate-950 clearline-anim-gradient',
  },
  // Free Built-in Scenic & Art Cover Pictures
  {
    id: 'asset:cover_aurora',
    label: 'Fjord Aurora',
    category: 'picture',
    imageSrc: coverAuroraImg,
    className: 'bg-slate-900',
  },
  {
    id: 'asset:cover_alpine',
    label: 'Alpine Dawn',
    category: 'picture',
    imageSrc: coverAlpineImg,
    className: 'bg-slate-900',
  },
  {
    id: 'asset:cover_cosmos',
    label: 'Cosmos Silk',
    category: 'picture',
    imageSrc: coverCosmosImg,
    className: 'bg-slate-950',
  },
  {
    id: 'asset:cover_botanical',
    label: 'Botanical Mist',
    category: 'picture',
    imageSrc: coverBotanicalImg,
    className: 'bg-emerald-950',
  },
  {
    id: 'asset:cover_dune',
    label: 'Dune Horizon',
    category: 'picture',
    imageSrc: coverDuneImg,
    className: 'bg-amber-950',
  },
  {
    id: 'asset:cover_ocean',
    label: 'Ocean Abyss',
    category: 'picture',
    imageSrc: coverOceanImg,
    className: 'bg-slate-950',
  },
];

export interface AvatarPreset {
  id: string;
  label: string;
  category: 'icon' | 'emoji' | 'picture' | 'animated';
  bgClass: string;
  emoji?: string;
  iconName?:
    | 'compass'
    | 'shield'
    | 'flame'
    | 'crown'
    | 'sparkles'
    | 'rocket'
    | 'headphones'
    | 'globe'
    | 'heart'
    | 'zap'
    | 'camera'
    | 'gem';
  imageSrc?: string;
  isAnimated?: boolean;
}

export const FREE_AVATAR_PRESETS: AvatarPreset[] = [
  // Famous Icons
  {
    id: 'icon:compass',
    label: 'Explorer',
    category: 'icon',
    iconName: 'compass',
    bgClass: 'bg-gradient-to-br from-emerald-500 to-teal-700',
  },
  {
    id: 'icon:shield',
    label: 'Guardian',
    category: 'icon',
    iconName: 'shield',
    bgClass: 'bg-gradient-to-br from-sky-500 to-indigo-700',
  },
  {
    id: 'icon:flame',
    label: 'Blaze',
    category: 'icon',
    iconName: 'flame',
    bgClass: 'bg-gradient-to-br from-amber-500 to-rose-600',
  },
  {
    id: 'icon:crown',
    label: 'Royalty',
    category: 'icon',
    iconName: 'crown',
    bgClass: 'bg-gradient-to-br from-yellow-500 to-amber-700',
  },
  {
    id: 'icon:sparkles',
    label: 'Spark',
    category: 'icon',
    iconName: 'sparkles',
    bgClass: 'bg-gradient-to-br from-violet-500 to-fuchsia-700',
  },
  {
    id: 'icon:rocket',
    label: 'Launch',
    category: 'icon',
    iconName: 'rocket',
    bgClass: 'bg-gradient-to-br from-cyan-500 to-blue-700',
  },
  {
    id: 'icon:headphones',
    label: 'Audio',
    category: 'icon',
    iconName: 'headphones',
    bgClass: 'bg-gradient-to-br from-rose-500 to-purple-700',
  },
  {
    id: 'icon:globe',
    label: 'World',
    category: 'icon',
    iconName: 'globe',
    bgClass: 'bg-gradient-to-br from-teal-500 to-sky-700',
  },
  {
    id: 'icon:heart',
    label: 'Kindness',
    category: 'icon',
    iconName: 'heart',
    bgClass: 'bg-gradient-to-br from-pink-500 to-rose-700',
  },
  {
    id: 'icon:zap',
    label: 'Bolt',
    category: 'icon',
    iconName: 'zap',
    bgClass: 'bg-gradient-to-br from-emerald-400 to-cyan-600',
  },
  {
    id: 'icon:camera',
    label: 'Studio',
    category: 'icon',
    iconName: 'camera',
    bgClass: 'bg-gradient-to-br from-slate-600 to-zinc-900',
  },
  {
    id: 'icon:gem',
    label: 'Crystal',
    category: 'icon',
    iconName: 'gem',
    bgClass: 'bg-gradient-to-br from-indigo-500 to-cyan-600',
  },

  // Popular Emojis
  {
    id: 'emoji:sunglasses',
    label: 'Cool',
    category: 'emoji',
    emoji: '😎',
    bgClass: 'bg-gradient-to-br from-sky-500 to-blue-700',
  },
  {
    id: 'emoji:rocket',
    label: 'Rocket',
    category: 'emoji',
    emoji: '🚀',
    bgClass: 'bg-gradient-to-br from-indigo-600 to-slate-900',
  },
  {
    id: 'emoji:fox',
    label: 'Fox',
    category: 'emoji',
    emoji: '🦊',
    bgClass: 'bg-gradient-to-br from-orange-500 to-amber-700',
  },
  {
    id: 'emoji:lion',
    label: 'Lion',
    category: 'emoji',
    emoji: '🦁',
    bgClass: 'bg-gradient-to-br from-amber-500 to-orange-700',
  },
  {
    id: 'emoji:fire',
    label: 'Fire',
    category: 'emoji',
    emoji: '🔥',
    bgClass: 'bg-gradient-to-br from-rose-500 to-amber-600',
  },
  {
    id: 'emoji:star',
    label: 'Starlight',
    category: 'emoji',
    emoji: '🌟',
    bgClass: 'bg-gradient-to-br from-violet-600 to-indigo-800',
  },
  {
    id: 'emoji:butterfly',
    label: 'Butterfly',
    category: 'emoji',
    emoji: '🦋',
    bgClass: 'bg-gradient-to-br from-cyan-500 to-teal-700',
  },
  {
    id: 'emoji:palette',
    label: 'Creator',
    category: 'emoji',
    emoji: '🎨',
    bgClass: 'bg-gradient-to-br from-fuchsia-500 to-rose-600',
  },
  {
    id: 'emoji:headphones',
    label: 'Music',
    category: 'emoji',
    emoji: '🎧',
    bgClass: 'bg-gradient-to-br from-emerald-500 to-teal-800',
  },
  {
    id: 'emoji:globe',
    label: 'Traveler',
    category: 'emoji',
    emoji: '🌍',
    bgClass: 'bg-gradient-to-br from-emerald-600 to-sky-700',
  },
  {
    id: 'emoji:diamond',
    label: 'Gem',
    category: 'emoji',
    emoji: '💎',
    bgClass: 'bg-gradient-to-br from-sky-400 to-indigo-700',
  },
  {
    id: 'emoji:bolt',
    label: 'Energy',
    category: 'emoji',
    emoji: '⚡',
    bgClass: 'bg-gradient-to-br from-yellow-500 to-rose-600',
  },

  // Free Custom Art Pictures
  {
    id: 'asset:avatar_astronaut',
    label: 'Cosmic Explorer',
    category: 'picture',
    imageSrc: avatarAstronautImg,
    bgClass: 'bg-slate-900',
  },
  {
    id: 'asset:avatar_fox',
    label: 'Botanical Fox',
    category: 'picture',
    imageSrc: avatarFoxImg,
    bgClass: 'bg-teal-900',
  },
  {
    id: 'asset:avatar_mountain',
    label: 'Aurora Peaks',
    category: 'picture',
    imageSrc: avatarMountainImg,
    bgClass: 'bg-slate-900',
  },

  // Free Animated Avatars
  {
    id: 'anim:aurora-pulse',
    label: 'Aurora Pulse',
    category: 'animated',
    iconName: 'sparkles',
    isAnimated: true,
    bgClass:
      'bg-gradient-to-r from-emerald-500 via-cyan-500 to-indigo-600 clearline-anim-gradient-fast',
  },
  {
    id: 'anim:neon-orbit',
    label: 'Cosmic Orbit',
    category: 'animated',
    emoji: '🪐',
    isAnimated: true,
    bgClass:
      'bg-gradient-to-tr from-indigo-700 via-fuchsia-600 to-cyan-500 clearline-anim-gradient-fast',
  },
  {
    id: 'anim:solar-flare',
    label: 'Solar Flare',
    category: 'animated',
    iconName: 'flame',
    isAnimated: true,
    bgClass:
      'bg-gradient-to-r from-amber-500 via-rose-500 to-purple-600 clearline-anim-gradient-fast',
  },
  {
    id: 'anim:cyber-wave',
    label: 'Rocket Motion',
    category: 'animated',
    emoji: '🚀',
    isAnimated: true,
    bgClass:
      'bg-gradient-to-r from-sky-500 via-emerald-500 to-teal-600 clearline-anim-gradient-fast',
  },
  {
    id: 'anim:starlight-shimmer',
    label: 'Starlight Gem',
    category: 'animated',
    emoji: '✨',
    isAnimated: true,
    bgClass:
      'bg-gradient-to-r from-slate-800 via-violet-600 to-emerald-500 clearline-anim-gradient-fast',
  },
  {
    id: 'anim:emerald-ripple',
    label: 'Emerald Shield',
    category: 'animated',
    iconName: 'shield',
    isAnimated: true,
    bgClass:
      'bg-gradient-to-br from-emerald-500 via-teal-400 to-cyan-600 clearline-anim-gradient-fast',
  },
  {
    id: 'anim:sakura-breeze',
    label: 'Sakura Flow',
    category: 'animated',
    emoji: '🌸',
    isAnimated: true,
    bgClass:
      'bg-gradient-to-r from-pink-500 via-rose-400 to-amber-300 clearline-anim-gradient-fast',
  },
  {
    id: 'anim:love-beat',
    label: 'Heart Pulse',
    category: 'animated',
    emoji: '💖',
    isAnimated: true,
    bgClass:
      'bg-gradient-to-r from-rose-600 via-pink-500 to-fuchsia-600 clearline-anim-gradient-fast',
  },
  {
    id: 'anim:ocean-tide-avatar',
    label: 'Ocean Wave',
    category: 'animated',
    emoji: '🌊',
    isAnimated: true,
    bgClass:
      'bg-gradient-to-r from-cyan-500 via-sky-600 to-indigo-700 clearline-anim-gradient-fast',
  },
  {
    id: 'anim:crown-gold',
    label: 'Royal Glow',
    category: 'animated',
    emoji: '👑',
    isAnimated: true,
    bgClass:
      'bg-gradient-to-r from-amber-500 via-yellow-400 to-orange-600 clearline-anim-gradient-fast',
  },
  {
    id: 'anim:music-beat',
    label: 'Music Pulse',
    category: 'animated',
    iconName: 'headphones',
    isAnimated: true,
    bgClass:
      'bg-gradient-to-r from-violet-600 via-rose-500 to-amber-500 clearline-anim-gradient-fast',
  },
  {
    id: 'anim:lightning-rush',
    label: 'Electric Bolt',
    category: 'animated',
    iconName: 'zap',
    isAnimated: true,
    bgClass:
      'bg-gradient-to-r from-yellow-400 via-emerald-500 to-cyan-500 clearline-anim-gradient-fast',
  },
];

export type ResolvedCoverVisual = {
  type: 'image' | 'video' | 'gradient';
  imageSrc: string | null;
  videoSrc: string | null;
  gradientClass: string;
  isAnimated: boolean;
  label: string;
};

export function resolveCoverVisual(coverDataUrl?: string | null): ResolvedCoverVisual {
  const media = sanitizeSafeMediaSrc(coverDataUrl);
  if (media) {
    if (media.kind === 'video') {
      return {
        type: 'video',
        imageSrc: null,
        videoSrc: media.src,
        gradientClass: WALL_COVER_PRESETS[0].className,
        isAnimated: true,
        label: 'Custom Animated Video',
      };
    }
    return {
      type: 'image',
      imageSrc: media.src,
      videoSrc: null,
      gradientClass: WALL_COVER_PRESETS[0].className,
      isAnimated: coverDataUrl?.startsWith('data:image/gif') ?? false,
      label: coverDataUrl?.startsWith('data:image/gif') ? 'Custom Animated GIF' : 'Custom Photo',
    };
  }

  const preset = WALL_COVER_PRESETS.find((p) => p.id === coverDataUrl);
  if (preset?.imageSrc) {
    return {
      type: 'image',
      imageSrc: preset.imageSrc,
      videoSrc: null,
      gradientClass: preset.className,
      isAnimated: false,
      label: preset.label,
    };
  }
  const selected = preset || WALL_COVER_PRESETS[0];
  return {
    type: 'gradient',
    imageSrc: null,
    videoSrc: null,
    gradientClass: selected.className,
    isAnimated: Boolean(selected.isAnimated),
    label: selected.label,
  };
}

export type ResolvedAvatarAppearance = {
  type: 'video' | 'image' | 'preset' | 'initials';
  imageSrc: string | null;
  videoSrc: string | null;
  preset: AvatarPreset | null;
};

export function resolveAvatarAppearance(input: {
  avatarDataUrl?: string | null;
  photoURL?: string | null;
}): ResolvedAvatarAppearance {
  const customOrUrl = sanitizeSafeMediaSrc(input.avatarDataUrl);
  if (customOrUrl) {
    if (customOrUrl.kind === 'video') {
      return {
        type: 'video',
        imageSrc: null,
        videoSrc: customOrUrl.src,
        preset: null,
      };
    }
    return {
      type: 'image',
      imageSrc: customOrUrl.src,
      videoSrc: null,
      preset: null,
    };
  }

  if (input.avatarDataUrl) {
    const preset = FREE_AVATAR_PRESETS.find((p) => p.id === input.avatarDataUrl);
    if (preset) {
      if (preset.imageSrc) {
        return {
          type: 'image',
          imageSrc: preset.imageSrc,
          videoSrc: null,
          preset,
        };
      }
      return {
        type: 'preset',
        imageSrc: null,
        videoSrc: null,
        preset,
      };
    }
  }

  const photo = sanitizeSafeMediaSrc(input.photoURL);
  if (photo) {
    if (photo.kind === 'video') {
      return { type: 'video', imageSrc: null, videoSrc: photo.src, preset: null };
    }
    return { type: 'image', imageSrc: photo.src, videoSrc: null, preset: null };
  }

  return { type: 'initials', imageSrc: null, videoSrc: null, preset: null };
}

/**
 * Legacy helper returning a flat image URL string when avatar is a static/GIF image.
 * Used where raw string URLs are needed (e.g. non-video img fallbacks).
 */
export function resolveAvatarVisual(input: {
  avatarDataUrl?: string | null;
  photoURL?: string | null;
}): string | null {
  const resolved = resolveAvatarAppearance(input);
  return resolved.imageSrc;
}

/**
 * Returns a Firestore-safe compact avatar reference (<= 512 chars): either a preset token
 * (icon:/emoji:/anim:/asset:) or an http(s) URL, never a large base64 data URI.
 */
export function resolveCompactAuthorPhotoRef(input: {
  avatarDataUrl?: string | null;
  photoURL?: string | null;
}): string | undefined {
  if (
    input.avatarDataUrl &&
    isPresetToken(input.avatarDataUrl) &&
    input.avatarDataUrl.length <= 512
  ) {
    return input.avatarDataUrl.trim();
  }
  const photo = sanitizeSafeExternalUrl(input.photoURL);
  if (photo && photo.length <= 512) {
    return photo;
  }
  return undefined;
}

export function isPresetToken(value?: string | null): boolean {
  if (!value) return false;
  return /^(preset|icon|emoji|anim|asset):[a-z0-9_-]+$/i.test(value.trim());
}

export function isCustomUploadedMedia(value?: string | null): boolean {
  if (!value) return false;
  return value.startsWith('data:image/') || value.startsWith('data:video/');
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read selected file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

async function transcodeOversizedGifToCompactVideo(
  file: File,
  maxDataUrlLen: number,
  maxDurationSec = MAX_AVATAR_VIDEO_DURATION_SEC
): Promise<string | null> {
  if (
    typeof window === 'undefined' ||
    typeof document === 'undefined' ||
    typeof MediaRecorder === 'undefined'
  ) {
    return null;
  }
  const ImageDecoderCtor = (
    window as unknown as {
      ImageDecoder?: new (init: { data: BufferSource; type: string }) => {
        tracks: { ready: Promise<void>; selectedTrack: { frameCount?: number } | null };
        decode: (opts: { frameIndex: number }) => Promise<{
          image: {
            displayWidth?: number;
            displayHeight?: number;
            codedWidth?: number;
            codedHeight?: number;
            duration?: number;
            close: () => void;
          };
        }>;
        close?: () => void;
      };
    }
  ).ImageDecoder;
  if (!ImageDecoderCtor) return null;

  const mimeCandidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ].filter((m) => MediaRecorder.isTypeSupported(m));
  if (mimeCandidates.length === 0) return null;

  let decoder: InstanceType<NonNullable<typeof ImageDecoderCtor>> | null = null;
  try {
    const buf = await file.arrayBuffer();
    decoder = new ImageDecoderCtor({ data: buf, type: 'image/gif' });
    await decoder.tracks.ready;
    const frameCount = Math.max(1, decoder.tracks.selectedTrack?.frameCount ?? 1);
    if (frameCount <= 1) return null;

    const canvas = document.createElement('canvas');
    const outDim = 200;
    canvas.width = outDim;
    canvas.height = outDim;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const stream = canvas.captureStream(20);
    const mimeType = mimeCandidates[0];
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 240_000,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType.split(';')[0] }));
      recorder.onerror = () => reject(new Error('GIF animation compression failed.'));
    });

    recorder.start(120);
    let elapsedMs = 0;
    const maxMs = maxDurationSec * 1000;
    for (let i = 0; i < frameCount && elapsedMs < maxMs; i += 1) {
      const { image } = await decoder.decode({ frameIndex: i });
      const iw = image.displayWidth || image.codedWidth || outDim;
      const ih = image.displayHeight || image.codedHeight || outDim;
      const scale = Math.max(outDim / Math.max(1, iw), outDim / Math.max(1, ih));
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.fillStyle = '#0B141A';
      ctx.fillRect(0, 0, outDim, outDim);
      ctx.drawImage(image as unknown as CanvasImageSource, (outDim - dw) / 2, (outDim - dh) / 2, dw, dh);
      const durUs = typeof image.duration === 'number' && image.duration > 0 ? image.duration : 80_000;
      image.close();
      const delayMs = Math.max(30, Math.min(250, Math.round(durUs / 1000)));
      elapsedMs += delayMs;
      await new Promise((r) => window.setTimeout(r, delayMs));
    }

    recorder.stop();
    stream.getTracks().forEach((t) => t.stop());
    const blob = await donePromise;
    const dataUrl = normalizeProfileMediaDataUrl(
      await readFileAsDataUrl(new File([blob], 'avatar.webm', { type: blob.type || 'video/webm' }))
    );
    return dataUrl.length <= maxDataUrlLen ? dataUrl : null;
  } catch {
    return null;
  } finally {
    try {
      decoder?.close?.();
    } catch {
      // Ignore cleanup
    }
  }
}

/**
 * Processes an uploaded photo, animated GIF (preserving animation frames),
 * or short animated MP4/WebM video loop for avatar or wall cover.
 */
export async function processProfileMediaFile(
  file: File,
  target: 'avatar' | 'cover',
): Promise<string> {
  const kind = detectProfileFileKind(file);
  const maxDataLen =
    target === 'avatar' ? MAX_PROFILE_AVATAR_DATA_LENGTH : MAX_PROFILE_COVER_DATA_LENGTH;

  if (kind === 'svg') {
    throw new Error('SVG files are not permitted for security reasons. Please upload JPG, PNG, WebP, GIF, or MP4/WebM.');
  }

  if (kind === 'gif') {
    const dataUrl = normalizeProfileMediaDataUrl(await readFileAsDataUrl(file));
    if (dataUrl.length <= maxDataLen) {
      return dataUrl;
    }
    const compactVideo = await transcodeOversizedGifToCompactVideo(file, maxDataLen);
    if (compactVideo) {
      return compactVideo;
    }
    throw new Error(
      'Animated GIF exceeds ~320 KB limit. Please pick a smaller GIF or MP4/WebM video.',
    );
  }

  if (kind === 'video') {
    const dataUrl = normalizeProfileMediaDataUrl(await readFileAsDataUrl(file));
    if (dataUrl.length <= maxDataLen) {
      return dataUrl;
    }
    throw new Error(
      'Video clip exceeds ~320 KB raw limit. Use the 10-second video cropper to trim & optimize it automatically.',
    );
  }

  return compressImageToFit(file, {
    maxDataUrlLength: target === 'avatar' ? 220000 : 340000,
    maxDim: target === 'avatar' ? 400 : 1200,
    minDim: target === 'avatar' ? 160 : 400,
    initialQuality: 0.82,
    minQuality: 0.45,
  });
}

export interface SocialPlatformMeta {
  id: SocialLinkPlatform;
  name: string;
  placeholder: string;
  badgeColor: string;
  shortCode: string;
}

export const SOCIAL_PLATFORMS: SocialPlatformMeta[] = [
  {
    id: 'signal',
    name: 'Signal',
    placeholder: '@username or https://signal.me/#eu/...',
    badgeColor: 'bg-sky-600 text-white',
    shortCode: 'SG',
  },
  {
    id: 'telegram',
    name: 'Telegram',
    placeholder: '@username or https://t.me/...',
    badgeColor: 'bg-blue-500 text-white',
    shortCode: 'TG',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    placeholder: '@username or https://instagram.com/...',
    badgeColor: 'bg-gradient-to-tr from-amber-500 via-rose-500 to-purple-600 text-white',
    shortCode: 'IG',
  },
  {
    id: 'x',
    name: 'X (Twitter)',
    placeholder: '@handle or https://x.com/...',
    badgeColor: 'bg-zinc-900 dark:bg-zinc-700 text-white',
    shortCode: 'X',
  },
  {
    id: 'discord',
    name: 'Discord',
    placeholder: 'username or https://discord.gg/...',
    badgeColor: 'bg-indigo-600 text-white',
    shortCode: 'DC',
  },
  {
    id: 'facebook',
    name: 'Facebook',
    placeholder: 'username or https://facebook.com/...',
    badgeColor: 'bg-blue-600 text-white',
    shortCode: 'FB',
  },
  {
    id: 'youtube',
    name: 'YouTube',
    placeholder: '@channel or https://youtube.com/...',
    badgeColor: 'bg-rose-600 text-white',
    shortCode: 'YT',
  },
  {
    id: 'tiktok',
    labelOverride: undefined,
    name: 'TikTok',
    placeholder: '@username or https://tiktok.com/@...',
    badgeColor: 'bg-slate-900 dark:bg-slate-700 text-white',
    shortCode: 'TT',
  } as SocialPlatformMeta,
  {
    id: 'linkedin',
    name: 'LinkedIn',
    placeholder: 'in/username or https://linkedin.com/...',
    badgeColor: 'bg-sky-700 text-white',
    shortCode: 'IN',
  },
  {
    id: 'github',
    name: 'GitHub',
    placeholder: 'username or https://github.com/...',
    badgeColor: 'bg-slate-800 text-white',
    shortCode: 'GH',
  },
  {
    id: 'snapchat',
    name: 'Snapchat',
    placeholder: 'username or https://snapchat.com/add/...',
    badgeColor: 'bg-amber-400 text-slate-950',
    shortCode: 'SC',
  },
  {
    id: 'website',
    name: 'Website / Link',
    placeholder: 'https://your-site.com',
    badgeColor: 'bg-teal-600 text-white',
    shortCode: 'WEB',
  },
];

export function getSocialPlatformMeta(platform: SocialLinkPlatform): SocialPlatformMeta {
  const found = SOCIAL_PLATFORMS.find((p) => p.id === platform);
  if (found) return found;
  if (platform === 'whatsapp') {
    return {
      id: 'whatsapp',
      name: 'Messaging Link',
      placeholder: '+14155550199 or link',
      badgeColor: 'bg-emerald-600 text-white',
      shortCode: 'MSG',
    };
  }
  return SOCIAL_PLATFORMS[SOCIAL_PLATFORMS.length - 1];
}

export function buildSocialHref(platform: SocialLinkPlatform, rawValue: string): string | null {
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    return sanitizeSafeExternalUrl(trimmed);
  }
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/|$)/i.test(trimmed) && !trimmed.startsWith('@')) {
    return sanitizeSafeExternalUrl(`https://${trimmed}`);
  }

  const handle = trimmed.replace(/^@+/, '').trim();
  if (!handle) return null;

  switch (platform) {
    case 'whatsapp': {
      const digits = trimmed.replace(/[^\d]/g, '');
      if (digits.length >= 7) {
        return sanitizeSafeExternalUrl(`https://wa.me/${digits}`);
      }
      return null;
    }
    case 'signal': {
      if (trimmed.toLowerCase().startsWith('signal.me')) {
        return sanitizeSafeExternalUrl(`https://${trimmed}`);
      }
      return null;
    }
    case 'telegram':
      return sanitizeSafeExternalUrl(`https://t.me/${encodeURIComponent(handle)}`);
    case 'instagram':
      return sanitizeSafeExternalUrl(`https://instagram.com/${encodeURIComponent(handle)}`);
    case 'x':
      return sanitizeSafeExternalUrl(`https://x.com/${encodeURIComponent(handle)}`);
    case 'facebook':
      return sanitizeSafeExternalUrl(`https://facebook.com/${encodeURIComponent(handle)}`);
    case 'youtube':
      return sanitizeSafeExternalUrl(`https://youtube.com/@${encodeURIComponent(handle)}`);
    case 'tiktok':
      return sanitizeSafeExternalUrl(`https://www.tiktok.com/@${encodeURIComponent(handle)}`);
    case 'linkedin': {
      const clean = handle.startsWith('in/') ? handle : `in/${encodeURIComponent(handle)}`;
      return sanitizeSafeExternalUrl(`https://www.linkedin.com/${clean}`);
    }
    case 'github':
      return sanitizeSafeExternalUrl(`https://github.com/${encodeURIComponent(handle)}`);
    case 'snapchat':
      return sanitizeSafeExternalUrl(`https://www.snapchat.com/add/${encodeURIComponent(handle)}`);
    case 'discord':
      return null; // Discord usernames are copied rather than linked unless full URL provided
    case 'website':
      return sanitizeSafeExternalUrl(`https://${trimmed}`);
    default:
      return null;
  }
}
