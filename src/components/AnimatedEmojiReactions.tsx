import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDown, ChevronUp, Search, Smile, Sparkles, Sticker, X } from 'lucide-react';
import {
  STICKER_CATALOG,
  STICKER_PACKS,
  getRecentStickerIds,
  recordRecentStickerId,
  type StickerDefinition,
  type StickerPack,
} from '../lib/stickers';
import { StickerGraphic } from './StickerGraphic';

export const QUICK_REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉'];

export const REACTION_CATEGORIES: { label: string; emojis: string[] }[] = [
  {
    label: 'Favorites',
    emojis: ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉'],
  },
  {
    label: 'Love & Cheers',
    emojis: ['😍', '🥰', '💖', '👏', '🙌', '🤗', '💐', '✨'],
  },
  {
    label: 'Fun & Energy',
    emojis: ['🤣', '🤩', '🥳', '🤯', '💯', '🚀', '⚡', '🏆'],
  },
];

export interface EmojiCatalogItem {
  char: string;
  name: string;
}

export const EMOJI_PICKER_CATEGORIES: Array<{
  id: string;
  label: string;
  icon: string;
  items: EmojiCatalogItem[];
}> = [
  {
    id: 'smileys',
    label: 'Smileys',
    icon: '😊',
    items: [
      { char: '😀', name: 'grin smile happy' },
      { char: '😂', name: 'laugh joy lol' },
      { char: '🤣', name: 'rofl haha funny' },
      { char: '😊', name: 'blush warm smile' },
      { char: '😍', name: 'heart eyes love' },
      { char: '🥰', name: 'adore love hearts' },
      { char: '😎', name: 'cool sunglasses' },
      { char: '🤩', name: 'star struck wow' },
      { char: '🥳', name: 'party celebrate' },
      { char: '😇', name: 'angel innocent' },
      { char: '🤔', name: 'think hmm' },
      { char: '😮', name: 'surprised wow' },
      { char: '😢', name: 'cry sad tear' },
      { char: '😭', name: 'sob crying' },
      { char: '😴', name: 'sleep tired night' },
      { char: '🤯', name: 'mind blown shock' },
      { char: '🤗', name: 'hug warm' },
      { char: '😉', name: 'wink flirt' },
      { char: '😌', name: 'relieved calm' },
      { char: '😅', name: 'sweat oops' },
    ],
  },
  {
    id: 'gestures',
    label: 'Gestures',
    icon: '👍',
    items: [
      { char: '👍', name: 'thumbs up ok yes' },
      { char: '👎', name: 'thumbs down no' },
      { char: '🙏', name: 'pray please thanks' },
      { char: '👏', name: 'clap applause' },
      { char: '🙌', name: 'hands celebrate hooray' },
      { char: '🤝', name: 'handshake deal agree' },
      { char: '👋', name: 'wave hi hello bye' },
      { char: '✌️', name: 'peace victory' },
      { char: '🤞', name: 'crossed fingers luck' },
      { char: '👌', name: 'ok perfect' },
      { char: '💪', name: 'strong muscle gym' },
      { char: '🫡', name: 'salute respect' },
    ],
  },
  {
    id: 'hearts',
    label: 'Hearts & Vibes',
    icon: '💚',
    items: [
      { char: '❤️', name: 'red heart love' },
      { char: '💚', name: 'green heart clearline messenger' },
      { char: '🩵', name: 'blue heart' },
      { char: '💜', name: 'purple heart' },
      { char: '💖', name: 'sparkling heart' },
      { char: '🔥', name: 'fire hot lit' },
      { char: '✨', name: 'sparkles shine magic' },
      { char: '💯', name: 'hundred perfect win' },
      { char: '🎉', name: 'party popper confetti' },
      { char: '🎊', name: 'confetti celebration' },
      { char: '🏆', name: 'trophy winner champion' },
      { char: '🚀', name: 'rocket launch go' },
    ],
  },
  {
    id: 'life',
    label: 'Food & World',
    icon: '☕',
    items: [
      { char: '☕', name: 'coffee morning cafe' },
      { char: '🍕', name: 'pizza food dinner' },
      { char: '🍔', name: 'burger lunch' },
      { char: '🎂', name: 'cake birthday' },
      { char: '💐', name: 'flowers bouquet gift' },
      { char: '🌟', name: 'star bright' },
      { char: '☀️', name: 'sun morning weather' },
      { char: '🌙', name: 'moon night' },
      { char: '🌧️', name: 'rain weather' },
      { char: '📍', name: 'pin location map' },
      { char: '📞', name: 'phone call' },
      { char: '🔒', name: 'lock security privacy' },
    ],
  },
];

const RECENT_EMOJIS_KEY = 'clearline_recent_emojis_v1';

export function getRecentEmojis(): string[] {
  if (typeof window === 'undefined') return ['👍', '❤️', '😂', '🙏', '🔥', '🎉'];
  try {
    const raw = window.localStorage.getItem(RECENT_EMOJIS_KEY);
    if (!raw) return ['👍', '❤️', '😂', '🙏', '🔥', '🎉'];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter((e): e is string => typeof e === 'string').slice(0, 12);
    }
  } catch {
    // Fallback
  }
  return ['👍', '❤️', '😂', '🙏', '🔥', '🎉'];
}

export function recordRecentEmoji(emoji: string): string[] {
  if (typeof window === 'undefined' || !emoji) return [];
  const next = [emoji, ...getRecentEmojis().filter((e) => e !== emoji)].slice(0, 12);
  try {
    window.localStorage.setItem(RECENT_EMOJIS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

interface ParticleItem {
  id: string;
  emoji: string;
  dx: number;
  dy: number;
  rotate: number;
  scale: number;
}

interface AnimatedEmojiReactionsBarProps {
  reactions?: Record<string, string[]>;
  currentUserId: string;
  disabled?: boolean;
  align?: 'start' | 'end';
  compact?: boolean;
  animationsEnabled?: boolean;
  onToggleReaction: (emoji: string) => void | Promise<void>;
}

export const AnimatedEmojiReactionsBar: React.FC<AnimatedEmojiReactionsBarProps> = ({
  reactions,
  currentUserId,
  disabled = false,
  align = 'start',
  compact = false,
  animationsEnabled = true,
  onToggleReaction,
}) => {
  const prefersReduced = useReducedMotion();
  const animateRich = animationsEnabled && !prefersReduced;
  const [burstingEmoji, setBurstingEmoji] = useState<string | null>(null);
  const [particles, setParticles] = useState<ParticleItem[]>([]);
  const seqRef = useRef(0);

  const entries = useMemo(
    () => Object.entries(reactions || {}).filter(([, uids]) => uids.length > 0),
    [reactions]
  );

  if (entries.length === 0) return null;

  const triggerBurst = (emoji: string) => {
    setBurstingEmoji(emoji);
    if (animateRich) {
      const batch = ++seqRef.current;
      const now = Date.now();
      const offsets = [
        { dx: -22, dy: -38, rotate: -22, scale: 0.95 },
        { dx: 0, dy: -50, rotate: 6, scale: 1.2 },
        { dx: 22, dy: -36, rotate: 24, scale: 0.95 },
        { dx: -10, dy: -26, rotate: -10, scale: 0.8 },
      ];
      const nextParticles: ParticleItem[] = offsets.map((cfg, idx) => ({
        id: `rxp_${batch}_${idx}_${now}`,
        emoji,
        ...cfg,
      }));
      setParticles((prev) => [...prev.slice(-6), ...nextParticles]);
      window.setTimeout(() => {
        setParticles((prev) =>
          prev.filter((p) => !nextParticles.some((np) => np.id === p.id))
        );
      }, 650);
    }
    window.setTimeout(() => {
      setBurstingEmoji((curr) => (curr === emoji ? null : curr));
    }, 450);
  };

  return (
    <div className="relative">
      {animateRich && particles.length > 0 && (
        <div
          className={`pointer-events-none absolute -top-2 z-20 flex ${
            align === 'end' ? 'right-4' : 'left-4'
          }`}
        >
          <AnimatePresence>
            {particles.map((p) => (
              <motion.span
                key={p.id}
                initial={{ opacity: 0.95, x: 0, y: 0, scale: 0.55, rotate: 0 }}
                animate={{
                  opacity: [1, 1, 0],
                  x: p.dx,
                  y: p.dy,
                  scale: [0.6, p.scale, 0.7],
                  rotate: p.rotate,
                }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.62, ease: 'easeOut' }}
                className="absolute text-base select-none drop-shadow-xs"
              >
                {p.emoji}
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
      )}

      <motion.div
        layout={animateRich}
        className={`flex flex-wrap items-center gap-1.5 ${
          align === 'end' ? 'justify-end' : 'justify-start'
        }`}
      >
        <AnimatePresence initial={false}>
          {entries.map(([emoji, uids]) => {
            const reactedByMe = uids.includes(currentUserId);
            const isBurst = burstingEmoji === emoji;

            return (
              <motion.button
                key={emoji}
                layout={animateRich}
                type="button"
                disabled={disabled}
                onClick={(e) => {
                  e.stopPropagation();
                  if (disabled) return;
                  triggerBurst(emoji);
                  void onToggleReaction(emoji);
                }}
                initial={animateRich ? { scale: 0.55, opacity: 0 } : false}
                animate={{ scale: 1, opacity: 1 }}
                exit={animateRich ? { scale: 0.45, opacity: 0 } : undefined}
                whileHover={animateRich ? { scale: 1.09, y: -1 } : undefined}
                whileTap={animateRich ? { scale: 0.86 } : undefined}
                transition={{ type: 'spring', stiffness: 460, damping: 24 }}
                aria-label={`Toggle ${emoji} reaction (${uids.length})`}
                aria-pressed={reactedByMe}
                className={`${
                  compact ? 'min-h-[26px] px-2 text-xs' : 'min-h-[30px] px-2.5 text-xs'
                } inline-flex items-center gap-1 rounded-full border transition-colors cursor-pointer disabled:opacity-60 ${
                  reactedByMe
                    ? 'border-emerald-500/60 bg-emerald-500/18 text-emerald-700 dark:text-emerald-200 font-semibold shadow-xs'
                    : 'border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#151D28]/95 text-slate-700 dark:text-slate-200 hover:border-emerald-500/40'
                }`}
              >
                <motion.span
                  animate={
                    animateRich && isBurst
                      ? { scale: [1, 1.6, 0.92, 1.12, 1], rotate: [0, -16, 16, -6, 0] }
                      : { scale: 1, rotate: 0 }
                  }
                  transition={{ duration: 0.45 }}
                  className="inline-block leading-none text-sm select-none"
                >
                  {emoji}
                </motion.span>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={uids.length}
                    initial={animateRich ? { y: -6, opacity: 0 } : false}
                    animate={{ y: 0, opacity: 1 }}
                    exit={animateRich ? { y: 6, opacity: 0 } : undefined}
                    transition={{ duration: 0.16 }}
                    className="font-mono text-[11px] font-semibold tabular-nums"
                  >
                    {uids.length}
                  </motion.span>
                </AnimatePresence>
              </motion.button>
            );
          })}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};

interface AnimatedEmojiPickerTrayProps {
  reactions?: Record<string, string[]>;
  currentUserId: string;
  align?: 'start' | 'end';
  animationsEnabled?: boolean;
  onSelectEmoji: (emoji: string) => void | Promise<void>;
}

export const AnimatedEmojiPickerTray: React.FC<AnimatedEmojiPickerTrayProps> = ({
  reactions,
  currentUserId,
  align = 'start',
  animationsEnabled = true,
  onSelectEmoji,
}) => {
  const prefersReduced = useReducedMotion();
  const animateRich = animationsEnabled && !prefersReduced;
  const [expanded, setExpanded] = useState(false);

  return (
    <motion.div
      onClick={(e) => e.stopPropagation()}
      initial={animateRich ? { opacity: 0, scale: 0.9, y: 6 } : false}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={animateRich ? { opacity: 0, scale: 0.9, y: 6 } : undefined}
      transition={{ type: 'spring', stiffness: 420, damping: 26 }}
      className={`mt-1.5 z-20 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#18212E] p-2 shadow-xl max-w-full ${
        align === 'end' ? 'self-end' : 'self-start'
      }`}
    >
      <div className="flex flex-wrap items-center gap-1">
        {QUICK_REACTION_EMOJIS.map((emoji, idx) => {
          const already = reactions?.[emoji]?.includes(currentUserId);
          return (
            <motion.button
              key={emoji}
              type="button"
              initial={animateRich ? { opacity: 0, y: 6 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: animateRich ? idx * 0.02 : 0, type: 'spring', stiffness: 420 }}
              whileHover={animateRich ? { scale: 1.28, y: -3, rotate: idx % 2 === 0 ? -8 : 8 } : undefined}
              whileTap={animateRich ? { scale: 0.85 } : undefined}
              onClick={() => void onSelectEmoji(emoji)}
              aria-label={`React with ${emoji}`}
              className={`h-8 w-8 flex items-center justify-center rounded-xl text-base transition-colors cursor-pointer ${
                already
                  ? 'bg-emerald-500/20 ring-1 ring-emerald-500/50'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {emoji}
            </motion.button>
          );
        })}

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-label={expanded ? 'Hide more animated reactions' : 'More animated reactions'}
          title={expanded ? 'Less reactions' : 'More reactions'}
          className="h-8 px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:border-emerald-500/50 inline-flex items-center gap-1 cursor-pointer"
        >
          <Sparkles className="h-3 w-3 text-emerald-500" />
          {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      </div>

      {expanded && (
        <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700/80 space-y-2 max-w-[300px]">
          {REACTION_CATEGORIES.slice(1).map((cat) => (
            <div key={cat.label} className="space-y-1">
              <p className="text-[10px] font-semibold text-slate-400 px-1">{cat.label}</p>
              <div className="flex flex-wrap gap-1">
                {cat.emojis.map((emoji) => {
                  const already = reactions?.[emoji]?.includes(currentUserId);
                  return (
                    <motion.button
                      key={emoji}
                      type="button"
                      whileHover={animateRich ? { scale: 1.24, y: -2 } : undefined}
                      whileTap={animateRich ? { scale: 0.85 } : undefined}
                      onClick={() => void onSelectEmoji(emoji)}
                      aria-label={`React with ${emoji}`}
                      className={`h-8 w-8 flex items-center justify-center rounded-xl text-base transition-colors cursor-pointer ${
                        already
                          ? 'bg-emerald-500/20 ring-1 ring-emerald-500/50'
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
        </div>
      )}
    </motion.div>
  );
};

interface DoubleTapHeartBurstProps {
  visible: boolean;
  emoji?: string;
}

export const DoubleTapHeartBurst: React.FC<DoubleTapHeartBurstProps> = ({
  visible,
  emoji = '❤️',
}) => {
  const prefersReduced = useReducedMotion();
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={prefersReduced ? { opacity: 0.9 } : { opacity: 0, scale: 0.4, rotate: -14 }}
          animate={
            prefersReduced
              ? { opacity: [0.9, 1, 0] }
              : { opacity: [0, 1, 1, 0], scale: [0.5, 1.45, 1.2, 0.9], rotate: [-14, 10, -4, 0] }
          }
          exit={{ opacity: 0 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
        >
          <span className="text-5xl drop-shadow-lg select-none">{emoji}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

interface EmojiAndStickerPickerProps {
  allowStickers?: boolean;
  animationsEnabled?: boolean;
  onSelectEmoji: (emoji: string) => void;
  onSelectSticker?: (sticker: StickerDefinition) => void;
  onClose?: () => void;
}

export const EmojiAndStickerPicker: React.FC<EmojiAndStickerPickerProps> = ({
  allowStickers = true,
  animationsEnabled = true,
  onSelectEmoji,
  onSelectSticker,
  onClose,
}) => {
  const prefersReduced = useReducedMotion();
  const animateRich = animationsEnabled && !prefersReduced;
  const [activeTab, setActiveTab] = useState<'emoji' | 'stickers'>('emoji');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [activePack, setActivePack] = useState<'all' | StickerPack['id']>('all');
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => getRecentEmojis());
  const [recentStickerIds, setRecentStickerIds] = useState<string[]>(() => getRecentStickerIds());

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredEmojiCategories = useMemo(() => {
    const base =
      activeCategory === 'all'
        ? EMOJI_PICKER_CATEGORIES
        : EMOJI_PICKER_CATEGORIES.filter((cat) => cat.id === activeCategory);
    if (!normalizedQuery) return base;
    return base
      .map((cat) => ({
        ...cat,
        items: cat.items.filter(
          (item) =>
            item.name.toLowerCase().includes(normalizedQuery) || item.char.includes(normalizedQuery)
        ),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [activeCategory, normalizedQuery]);

  const filteredStickers = useMemo(() => {
    const base =
      activePack === 'all'
        ? STICKER_CATALOG
        : STICKER_CATALOG.filter((st) => st.packId === activePack);
    if (!normalizedQuery) return base;
    return base.filter(
      (st) =>
        st.label.toLowerCase().includes(normalizedQuery) ||
        st.caption.toLowerCase().includes(normalizedQuery) ||
        st.keywords.some((kw) => kw.includes(normalizedQuery))
    );
  }, [activePack, normalizedQuery]);

  const recentStickerDefs = useMemo(
    () =>
      recentStickerIds
        .map((id) => STICKER_CATALOG.find((s) => s.id === id))
        .filter((s): s is StickerDefinition => Boolean(s)),
    [recentStickerIds]
  );

  const effectiveTab = allowStickers ? activeTab : 'emoji';

  return (
    <div className="mb-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#171F2C] p-3 shadow-lg">
      {/* Header tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111722] p-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('emoji')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              effectiveTab === 'emoji'
                ? 'bg-emerald-500 text-slate-950 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Smile className="h-3.5 w-3.5" />
            Emoji
          </button>
          {allowStickers && onSelectSticker && (
            <button
              type="button"
              onClick={() => setActiveTab('stickers')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                effectiveTab === 'stickers'
                  ? 'bg-emerald-500 text-slate-950 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sticker className="h-3.5 w-3.5" />
              Stickers
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-1 min-w-[160px] max-w-[260px]">
          <div className="relative flex-1">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={effectiveTab === 'stickers' ? 'Search stickers...' : 'Search emoji...'}
              className="w-full h-9 pl-8 pr-7 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#101621] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close picker"
              className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {effectiveTab === 'emoji' ? (
        <div className="space-y-2.5">
          {/* Category switcher */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`h-8 px-2.5 rounded-lg text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                activeCategory === 'all'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              All
            </button>
            {EMOJI_PICKER_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`h-8 px-2.5 rounded-lg text-xs font-medium shrink-0 inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  activeCategory === cat.id
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{cat.icon}</span>
                <span className="hidden sm:inline">{cat.label}</span>
              </button>
            ))}
          </div>

          <div className="max-h-52 overflow-y-auto space-y-2.5 pr-1">
            {!normalizedQuery && activeCategory === 'all' && recentEmojis.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold text-slate-400 mb-1">Recent</p>
                <div className="flex flex-wrap gap-1">
                  {recentEmojis.map((emoji) => (
                    <motion.button
                      key={`rec-${emoji}`}
                      type="button"
                      whileHover={animateRich ? { scale: 1.18, y: -1 } : undefined}
                      whileTap={animateRich ? { scale: 0.88 } : undefined}
                      onClick={() => {
                        setRecentEmojis(recordRecentEmoji(emoji));
                        onSelectEmoji(emoji);
                      }}
                      className="h-9 w-9 flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-lg cursor-pointer"
                    >
                      {emoji}
                    </motion.button>
                  ))}
                </div>
              </div>
            )}

            {filteredEmojiCategories.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                No matching emoji found.
              </p>
            ) : (
              filteredEmojiCategories.map((cat) => (
                <div key={cat.id}>
                  <p className="text-[11px] font-semibold text-slate-400 mb-1">{cat.label}</p>
                  <div className="flex flex-wrap gap-1">
                    {cat.items.map((item) => (
                      <motion.button
                        key={`${cat.id}-${item.char}`}
                        type="button"
                        title={item.name}
                        whileHover={animateRich ? { scale: 1.18, y: -1 } : undefined}
                        whileTap={animateRich ? { scale: 0.88 } : undefined}
                        onClick={() => {
                          setRecentEmojis(recordRecentEmoji(item.char));
                          onSelectEmoji(item.char);
                        }}
                        className="h-9 w-9 flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-lg cursor-pointer"
                      >
                        {item.char}
                      </motion.button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* Pack tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setActivePack('all')}
              className={`h-8 px-2.5 rounded-lg text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                activePack === 'all'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              All Packs
            </button>
            {STICKER_PACKS.map((pack) => (
              <button
                key={pack.id}
                type="button"
                onClick={() => setActivePack(pack.id)}
                className={`h-8 px-2.5 rounded-lg text-xs font-medium shrink-0 inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  activePack === pack.id
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{pack.badgeEmoji}</span>
                <span>{pack.title}</span>
              </button>
            ))}
          </div>

          <div className="max-h-56 overflow-y-auto space-y-3 pr-1">
            {!normalizedQuery && activePack === 'all' && recentStickerDefs.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold text-slate-400 mb-1.5">Recently Sent</p>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                  {recentStickerDefs.map((st) => (
                    <motion.button
                      key={`recent-stk-${st.id}`}
                      type="button"
                      whileHover={animateRich ? { scale: 1.07, y: -2 } : undefined}
                      whileTap={animateRich ? { scale: 0.92 } : undefined}
                      onClick={() => {
                        setRecentStickerIds(recordRecentStickerId(st.id));
                        onSelectSticker?.(st);
                      }}
                      title={st.label}
                      className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex flex-col items-center justify-center cursor-pointer"
                    >
                      <StickerGraphic stickerId={st.id} size="md" labelFallback={st.caption} />
                    </motion.button>
                  ))}
                </div>
              </div>
            )}

            {filteredStickers.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-5 text-center">
                No matching stickers found.
              </p>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {filteredStickers.map((st) => (
                  <motion.button
                    key={st.id}
                    type="button"
                    whileHover={animateRich ? { scale: 1.07, y: -2 } : undefined}
                    whileTap={animateRich ? { scale: 0.92 } : undefined}
                    onClick={() => {
                      setRecentStickerIds(recordRecentStickerId(st.id));
                      onSelectSticker?.(st);
                    }}
                    title={st.label}
                    className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex flex-col items-center justify-center gap-1 cursor-pointer"
                  >
                    <StickerGraphic stickerId={st.id} size="md" labelFallback={st.caption} />
                  </motion.button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
