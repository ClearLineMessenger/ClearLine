import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  Delete,
  Film,
  Pin,
  Search,
  Smile,
  Sparkles,
  Star,
  Sticker,
  X,
} from 'lucide-react';
import {
  STICKER_CATALOG,
  STICKER_PACKS,
  getEmojiAnimationClass,
  getFavoriteStickerIds,
  getRecentStickerIds,
  recordRecentStickerId,
  toggleFavoriteStickerId,
  type StickerDefinition,
  type StickerPack,
} from '../lib/stickers';
import {
  GIF_CATEGORIES,
  GIF_CATALOG,
  getRecentGifIds,
  recordRecentGifId,
  type GifCategoryId,
  type GifDefinition,
} from '../lib/animatedGifs';
import { StickerGraphic } from './StickerGraphic';
import { AnimatedGifCard } from './AnimatedGifCard';

export const QUICK_REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉'];

export const REACTION_CATEGORIES: { label: string; emojis: string[] }[] = [
  {
    label: 'Favorites',
    emojis: ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉'],
  },
  {
    label: 'Couples & Love',
    emojis: ['😍', '🥰', '😘', '💖', '💞', '💋', '🫶', '🌹', '🫂', '💌'],
  },
  {
    label: 'Kids & Play',
    emojis: ['🦄', '🦖', '🐶', '🌈', '🎈', '🍦', '⭐', '🐣', '🛸', '🧸'],
  },
  {
    label: 'Youth & Hype',
    emojis: ['🤣', '🤩', '😎', '🤯', '🎧', '👑', '⚡', '💯', '🚀', '🥳'],
  },
  {
    label: 'Adults & Work',
    emojis: ['🤝', '💪', '🫡', '👌', '☕', '💼', '📅', '✅', '🥂', '🌴'],
  },
  {
    label: 'Moods & Care',
    emojis: ['😱', '😭', '🥺', '🤔', '😅', '😴', '🤗', '✨', '👏', '🙌'],
  },
];

export type AnimatedComboCategory = 'love' | 'moods' | 'work' | 'party';

export const ANIMATED_QUICK_COMBOS: Array<{
  value: string;
  label: string;
  keywords: string;
  cat: AnimatedComboCategory;
}> = [
  { value: '❤️', label: 'Beating Heart', keywords: 'heart love couple', cat: 'love' },
  { value: '🫶', label: 'Heart Hands', keywords: 'love care thanks couple', cat: 'love' },
  { value: '😘', label: 'Sweet Kiss', keywords: 'kiss lover couple romance', cat: 'love' },
  { value: '😍', label: 'Heart Eyes', keywords: 'love adore couple', cat: 'love' },
  { value: '😂', label: 'Laughing', keywords: 'lol haha funny', cat: 'moods' },
  { value: '🤣', label: 'Crack Up', keywords: 'laugh rofl funny', cat: 'moods' },
  { value: '🔥', label: 'Fire', keywords: 'hot lit flame youth', cat: 'party' },
  { value: '🥳', label: 'Party Face', keywords: 'celebrate birthday', cat: 'party' },
  { value: '🎉', label: 'Confetti', keywords: 'party congrats yay', cat: 'party' },
  { value: '💯', label: '100 Percent', keywords: 'win perfect agree', cat: 'party' },
  { value: '👍', label: 'Thumbs Up', keywords: 'ok yes good', cat: 'work' },
  { value: '🙏', label: 'Thank You', keywords: 'please pray thanks', cat: 'work' },
  { value: '🤝', label: 'Agreed', keywords: 'adult work deal handshake', cat: 'work' },
  { value: '✅', label: 'Done!', keywords: 'check approved yes ok work', cat: 'work' },
  { value: '☕', label: 'Coffee Break', keywords: 'adult work morning coffee', cat: 'work' },
  { value: '💻', label: 'Working', keywords: 'laptop busy work tech', cat: 'work' },
  { value: '🚗', label: 'On My Way', keywords: 'omw car driving coming', cat: 'work' },
  { value: '📞', label: 'Call Me', keywords: 'phone ring call talk', cat: 'work' },
  { value: '🎧', label: 'Vibing', keywords: 'music headphones youth chill', cat: 'moods' },
  { value: '👑', label: 'Iconic', keywords: 'crown queen king youth', cat: 'party' },
  { value: '🤩', label: 'Starstruck', keywords: 'wow amazed hype', cat: 'moods' },
  { value: '🤯', label: 'Mind Blown', keywords: 'whoa shock', cat: 'moods' },
  { value: '🥺', label: 'Please!', keywords: 'puppy eyes cute please', cat: 'moods' },
  { value: '😭', label: 'Big Cry', keywords: 'sad tears', cat: 'moods' },
  { value: '😴', label: 'Goodnight', keywords: 'sleepy tired night', cat: 'moods' },
  { value: '🚀', label: 'Rocket Launch', keywords: 'go ship fast kids', cat: 'party' },
  { value: '👏', label: 'Applause', keywords: 'clap bravo', cat: 'party' },
  { value: '💪', label: 'Strong', keywords: 'gym power motivate', cat: 'work' },
  { value: '🦄', label: 'Magic Unicorn', keywords: 'kids child unicorn rainbow', cat: 'party' },
  { value: '🦖', label: 'Happy Dino', keywords: 'kids child dinosaur play', cat: 'party' },
  { value: '🐶', label: 'Cute Puppy', keywords: 'kids puppy dog pet', cat: 'love' },
  { value: '💚', label: 'Green Heart', keywords: 'clearline love', cat: 'love' },
  { value: '❤️🥰', label: 'Big Love', keywords: 'love sweet care couple', cat: 'love' },
  { value: '💞💋', label: 'Forever Kiss', keywords: 'couple lover kiss romance', cat: 'love' },
  { value: '😂🤣', label: 'Too Funny', keywords: 'laugh funny lol', cat: 'moods' },
  { value: '🔥💯', label: 'On Fire', keywords: 'lit epic win youth', cat: 'party' },
  { value: '🎉🥳', label: 'Celebrate!', keywords: 'party congrats yay', cat: 'party' },
  { value: '🥂✨', label: 'Cheers!', keywords: 'toast celebrate night', cat: 'party' },
  { value: '🌈🦄', label: 'Kids Magic', keywords: 'kids rainbow unicorn fun', cat: 'party' },
  { value: '✨🌟', label: 'Sparkle', keywords: 'shine magic star', cat: 'moods' },
  { value: '😴💤', label: 'Sleepy', keywords: 'goodnight tired', cat: 'moods' },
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
      { char: '😄', name: 'smile joy happy' },
      { char: '😂', name: 'laugh joy lol' },
      { char: '🤣', name: 'rofl haha funny' },
      { char: '😊', name: 'blush warm smile' },
      { char: '😇', name: 'angel innocent' },
      { char: '😉', name: 'wink flirt' },
      { char: '😍', name: 'heart eyes love' },
      { char: '🥰', name: 'adore love hearts' },
      { char: '😘', name: 'kiss blow love' },
      { char: '😋', name: 'yum tasty tongue' },
      { char: '😜', name: 'crazy wink tongue' },
      { char: '🤪', name: 'zany silly goofy' },
      { char: '😎', name: 'cool sunglasses' },
      { char: '🤩', name: 'star struck wow' },
      { char: '🥳', name: 'party celebrate' },
      { char: '😏', name: 'smirk sly' },
      { char: '😌', name: 'relieved calm' },
      { char: '🤗', name: 'hug warm' },
      { char: '😅', name: 'sweat oops awkward' },
    ],
  },
  {
    id: 'moods',
    label: 'Moods',
    icon: '🤯',
    items: [
      { char: '🤔', name: 'think hmm wonder' },
      { char: '😮', name: 'surprised wow' },
      { char: '😲', name: 'astonished shock' },
      { char: '🤯', name: 'mind blown shock' },
      { char: '🥺', name: 'pleading puppy eyes sorry' },
      { char: '😢', name: 'cry sad tear' },
      { char: '😭', name: 'sob crying' },
      { char: '😤', name: 'huff proud angry' },
      { char: '😡', name: 'angry mad' },
      { char: '😱', name: 'scream fear omg' },
      { char: '😴', name: 'sleep tired night' },
      { char: '🫠', name: 'melting hot awkward' },
      { char: '🙄', name: 'eye roll whatever' },
      { char: '😬', name: 'grimace yikes' },
      { char: '🤐', name: 'zip secret quiet' },
      { char: '🤧', name: 'sneeze tissue sick' },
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
      { char: '👏', name: 'clap applause bravo' },
      { char: '🙌', name: 'hands celebrate hooray' },
      { char: '🫶', name: 'heart hands love' },
      { char: '🤝', name: 'handshake deal agree' },
      { char: '👋', name: 'wave hi hello bye' },
      { char: '✌️', name: 'peace victory' },
      { char: '🤞', name: 'crossed fingers luck' },
      { char: '👌', name: 'ok perfect' },
      { char: '🤙', name: 'call me hang loose' },
      { char: '💪', name: 'strong muscle gym' },
      { char: '🫡', name: 'salute respect' },
      { char: '☝️', name: 'point up idea' },
      { char: '✍️', name: 'write note' },
    ],
  },
  {
    id: 'hearts',
    label: 'Hearts',
    icon: '💚',
    items: [
      { char: '❤️', name: 'red heart love' },
      { char: '💚', name: 'green heart clearline' },
      { char: '🩵', name: 'light blue heart' },
      { char: '💙', name: 'blue heart' },
      { char: '💜', name: 'purple heart' },
      { char: '🩷', name: 'pink heart' },
      { char: '💖', name: 'sparkling heart' },
      { char: '💗', name: 'growing heart' },
      { char: '💓', name: 'beating heart' },
      { char: '💞', name: 'revolving hearts' },
      { char: '🤍', name: 'white heart' },
      { char: '💔', name: 'broken heart' },
    ],
  },
  {
    id: 'celebrate',
    label: 'Party & Fire',
    icon: '🎉',
    items: [
      { char: '🔥', name: 'fire hot lit' },
      { char: '✨', name: 'sparkles shine magic' },
      { char: '💯', name: 'hundred perfect win' },
      { char: '🎉', name: 'party popper confetti' },
      { char: '🎊', name: 'confetti celebration' },
      { char: '🏆', name: 'trophy winner champion' },
      { char: '🥇', name: 'gold medal first' },
      { char: '👑', name: 'crown king queen' },
      { char: '⚡', name: 'lightning energy fast' },
      { char: '💥', name: 'boom explosion' },
      { char: '🚀', name: 'rocket launch go' },
      { char: '🎈', name: 'balloon party' },
      { char: '🎁', name: 'gift present' },
      { char: '🎶', name: 'music notes song' },
    ],
  },
  {
    id: 'animals',
    label: 'Cute & Nature',
    icon: '🐱',
    items: [
      { char: '🐱', name: 'cat cute meow' },
      { char: '🐶', name: 'dog puppy cute' },
      { char: '🐻', name: 'bear hug cute' },
      { char: '🦊', name: 'fox clever' },
      { char: '🐸', name: 'frog ribbit chill' },
      { char: '🦋', name: 'butterfly pretty' },
      { char: '🌸', name: 'cherry blossom flower' },
      { char: '🌹', name: 'rose flower love' },
      { char: '💐', name: 'flowers bouquet gift' },
      { char: '🍀', name: 'four leaf clover luck' },
      { char: '🌟', name: 'star bright' },
      { char: '☀️', name: 'sun morning weather' },
      { char: '🌙', name: 'moon night' },
      { char: '🌈', name: 'rainbow hope' },
    ],
  },
  {
    id: 'couples',
    label: 'Couples & Love',
    icon: '💞',
    items: [
      { char: '💑', name: 'couple love date' },
      { char: '💋', name: 'kiss lips romance' },
      { char: '🫂', name: 'hug embrace cuddle' },
      { char: '💌', name: 'love letter romance' },
      { char: '💐', name: 'flowers bouquet gift' },
      { char: '🌹', name: 'rose flower valentine' },
      { char: '💍', name: 'ring promise engaged' },
      { char: '🥂', name: 'cheers toast date night' },
      { char: '🫶', name: 'heart hands love' },
      { char: '😘', name: 'blow kiss sweet' },
      { char: '🥰', name: 'adore crush blush' },
      { char: '😍', name: 'heart eyes adore' },
    ],
  },
  {
    id: 'kids',
    label: 'Kids & Fun',
    icon: '🧸',
    items: [
      { char: '🧸', name: 'teddy bear toy kids' },
      { char: '🦄', name: 'unicorn magic kids' },
      { char: '🦖', name: 'dinosaur dino kids' },
      { char: '🌈', name: 'rainbow bright kids' },
      { char: '🎈', name: 'balloon party kids' },
      { char: '🍭', name: 'lollipop candy kids' },
      { char: '🍦', name: 'ice cream sweet kids' },
      { char: '🐶', name: 'puppy dog pet kids' },
      { char: '🐣', name: 'chick cute kids' },
      { char: '🚀', name: 'rocket space kids' },
      { char: '🛸', name: 'ufo space toy kids' },
      { char: '🎨', name: 'paint art draw kids' },
    ],
  },
  {
    id: 'adults',
    label: 'Adults & Work',
    icon: '💼',
    items: [
      { char: '💼', name: 'briefcase work office adult' },
      { char: '💻', name: 'laptop work tech adult' },
      { char: '☕', name: 'coffee morning work adult' },
      { char: '📅', name: 'calendar schedule meeting adult' },
      { char: '✅', name: 'check done approved adult' },
      { char: '🤝', name: 'handshake deal agree adult' },
      { char: '📞', name: 'phone call work adult' },
      { char: '✈️', name: 'flight travel work trip adult' },
      { char: '🌴', name: 'vacation weekend relax adult' },
      { char: '🏡', name: 'home house family adult' },
      { char: '🧘', name: 'calm relax focus adult' },
      { char: '🍷', name: 'wine dinner evening adult' },
    ],
  },
  {
    id: 'life',
    label: 'Food & World',
    icon: '☕',
    items: [
      { char: '☕', name: 'coffee morning cafe' },
      { char: '🍵', name: 'tea green match' },
      { char: '🍕', name: 'pizza food dinner' },
      { char: '🍔', name: 'burger lunch' },
      { char: '🌮', name: 'taco food' },
      { char: '🍰', name: 'cake dessert' },
      { char: '🎂', name: 'cake birthday' },
      { char: '🍦', name: 'ice cream sweet' },
      { char: '🍿', name: 'popcorn movie' },
      { char: '🥂', name: 'cheers toast celebrate' },
      { char: '📍', name: 'pin location map' },
      { char: '📞', name: 'phone call' },
      { char: '🔒', name: 'lock security privacy' },
      { char: '✈️', name: 'plane travel trip' },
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
      return parsed.filter((e): e is string => typeof e === 'string').slice(0, 14);
    }
  } catch {
    // Fallback
  }
  return ['👍', '❤️', '😂', '🙏', '🔥', '🎉'];
}

export function recordRecentEmoji(emoji: string): string[] {
  if (typeof window === 'undefined' || !emoji) return [];
  const next = [emoji, ...getRecentEmojis().filter((e) => e !== emoji)].slice(0, 14);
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
        { dx: -24, dy: -40, rotate: -24, scale: 0.95 },
        { dx: 0, dy: -54, rotate: 6, scale: 1.24 },
        { dx: 24, dy: -38, rotate: 24, scale: 0.95 },
        { dx: -12, dy: -28, rotate: -10, scale: 0.8 },
        { dx: 12, dy: -24, rotate: 14, scale: 0.78 },
      ];
      const nextParticles: ParticleItem[] = offsets.map((cfg, idx) => ({
        id: `rxp_${batch}_${idx}_${now}`,
        emoji,
        ...cfg,
      }));
      setParticles((prev) => [...prev.slice(-8), ...nextParticles]);
      window.setTimeout(() => {
        setParticles((prev) =>
          prev.filter((p) => !nextParticles.some((np) => np.id === p.id))
        );
      }, 680);
    }
    window.setTimeout(() => {
      setBurstingEmoji((curr) => (curr === emoji ? null : curr));
    }, 480);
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
                transition={{ duration: 0.65, ease: 'easeOut' }}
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
        className={`flex flex-wrap items-center gap-1 ${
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
                initial={animateRich ? { scale: 0.5, opacity: 0, y: 4 } : false}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={animateRich ? { scale: 0.45, opacity: 0 } : undefined}
                whileHover={animateRich ? { scale: 1.12, y: -1.5 } : undefined}
                whileTap={animateRich ? { scale: 0.85 } : undefined}
                transition={{ type: 'spring', stiffness: 480, damping: 24 }}
                aria-label={`Toggle ${emoji} reaction (${uids.length})`}
                aria-pressed={reactedByMe}
                title={reactedByMe ? `Tap to remove ${emoji}` : `Tap to react with ${emoji}`}
                className={`${
                  compact ? 'min-h-[26px] px-2 text-xs' : 'min-h-[30px] px-2.5 text-xs'
                } inline-flex items-center gap-1 rounded-full border transition-colors cursor-pointer disabled:opacity-60 ${
                  reactedByMe
                    ? 'border-[#00A884]/70 bg-[#E7FCEB] dark:bg-[#005C4B]/90 text-[#008069] dark:text-[#D9FDD3] font-semibold shadow-sm'
                    : 'border-slate-200/90 dark:border-slate-700 bg-white/95 dark:bg-[#202C33]/95 text-slate-700 dark:text-slate-200 hover:border-[#00A884]/50 shadow-xs'
                }`}
              >
                <motion.span
                  animate={
                    animateRich && isBurst
                      ? { scale: [1, 1.65, 0.9, 1.15, 1], rotate: [0, -16, 16, -6, 0] }
                      : { scale: 1, rotate: 0 }
                  }
                  transition={{ duration: 0.46 }}
                  className={`inline-block leading-none text-sm select-none ${
                    animateRich && reactedByMe ? getEmojiAnimationClass(emoji) : ''
                  }`}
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
              whileHover={
                animateRich ? { scale: 1.28, y: -3, rotate: idx % 2 === 0 ? -8 : 8 } : undefined
              }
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

interface MessageReactionBurstProps {
  visible: boolean;
  emoji?: string;
  burstKey?: number | string;
}

const BURST_PARTICLE_ANGLES = [
  { x: -34, y: -28, r: -22, s: 0.72 },
  { x: 34, y: -26, r: 22, s: 0.72 },
  { x: -26, y: 24, r: -14, s: 0.65 },
  { x: 26, y: 22, r: 16, s: 0.65 },
  { x: 0, y: -40, r: 8, s: 0.78 },
];

export const MessageReactionBurst: React.FC<MessageReactionBurstProps> = ({
  visible,
  emoji = '❤️',
  burstKey = 'burst',
}) => {
  const prefersReduced = useReducedMotion();
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key={`${burstKey}-${emoji}`}
          initial={prefersReduced ? { opacity: 0.9 } : { opacity: 0, scale: 0.4, rotate: -14 }}
          animate={
            prefersReduced
              ? { opacity: [0.9, 1, 0] }
              : {
                  opacity: [0, 1, 1, 0],
                  scale: [0.45, 1.5, 1.18, 0.9],
                  rotate: [-14, 10, -4, 0],
                }
          }
          exit={{ opacity: 0 }}
          transition={{ duration: 0.74, ease: 'easeOut' }}
          className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
        >
          {!prefersReduced &&
            BURST_PARTICLE_ANGLES.map((cfg, idx) => (
              <motion.span
                key={idx}
                initial={{ opacity: 0.95, x: 0, y: 0, scale: 0.35, rotate: 0 }}
                animate={{
                  opacity: [0.95, 1, 0],
                  x: cfg.x,
                  y: cfg.y,
                  scale: [0.45, cfg.s, 0.5],
                  rotate: cfg.r,
                }}
                transition={{ duration: 0.68, ease: 'easeOut' }}
                className="absolute text-xl select-none drop-shadow-sm"
              >
                {emoji}
              </motion.span>
            ))}
          <span className="text-5xl drop-shadow-lg select-none">{emoji}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export const DoubleTapHeartBurst = MessageReactionBurst;

interface AnimatedSoloEmojisProps {
  emojis: string[];
  animated?: boolean;
  align?: 'start' | 'end';
}

export const AnimatedSoloEmojis: React.FC<AnimatedSoloEmojisProps> = ({
  emojis,
  animated = true,
  align = 'start',
}) => {
  const prefersReduced = useReducedMotion();
  const canAnimate = animated && !prefersReduced;
  const [replayCount, setReplayCount] = useState(0);
  const single = emojis.length === 1;

  return (
    <div
      key={replayCount}
      onClick={
        canAnimate
          ? () => {
              setReplayCount((c) => c + 1);
            }
          : undefined
      }
      title={canAnimate ? 'Tap to replay animation' : undefined}
      className={`inline-flex items-center gap-1.5 py-0.5 select-none ${
        align === 'end' ? 'justify-end' : 'justify-start'
      }`}
    >
      {emojis.map((em, idx) => (
        <motion.span
          key={`${em}-${idx}`}
          initial={canAnimate ? { scale: 0.55, opacity: 0, y: 6 } : false}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{
            type: 'spring',
            stiffness: 420,
            damping: 18,
            delay: canAnimate ? idx * 0.05 : 0,
          }}
          whileTap={canAnimate ? { scale: 1.25 } : undefined}
          style={canAnimate ? { animationDelay: `${idx * 140}ms` } : undefined}
          className={`leading-none drop-shadow-sm ${
            single ? 'text-[52px] sm:text-[58px]' : 'text-[38px] sm:text-[42px]'
          } ${canAnimate ? getEmojiAnimationClass(em) : ''}`}
        >
          {em}
        </motion.span>
      ))}
    </div>
  );
};

interface EmojiAndStickerPickerProps {
  initialTab?: 'emoji' | 'animated' | 'stickers' | 'gifs';
  allowStickers?: boolean;
  animationsEnabled?: boolean;
  keepOpen?: boolean;
  onToggleKeepOpen?: (next: boolean) => void;
  onSelectEmoji: (emoji: string) => void;
  onBackspace?: () => void;
  onSendAnimatedEmoji?: (emoji: string) => void | Promise<void>;
  onSelectSticker?: (sticker: StickerDefinition) => void;
  onSelectGif?: (gif: GifDefinition) => void;
  onClose?: () => void;
}

export const EmojiAndStickerPicker: React.FC<EmojiAndStickerPickerProps> = ({
  initialTab = 'emoji',
  allowStickers = true,
  animationsEnabled = true,
  keepOpen = true,
  onToggleKeepOpen,
  onSelectEmoji,
  onBackspace,
  onSendAnimatedEmoji,
  onSelectSticker,
  onSelectGif,
  onClose,
}) => {
  const prefersReduced = useReducedMotion();
  const animateRich = animationsEnabled && !prefersReduced;
  const [activeTab, setActiveTab] = useState<'emoji' | 'animated' | 'stickers' | 'gifs'>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [activeAnimatedCat, setActiveAnimatedCat] = useState<'all' | AnimatedComboCategory>('all');
  const [activePack, setActivePack] = useState<'all' | 'favorites' | StickerPack['id']>('all');
  const [activeGifCat, setActiveGifCat] = useState<'all' | GifCategoryId>('all');
  const [justSentKey, setJustSentKey] = useState<string | null>(null);
  const justSentTimerRef = useRef<number | null>(null);
  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => getRecentEmojis());
  const [recentStickerIds, setRecentStickerIds] = useState<string[]>(() => getRecentStickerIds());
  const [recentGifIds, setRecentGifIds] = useState<string[]>(() => getRecentGifIds());
  const [favoriteStickerIds, setFavoriteStickerIds] = useState<string[]>(() =>
    getFavoriteStickerIds()
  );

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    return () => {
      if (justSentTimerRef.current !== null) {
        window.clearTimeout(justSentTimerRef.current);
      }
    };
  }, []);

  const flashSentBadge = (key: string) => {
    setJustSentKey(key);
    if (justSentTimerRef.current !== null) {
      window.clearTimeout(justSentTimerRef.current);
    }
    justSentTimerRef.current = window.setTimeout(() => {
      setJustSentKey((curr) => (curr === key ? null : curr));
    }, 520);
  };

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

  const filteredAnimatedCombos = useMemo(() => {
    const base =
      activeAnimatedCat === 'all'
        ? ANIMATED_QUICK_COMBOS
        : ANIMATED_QUICK_COMBOS.filter((item) => item.cat === activeAnimatedCat);
    if (!normalizedQuery) return base;
    return base.filter(
      (item) =>
        item.label.toLowerCase().includes(normalizedQuery) ||
        item.keywords.toLowerCase().includes(normalizedQuery) ||
        item.value.includes(normalizedQuery)
    );
  }, [activeAnimatedCat, normalizedQuery]);

  const filteredStickers = useMemo(() => {
    const base =
      activePack === 'all'
        ? STICKER_CATALOG
        : activePack === 'favorites'
        ? STICKER_CATALOG.filter((st) => favoriteStickerIds.includes(st.id))
        : STICKER_CATALOG.filter((st) => st.packId === activePack);
    if (!normalizedQuery) return base;
    return base.filter(
      (st) =>
        st.label.toLowerCase().includes(normalizedQuery) ||
        st.caption.toLowerCase().includes(normalizedQuery) ||
        st.keywords.some((kw) => kw.includes(normalizedQuery))
    );
  }, [activePack, favoriteStickerIds, normalizedQuery]);

  const filteredGifs = useMemo(() => {
    const base =
      activeGifCat === 'all'
        ? GIF_CATALOG
        : GIF_CATALOG.filter((gif) => gif.category === activeGifCat);
    if (!normalizedQuery) return base;
    return base.filter(
      (gif) =>
        gif.title.toLowerCase().includes(normalizedQuery) ||
        gif.subtitle.toLowerCase().includes(normalizedQuery) ||
        gif.keywords.some((kw) => kw.includes(normalizedQuery))
    );
  }, [activeGifCat, normalizedQuery]);

  const recentStickerDefs = useMemo(
    () =>
      recentStickerIds
        .map((id) => STICKER_CATALOG.find((s) => s.id === id))
        .filter((s): s is StickerDefinition => Boolean(s)),
    [recentStickerIds]
  );

  const recentGifDefs = useMemo(
    () =>
      recentGifIds
        .map((id) => GIF_CATALOG.find((g) => g.id === id))
        .filter((g): g is GifDefinition => Boolean(g)),
    [recentGifIds]
  );

  const effectiveTab: 'emoji' | 'animated' | 'stickers' | 'gifs' =
    !allowStickers && (activeTab === 'stickers' || activeTab === 'gifs') ? 'emoji' : activeTab;

  return (
    <div className="mb-2.5 rounded-2xl border border-[#E9EDEF] dark:border-[#2A3942] bg-white dark:bg-[#111B21] overflow-hidden shadow-xl">
      {/* Top Search & Close Bar */}
      <div className="flex items-center gap-2 px-3 pt-3 pb-2 bg-[#F7F8FA] dark:bg-[#182229] border-b border-[#E9EDEF] dark:border-[#222E35]">
        <div className="relative flex-1">
          <Search className="h-3.5 w-3.5 text-[#667781] dark:text-[#8696A0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              effectiveTab === 'gifs'
                ? 'Search animated GIFs...'
                : effectiveTab === 'stickers'
                ? 'Search animated stickers...'
                : effectiveTab === 'animated'
                ? 'Search animated emojis & icons...'
                : 'Search emojis...'
            }
            className="w-full min-h-[38px] pl-8 pr-8 rounded-full bg-white dark:bg-[#202C33] border border-[#E9EDEF] dark:border-[#2A3942] text-xs text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] focus:outline-none focus:ring-2 focus:ring-[#008069]/40"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#667781] hover:text-[#111B21] dark:hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {effectiveTab === 'emoji' && onBackspace && (
          <button
            type="button"
            onClick={onBackspace}
            aria-label="Delete last character"
            title="Backspace"
            className="min-h-[38px] min-w-[38px] rounded-full bg-white dark:bg-[#202C33] border border-[#E9EDEF] dark:border-[#2A3942] flex items-center justify-center text-[#54656F] dark:text-[#AEBAC1] hover:text-[#111B21] dark:hover:text-white cursor-pointer shrink-0 active:scale-90 transition-transform"
          >
            <Delete className="h-4 w-4" />
          </button>
        )}
        {onToggleKeepOpen && (
          <button
            type="button"
            onClick={() => onToggleKeepOpen(!keepOpen)}
            aria-label={keepOpen ? 'Keep tray open while sending is ON' : 'Keep tray open while sending is OFF'}
            title={keepOpen ? 'Rapid send: stays open' : 'Auto-close after send'}
            className={`min-h-[38px] min-w-[38px] rounded-full border flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
              keepOpen
                ? 'bg-[#D8FDD2] dark:bg-[#0A332C] border-[#00A884]/50 text-[#008069] dark:text-[#00A884]'
                : 'bg-white dark:bg-[#202C33] border-[#E9EDEF] dark:border-[#2A3942] text-[#54656F] dark:text-[#AEBAC1]'
            }`}
          >
            <Pin className={`h-3.5 w-3.5 ${keepOpen ? 'fill-current' : ''}`} />
          </button>
        )}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close expression drawer"
            className="min-h-[38px] min-w-[38px] rounded-full bg-white dark:bg-[#202C33] border border-[#E9EDEF] dark:border-[#2A3942] flex items-center justify-center text-[#54656F] dark:text-[#AEBAC1] hover:text-[#111B21] dark:hover:text-white cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="p-3">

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
                    <button
                      key={`rec-${emoji}`}
                      type="button"
                      onClick={() => {
                        setRecentEmojis(recordRecentEmoji(emoji));
                        onSelectEmoji(emoji);
                      }}
                      className="h-9 w-9 flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-lg cursor-pointer transition-transform duration-100 hover:scale-120 active:scale-90"
                    >
                      {emoji}
                    </button>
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
                      <button
                        key={`${cat.id}-${item.char}`}
                        type="button"
                        title={item.name}
                        onClick={() => {
                          setRecentEmojis(recordRecentEmoji(item.char));
                          onSelectEmoji(item.char);
                        }}
                        className="h-9 w-9 flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-lg cursor-pointer transition-transform duration-100 hover:scale-120 active:scale-90"
                      >
                        {item.char}
                      </button>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : effectiveTab === 'animated' ? (
        <div className="space-y-2">
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'love', label: '❤️ Love' },
                { id: 'moods', label: '😂 Moods' },
                { id: 'work', label: '☕ Status' },
                { id: 'party', label: '🥳 Party' },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setActiveAnimatedCat(chip.id)}
                className={`h-8 px-2.5 rounded-lg text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                  activeAnimatedCat === chip.id
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
          <div className="max-h-56 overflow-y-auto pr-1">
            {filteredAnimatedCombos.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-5 text-center">
                No matching animated emoji found.
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {filteredAnimatedCombos.map((item) => {
                  const firstChar = Array.from(item.value)[0] || item.value;
                  const sentFlash = justSentKey === `anim:${item.value}`;
                  return (
                    <motion.button
                      key={item.value}
                      type="button"
                      whileHover={animateRich ? { scale: 1.07, y: -2 } : undefined}
                      whileTap={animateRich ? { scale: 0.9 } : undefined}
                      onClick={() => {
                        setRecentEmojis(recordRecentEmoji(firstChar));
                        flashSentBadge(`anim:${item.value}`);
                        void onSendAnimatedEmoji?.(item.value);
                      }}
                      title={`Tap to send ${item.label} instantly`}
                      className={`min-h-[68px] p-2 rounded-xl border flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                        sentFlash
                          ? 'border-[#00A884] bg-[#D8FDD2]/70 dark:bg-[#0A332C]'
                          : 'border-slate-200/80 dark:border-slate-700/70 bg-slate-50/70 dark:bg-[#101621]/70 hover:border-emerald-500/50 hover:bg-emerald-500/5'
                      }`}
                    >
                      <span
                        className={`text-2xl leading-none select-none ${
                          animateRich ? getEmojiAnimationClass(firstChar) : ''
                        }`}
                      >
                        {item.value}
                      </span>
                      <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-full">
                        {sentFlash ? 'Sent ✓' : item.label}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : effectiveTab === 'gifs' ? (
        <div className="space-y-2.5">
          {/* GIF Category Pills */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setActiveGifCat('all')}
              className={`h-8 px-2.5 rounded-lg text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                activeGifCat === 'all'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              All ({GIF_CATALOG.length})
            </button>
            {GIF_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveGifCat(cat.id)}
                className={`h-8 px-2.5 rounded-lg text-xs font-medium shrink-0 inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  activeGifCat === cat.id
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{cat.badgeEmoji}</span>
                <span>{cat.title}</span>
              </button>
            ))}
          </div>

          <div className="max-h-60 overflow-y-auto space-y-3 pr-1">
            {!normalizedQuery && activeGifCat === 'all' && recentGifDefs.length > 0 && (
              <div>
                <p className="text-[11px] font-semibold text-slate-400 mb-1.5">Recently Sent GIFs</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {recentGifDefs.map((gif) => (
                    <motion.button
                      key={`recent-gif-${gif.id}`}
                      type="button"
                      whileHover={animateRich ? { scale: 1.03, y: -1 } : undefined}
                      whileTap={animateRich ? { scale: 0.96 } : undefined}
                      onClick={() => {
                        setRecentGifIds(recordRecentGifId(gif.id));
                        flashSentBadge(`gif:${gif.id}`);
                        onSelectGif?.(gif);
                      }}
                      title={`Send GIF: ${gif.title}`}
                      className={`cursor-pointer rounded-xl overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                        justSentKey === `gif:${gif.id}` ? 'ring-2 ring-[#00A884]' : ''
                      }`}
                    >
                      <AnimatedGifCard gif={gif} size="picker" animated={animateRich} />
                    </motion.button>
                  ))}
                </div>
              </div>
            )}

            {filteredGifs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-5 text-center">
                No matching animated GIFs found.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {filteredGifs.map((gif) => (
                  <motion.button
                    key={gif.id}
                    type="button"
                    whileHover={animateRich ? { scale: 1.03, y: -1 } : undefined}
                    whileTap={animateRich ? { scale: 0.96 } : undefined}
                    onClick={() => {
                      setRecentGifIds(recordRecentGifId(gif.id));
                      flashSentBadge(`gif:${gif.id}`);
                      onSelectGif?.(gif);
                    }}
                    title={`Send GIF: ${gif.title}`}
                    className={`cursor-pointer rounded-xl overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      justSentKey === `gif:${gif.id}` ? 'ring-2 ring-[#00A884]' : ''
                    }`}
                  >
                    <AnimatedGifCard gif={gif} size="picker" animated={animateRich} />
                  </motion.button>
                ))}
              </div>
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
              All ({STICKER_CATALOG.length})
            </button>
            <button
              type="button"
              onClick={() => setActivePack('favorites')}
              className={`h-8 px-2.5 rounded-lg text-xs font-medium shrink-0 inline-flex items-center gap-1 cursor-pointer transition-colors ${
                activePack === 'favorites'
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Star className="h-3 w-3 text-amber-500 fill-amber-500" />
              <span>Favorites</span>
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
                        flashSentBadge(`stk:${st.id}`);
                        onSelectSticker?.(st);
                      }}
                      title={st.label}
                      className={`p-1.5 rounded-xl flex flex-col items-center justify-center cursor-pointer transition-colors ${
                        justSentKey === `stk:${st.id}`
                          ? 'bg-[#D8FDD2]/70 dark:bg-[#0A332C] ring-1 ring-[#00A884]'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <StickerGraphic
                        stickerId={st.id}
                        size="md"
                        labelFallback={st.caption}
                        animated={animateRich}
                      />
                    </motion.button>
                  ))}
                </div>
              </div>
            )}

            {filteredStickers.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-5 text-center">
                {activePack === 'favorites'
                  ? 'Tap the star icon on any sticker to save it to Favorites.'
                  : 'No matching animated stickers found.'}
              </p>
            ) : (
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                {filteredStickers.map((st) => {
                  const isFav = favoriteStickerIds.includes(st.id);
                  const sentFlash = justSentKey === `stk:${st.id}`;
                  return (
                    <div key={st.id} className="group/stk relative">
                      <motion.button
                        type="button"
                        whileHover={animateRich ? { scale: 1.07, y: -2 } : undefined}
                        whileTap={animateRich ? { scale: 0.92 } : undefined}
                        onClick={() => {
                          setRecentStickerIds(recordRecentStickerId(st.id));
                          flashSentBadge(`stk:${st.id}`);
                          onSelectSticker?.(st);
                        }}
                        title={`${st.label} (Tap to send)`}
                        className={`w-full p-1.5 rounded-xl flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                          sentFlash
                            ? 'bg-[#D8FDD2]/70 dark:bg-[#0A332C] ring-1 ring-[#00A884]'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <StickerGraphic
                          stickerId={st.id}
                          size="md"
                          labelFallback={st.caption}
                          animated={animateRich}
                        />
                      </motion.button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFavoriteStickerIds(toggleFavoriteStickerId(st.id));
                        }}
                        aria-label={isFav ? `Unpin ${st.label}` : `Pin ${st.label} to favorites`}
                        title={isFav ? 'Remove from Favorites' : 'Save to Favorites'}
                        className={`absolute top-0.5 right-0.5 h-5 w-5 rounded-full flex items-center justify-center bg-white/90 dark:bg-slate-900/90 shadow-xs transition-opacity cursor-pointer ${
                          isFav
                            ? 'opacity-100 text-amber-500'
                            : 'opacity-0 group-hover/stk:opacity-100 focus:opacity-100 text-slate-400 hover:text-amber-500'
                        }`}
                      >
                        <Star className={`h-3 w-3 ${isFav ? 'fill-amber-500' : ''}`} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
      </div>

      {/* WhatsApp-style Bottom Unified Switcher: Emoji | Animated | GIF | Stickers */}
      <div className="px-3 py-1.5 bg-[#F7F8FA] dark:bg-[#182229] border-t border-[#E9EDEF] dark:border-[#222E35] flex items-center justify-center gap-1.5 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('emoji')}
          className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
            effectiveTab === 'emoji'
              ? 'bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
              : 'text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/5'
          }`}
        >
          <Smile className="h-4 w-4" />
          <span>Emoji</span>
        </button>
        {onSendAnimatedEmoji && (
          <button
            type="button"
            onClick={() => setActiveTab('animated')}
            className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              effectiveTab === 'animated'
                ? 'bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                : 'text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>Animated</span>
          </button>
        )}
        {allowStickers && onSelectGif && (
          <button
            type="button"
            onClick={() => setActiveTab('gifs')}
            className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              effectiveTab === 'gifs'
                ? 'bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                : 'text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <Film className="h-4 w-4" />
            <span>GIF</span>
          </button>
        )}
        {allowStickers && onSelectSticker && (
          <button
            type="button"
            onClick={() => setActiveTab('stickers')}
            className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
              effectiveTab === 'stickers'
                ? 'bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                : 'text-[#54656F] dark:text-[#AEBAC1] hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            <Sticker className="h-4 w-4" />
            <span>Stickers</span>
          </button>
        )}
      </div>
    </div>
  );
};

