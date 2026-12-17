import type React from 'react';
import botanicalMistImg from '../assets/images/wallpaper_botanical_mist_1796066975931.jpg';
import duneHorizonImg from '../assets/images/wallpaper_dune_horizon_1796066977638.jpg';
import oceanAbyssImg from '../assets/images/wallpaper_ocean_abyss_1796066976405.jpg';
import type { ChatCustomization, ChatWallpaperPatternId, ThemePreference } from '../types/chat';

export interface ChatWallpaperPreset {
  id: Exclude<ChatWallpaperPatternId, 'custom'>;
  label: string;
  category: 'clean' | 'pattern' | 'scene';
  description: string;
  previewThumb?: string;
}

const DOODLE_TILE_SHAPES = `<path d="M18 22h18a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H25l-5 5v-5h-2a4 4 0 0 1-4-4V26a4 4 0 0 1 4-4z"/><circle cx="88" cy="26" r="9"/><path d="M84 26l3 3 5-6"/><path d="M22 86a8 8 0 0 1 16 0c0 6-8 11-8 11s-8-5-8-11z"/><rect x="74" y="74" width="22" height="16" rx="4"/><path d="M80 74v-4a5 5 0 0 1 10 0v4"/><circle cx="56" cy="56" r="2.2"/><path d="M52 18l2 4 4 2-4 2-2 4-2-4-4-2 4-2z"/><path d="M12 56h10l3-4 3 8 3-4h7"/><path d="M98 50a7 7 0 0 1 7 7v4a3 3 0 0 1-3 3h-1v-6h3"/>`;

const DOODLE_SVG_SUBTLE_DARK = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 120 120" fill="none" stroke="rgba(233,237,239,0.045)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">${DOODLE_TILE_SHAPES}</svg>`
);

const DOODLE_SVG_SUBTLE_LIGHT = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 120 120" fill="none" stroke="rgba(84,101,111,0.075)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">${DOODLE_TILE_SHAPES}</svg>`
);

const DOODLE_SVG_DARK = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120" fill="none" stroke="rgba(0,168,132,0.14)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${DOODLE_TILE_SHAPES}</svg>`
);

const DOODLE_SVG_LIGHT = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120" fill="none" stroke="rgba(0,128,105,0.13)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${DOODLE_TILE_SHAPES}</svg>`
);

const TOPO_SVG_DARK = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160" fill="none" stroke="rgba(148,163,184,0.12)" stroke-width="1.2"><path d="M0 40c35-20 70 20 110 0s35-20 50 0"/><path d="M0 80c40-25 80 25 120 0s25-20 40 0"/><path d="M0 120c30-18 65 22 105 4s40-18 55 0"/><circle cx="48" cy="58" r="18"/><circle cx="116" cy="104" r="22"/></svg>`
);

const TOPO_SVG_LIGHT = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160" fill="none" stroke="rgba(71,85,105,0.11)" stroke-width="1.2"><path d="M0 40c35-20 70 20 110 0s35-20 50 0"/><path d="M0 80c40-25 80 25 120 0s25-20 40 0"/><path d="M0 120c30-18 65 22 105 4s40-18 55 0"/><circle cx="48" cy="58" r="18"/><circle cx="116" cy="104" r="22"/></svg>`
);

export const CHAT_WALLPAPER_PRESETS: ChatWallpaperPreset[] = [
  {
    id: 'default',
    label: 'Classic Doodle',
    category: 'clean',
    description: 'Signature messenger doodle over warm light or obsidian dark',
  },
  {
    id: 'whatsapp-doodle',
    label: 'Emerald Doodle',
    category: 'pattern',
    description: 'Tinted emerald chat icons & locks pattern',
  },
  {
    id: 'signal-topo',
    label: 'Nordic Contours',
    category: 'pattern',
    description: 'Crisp topographic contour lines',
  },
  {
    id: 'emerald-grid',
    label: 'Emerald Matrix',
    category: 'pattern',
    description: 'Fine architectural grid with soft glow',
  },
  {
    id: 'signal-dots',
    label: 'Minimalist Dots',
    category: 'pattern',
    description: 'Calm geometric dot backdrop',
  },
  {
    id: 'midnight-waves',
    label: 'Twilight Mesh',
    category: 'pattern',
    description: 'Soft slate & emerald atmosphere',
  },
  {
    id: 'botanical-mist',
    label: 'Botanical Mist',
    category: 'scene',
    description: 'Deep forest mist wallpaper',
    previewThumb: botanicalMistImg,
  },
  {
    id: 'dune-horizon',
    label: 'Warm Dunes',
    category: 'scene',
    description: 'Calm twilight desert curves',
    previewThumb: duneHorizonImg,
  },
  {
    id: 'ocean-abyss',
    label: 'Ocean Aurora',
    category: 'scene',
    description: 'Deep obsidian & teal silk waves',
    previewThumb: oceanAbyssImg,
  },
];

export function resolveChatWallpaperStyle(
  customization: Pick<ChatCustomization, 'patternId' | 'customImageDataUrl' | 'dimOpacity'> | undefined,
  theme: ThemePreference
): {
  backgroundStyle: React.CSSProperties;
  dimLayerStyle: React.CSSProperties;
  hasCustomWallpaper: boolean;
  presetLabel: string;
} {
  const patternId = customization?.patternId || 'default';
  const dimPct = Math.max(0, Math.min(80, customization?.dimOpacity ?? 30));
  const isDark = theme === 'dark';

  if (patternId === 'custom' && customization?.customImageDataUrl) {
    return {
      backgroundStyle: {
        backgroundImage: `url("${customization.customImageDataUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      },
      dimLayerStyle: {
        backgroundColor: isDark
          ? `rgba(7, 10, 15, ${(dimPct / 100).toFixed(2)})`
          : `rgba(248, 250, 252, ${(Math.max(18, dimPct) / 100).toFixed(2)})`,
      },
      hasCustomWallpaper: true,
      presetLabel: 'Custom Photo',
    };
  }

  const preset = CHAT_WALLPAPER_PRESETS.find((p) => p.id === patternId);
  if (preset?.previewThumb) {
    return {
      backgroundStyle: {
        backgroundImage: `url("${preset.previewThumb}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      },
      dimLayerStyle: {
        backgroundColor: isDark
          ? `rgba(7, 10, 15, ${(dimPct / 100).toFixed(2)})`
          : `rgba(248, 250, 252, ${(Math.max(22, dimPct) / 100).toFixed(2)})`,
      },
      hasCustomWallpaper: true,
      presetLabel: preset.label,
    };
  }

  switch (patternId) {
    case 'whatsapp-doodle':
      return {
        backgroundStyle: {
          backgroundColor: isDark ? '#0B141A' : '#EFEAE2',
          backgroundImage: `url("data:image/svg+xml,${isDark ? DOODLE_SVG_DARK : DOODLE_SVG_LIGHT}")`,
          backgroundSize: '120px 120px',
          backgroundRepeat: 'repeat',
        },
        dimLayerStyle: {
          backgroundColor: isDark
            ? `rgba(7, 10, 15, ${(dimPct / 180).toFixed(2)})`
            : `rgba(255, 255, 255, ${(dimPct / 220).toFixed(2)})`,
        },
        hasCustomWallpaper: true,
        presetLabel: 'Emerald Doodle',
      };
    case 'signal-topo':
      return {
        backgroundStyle: {
          backgroundColor: isDark ? '#0B0F16' : '#F3F5F8',
          backgroundImage: `url("data:image/svg+xml,${isDark ? TOPO_SVG_DARK : TOPO_SVG_LIGHT}")`,
          backgroundSize: '160px 160px',
          backgroundRepeat: 'repeat',
        },
        dimLayerStyle: {
          backgroundColor: isDark
            ? `rgba(7, 10, 15, ${(dimPct / 180).toFixed(2)})`
            : `rgba(255, 255, 255, ${(dimPct / 220).toFixed(2)})`,
        },
        hasCustomWallpaper: true,
        presetLabel: 'Nordic Contours',
      };
    case 'emerald-grid':
      return {
        backgroundStyle: {
          backgroundColor: isDark ? '#091114' : '#F0F7F4',
          backgroundImage: isDark
            ? 'linear-gradient(to right, rgba(16,185,129,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(16,185,129,0.08) 1px, transparent 1px)'
            : 'linear-gradient(to right, rgba(13,148,136,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(13,148,136,0.09) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        },
        dimLayerStyle: {
          backgroundColor: isDark
            ? `rgba(7, 10, 15, ${(dimPct / 200).toFixed(2)})`
            : `rgba(255, 255, 255, ${(dimPct / 220).toFixed(2)})`,
        },
        hasCustomWallpaper: true,
        presetLabel: 'Emerald Matrix',
      };
    case 'signal-dots':
      return {
        backgroundStyle: {
          backgroundColor: isDark ? '#0C1119' : '#F4F6F9',
          backgroundImage: isDark
            ? 'radial-gradient(rgba(148,163,184,0.18) 1.2px, transparent 1.2px)'
            : 'radial-gradient(rgba(100,116,139,0.2) 1.2px, transparent 1.2px)',
          backgroundSize: '20px 20px',
        },
        dimLayerStyle: {
          backgroundColor: isDark
            ? `rgba(7, 10, 15, ${(dimPct / 200).toFixed(2)})`
            : `rgba(255, 255, 255, ${(dimPct / 220).toFixed(2)})`,
        },
        hasCustomWallpaper: true,
        presetLabel: 'Minimalist Dots',
      };
    case 'midnight-waves':
      return {
        backgroundStyle: {
          backgroundImage: isDark
            ? 'radial-gradient(circle at 18% 15%, rgba(16,185,129,0.22), transparent 45%), radial-gradient(circle at 82% 85%, rgba(14,165,233,0.18), transparent 45%), linear-gradient(155deg, #090D14 0%, #0F172A 100%)'
            : 'radial-gradient(circle at 18% 15%, rgba(16,185,129,0.18), transparent 45%), radial-gradient(circle at 82% 85%, rgba(56,189,248,0.18), transparent 45%), linear-gradient(155deg, #EEF6F5 0%, #F8FAFC 100%)',
        },
        dimLayerStyle: {
          backgroundColor: isDark
            ? `rgba(7, 10, 15, ${(dimPct / 220).toFixed(2)})`
            : `rgba(255, 255, 255, ${(dimPct / 240).toFixed(2)})`,
        },
        hasCustomWallpaper: true,
        presetLabel: 'Twilight Mesh',
      };
    default:
      return {
        backgroundStyle: {
          backgroundColor: isDark ? '#0B141A' : '#EFEAE2',
          backgroundImage: `url("data:image/svg+xml,${isDark ? DOODLE_SVG_SUBTLE_DARK : DOODLE_SVG_SUBTLE_LIGHT}")`,
          backgroundSize: '144px 144px',
          backgroundRepeat: 'repeat',
        },
        dimLayerStyle: {},
        hasCustomWallpaper: false,
        presetLabel: 'Classic Doodle',
      };
  }
}
