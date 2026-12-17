import React, { useState } from 'react';
import { getGifById, type GifDefinition } from '../lib/animatedGifs';
import type { GifMessageMeta } from '../types/chat';

interface AnimatedGifCardProps {
  gif: GifMessageMeta;
  size?: 'picker' | 'bubble' | 'lightbox';
  animated?: boolean;
  onReplayClick?: () => void;
}

function renderSceneVisual(sceneType: GifDefinition['sceneType'], animated: boolean): React.ReactNode {
  switch (sceneType) {
    case 'hearts':
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-emoji-heartbeat' : ''}`}
          >
            ❤️
          </span>
          <span
            aria-hidden="true"
            className={`absolute -top-1 left-3 text-lg ${animated ? 'clearline-gif-float-up' : ''}`}
          >
            💖
          </span>
          <span
            aria-hidden="true"
            className={`absolute bottom-1 right-3 text-lg ${animated ? 'clearline-gif-float-up' : ''}`}
            style={animated ? { animationDelay: '0.6s' } : undefined}
          >
            💕
          </span>
        </div>
      );
    case 'kiss':
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-gif-kiss' : ''}`}
          >
            😘
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-1 right-4 text-xl ${animated ? 'clearline-emoji-heartbeat' : ''}`}
          >
            💋
          </span>
          <span
            aria-hidden="true"
            className={`absolute bottom-1 left-4 text-base ${animated ? 'clearline-gif-float-up' : ''}`}
          >
            💞
          </span>
        </div>
      );
    case 'hug':
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-emoji-heartbeat' : ''}`}
          >
            🤗
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-1 right-3 text-lg ${animated ? 'clearline-gif-float-up' : ''}`}
          >
            🧡
          </span>
        </div>
      );
    case 'dino':
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-gif-hop' : ''}`}
          >
            🦖
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-1 left-4 text-lg ${animated ? 'clearline-emoji-celebrate' : ''}`}
          >
            🌟
          </span>
          <span
            aria-hidden="true"
            className={`absolute bottom-1 right-4 text-lg ${animated ? 'clearline-emoji-celebrate' : ''}`}
          >
            🎵
          </span>
        </div>
      );
    case 'rainbow':
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-gif-hop' : ''}`}
          >
            🦄
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-0 right-3 text-2xl ${animated ? 'clearline-sticker-twinkle' : ''}`}
          >
            🌈
          </span>
          <span
            aria-hidden="true"
            className={`absolute bottom-1 left-3 text-base ${animated ? 'clearline-sticker-twinkle' : ''}`}
          >
            ✨
          </span>
        </div>
      );
    case 'rocket':
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-sticker-rocket' : ''}`}
          >
            🚀
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-1 left-4 text-lg ${animated ? 'clearline-sticker-twinkle' : ''}`}
          >
            🪐
          </span>
          <span
            aria-hidden="true"
            className={`absolute bottom-1 right-4 text-lg ${animated ? 'clearline-sticker-twinkle' : ''}`}
          >
            ⭐
          </span>
        </div>
      );
    case 'puppy':
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-gif-hop' : ''}`}
          >
            🐶
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-1 right-4 text-lg ${animated ? 'clearline-emoji-heartbeat' : ''}`}
          >
            🐾
          </span>
        </div>
      );
    case 'flame':
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-emoji-flame' : ''}`}
          >
            🔥
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-1 left-4 text-xl ${animated ? 'clearline-emoji-celebrate' : ''}`}
          >
            💯
          </span>
          <span
            aria-hidden="true"
            className={`absolute bottom-1 right-4 text-lg ${animated ? 'clearline-emoji-flame' : ''}`}
          >
            ⚡
          </span>
        </div>
      );
    case 'laugh':
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-emoji-laugh' : ''}`}
          >
            🤣
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-1 right-4 text-lg ${animated ? 'clearline-emoji-laugh' : ''}`}
          >
            😂
          </span>
        </div>
      );
    case 'music':
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-gif-hop' : ''}`}
          >
            🎧
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-1 left-4 text-lg ${animated ? 'clearline-gif-float-up' : ''}`}
          >
            🎶
          </span>
          <span
            aria-hidden="true"
            className={`absolute bottom-1 right-4 text-lg ${animated ? 'clearline-gif-float-up' : ''}`}
            style={animated ? { animationDelay: '0.5s' } : undefined}
          >
            🎵
          </span>
        </div>
      );
    case 'coffee':
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-sticker-wave' : ''}`}
          >
            ☕
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-0 right-5 text-lg ${animated ? 'clearline-gif-float-up' : ''}`}
          >
            ✨
          </span>
        </div>
      );
    case 'focus':
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-emoji-bounce' : ''}`}
          >
            💼
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-1 right-4 text-xl ${animated ? 'clearline-sticker-twinkle' : ''}`}
          >
            ⚡
          </span>
        </div>
      );
    case 'confetti':
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-emoji-celebrate' : ''}`}
          >
            🎉
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-1 left-4 text-lg ${animated ? 'clearline-gif-confetti' : ''}`}
          >
            🎊
          </span>
          <span
            aria-hidden="true"
            className={`absolute bottom-1 right-4 text-lg ${animated ? 'clearline-gif-confetti' : ''}`}
            style={animated ? { animationDelay: '0.4s' } : undefined}
          >
            🥳
          </span>
        </div>
      );
    case 'trophy':
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-gif-hop' : ''}`}
          >
            🏆
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-1 left-4 text-lg ${animated ? 'clearline-sticker-twinkle' : ''}`}
          >
            🥇
          </span>
        </div>
      );
    case 'moon':
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-sticker-float' : ''}`}
          >
            🌙
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-1 right-4 text-lg ${animated ? 'clearline-sticker-twinkle' : ''}`}
          >
            ✨
          </span>
          <span
            aria-hidden="true"
            className={`absolute bottom-1 left-4 text-base ${animated ? 'clearline-sticker-twinkle' : ''}`}
          >
            💤
          </span>
        </div>
      );
    case 'sparkle':
    default:
      return (
        <div className="relative flex items-center justify-center h-full w-full">
          <span
            aria-hidden="true"
            className={`text-4xl sm:text-5xl drop-shadow-md ${animated ? 'clearline-sticker-twinkle' : ''}`}
          >
            ✨
          </span>
          <span
            aria-hidden="true"
            className={`absolute top-1 right-4 text-xl ${animated ? 'clearline-emoji-celebrate' : ''}`}
          >
            🌟
          </span>
        </div>
      );
  }
}

export const AnimatedGifCard: React.FC<AnimatedGifCardProps> = ({
  gif,
  size = 'bubble',
  animated = true,
  onReplayClick,
}) => {
  const [replaySeq, setReplaySeq] = useState(0);
  const def = getGifById(gif.id);
  const paletteFrom = def?.paletteFrom || '#0f172a';
  const paletteVia = def?.paletteVia || '#0d9488';
  const paletteTo = def?.paletteTo || '#10b981';
  const sceneType = def?.sceneType || 'sparkle';
  const title = gif.title || def?.title || 'Animated GIF';
  const subtitle = def?.subtitle || 'Tap to replay';

  const containerDimensions =
    size === 'picker'
      ? 'h-24 w-full rounded-xl'
      : size === 'lightbox'
      ? 'h-64 w-80 max-w-full rounded-3xl'
      : 'w-56 sm:w-64 h-36 rounded-2xl';

  return (
    <div
      key={replaySeq}
      onClick={() => {
        setReplaySeq((n) => n + 1);
        onReplayClick?.();
      }}
      role="img"
      aria-label={`${title} animated GIF`}
      style={{
        backgroundImage: `linear-gradient(135deg, ${paletteFrom}, ${paletteVia}, ${paletteTo})`,
      }}
      className={`relative overflow-hidden select-none shadow-md cursor-pointer border border-white/20 ${containerDimensions} ${
        animated ? 'clearline-anim-gradient-fast clearline-sticker-pop-in' : ''
      }`}
    >
      {/* Subtle Shimmer Sweep */}
      {animated && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-white/20 to-transparent clearline-anim-shimmer"
        />
      )}

      {/* Corner GIF Badge */}
      <span className="absolute top-1.5 left-1.5 z-10 rounded-md bg-black/55 backdrop-blur-xs px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-white border border-white/15">
        GIF
      </span>

      {/* Animated Center Artwork */}
      <div className="h-[68%] w-full flex items-center justify-center px-3 pt-2">
        {renderSceneVisual(sceneType, animated)}
      </div>

      {/* Caption Bar */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/45 to-transparent px-2.5 pb-1.5 pt-2 text-left">
        <p className="text-[11px] sm:text-xs font-extrabold text-white truncate leading-tight">
          {title}
        </p>
        {size !== 'picker' && (
          <p className="text-[10px] text-white/80 truncate leading-tight">{subtitle}</p>
        )}
      </div>
    </div>
  );
};
