import React, { useEffect, useRef, useState } from 'react';
import {
  AtSign,
  Camera,
  Check,
  Crop,
  Eye,
  Image as ImageIcon,
  Lock,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AvatarCropModal } from './AvatarCropModal';
import {
  AvatarPresetSelector,
  CoverPresetSelector,
  ProfileFrameSelector,
  SocialLinksEditor,
} from './ProfileMediaPickers';
import { ProfileAvatar, ProfileCoverBanner } from './ProfileMediaVisuals';
import {
  checkUsernameAvailability,
  isValidUsernameFormat,
  normalizeUsername,
} from '../lib/chatService';
import {
  countWords,
  detectProfileFileKind,
  isCustomUploadedMedia,
  MAX_PROFILE_BIO_CHARS,
  MAX_PROFILE_BIO_WORDS,
  processProfileMediaFile,
  resolveCoverVisual,
  truncateToMaxWords,
} from '../lib/profileVisuals';
import type {
  CallPermission,
  GroupInvitePermission,
  MessagePermission,
  OnlineVisibility,
  ProfileVisibility,
  SocialProfileLink,
  StatusVisibility,
  UserPresence,
  UserPrivateProfile,
} from '../types/chat';

export const PROFILE_SETUP_STORAGE_PREFIX = 'clearline_profile_setup_done_v1_';

const QUICK_STATUS_IDEAS = [
  'Available on ClearLine',
  'Open to chat & calls',
  'Working remotely',
  'In focus mode',
];

interface ProfileSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSkip: () => void;
  profile: UserPrivateProfile;
  currentPresence: UserPresence;
  onSaveProfile: (updates: {
    displayName: string;
    username: string;
    bio: string;
    socialLinks?: SocialProfileLink[];
    statusMessage: string;
    phoneNumber: string;
    locale: string;
    presence: UserPresence;
    onlineVisibility: OnlineVisibility;
    onlineVisibleUids: string[];
    profileVisibility: ProfileVisibility;
    profileVisibleUids: string[];
    allowSearchByUsername: boolean;
    allowSearchByEmail: boolean;
    allowSearchByPhone: boolean;
    messagePermission: MessagePermission;
    callPermission: CallPermission;
    groupInvitePermission: GroupInvitePermission;
    statusVisibility: StatusVisibility;
    statusVisibleUids: string[];
    showSafetyNumberPublicly: boolean;
    avatarDataUrl: string | null;
    coverDataUrl: string | null;
    photoFrameId: string | null;
    photoFrameExpiresAtMs: number | null;
    typingIndicatorsEnabled: boolean;
    readReceiptsEnabled: boolean;
  }) => Promise<void>;
}

export const ProfileSetupModal: React.FC<ProfileSetupModalProps> = ({
  isOpen,
  onClose,
  onSkip,
  profile,
  currentPresence,
  onSaveProfile,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username || '');
  const [usernameStatus, setUsernameStatus] = useState<{
    state: 'idle' | 'checking' | 'available' | 'taken';
    message?: string;
  }>({ state: 'idle' });
  const [bio, setBio] = useState(profile.bio || '');
  const [socialLinks, setSocialLinks] = useState<SocialProfileLink[]>(profile.socialLinks || []);
  const [statusMessage, setStatusMessage] = useState(
    profile.statusMessage || 'Available on ClearLine'
  );
  const [profileVisibility, setProfileVisibility] = useState<ProfileVisibility>(
    profile.profileVisibility || 'public'
  );
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(
    profile.avatarDataUrl || null
  );
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(
    profile.coverDataUrl || 'preset:emerald'
  );
  const [photoFrameId, setPhotoFrameId] = useState<string | null>(
    profile.photoFrameId || null
  );
  const [photoFrameExpiresAtMs, setPhotoFrameExpiresAtMs] = useState<number | null>(
    typeof profile.photoFrameExpiresAtMs === 'number' ? profile.photoFrameExpiresAtMs : null
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cropSource, setCropSource] = useState<{
    src: string;
    revokeOnClose: boolean;
    mediaKind: 'image' | 'video';
  } | null>(null);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const socialDraftRef = useRef<(() => SocialProfileLink[] | null) | null>(null);
  const initializedUidRef = useRef<string | null>(null);

  const closeCropper = () => {
    setCropSource((prev) => {
      if (prev?.revokeOnClose) {
        try {
          URL.revokeObjectURL(prev.src);
        } catch {
          // Ignore revoke errors
        }
      }
      return null;
    });
  };

  useEffect(() => {
    if (!isOpen) {
      initializedUidRef.current = null;
      return;
    }
    if (initializedUidRef.current === profile.uid) {
      return;
    }
    initializedUidRef.current = profile.uid;
    setDisplayName(profile.displayName);
    setUsername(profile.username || '');
    setUsernameStatus({ state: 'idle' });
    setBio(profile.bio || '');
    setSocialLinks(Array.isArray(profile.socialLinks) ? profile.socialLinks : []);
    setStatusMessage(profile.statusMessage || 'Available on ClearLine');
    setProfileVisibility(profile.profileVisibility || 'public');
    setAvatarDataUrl(profile.avatarDataUrl || null);
    setCoverDataUrl(profile.coverDataUrl || 'preset:emerald');
    setPhotoFrameId(profile.photoFrameId || null);
    setPhotoFrameExpiresAtMs(
      typeof profile.photoFrameExpiresAtMs === 'number' ? profile.photoFrameExpiresAtMs : null
    );
    setError(null);
  }, [isOpen, profile]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onSkip();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, saving, onSkip]);

  useEffect(() => {
    if (!isOpen) return;
    const cleaned = normalizeUsername(username);
    const currentClean = normalizeUsername(profile.username || '');
    if (!cleaned || cleaned === currentClean || !isValidUsernameFormat(cleaned)) {
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setUsernameStatus({ state: 'checking' });
      const res = await checkUsernameAvailability(cleaned, profile.uid);
      if (cancelled) return;
      if (res.available) {
        setUsernameStatus({
          state: 'available',
          message: `@${res.normalized} is available`,
        });
      } else {
        setUsernameStatus({
          state: 'taken',
          message: res.reason || `@${res.normalized} is already taken`,
        });
      }
    }, 380);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, username, profile.uid, profile.username]);

  if (!isOpen) return null;

  const bioWordCount = countWords(bio);

  const handlePickAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    const kind = detectProfileFileKind(file);
    if (kind === 'svg') {
      setError('SVG files are not permitted for security reasons. Please upload JPG, PNG, WebP, GIF, or MP4/WebM.');
      return;
    }
    if (kind === 'image' || kind === 'video') {
      const objUrl = URL.createObjectURL(file);
      setCropSource((prev) => {
        if (prev?.revokeOnClose) {
          try {
            URL.revokeObjectURL(prev.src);
          } catch {
            // Ignore
          }
        }
        return { src: objUrl, revokeOnClose: true, mediaKind: kind };
      });
      return;
    }
    try {
      const processed = await processProfileMediaFile(file, 'avatar');
      setAvatarDataUrl(processed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process animated GIF profile picture.');
    }
  };

  const handlePickCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const processed = await processProfileMediaFile(file, 'cover');
      setCoverDataUrl(processed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process wall cover.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setError('Please enter your display name.');
      return;
    }
    const cleanedUsername = normalizeUsername(username);
    if (cleanedUsername && !isValidUsernameFormat(cleanedUsername)) {
      setError('Username must be 3–24 lowercase letters, numbers, or underscores.');
      return;
    }
    if (cleanedUsername && usernameStatus.state === 'taken') {
      setError(usernameStatus.message || `@${cleanedUsername} is unavailable.`);
      return;
    }
    if (bioWordCount > MAX_PROFILE_BIO_WORDS) {
      setError(`About / Bio cannot exceed ${MAX_PROFILE_BIO_WORDS.toLocaleString()} words.`);
      return;
    }

    setSaving(true);
    setError(null);
    const committedSocialLinks = socialDraftRef.current?.() ?? socialLinks;
    try {
      await onSaveProfile({
        displayName: trimmedName,
        username: cleanedUsername,
        bio: bio.trim(),
        socialLinks: committedSocialLinks,
        statusMessage: statusMessage.trim(),
        phoneNumber: profile.phoneNumber || '',
        locale: profile.locale || 'en-US',
        presence: currentPresence,
        onlineVisibility: profile.onlineVisibility || 'everyone',
        onlineVisibleUids: profile.onlineVisibleUids || [],
        profileVisibility,
        profileVisibleUids: profile.profileVisibleUids || [],
        allowSearchByUsername: profile.allowSearchByUsername !== false,
        allowSearchByEmail: profile.allowSearchByEmail !== false,
        allowSearchByPhone: profile.allowSearchByPhone !== false,
        messagePermission: profile.messagePermission || 'everyone',
        callPermission: profile.callPermission || 'everyone',
        groupInvitePermission: profile.groupInvitePermission || 'everyone',
        statusVisibility: profile.statusVisibility || 'everyone',
        statusVisibleUids: profile.statusVisibleUids || [],
        showSafetyNumberPublicly: profile.showSafetyNumberPublicly !== false,
        avatarDataUrl,
        coverDataUrl,
        photoFrameId,
        photoFrameExpiresAtMs: photoFrameId ? photoFrameExpiresAtMs : null,
        typingIndicatorsEnabled: profile.typingIndicatorsEnabled !== false,
        readReceiptsEnabled: profile.readReceiptsEnabled !== false,
      });
      try {
        localStorage.setItem(`${PROFILE_SETUP_STORAGE_PREFIX}${profile.uid}`, 'completed');
      } catch {
        // Ignore storage errors
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save your profile details.');
    } finally {
      setSaving(false);
    }
  };

  const coverVisual = resolveCoverVisual(coverDataUrl);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-setup-title"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 overflow-hidden"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full sm:max-w-2xl h-[96dvh] sm:h-auto sm:max-h-[90dvh] rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0F141B] border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Bar */}
        <header className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-[#111720]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span>Optional · Takes 30 seconds</span>
            </div>
            <h2
              id="profile-setup-title"
              className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate mt-0.5"
            >
              Set Up Your Profile
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={saving}
              onClick={onSkip}
              className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Skip for now
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={onSkip}
              aria-label="Skip setup and close"
              className="hidden sm:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Pick a free icon, emoji, picture, or animated cover — or upload your own photo,
            animated GIF, or short video loop. Tap <strong>Skip for now</strong> to jump right in and finish later.
          </p>

          <input
            ref={coverInputRef}
            type="file"
            accept="image/*,image/gif,video/mp4,video/webm,video/quicktime"
            onChange={(e) => void handlePickCover(e)}
            className="hidden"
          />
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*,image/gif,video/mp4,video/webm,video/quicktime,video/*"
            onChange={(e) => void handlePickAvatar(e)}
            className="hidden"
          />

          {/* Interactive Live Profile & Cover Card */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] overflow-hidden">
            <div className="relative h-36 sm:h-44 w-full bg-slate-900">
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                aria-label="Upload custom profile cover photo, GIF, or animated video"
                className="block h-full w-full cursor-pointer group focus:outline-none"
              >
                <ProfileCoverBanner coverDataUrl={coverDataUrl} alt="Selected profile cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-black/20 group-hover:bg-black/25 transition-colors" />
              </button>

              <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
                <button
                  type="button"
                  onClick={() => coverInputRef.current?.click()}
                  className="min-h-[40px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-black/70 text-white text-xs sm:text-sm font-semibold hover:bg-black/85 backdrop-blur-xs cursor-pointer"
                >
                  <ImageIcon className="h-4 w-4 text-emerald-400" />
                  <span>
                    {isCustomUploadedMedia(coverDataUrl)
                      ? 'Change Custom Cover'
                      : 'Upload Photo / GIF / Video'}
                  </span>
                </button>
                {isCustomUploadedMedia(coverDataUrl) && (
                  <button
                    type="button"
                    onClick={() => setCoverDataUrl('preset:emerald')}
                    aria-label="Remove uploaded cover media"
                    title="Reset cover to default gradient"
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-black/70 text-white hover:bg-rose-600 backdrop-blur-xs cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="px-4 sm:px-5 pb-4">
              <div className="-mt-10 flex flex-wrap items-end justify-between gap-3 relative z-10">
                <div className="flex items-end gap-3 min-w-0">
                  <div className="relative h-20 w-20 shrink-0">
                    <div className="h-full w-full rounded-full border-4 border-white dark:border-[#0B0F14]">
                      <ProfileAvatar
                        avatarDataUrl={avatarDataUrl}
                        photoURL={profile.photoURL}
                        displayName={displayName || profile.displayName || 'CL'}
                        photoFrameId={photoFrameId}
                        photoFrameExpiresAtMs={photoFrameExpiresAtMs}
                        className="h-full w-full rounded-full"
                        iconClassName="h-8 w-8"
                        emojiClassName="text-3xl leading-none"
                        textClassName="text-2xl font-bold"
                        fallbackBgClassName="bg-emerald-600 text-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      aria-label="Upload custom photo, GIF, or 10s animated video avatar"
                      className="absolute -bottom-1 -right-1 z-20 h-9 w-9 rounded-full bg-emerald-600 text-white flex items-center justify-center ring-2 ring-white dark:ring-[#0B0F14] hover:bg-emerald-500 cursor-pointer shadow-sm"
                    >
                      <Camera className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="pt-2 min-w-0">
                    <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                      {displayName.trim() || profile.displayName}
                    </p>
                    <p className="text-xs sm:text-sm font-mono text-emerald-700 dark:text-emerald-400 truncate">
                      {normalizeUsername(username) ? `@${normalizeUsername(username)}` : 'Add optional @username'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 cursor-pointer"
                  >
                    Upload Photo / GIF / 10s Video
                  </button>
                  {avatarDataUrl &&
                    ((avatarDataUrl.startsWith('data:image/') &&
                      !avatarDataUrl.startsWith('data:image/gif')) ||
                      avatarDataUrl.startsWith('data:video/')) && (
                      <button
                        type="button"
                        onClick={() =>
                          setCropSource({
                            src: avatarDataUrl,
                            revokeOnClose: false,
                            mediaKind: avatarDataUrl.startsWith('data:video/') ? 'video' : 'image',
                          })
                        }
                        className="min-h-[40px] px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/15 cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <Crop className="h-3.5 w-3.5" />
                        <span>{avatarDataUrl.startsWith('data:video/') ? 'Trim & Crop' : 'Adjust'}</span>
                      </button>
                    )}
                  {avatarDataUrl && (
                    <button
                      type="button"
                      onClick={() => setAvatarDataUrl(null)}
                      className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              {/* Seasons & Moods Photo Frames */}
              <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-800">
                <ProfileFrameSelector
                  frameId={photoFrameId}
                  expiresAtMs={photoFrameExpiresAtMs}
                  previewAvatarDataUrl={avatarDataUrl}
                  previewPhotoURL={profile.photoURL}
                  previewDisplayName={displayName || profile.displayName || 'CL'}
                  onChange={(nextFrameId, nextExpiresAtMs) => {
                    setPhotoFrameId(nextFrameId);
                    setPhotoFrameExpiresAtMs(nextExpiresAtMs);
                  }}
                />
              </div>

              {/* Free Presets */}
              <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-4">
                <AvatarPresetSelector
                  value={avatarDataUrl}
                  onSelect={(id) => setAvatarDataUrl(id)}
                />

                <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Active Cover:{' '}
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {coverVisual.label}
                    </span>
                  </p>
                  <CoverPresetSelector
                    value={coverDataUrl}
                    onSelect={(id) => setCoverDataUrl(id)}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Core Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="setup-display-name"
                className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
              >
                Display Name
              </label>
              <input
                id="setup-display-name"
                type="text"
                maxLength={80}
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your name"
                className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-3.5 text-sm sm:text-base text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/70"
              />
            </div>

            <div>
              <label
                htmlFor="setup-username"
                className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
              >
                <AtSign className="h-3.5 w-3.5 text-emerald-500" />
                <span>@username (Optional)</span>
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono text-slate-500 dark:text-slate-400">
                  @
                </span>
                <input
                  id="setup-username"
                  type="text"
                  maxLength={24}
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''));
                    setUsernameStatus({ state: 'idle' });
                  }}
                  placeholder="your_handle"
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] pl-8 pr-3.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/70"
                />
              </div>
              {usernameStatus.message && (
                <p
                  className={`mt-1 text-xs font-medium ${
                    usernameStatus.state === 'available'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : usernameStatus.state === 'taken'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {usernameStatus.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="setup-bio"
                className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                About / Bio &amp; Links (Optional, up to 5,000 words)
              </label>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {bioWordCount.toLocaleString()} / {MAX_PROFILE_BIO_WORDS.toLocaleString()} words
              </span>
            </div>
            <textarea
              id="setup-bio"
              rows={3}
              maxLength={MAX_PROFILE_BIO_CHARS}
              value={bio}
              onChange={(e) => setBio(truncateToMaxWords(e.target.value, MAX_PROFILE_BIO_WORDS))}
              placeholder="Write about yourself, share https:// links, or add your messenger & social profiles below..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-3.5 py-2.5 text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/70 resize-y"
            />
          </div>

          <SocialLinksEditor
            links={socialLinks}
            onChange={setSocialLinks}
            commitDraftRef={socialDraftRef}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="setup-status"
                className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
              >
                Quick Status Line
              </label>
              <input
                id="setup-status"
                type="text"
                maxLength={120}
                value={statusMessage}
                onChange={(e) => setStatusMessage(e.target.value)}
                placeholder="Available on ClearLine"
                className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/70"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {QUICK_STATUS_IDEAS.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => setStatusMessage(idea)}
                    className={`min-h-[30px] px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                      statusMessage === idea
                        ? 'border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                    }`}
                  >
                    {idea}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                Profile &amp; Cover Visibility
              </span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#131922]">
                <button
                  type="button"
                  onClick={() => setProfileVisibility('public')}
                  className={`min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    profileVisibility === 'public'
                      ? 'bg-white dark:bg-[#1E2736] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Eye className="h-4 w-4 text-emerald-500" />
                  <span>Public</span>
                </button>
                <button
                  type="button"
                  onClick={() => setProfileVisibility('private')}
                  className={`min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    profileVisibility === 'private'
                      ? 'bg-white dark:bg-[#1E2736] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Lock className="h-4 w-4 text-emerald-500" />
                  <span>Private</span>
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {profileVisibility === 'public'
                  ? 'Anyone on ClearLine can see your cover, bio, and profile details.'
                  : 'Only you see your full cover and bio until you change this in Settings.'}
              </p>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm font-medium text-rose-700 dark:text-rose-200"
            >
              {error}
            </p>
          )}
        </div>

        {/* Sticky Footer */}
        <footer className="px-4 sm:px-6 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={onSkip}
            className="min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Skip for Now — Edit Later
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] px-6 rounded-xl bg-emerald-600 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {saving ? (
              <span>Saving Profile...</span>
            ) : (
              <>
                <Check className="h-4 w-4" />
                <span>Save Profile &amp; Continue</span>
              </>
            )}
          </button>
        </footer>
      </form>

      <AvatarCropModal
        sourceSrc={cropSource?.src || null}
        mediaKind={cropSource?.mediaKind || 'image'}
        onCancel={closeCropper}
        onConfirm={(croppedDataUrl) => {
          setAvatarDataUrl(croppedDataUrl);
          closeCropper();
        }}
      />
    </div>
  );
};
