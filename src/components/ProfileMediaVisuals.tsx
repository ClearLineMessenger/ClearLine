import React, { useEffect, useState } from 'react';
import {
  Camera,
  Compass,
  Crown,
  Flame,
  Gem,
  Globe,
  Headphones,
  Heart,
  Rocket,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react';
import { resolveActiveProfileFrame } from '../lib/profileFrames';
import {
  AvatarPreset,
  isPresetToken,
  resolveAvatarAppearance,
  resolveCoverVisual,
} from '../lib/profileVisuals';

export const AvatarPresetIcon: React.FC<{
  iconName?: AvatarPreset['iconName'];
  className?: string;
}> = ({ iconName, className = 'h-5 w-5' }) => {
  switch (iconName) {
    case 'compass':
      return <Compass className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'crown':
      return <Crown className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'rocket':
      return <Rocket className={className} />;
    case 'headphones':
      return <Headphones className={className} />;
    case 'globe':
      return <Globe className={className} />;
    case 'heart':
      return <Heart className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'camera':
      return <Camera className={className} />;
    case 'gem':
      return <Gem className={className} />;
    default:
      return <Sparkles className={className} />;
  }
};

export interface ProfileAvatarProps {
  avatarDataUrl?: string | null;
  photoURL?: string | null;
  displayName?: string | null;
  photoFrameId?: string | null;
  photoFrameExpiresAtMs?: number | null;
  showFrame?: boolean;
  showFrameEmblem?: boolean;
  frameNowMs?: number;
  className?: string;
  textClassName?: string;
  iconClassName?: string;
  emojiClassName?: string;
  fallbackBgClassName?: string;
}

function extractRoundedClass(className: string): string {
  const match = className.match(/\brounded-(?:full|3xl|2xl|xl|lg|md|sm|none)\b/);
  return match ? match[0] : 'rounded-full';
}

function inferAvatarScaleTier(className: string): 'tiny' | 'small' | 'medium' | 'large' {
  if (/\b(?:h|w)-(?:5|6|7)\b/.test(className)) return 'tiny';
  if (/\b(?:h|w)-(?:8|9)\b/.test(className)) return 'small';
  if (/\b(?:h|w)-(?:20|24|28|32|36|40|full)\b/.test(className)) return 'large';
  return 'medium';
}

export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({
  avatarDataUrl,
  photoURL,
  displayName = 'User',
  photoFrameId,
  photoFrameExpiresAtMs,
  showFrame = true,
  showFrameEmblem = true,
  frameNowMs,
  className = 'h-10 w-10 rounded-full',
  textClassName = 'text-xs font-bold',
  iconClassName = 'h-5 w-5',
  emojiClassName = 'text-lg leading-none',
  fallbackBgClassName = 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-400',
}) => {
  const [mediaBroken, setMediaBroken] = useState(false);

  useEffect(() => {
    setMediaBroken(false);
  }, [avatarDataUrl, photoURL]);

  const effectiveAvatarDataUrl =
    avatarDataUrl || (photoURL && isPresetToken(photoURL) ? photoURL : null);
  const appearance = resolveAvatarAppearance({
    avatarDataUrl: effectiveAvatarDataUrl,
    photoURL,
  });

  const safeName = (displayName || 'User').trim();
  const initials = safeName ? safeName.slice(0, 2).toUpperCase() : 'U';
  const activeFrame = showFrame
    ? resolveActiveProfileFrame(photoFrameId, photoFrameExpiresAtMs, frameNowMs ?? Date.now())
    : null;
  const radiusClass = extractRoundedClass(className);
  const tier = inferAvatarScaleTier(className);

  const renderInnerContent = () => {
    if (appearance.type === 'video' && appearance.videoSrc && !mediaBroken) {
      return (
        <video
          src={appearance.videoSrc}
          aria-label={safeName}
          autoPlay
          loop
          muted
          playsInline
          disablePictureInPicture
          onError={() => setMediaBroken(true)}
          className="block h-full w-full object-cover object-center bg-slate-900"
        />
      );
    }

    if (appearance.type === 'image' && appearance.imageSrc && !mediaBroken) {
      return (
        <img
          src={appearance.imageSrc}
          alt={safeName}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setMediaBroken(true)}
          className="block h-full w-full object-cover object-center"
        />
      );
    }

    if (appearance.type === 'preset' && appearance.preset) {
      const { preset } = appearance;
      return (
        <div
          aria-label={`${safeName} avatar (${preset.label})`}
          className={`h-full w-full ${preset.bgClass} text-white flex items-center justify-center relative overflow-hidden select-none`}
        >
          {preset.isAnimated && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent clearline-anim-shimmer"
            />
          )}
          <span
            className={`relative z-10 flex items-center justify-center ${
              preset.isAnimated ? 'clearline-anim-float' : ''
            }`}
          >
            {preset.emoji ? (
              <span className={emojiClassName}>{preset.emoji}</span>
            ) : (
              <AvatarPresetIcon iconName={preset.iconName} className={iconClassName} />
            )}
          </span>
        </div>
      );
    }

    return (
      <div
        className={`h-full w-full ${fallbackBgClassName} flex items-center justify-center ${textClassName} select-none`}
      >
        {initials}
      </div>
    );
  };

  if (activeFrame) {
    const outerPadding =
      tier === 'tiny'
        ? 'p-[2px]'
        : tier === 'small'
        ? 'p-[2.5px]'
        : tier === 'large'
        ? 'p-[3.5px]'
        : 'p-[3px]';
    const gapPadding = tier === 'tiny' ? 'p-[1px]' : 'p-[1.5px]';
    const cleanOuterClass = className.replace(/\bborder(?:-[\w/[\]-]+)?\b/g, '').trim();
    const emblemSizeClass =
      tier === 'large'
        ? 'h-6 w-6 text-xs -bottom-0.5 -left-0.5'
        : tier === 'small'
        ? 'h-4 w-4 text-[9px] -bottom-0.5 -left-0.5'
        : 'h-[18px] w-[18px] text-[10px] -bottom-0.5 -left-0.5';

    return (
      <div
        className={`${cleanOuterClass} aspect-square shrink-0 relative inline-flex items-center justify-center select-none`}
        title={activeFrame.label}
      >
        {/* Animated Season / Mood Frame Layer */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 ${radiusClass} ${activeFrame.ringGradientClass} ${activeFrame.glowClass} ${
            activeFrame.animationStyle === 'spin' ? 'clearline-frame-spin' : 'clearline-frame-pulse'
          }`}
        />
        {/* Inner White/Dark Spacer + Clipped Circular Media */}
        <div className={`relative z-10 h-full w-full ${radiusClass} ${outerPadding}`}>
          <div
            className={`h-full w-full ${radiusClass} bg-white dark:bg-[#111B21] ${gapPadding} overflow-hidden`}
          >
            <div className={`h-full w-full ${radiusClass} overflow-hidden relative`}>
              {renderInnerContent()}
            </div>
          </div>
        </div>
        {/* Corner Season / Mood Emblem Badge (bottom-left so bottom-right presence badge stays clear) */}
        {showFrameEmblem && tier !== 'tiny' && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute z-20 ${emblemSizeClass} rounded-full ${activeFrame.badgeBgClass} ring-2 ring-white dark:ring-[#111B21] flex items-center justify-center shadow-sm leading-none`}
          >
            {activeFrame.emoji}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`${className} aspect-square shrink-0 overflow-hidden relative flex items-center justify-center`}
    >
      {renderInnerContent()}
    </div>
  );
};

export interface ProfileCoverBannerProps {
  coverDataUrl?: string | null;
  alt?: string;
  className?: string;
}

export const ProfileCoverBanner: React.FC<ProfileCoverBannerProps> = ({
  coverDataUrl,
  alt = 'Wall cover',
  className = 'h-full w-full',
}) => {
  const [mediaBroken, setMediaBroken] = useState(false);

  useEffect(() => {
    setMediaBroken(false);
  }, [coverDataUrl]);

  const resolved = resolveCoverVisual(coverDataUrl);

  if (resolved.type === 'video' && resolved.videoSrc && !mediaBroken) {
    return (
      <video
        src={resolved.videoSrc}
        aria-label={alt}
        autoPlay
        loop
        muted
        playsInline
        disablePictureInPicture
        onError={() => setMediaBroken(true)}
        className={`${className} object-cover bg-slate-900`}
      />
    );
  }

  if (resolved.type === 'image' && resolved.imageSrc && !mediaBroken) {
    return (
      <img
        src={resolved.imageSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setMediaBroken(true)}
        className={`${className} object-cover`}
      />
    );
  }

  return (
    <div className={`${className} ${resolved.gradientClass} relative overflow-hidden`}>
      {resolved.isAnimated && (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-white/15 blur-2xl clearline-anim-float"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/15 to-transparent clearline-anim-shimmer"
          />
        </>
      )}
    </div>
  );
};
