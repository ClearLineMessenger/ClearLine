import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  ExternalLink,
  Link2,
  Plus,
  Smile,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import {
  clampFrameDurationDays,
  computeFrameExpiryMs,
  formatFrameRemainingLabel,
  getProfileFrameById,
  inferRemainingDaysFromExpiry,
  MAX_CUSTOM_FRAME_DAYS,
  PROFILE_FRAME_DAY_PRESETS,
  PROFILE_FRAMES,
  type ProfileFrameCategory,
} from '../lib/profileFrames';
import {
  AvatarPreset,
  buildSocialHref,
  FREE_AVATAR_PRESETS,
  getSocialPlatformMeta,
  SOCIAL_PLATFORMS,
  WALL_COVER_PRESETS,
} from '../lib/profileVisuals';
import { AvatarPresetIcon, ProfileAvatar } from './ProfileMediaVisuals';
import type { SocialLinkPlatform, SocialProfileLink } from '../types/chat';

export const AvatarPresetSelector: React.FC<{
  value: string | null;
  onSelect: (id: string) => void;
}> = ({ value, onSelect }) => {
  const [category, setCategory] = useState<AvatarPreset['category']>('animated');
  const filtered = FREE_AVATAR_PRESETS.filter((p) => p.category === category);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Free Profile Pictures &amp; Animated Avatars
        </span>
        <div className="grid grid-cols-4 gap-1 p-0.5 rounded-xl bg-slate-200/80 dark:bg-[#131922]">
          {(
            [
              ['animated', 'Animated'],
              ['emoji', 'Emojis'],
              ['icon', 'Icons'],
              ['picture', 'Pictures'],
            ] as [AvatarPreset['category'], string][]
          ).map(([cat, label]) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                category === cat
                  ? 'bg-white dark:bg-[#1D2735] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
        {filtered.map((preset) => {
          const active = value === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelect(preset.id)}
              title={preset.label}
              aria-label={`Select ${preset.label} profile picture`}
              className={`group relative flex flex-col items-center gap-1 p-1.5 rounded-xl border transition-all cursor-pointer ${
                active
                  ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/40'
                  : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#131922] hover:border-emerald-500/40'
              }`}
            >
              <div
                className={`relative h-11 w-11 rounded-full ${preset.bgClass} text-white flex items-center justify-center overflow-hidden shadow-xs`}
              >
                {preset.isAnimated && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent clearline-anim-shimmer"
                  />
                )}
                {preset.imageSrc ? (
                  <img
                    src={preset.imageSrc}
                    alt={preset.label}
                    className="h-full w-full object-cover"
                  />
                ) : preset.emoji ? (
                  <span
                    className={`relative z-10 text-xl leading-none ${
                      preset.isAnimated ? 'clearline-anim-float' : ''
                    }`}
                  >
                    {preset.emoji}
                  </span>
                ) : (
                  <span
                    className={`relative z-10 ${preset.isAnimated ? 'clearline-anim-float' : ''}`}
                  >
                    <AvatarPresetIcon iconName={preset.iconName} className="h-5 w-5" />
                  </span>
                )}
                {active && (
                  <span className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-emerald-600 text-white flex items-center justify-center ring-2 ring-white dark:ring-[#131922]">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                )}
              </div>
              <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300 truncate w-full text-center">
                {preset.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const ProfileFrameSelector: React.FC<{
  frameId: string | null;
  expiresAtMs: number | null;
  previewAvatarDataUrl?: string | null;
  previewPhotoURL?: string | null;
  previewDisplayName?: string | null;
  onChange: (nextFrameId: string | null, nextExpiresAtMs: number | null) => void;
}> = ({
  frameId,
  expiresAtMs,
  previewAvatarDataUrl,
  previewPhotoURL,
  previewDisplayName = 'You',
  onChange,
}) => {
  const [category, setCategory] = useState<ProfileFrameCategory>(() => {
    const existing = getProfileFrameById(frameId);
    return existing?.category || 'season';
  });
  const [selectedDays, setSelectedDays] = useState<number | null>(() => {
    if (!frameId) return 1;
    return inferRemainingDaysFromExpiry(expiresAtMs) ?? null;
  });
  const [customDayInput, setCustomDayInput] = useState<string>(() => {
    const inferred = frameId ? inferRemainingDaysFromExpiry(expiresAtMs) : 7;
    return inferred ? String(inferred) : '7';
  });

  const activeFrame = getProfileFrameById(frameId);
  const filteredFrames = useMemo(
    () => PROFILE_FRAMES.filter((f) => f.category === category),
    [category]
  );

  const handleSelectFrame = (id: string) => {
    const days = selectedDays;
    onChange(id, computeFrameExpiryMs(days));
  };

  const handleSelectDays = (days: number | null) => {
    setSelectedDays(days);
    if (days !== null) {
      setCustomDayInput(String(days));
    }
    if (frameId) {
      onChange(frameId, computeFrameExpiryMs(days));
    }
  };

  const handleCustomDaysApply = (raw: string) => {
    setCustomDayInput(raw);
    const parsed = parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const clamped = clampFrameDurationDays(parsed);
    setSelectedDays(clamped);
    if (frameId) {
      onChange(frameId, computeFrameExpiryMs(clamped));
    }
  };

  const expirySummary = useMemo(() => {
    if (!activeFrame) return 'No frame selected';
    if (!expiresAtMs) return 'Always active (no expiration)';
    const rem = formatFrameRemainingLabel(expiresAtMs);
    const dateStr = (() => {
      try {
        return new Date(expiresAtMs).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      } catch {
        return '';
      }
    })();
    return `${rem}${dateStr ? ` · Ends ${dateStr}` : ''}`;
  }, [activeFrame, expiresAtMs]);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-[#0B0F14] p-3.5 sm:p-4 space-y-3.5 text-left">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 text-emerald-500 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 dark:text-white">
              Seasons &amp; Mood Profile Frames
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {activeFrame
                ? `${activeFrame.emoji} ${activeFrame.label} · ${expirySummary}`
                : 'Add a seasonal or mood ring around your profile picture'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-slate-200/80 dark:bg-[#131922]">
            <button
              type="button"
              onClick={() => setCategory('season')}
              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                category === 'season'
                  ? 'bg-white dark:bg-[#1D2735] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Sun className="h-3 w-3 text-amber-500" />
              <span>All Seasons</span>
            </button>
            <button
              type="button"
              onClick={() => setCategory('mood')}
              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                category === 'mood'
                  ? 'bg-white dark:bg-[#1D2735] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Smile className="h-3 w-3 text-rose-500" />
              <span>All Moods</span>
            </button>
          </div>

          {frameId && (
            <button
              type="button"
              onClick={() => onChange(null, null)}
              className="min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Frames Grid */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {filteredFrames.map((frame) => {
          const isSelected = frameId === frame.id;
          return (
            <button
              key={frame.id}
              type="button"
              onClick={() => handleSelectFrame(frame.id)}
              title={`${frame.label} — ${frame.description}`}
              className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border transition-all cursor-pointer ${
                isSelected
                  ? 'border-emerald-500 bg-emerald-500/12 ring-1 ring-emerald-500/40'
                  : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#131922] hover:border-emerald-500/40'
              }`}
            >
              <ProfileAvatar
                avatarDataUrl={previewAvatarDataUrl}
                photoURL={previewPhotoURL}
                displayName={previewDisplayName}
                photoFrameId={frame.id}
                photoFrameExpiresAtMs={null}
                showFrame
                showFrameEmblem
                className="h-12 w-12 rounded-full"
                textClassName="text-xs font-bold"
                iconClassName="h-5 w-5"
                emojiClassName="text-lg leading-none"
              />
              <span className="text-[10px] font-semibold text-slate-700 dark:text-slate-200 truncate w-full text-center">
                {frame.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* Duration Picker: 1..7 days, 14d, 30d, Custom Any Days, or Always */}
      <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
            <CalendarClock className="h-3.5 w-3.5 text-emerald-500" />
            <span>Frame Duration (1 day, 2, 3, 4, 5, 6, 7 or any days)</span>
          </span>
          {activeFrame && (
            <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
              {formatFrameRemainingLabel(expiresAtMs)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {PROFILE_FRAME_DAY_PRESETS.map((day) => {
            const active = selectedDays === day;
            return (
              <button
                key={day}
                type="button"
                onClick={() => handleSelectDays(day)}
                className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-emerald-500 bg-emerald-600 text-white'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-slate-700 dark:text-slate-200 hover:border-emerald-500/50'
                }`}
              >
                {day} {day === 1 ? 'Day' : 'Days'}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => handleSelectDays(null)}
            className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
              selectedDays === null
                ? 'border-emerald-500 bg-emerald-600 text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-slate-700 dark:text-slate-200 hover:border-emerald-500/50'
            }`}
          >
            Always
          </button>

          {/* Arbitrary Custom Days Input */}
          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-2 min-h-[30px]">
            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              Custom:
            </span>
            <input
              type="number"
              min={1}
              max={MAX_CUSTOM_FRAME_DAYS}
              value={customDayInput}
              onChange={(e) => handleCustomDaysApply(e.target.value)}
              aria-label="Custom number of days for profile frame"
              className="w-14 bg-transparent text-[11px] font-mono font-semibold text-slate-900 dark:text-white focus:outline-none"
            />
            <span className="text-[10px] text-slate-500 dark:text-slate-400">days</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export const CoverPresetSelector: React.FC<{
  value: string | null;
  onSelect: (id: string) => void;
}> = ({ value, onSelect }) => {
  const [category, setCategory] = useState<'gradient' | 'animated' | 'picture'>('gradient');
  const filtered = WALL_COVER_PRESETS.filter((p) => p.category === category);

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Free Wall Covers
        </span>
        <div className="grid grid-cols-3 gap-1 p-0.5 rounded-xl bg-slate-200/80 dark:bg-[#131922]">
          {(
            [
              ['gradient', 'Gradients'],
              ['animated', 'Animated'],
              ['picture', 'Pictures'],
            ] as ['gradient' | 'animated' | 'picture', string][]
          ).map(([cat, label]) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                category === cat
                  ? 'bg-white dark:bg-[#1D2735] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {cat === 'animated' && <Sparkles className="h-3 w-3 text-emerald-500" />}
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {filtered.map((preset) => {
          const active = value === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelect(preset.id)}
              aria-label={`Select ${preset.label} wall cover`}
              className={`group relative h-14 rounded-xl overflow-hidden border text-left transition-all cursor-pointer ${
                active
                  ? 'border-emerald-500 ring-2 ring-emerald-500/40'
                  : 'border-slate-200 dark:border-slate-800 hover:border-emerald-500/50'
              }`}
            >
              {preset.imageSrc ? (
                <img
                  src={preset.imageSrc}
                  alt={preset.label}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className={`h-full w-full ${preset.className} relative overflow-hidden`}>
                  {preset.isAnimated && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent clearline-anim-shimmer"
                    />
                  )}
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
              <div className="absolute inset-x-2 bottom-1.5 flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-white truncate">
                  {preset.label}
                </span>
                {active && (
                  <span className="h-4 w-4 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                    <Check className="h-2.5 w-2.5" />
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const SocialLinksEditor: React.FC<{
  links: SocialProfileLink[];
  onChange: (links: SocialProfileLink[]) => void;
  commitDraftRef?: React.MutableRefObject<(() => SocialProfileLink[] | null) | null>;
}> = ({ links, onChange, commitDraftRef }) => {
  const [platform, setPlatform] = useState<SocialLinkPlatform>('signal');
  const [value, setValue] = useState('');
  const [label, setLabel] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const selectedMeta = getSocialPlatformMeta(platform);

  const commitDraftLink = (): SocialProfileLink[] | null => {
    const trimmed = value.trim();
    if (!trimmed || links.length >= 15) return null;
    const nextItem: SocialProfileLink = {
      id: `sl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      platform,
      value: trimmed.slice(0, 300),
      ...(label.trim() ? { label: label.trim().slice(0, 60) } : {}),
    };
    const nextLinks = [...links, nextItem];
    onChange(nextLinks);
    setValue('');
    setLabel('');
    setLocalError(null);
    return nextLinks;
  };

  if (commitDraftRef) {
    commitDraftRef.current = commitDraftLink;
  }

  const handleAddLink = () => {
    const trimmed = value.trim();
    if (!trimmed) {
      setLocalError('Enter a username, phone number, or link first.');
      return;
    }
    if (links.length >= 15) {
      setLocalError('Maximum 15 social & messenger links allowed.');
      return;
    }
    commitDraftLink();
  };

  const handleRemove = (id: string) => {
    onChange(links.filter((item) => item.id !== id));
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Link2 className="h-4 w-4 text-emerald-500 shrink-0" />
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            Social Media &amp; Messenger Links / Usernames
          </span>
        </div>
        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {links.length}/15
        </span>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Add Signal, Telegram, Instagram, X, YouTube, Discord, or website links and
        usernames so contacts can reach you anywhere.
      </p>

      {/* Quick Platform Buttons */}
      <div className="flex flex-wrap gap-1.5">
        {SOCIAL_PLATFORMS.map((item) => {
          const active = platform === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setPlatform(item.id);
                setLocalError(null);
              }}
              className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                active
                  ? 'border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-slate-600 dark:text-slate-300 hover:border-slate-300'
              }`}
            >
              <span
                className={`h-4 min-w-[18px] px-1 rounded text-[9px] font-bold inline-flex items-center justify-center ${item.badgeColor}`}
              >
                {item.shortCode}
              </span>
              <span>{item.name}</span>
            </button>
          );
        })}
      </div>

      {/* Add Input Row */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
        <input
          type="text"
          maxLength={300}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (localError) setLocalError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddLink();
            }
          }}
          placeholder={selectedMeta.placeholder}
          aria-label={`${selectedMeta.name} username or link`}
          className="sm:col-span-6 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
        />
        <input
          type="text"
          maxLength={60}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Optional label (e.g. Work)"
          aria-label="Optional link label"
          className="sm:col-span-4 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
        />
        <button
          type="button"
          onClick={handleAddLink}
          className="sm:col-span-2 min-h-[42px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center justify-center gap-1 cursor-pointer shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Add</span>
        </button>
      </div>

      {localError && (
        <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{localError}</p>
      )}

      {/* Existing Links List */}
      {links.length > 0 && (
        <div className="divide-y divide-slate-200/80 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922]">
          {links.map((item) => {
            const meta = getSocialPlatformMeta(item.platform);
            const href = buildSocialHref(item.platform, item.value);
            return (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2.5 px-3 py-2.5 min-h-[46px]"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`h-6 min-w-[28px] px-1.5 rounded-lg text-[10px] font-bold inline-flex items-center justify-center shrink-0 ${meta.badgeColor}`}
                  >
                    {meta.shortCode}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {meta.name}
                      {item.label ? ` · ${item.label}` : ''}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                      {item.value}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {href && (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Open ${meta.name}`}
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemove(item.id)}
                    aria-label={`Remove ${meta.name}`}
                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
