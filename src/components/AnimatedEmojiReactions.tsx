import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDown, ChevronUp, Sparkles } from 'lucide-react';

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
        { dx: -18, dy: -36, rotate: -20, scale: 0.9 },
        { dx: 0, dy: -46, rotate: 6, scale: 1.15 },
        { dx: 18, dy: -34, rotate: 22, scale: 0.9 },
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
