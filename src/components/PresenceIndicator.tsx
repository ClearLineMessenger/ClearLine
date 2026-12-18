import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Clock, Eye, Mic } from 'lucide-react';
import type { UserPresence } from '../types/chat';

export type IndicatorPresence = UserPresence | 'hidden';

interface AnimatedPresenceBadgeProps {
  presence?: IndicatorPresence;
  isWatching?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  ringClassName?: string;
  showOffline?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AnimatedPresenceBadgeProps['size']>, string> = {
  xs: 'h-2.5 w-2.5',
  sm: 'h-3 w-3',
  md: 'h-3.5 w-3.5',
  lg: 'h-4 w-4',
};

export const AnimatedPresenceBadge: React.FC<AnimatedPresenceBadgeProps> = ({
  presence,
  isWatching = false,
  size = 'sm',
  ringClassName = 'ring-white dark:ring-[#111B21]',
  showOffline = false,
  className = '',
}) => {
  const reducedMotion = useReducedMotion();
  const dim = SIZE_CLASSES[size];

  if (!isWatching && (!presence || presence === 'hidden')) return null;
  if (!isWatching && presence === 'offline' && !showOffline) return null;

  if (isWatching) {
    return (
      <span
        aria-label="Watching live"
        className={`relative inline-flex items-center justify-center rounded-full ${dim} ${className}`}
      >
        {!reducedMotion && (
          <motion.span
            aria-hidden="true"
            animate={{ scale: [1, 1.9], opacity: [0.7, 0] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: 'easeOut' }}
            className="absolute inset-0 rounded-full bg-sky-400"
          />
        )}
        <span
          className={`relative block h-full w-full rounded-full bg-sky-500 ring-2 ${ringClassName}`}
        />
      </span>
    );
  }

  if (presence === 'online') {
    return (
      <span
        aria-label="Online"
        className={`relative inline-flex items-center justify-center rounded-full ${dim} ${className}`}
      >
        {!reducedMotion && (
          <motion.span
            aria-hidden="true"
            animate={{ scale: [1, 1.95], opacity: [0.65, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
            className="absolute inset-0 rounded-full bg-[#25D366]"
          />
        )}
        <span
          className={`relative block h-full w-full rounded-full bg-[#25D366] ring-2 ${ringClassName}`}
        />
      </span>
    );
  }

  if (presence === 'away') {
    return (
      <span
        aria-label="Away"
        className={`relative inline-flex items-center justify-center rounded-full ${dim} ${className}`}
      >
        {!reducedMotion && (
          <motion.span
            aria-hidden="true"
            animate={{ scale: [1, 1.55, 1], opacity: [0.55, 0.15, 0.55] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute inset-0 rounded-full bg-amber-400"
          />
        )}
        <span
          className={`relative block h-full w-full rounded-full bg-amber-400 ring-2 ${ringClassName}`}
        />
      </span>
    );
  }

  return (
    <span
      aria-label="Offline"
      className={`relative inline-flex items-center justify-center rounded-full ${dim} ${className}`}
    >
      <span
        className={`relative block h-full w-full rounded-full bg-slate-400/80 dark:bg-slate-500 ring-2 ${ringClassName}`}
      />
    </span>
  );
};

interface AnimatedPresenceStatusProps {
  presence?: IndicatorPresence;
  statusLabel?: string;
  isTyping?: boolean;
  typingText?: string;
  isRecording?: boolean;
  recordingText?: string;
  watchingText?: string;
  fallbackText?: string;
  className?: string;
}

export const AnimatedPresenceStatus: React.FC<AnimatedPresenceStatusProps> = ({
  presence,
  statusLabel,
  isTyping = false,
  typingText,
  isRecording = false,
  recordingText,
  watchingText,
  fallbackText,
  className = '',
}) => {
  const reducedMotion = useReducedMotion();
  const normalizedLabel = (statusLabel || '').trim();
  const effectiveOnline =
    presence === 'online' || normalizedLabel.toLowerCase() === 'online';
  const effectiveAway =
    presence === 'away' || normalizedLabel.toLowerCase().startsWith('away');

  let stateKey = '';
  let content: React.ReactNode = null;

  if (isRecording && recordingText) {
    stateKey = `rec:${recordingText}`;
    content = (
      <span
        aria-live="polite"
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-[#008069] dark:text-[#00A884] min-w-0 max-w-full ${className}`}
      >
        <Mic className="h-3.5 w-3.5 shrink-0 animate-pulse" />
        <span className="inline-flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
          {[0, 0.15, 0.3].map((delay, idx) => (
            <motion.span
              key={idx}
              animate={reducedMotion ? undefined : { height: ['35%', '100%', '45%'] }}
              transition={{ duration: 0.7, repeat: Infinity, delay, ease: 'easeInOut' }}
              className="w-[2px] rounded-full bg-[#00A884] h-2"
            />
          ))}
        </span>
        <span className="truncate">{recordingText}</span>
      </span>
    );
  } else if (isTyping && typingText) {
    stateKey = `typ:${typingText}`;
    content = (
      <span
        aria-live="polite"
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-[#008069] dark:text-[#00A884] min-w-0 max-w-full ${className}`}
      >
        <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
          {[0, 0.14, 0.28].map((delay, i) => (
            <motion.span
              key={i}
              animate={reducedMotion ? undefined : { y: [0, -3, 0], opacity: [0.45, 1, 0.45] }}
              transition={{ duration: 0.75, repeat: Infinity, delay }}
              className="h-1.5 w-1.5 rounded-full bg-[#00A884]"
            />
          ))}
        </span>
        <span className="truncate">{typingText}</span>
      </span>
    );
  } else if (watchingText) {
    stateKey = `watch:${watchingText}`;
    content = (
      <span
        aria-live="polite"
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-sky-600 dark:text-sky-400 min-w-0 max-w-full ${className}`}
      >
        <motion.span
          aria-hidden="true"
          animate={reducedMotion ? undefined : { scale: [1, 1.18, 1], opacity: [0.8, 1, 0.8] }}
          transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
          className="inline-flex shrink-0"
        >
          <Eye className="h-3.5 w-3.5" />
        </motion.span>
        <span className="truncate">{watchingText}</span>
      </span>
    );
  } else if (effectiveOnline) {
    stateKey = `online:${normalizedLabel || 'online'}`;
    content = (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-[#008069] dark:text-[#00A884] min-w-0 max-w-full ${className}`}
      >
        <span className="relative inline-flex h-2 w-2 shrink-0" aria-hidden="true">
          {!reducedMotion && (
            <motion.span
              animate={{ scale: [1, 2.1], opacity: [0.7, 0] }}
              transition={{ duration: 1.65, repeat: Infinity, ease: 'easeOut' }}
              className="absolute inset-0 rounded-full bg-[#25D366]"
            />
          )}
          <span className="relative h-2 w-2 rounded-full bg-[#25D366]" />
        </span>
        <span className="truncate">{normalizedLabel || 'online'}</span>
      </span>
    );
  } else if (effectiveAway) {
    stateKey = `away:${normalizedLabel || 'away'}`;
    content = (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 min-w-0 max-w-full ${className}`}
      >
        <motion.span
          aria-hidden="true"
          animate={reducedMotion ? undefined : { opacity: [0.55, 1, 0.55] }}
          transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut' }}
          className="h-2 w-2 rounded-full bg-amber-400 shrink-0"
        />
        <span className="truncate">{normalizedLabel || 'away'}</span>
      </span>
    );
  } else if (normalizedLabel) {
    const isLastSeen = normalizedLabel.toLowerCase().startsWith('last seen');
    stateKey = `seen:${normalizedLabel}`;
    content = (
      <span
        className={`inline-flex items-center gap-1.5 text-xs text-[#667781] dark:text-[#8696A0] min-w-0 max-w-full ${className}`}
      >
        {isLastSeen ? (
          <motion.span
            aria-hidden="true"
            animate={reducedMotion ? undefined : { opacity: [0.65, 1, 0.65] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
            className="inline-flex shrink-0 text-[#667781] dark:text-[#8696A0]"
          >
            <Clock className="h-3 w-3" />
          </motion.span>
        ) : (
          <span
            aria-hidden="true"
            className="h-2 w-2 rounded-full bg-slate-400/75 dark:bg-slate-500/80 shrink-0"
          />
        )}
        <span className="truncate">{normalizedLabel}</span>
      </span>
    );
  } else if (fallbackText) {
    stateKey = `fallback:${fallbackText}`;
    content = (
      <span className={`inline-block text-xs text-[#667781] dark:text-[#8696A0] truncate max-w-full ${className}`}>
        {fallbackText}
      </span>
    );
  }

  if (!content) return null;

  return (
    <AnimatePresence mode="wait" initial>
      <motion.span
        key={stateKey}
        initial={reducedMotion ? undefined : { opacity: 0, y: 5 }}
        animate={reducedMotion ? undefined : { opacity: 1, y: 0 }}
        exit={reducedMotion ? undefined : { opacity: 0, y: -5 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="inline-flex items-center min-w-0 max-w-full"
      >
        {content}
      </motion.span>
    </AnimatePresence>
  );
};

interface AnimatedWatchingEyeProps {
  className?: string;
  label?: string;
}

export const AnimatedWatchingEye: React.FC<AnimatedWatchingEyeProps> = ({
  className = 'h-3.5 w-3.5 text-[#25D366]',
  label,
}) => {
  const reducedMotion = useReducedMotion();
  return (
    <span className="inline-flex items-center gap-1.5">
      <motion.span
        aria-hidden="true"
        animate={reducedMotion ? undefined : { scale: [1, 1.16, 1], opacity: [0.78, 1, 0.78] }}
        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        className="inline-flex shrink-0"
      >
        <Eye className={className} />
      </motion.span>
      {label ? <span>{label}</span> : null}
    </span>
  );
};
