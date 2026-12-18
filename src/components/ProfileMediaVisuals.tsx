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
  className?: string;
  textClassName?: string;
  iconClassName?: string;
  emojiClassName?: string;
  fallbackBgClassName?: string;
}

export const ProfileAvatar: React.FC<ProfileAvatarProps> = ({
  avatarDataUrl,
  photoURL,
  displayName = 'User',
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

  if (appearance.type === 'video' && appearance.videoSrc && !mediaBroken) {
    return (
      <video
        src={appearance.videoSrc}
        aria-label={safeName}
        autoPlay
        loop
        muted
        playsInline
        onError={() => setMediaBroken(true)}
        className={`${className} aspect-square shrink-0 overflow-hidden object-cover object-center bg-slate-900`}
      />
    );
  }

  if (appearance.type === 'image' && appearance.imageSrc && !mediaBroken) {
    return (
      <img
        src={appearance.imageSrc}
        alt={safeName}
        referrerPolicy="no-referrer"
        onError={() => setMediaBroken(true)}
        className={`${className} aspect-square shrink-0 overflow-hidden object-cover object-center`}
      />
    );
  }

  if (appearance.type === 'preset' && appearance.preset) {
    const { preset } = appearance;
    return (
      <div
        aria-label={`${safeName} avatar (${preset.label})`}
        className={`${className} ${preset.bgClass} aspect-square shrink-0 text-white flex items-center justify-center relative overflow-hidden select-none`}
      >
        {preset.isAnimated && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent clearline-anim-shimmer"
          />
        )}
        <span className={`relative z-10 flex items-center justify-center ${preset.isAnimated ? 'clearline-anim-float' : ''}`}>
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
      className={`${className} ${fallbackBgClassName} aspect-square shrink-0 overflow-hidden flex items-center justify-center ${textClassName} select-none`}
    >
      {initials}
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
