import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  AtSign,
  CalendarClock,
  Camera,
  Check,
  Copy,
  Eye,
  EyeOff,
  Globe,
  History,
  Image as ImageIcon,
  LocateFixed,
  Lock,
  Phone,
  Shield,
  Trash2,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { LanguagePicker } from './LanguagePicker';
import {
  AvatarPresetSelector,
  CoverPresetSelector,
  SocialLinksEditor,
} from './ProfileMediaPickers';
import { ProfileAvatar, ProfileCoverBanner } from './ProfileMediaVisuals';
import { checkUsernameAvailability, isValidUsernameFormat, normalizeUsername } from '../lib/chatService';
import { normalizePhoneNumber } from '../lib/crypto';
import { detectDeviceGpsLocation } from '../lib/geolocation';
import { detectBrowserLocale, WORLDWIDE_LOCALES } from '../lib/locales';
import {
  countWords,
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
  UserContact,
  UserPresence,
  UserPrivateProfile,
} from '../types/chat';

type ProfileTab = 'identity' | 'privacy' | 'region';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserPrivateProfile;
  currentPresence: UserPresence;
  myFingerprint: string;
  savedContacts: UserContact[];
  onPreviewOwnProfile?: () => void;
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
    typingIndicatorsEnabled: boolean;
    readReceiptsEnabled: boolean;
  }) => Promise<void>;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  profile,
  currentPresence,
  myFingerprint,
  savedContacts,
  onPreviewOwnProfile,
  onSaveProfile,
}) => {
  const [activeTab, setActiveTab] = useState<ProfileTab>('identity');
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
  const [phoneNumber, setPhoneNumber] = useState(profile.phoneNumber || '');
  const [locale, setLocale] = useState(profile.locale || 'en-US');
  const [showLangPicker, setShowLangPicker] = useState(false);
  const [presence, setPresence] = useState<UserPresence>(currentPresence);
  const [onlineVisibility, setOnlineVisibility] = useState<OnlineVisibility>(
    profile.onlineVisibility || 'everyone'
  );
  const [onlineVisibleUids, setOnlineVisibleUids] = useState<string[]>(
    profile.onlineVisibleUids || []
  );
  const [profileVisibility, setProfileVisibility] = useState<ProfileVisibility>(
    profile.profileVisibility || 'public'
  );
  const [profileVisibleUids, setProfileVisibleUids] = useState<string[]>(
    profile.profileVisibleUids || []
  );
  const [allowSearchByUsername, setAllowSearchByUsername] = useState(
    profile.allowSearchByUsername !== false
  );
  const [allowSearchByEmail, setAllowSearchByEmail] = useState(
    profile.allowSearchByEmail !== false
  );
  const [allowSearchByPhone, setAllowSearchByPhone] = useState(
    profile.allowSearchByPhone !== false
  );
  const [messagePermission, setMessagePermission] = useState<MessagePermission>(
    profile.messagePermission || 'everyone'
  );
  const [callPermission, setCallPermission] = useState<CallPermission>(
    profile.callPermission || 'everyone'
  );
  const [groupInvitePermission, setGroupInvitePermission] = useState<GroupInvitePermission>(
    profile.groupInvitePermission || 'everyone'
  );
  const [statusVisibility, setStatusVisibility] = useState<StatusVisibility>(
    profile.statusVisibility || 'everyone'
  );
  const [statusVisibleUids, setStatusVisibleUids] = useState<string[]>(
    profile.statusVisibleUids || []
  );
  const [showSafetyNumberPublicly, setShowSafetyNumberPublicly] = useState(
    profile.showSafetyNumberPublicly !== false
  );
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(
    profile.avatarDataUrl || null
  );
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(
    profile.coverDataUrl || 'preset:emerald'
  );
  const [typingIndicatorsEnabled, setTypingIndicatorsEnabled] = useState(
    profile.typingIndicatorsEnabled !== false
  );
  const [readReceiptsEnabled, setReadReceiptsEnabled] = useState(
    profile.readReceiptsEnabled !== false
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);
  const [copiedHandle, setCopiedHandle] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab('identity');
    setDisplayName(profile.displayName);
    setUsername(profile.username || '');
    setUsernameStatus({ state: 'idle' });
    setBio(profile.bio || '');
    setSocialLinks(Array.isArray(profile.socialLinks) ? profile.socialLinks : []);
    setStatusMessage(profile.statusMessage || 'Available on ClearLine');
    setPhoneNumber(profile.phoneNumber || '');
    setLocale(profile.locale || 'en-US');
    setPresence(currentPresence);
    setOnlineVisibility(profile.onlineVisibility || 'everyone');
    setOnlineVisibleUids(profile.onlineVisibleUids || []);
    setProfileVisibility(profile.profileVisibility || 'public');
    setProfileVisibleUids(profile.profileVisibleUids || []);
    setAllowSearchByUsername(profile.allowSearchByUsername !== false);
    setAllowSearchByEmail(profile.allowSearchByEmail !== false);
    setAllowSearchByPhone(profile.allowSearchByPhone !== false);
    setMessagePermission(profile.messagePermission || 'everyone');
    setCallPermission(profile.callPermission || 'everyone');
    setGroupInvitePermission(profile.groupInvitePermission || 'everyone');
    setStatusVisibility(profile.statusVisibility || 'everyone');
    setStatusVisibleUids(profile.statusVisibleUids || []);
    setShowSafetyNumberPublicly(profile.showSafetyNumberPublicly !== false);
    setAvatarDataUrl(profile.avatarDataUrl || null);
    setCoverDataUrl(profile.coverDataUrl || 'preset:emerald');
    setTypingIndicatorsEnabled(profile.typingIndicatorsEnabled !== false);
    setReadReceiptsEnabled(profile.readReceiptsEnabled !== false);
    setError(null);
  }, [isOpen, profile, currentPresence]);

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
          message: `@${res.normalized} is available.`,
        });
      } else {
        setUsernameStatus({
          state: 'taken',
          message: res.reason || `@${res.normalized} is unavailable.`,
        });
      }
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isOpen, username, profile.uid, profile.username]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showLangPicker && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, showLangPicker, saving, onClose]);

  if (!isOpen) return null;

  const formattedSampleTime = (() => {
    try {
      return new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date());
    } catch {
      return new Date().toLocaleString();
    }
  })();

  const handleCopyUid = async () => {
    try {
      await navigator.clipboard.writeText(profile.uid);
      setCopiedUid(true);
      setTimeout(() => setCopiedUid(false), 2000);
    } catch {
      setError('Unable to copy user ID.');
    }
  };

  const handleCheckUsername = async () => {
    const cleaned = normalizeUsername(username);
    setUsername(cleaned);
    if (!cleaned) {
      setUsernameStatus({ state: 'idle' });
      return;
    }
    if (!isValidUsernameFormat(cleaned)) {
      setUsernameStatus({
        state: 'taken',
        message: 'Use 3–24 lowercase letters, numbers, or underscores.',
      });
      return;
    }
    setUsernameStatus({ state: 'checking' });
    const res = await checkUsernameAvailability(cleaned, profile.uid);
    if (res.available) {
      setUsernameStatus({
        state: 'available',
        message: `@${res.normalized} is available.`,
      });
    } else {
      setUsernameStatus({
        state: 'taken',
        message: res.reason || `@${res.normalized} is unavailable.`,
      });
    }
  };

  const handlePickAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const processed = await processProfileMediaFile(file, 'avatar');
      setAvatarDataUrl(processed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process profile picture.');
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

  const toggleOnlineUid = (uid: string) => {
    setOnlineVisibleUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const toggleProfileUid = (uid: string) => {
    setProfileVisibleUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const toggleStatusUid = (uid: string) => {
    setStatusVisibleUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const bioWordCount = countWords(bio);
  const createdMs =
    typeof profile.profileCreatedAtMs === 'number'
      ? profile.profileCreatedAtMs
      : profile.createdAt?.toMillis?.();
  const formattedCreatedAt = (() => {
    if (!createdMs) return 'Recently joined';
    try {
      return new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(createdMs));
    } catch {
      return new Date(createdMs).toLocaleString();
    }
  })();
  const usernameChangeCount = profile.usernameChangeCount ?? 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setActiveTab('identity');
      setError('Display name is required.');
      return;
    }
    const cleanedUsername = normalizeUsername(username);
    if (cleanedUsername && !isValidUsernameFormat(cleanedUsername)) {
      setActiveTab('identity');
      setError('Username must be 3–24 lowercase letters, numbers, or underscores.');
      return;
    }
    if (cleanedUsername && usernameStatus.state === 'taken') {
      setActiveTab('identity');
      setError(usernameStatus.message || `@${cleanedUsername} is unavailable.`);
      return;
    }
    if (bioWordCount > MAX_PROFILE_BIO_WORDS) {
      setActiveTab('identity');
      setError(`About / Bio cannot exceed ${MAX_PROFILE_BIO_WORDS.toLocaleString()} words.`);
      return;
    }
    const rawPhone = phoneNumber.trim();
    const normalizedPhone = rawPhone ? normalizePhoneNumber(rawPhone) : '';
    if (rawPhone && !normalizedPhone) {
      setActiveTab('identity');
      setError('Enter a valid mobile number (7–15 digits) or leave blank.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveProfile({
        displayName: trimmedName,
        username: cleanedUsername,
        bio: bio.trim(),
        socialLinks,
        statusMessage: statusMessage.trim(),
        phoneNumber: normalizedPhone,
        locale,
        presence,
        onlineVisibility,
        onlineVisibleUids,
        profileVisibility,
        profileVisibleUids,
        allowSearchByUsername,
        allowSearchByEmail,
        allowSearchByPhone,
        messagePermission,
        callPermission,
        groupInvitePermission,
        statusVisibility,
        statusVisibleUids,
        showSafetyNumberPublicly,
        avatarDataUrl,
        coverDataUrl,
        typingIndicatorsEnabled,
        readReceiptsEnabled,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile changes.');
    } finally {
      setSaving(false);
    }
  };

  const coverVisual = resolveCoverVisual(coverDataUrl);

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full h-full flex flex-col overflow-hidden"
      >
        {/* Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-3 sm:px-6 min-h-[56px] py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to chats"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <UserIcon className="h-5 w-5 text-emerald-500 shrink-0 hidden sm:block" />
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                Your Profile &amp; Privacy
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                Update your photo, cover banner, @username &amp; visibility
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onPreviewOwnProfile && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPreviewOwnProfile();
                }}
                className="min-h-[38px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5 text-emerald-500" />
                <span>Preview</span>
              </button>
            )}
          </div>
        </header>

        {/* Simple 3-Tab Switcher */}
        <div className="px-4 sm:px-6 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1219] shrink-0">
          <div className="max-w-4xl w-full mx-auto flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'identity', label: 'Identity & Cover', icon: UserIcon },
              { id: 'privacy', label: 'Privacy & Visibility', icon: Lock },
              { id: 'region', label: 'Worldwide Region & Chat', icon: Globe },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[40px] flex-1 px-3 rounded-xl inline-flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
          </div>
        </div>

        {/* Scrollable Tab Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-4xl w-full mx-auto space-y-5">
          {activeTab === 'identity' && (
            <>
              {/* Interactive Wall Cover & Profile Picture Preview */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] overflow-hidden">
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
                  accept="image/*,image/gif,video/mp4,video/webm,video/quicktime"
                  onChange={(e) => void handlePickAvatar(e)}
                  className="hidden"
                />

                <div className="relative h-40 sm:h-48 w-full bg-slate-900">
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    aria-label="Upload custom wall cover photo, GIF, or animated video"
                    className="block h-full w-full cursor-pointer group focus:outline-none"
                  >
                    <ProfileCoverBanner coverDataUrl={coverDataUrl} alt="Wall cover preview" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/15 to-black/20 group-hover:bg-black/20 transition-colors" />
                  </button>

                  <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      className="min-h-[38px] px-3.5 inline-flex items-center gap-1.5 rounded-xl bg-black/70 text-white text-xs font-semibold hover:bg-black/85 backdrop-blur-xs cursor-pointer"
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
                        aria-label="Reset custom wall cover"
                        title="Reset to default theme"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-black/70 text-white hover:bg-rose-600 backdrop-blur-xs cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="px-4 sm:px-5 pb-5">
                  <div className="-mt-10 flex flex-wrap items-end justify-between gap-3 relative z-10">
                    <div className="relative">
                      <ProfileAvatar
                        avatarDataUrl={avatarDataUrl}
                        photoURL={profile.photoURL}
                        displayName={displayName || profile.displayName}
                        className="h-20 w-20 rounded-full border-4 border-white dark:border-[#0B0F14]"
                        iconClassName="h-8 w-8"
                        emojiClassName="text-3xl leading-none"
                        textClassName="text-2xl font-bold"
                        fallbackBgClassName="bg-emerald-600 text-white"
                      />
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        aria-label="Upload custom photo, GIF, or animated video avatar"
                        title="Upload Photo, GIF, or Video Loop"
                        className="absolute -bottom-0.5 -right-0.5 h-9 w-9 rounded-full bg-emerald-600 text-white flex items-center justify-center ring-2 ring-white dark:ring-[#0B0F14] hover:bg-emerald-500 cursor-pointer shadow-sm"
                      >
                        <Camera className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 cursor-pointer"
                      >
                        Upload Photo / GIF / Video
                      </button>
                      {avatarDataUrl && (
                        <button
                          type="button"
                          onClick={() => setAvatarDataUrl(null)}
                          className="min-h-[36px] px-2.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleCopyUid()}
                        className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-xl text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 cursor-pointer"
                      >
                        {copiedUid ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedUid ? 'UID Copied' : 'Copy UID'}
                      </button>
                    </div>
                  </div>

                  {/* Free Profile Picture Presets (Icons, Emojis, Pictures, Animated) */}
                  <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-5">
                    <AvatarPresetSelector
                      value={avatarDataUrl}
                      onSelect={(id) => setAvatarDataUrl(id)}
                    />

                    {/* Free Wall Cover Presets (Gradients, Animated, Pictures) */}
                    <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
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

              {/* Account History & Metadata Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#131922] p-3.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <CalendarClock className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Profile Created
                    </p>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {formattedCreatedAt}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <History className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      @username Changes
                    </p>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {usernameChangeCount} {usernameChangeCount === 1 ? 'time' : 'times'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label
                    htmlFor="profile-display-name"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    Your Name
                  </label>
                  <input
                    id="profile-display-name"
                    type="text"
                    maxLength={80}
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="profile-username"
                      className="flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400"
                    >
                      <AtSign className="h-3.5 w-3.5 text-emerald-500" />
                      <span>Public @username</span>
                    </label>
                    {isValidUsernameFormat(username) && (
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(`@${normalizeUsername(username)}`);
                          setCopiedHandle(true);
                          window.setTimeout(() => setCopiedHandle(false), 1800);
                        }}
                        className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        {copiedHandle ? 'Copied @handle' : 'Copy @handle'}
                      </button>
                    )}
                  </div>
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                        @
                      </span>
                      <input
                        id="profile-username"
                        type="text"
                        maxLength={24}
                        value={username}
                        onChange={(e) => {
                          setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''));
                          setUsernameStatus({ state: 'idle' });
                        }}
                        placeholder="your_handle"
                        className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-7 pr-3 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCheckUsername()}
                      className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                    >
                      {usernameStatus.state === 'checking' ? '...' : 'Check'}
                    </button>
                  </div>
                  {usernameStatus.message && (
                    <p
                      className={`mt-1 text-[11px] ${
                        usernameStatus.state === 'available'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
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
                    htmlFor="profile-bio"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    About / Detailed Bio &amp; Links (up to 5,000 words)
                  </label>
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      bioWordCount >= MAX_PROFILE_BIO_WORDS
                        ? 'text-amber-600 dark:text-amber-400 font-semibold'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {bioWordCount.toLocaleString()} / {MAX_PROFILE_BIO_WORDS.toLocaleString()} words
                  </span>
                </div>
                <textarea
                  id="profile-bio"
                  rows={5}
                  maxLength={MAX_PROFILE_BIO_CHARS}
                  value={bio}
                  onChange={(e) => setBio(truncateToMaxWords(e.target.value, MAX_PROFILE_BIO_WORDS))}
                  placeholder="Write your short bio or detailed About section (up to 5,000 words). You can include https:// links, interests, messenger handles, or anything you'd like visitors to know..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60 resize-y leading-relaxed"
                />
              </div>

              <SocialLinksEditor links={socialLinks} onChange={setSocialLinks} />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="profile-status-msg"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      Quick Status Line
                    </label>
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {statusMessage.length}/120
                    </span>
                  </div>
                  <input
                    id="profile-status-msg"
                    type="text"
                    maxLength={120}
                    value={statusMessage}
                    onChange={(e) => setStatusMessage(e.target.value)}
                    placeholder="Available on ClearLine"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {['Available on ClearLine', 'Open to chat', 'Working remotely', 'Busy'].map(
                      (quick) => (
                        <button
                          key={quick}
                          type="button"
                          onClick={() => setStatusMessage(quick)}
                          className={`min-h-[28px] px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                            statusMessage === quick
                              ? 'border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-slate-300'
                          }`}
                        >
                          {quick}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="profile-phone-number"
                      className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400"
                    >
                      <Phone className="h-3.5 w-3.5 text-emerald-500" />
                      <span>Mobile Number (Optional)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveTab('privacy')}
                      className="text-[11px] text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      {allowSearchByPhone ? 'Searchable' : 'Search paused'}
                    </button>
                  </div>
                  <input
                    id="profile-phone-number"
                    type="tel"
                    maxLength={32}
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+1 415 555 0199"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                  />
                </div>
              </div>
            </>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-5">
              {/* 1-Tap Privacy Presets */}
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/8 dark:bg-emerald-500/10 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                    1-Tap Privacy Templates
                  </span>
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    Or customize individually below
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setOnlineVisibility('everyone');
                      setProfileVisibility('public');
                      setAllowSearchByUsername(true);
                      setAllowSearchByPhone(true);
                      setAllowSearchByEmail(true);
                      setMessagePermission('everyone');
                      setCallPermission('everyone');
                      setGroupInvitePermission('everyone');
                      setStatusVisibility('everyone');
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      profileVisibility === 'public' &&
                      onlineVisibility === 'everyone' &&
                      callPermission === 'everyone'
                        ? 'border-emerald-500 bg-white dark:bg-[#131D29] text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-[#0B0F14] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <p className="text-xs font-bold">Public &amp; Open</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Easy for friends &amp; new peers to find you
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOnlineVisibility('everyone');
                      setProfileVisibility('public');
                      setAllowSearchByUsername(true);
                      setAllowSearchByPhone(true);
                      setAllowSearchByEmail(false);
                      setMessagePermission('everyone');
                      setCallPermission('contacts');
                      setGroupInvitePermission('contacts');
                      setStatusVisibility('contacts');
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      callPermission === 'contacts' && groupInvitePermission === 'contacts'
                        ? 'border-emerald-500 bg-white dark:bg-[#131D29] text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-[#0B0F14] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <p className="text-xs font-bold">Contacts Balanced</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Calls, groups &amp; stories for saved contacts
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOnlineVisibility('nobody');
                      setProfileVisibility('private');
                      setAllowSearchByUsername(false);
                      setAllowSearchByPhone(false);
                      setAllowSearchByEmail(false);
                      setMessagePermission('contacts');
                      setCallPermission('nobody');
                      setGroupInvitePermission('nobody');
                      setStatusVisibility('nobody');
                    }}
                    className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                      profileVisibility === 'private' && onlineVisibility === 'nobody'
                        ? 'border-emerald-500 bg-white dark:bg-[#131D29] text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-[#0B0F14] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <p className="text-xs font-bold">Private / Stealth</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Hide presence, cover &amp; public search
                    </p>
                  </button>
                </div>
              </div>

              {/* Availability Presence */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4 space-y-2">
                <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                  My Current Status
                </span>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Let contacts know whether you are ready to chat or away right now.
                </p>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131922]">
                  {(['online', 'away', 'offline'] as UserPresence[]).map((state) => (
                    <button
                      key={state}
                      type="button"
                      onClick={() => setPresence(state)}
                      className={`min-h-[40px] rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                        presence === state
                          ? 'bg-white dark:bg-[#1D2735] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {state}
                    </button>
                  ))}
                </div>
              </div>

              {/* Online Status Visibility */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  {onlineVisibility === 'nobody' ? (
                    <EyeOff className="h-4 w-4 text-emerald-500" />
                  ) : onlineVisibility === 'specific' ? (
                    <Users className="h-4 w-4 text-emerald-500" />
                  ) : (
                    <Eye className="h-4 w-4 text-emerald-500" />
                  )}
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Who Sees When I&apos;m Online
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131922]">
                  {(
                    [
                      ['everyone', 'Everyone'],
                      ['nobody', 'Nobody (Hide)'],
                      ['specific', 'Selected'],
                    ] as [OnlineVisibility, string][]
                  ).map(([vis, label]) => (
                    <button
                      key={vis}
                      type="button"
                      onClick={() => setOnlineVisibility(vis)}
                      className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        onlineVisibility === vis
                          ? 'bg-white dark:bg-[#1D2735] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {onlineVisibility === 'specific' && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Allowed Contacts ({onlineVisibleUids.length})
                      </span>
                      {savedContacts.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setOnlineVisibleUids(
                              onlineVisibleUids.length === savedContacts.length
                                ? []
                                : savedContacts.map((c) => c.contactUid)
                            )
                          }
                          className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                        >
                          {onlineVisibleUids.length === savedContacts.length
                            ? 'Clear all'
                            : 'Select all'}
                        </button>
                      )}
                    </div>
                    {savedContacts.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Save contacts first to pick who can see your online status.
                      </p>
                    ) : (
                      <div className="max-h-32 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800">
                        {savedContacts.map((c) => (
                          <label
                            key={c.contactUid}
                            className="flex items-center justify-between gap-3 py-2 text-xs cursor-pointer"
                          >
                            <span className="text-slate-800 dark:text-slate-200 truncate font-medium">
                              {c.displayName}
                            </span>
                            <input
                              type="checkbox"
                              checked={onlineVisibleUids.includes(c.contactUid)}
                              onChange={() => toggleOnlineUid(c.contactUid)}
                              className="h-4 w-4 accent-emerald-600 rounded cursor-pointer shrink-0"
                            />
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Profile Visibility (Public / Private / Specific Users) */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4 space-y-2.5">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-emerald-500" />
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Who Can View My Profile &amp; Wall Cover
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131922]">
                  {(
                    [
                      ['public', 'Public'],
                      ['private', 'Private'],
                      ['specific', 'Selected'],
                    ] as [ProfileVisibility, string][]
                  ).map(([vis, label]) => (
                    <button
                      key={vis}
                      type="button"
                      onClick={() => setProfileVisibility(vis)}
                      className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        profileVisibility === vis
                          ? 'bg-white dark:bg-[#1D2735] text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {profileVisibility === 'public'
                    ? 'Anyone on ClearLine can see your wall cover, bio, and follower counts.'
                    : profileVisibility === 'private'
                    ? 'Your wall cover, bio, and status previews are hidden from other users.'
                    : 'Only the trusted contacts you select below can view your full profile.'}
                </p>

                {profileVisibility === 'specific' && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Approved Viewers ({profileVisibleUids.length})
                      </span>
                      {savedContacts.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setProfileVisibleUids(
                              profileVisibleUids.length === savedContacts.length
                                ? []
                                : savedContacts.map((c) => c.contactUid)
                            )
                          }
                          className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                        >
                          {profileVisibleUids.length === savedContacts.length
                            ? 'Clear all'
                            : 'Select all'}
                        </button>
                      )}
                    </div>
                    {savedContacts.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Save contacts first to allow specific people to view your profile.
                      </p>
                    ) : (
                      <div className="max-h-32 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800">
                        {savedContacts.map((c) => (
                          <label
                            key={c.contactUid}
                            className="flex items-center justify-between gap-3 py-2 text-xs cursor-pointer"
                          >
                            <span className="text-slate-800 dark:text-slate-200 truncate font-medium">
                              {c.displayName}
                            </span>
                            <input
                              type="checkbox"
                              checked={profileVisibleUids.includes(c.contactUid)}
                              onChange={() => toggleProfileUid(c.contactUid)}
                              className="h-4 w-4 accent-emerald-600 rounded cursor-pointer shrink-0"
                            />
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Search & Discovery Privacy (Who Can Find Me) */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] divide-y divide-slate-200 dark:divide-slate-800">
                <div className="p-4 space-y-1">
                  <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                    How People Can Find Me in Search
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Control whether others can look you up by your @username, mobile number, or
                    email address. Turning an option off hides your lookup record immediately.
                  </p>
                </div>

                {[
                  {
                    label: 'Find me by @username',
                    desc: username
                      ? `Allow people to search @${normalizeUsername(username)}`
                      : 'Allow discovery via your ClearLine @username',
                    checked: allowSearchByUsername,
                    onToggle: () => setAllowSearchByUsername((v) => !v),
                  },
                  {
                    label: 'Find me by Mobile Number',
                    desc: phoneNumber
                      ? `Allow people who have ${phoneNumber} to find you`
                      : 'Allow discovery when contacts sync or search your mobile number',
                    checked: allowSearchByPhone,
                    onToggle: () => setAllowSearchByPhone((v) => !v),
                  },
                  {
                    label: 'Find me by Email Address',
                    desc: `Allow people who know ${profile.email} to find your ClearLine profile`,
                    checked: allowSearchByEmail,
                    onToggle: () => setAllowSearchByEmail((v) => !v),
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-4 p-4 min-h-[56px]"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {item.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {item.desc}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.checked}
                      aria-label={item.label}
                      onClick={item.onToggle}
                      className={`min-h-[32px] min-w-[56px] px-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                        item.checked
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {item.checked ? 'On' : 'Off'}
                    </button>
                  </div>
                ))}
              </div>

              {/* Direct Messages, Voice/Video Calls & Group Invites Permissions */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4 space-y-4">
                <div className="space-y-1">
                  <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Interaction &amp; Safety Controls
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Decide who can start encrypted chats, call you, or add you to groups.
                  </p>
                </div>

                {/* Who Can Message Me */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Who Can Message Me
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131922]">
                    {(
                      [
                        ['everyone', 'Everyone'],
                        ['contacts', 'Contacts'],
                        ['followers', 'Followers'],
                      ] as [MessagePermission, string][]
                    ).map(([perm, label]) => (
                      <button
                        key={perm}
                        type="button"
                        onClick={() => setMessagePermission(perm)}
                        className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          messagePermission === perm
                            ? 'bg-white dark:bg-[#1D2735] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Who Can Call Me */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Who Can Voice / Video Call Me
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131922]">
                    {(
                      [
                        ['everyone', 'Everyone'],
                        ['contacts', 'Contacts'],
                        ['nobody', 'Nobody'],
                      ] as [CallPermission, string][]
                    ).map(([perm, label]) => (
                      <button
                        key={perm}
                        type="button"
                        onClick={() => setCallPermission(perm)}
                        className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          callPermission === perm
                            ? 'bg-white dark:bg-[#1D2735] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Who Can Add Me to Groups */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Who Can Add Me to Groups
                  </span>
                  <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131922]">
                    {(
                      [
                        ['everyone', 'Everyone'],
                        ['contacts', 'Contacts'],
                        ['nobody', 'Nobody'],
                      ] as [GroupInvitePermission, string][]
                    ).map(([perm, label]) => (
                      <button
                        key={perm}
                        type="button"
                        onClick={() => setGroupInvitePermission(perm)}
                        className={`min-h-[38px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          groupInvitePermission === perm
                            ? 'bg-white dark:bg-[#1D2735] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Who Sees My Status Updates */}
                <div className="space-y-2 pt-1">
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Who Sees My Status Stories
                  </span>
                  <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131922]">
                    {(
                      [
                        ['everyone', 'Everyone'],
                        ['contacts', 'Contacts'],
                        ['specific', 'Selected'],
                        ['nobody', 'Nobody'],
                      ] as [StatusVisibility, string][]
                    ).map(([vis, label]) => (
                      <button
                        key={vis}
                        type="button"
                        onClick={() => setStatusVisibility(vis)}
                        className={`min-h-[38px] px-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          statusVisibility === vis
                            ? 'bg-white dark:bg-[#1D2735] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {statusVisibility === 'specific' && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          Status Viewers ({statusVisibleUids.length})
                        </span>
                        {savedContacts.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setStatusVisibleUids(
                                statusVisibleUids.length === savedContacts.length
                                  ? []
                                  : savedContacts.map((c) => c.contactUid)
                              )
                            }
                            className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                          >
                            {statusVisibleUids.length === savedContacts.length
                              ? 'Clear all'
                              : 'Select all'}
                          </button>
                        )}
                      </div>
                      {savedContacts.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Save contacts first to pick who can view your Status updates.
                        </p>
                      ) : (
                        <div className="max-h-28 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800">
                          {savedContacts.map((c) => (
                            <label
                              key={c.contactUid}
                              className="flex items-center justify-between gap-3 py-2 text-xs cursor-pointer"
                            >
                              <span className="text-slate-800 dark:text-slate-200 truncate font-medium">
                                {c.displayName}
                              </span>
                              <input
                                type="checkbox"
                                checked={statusVisibleUids.includes(c.contactUid)}
                                onChange={() => toggleStatusUid(c.contactUid)}
                                className="h-4 w-4 accent-emerald-600 rounded cursor-pointer shrink-0"
                              />
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Safety Number Display Toggle */}
                <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Show Safety Fingerprint on Public Profile
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Let visitors verify your ECDH key fingerprint on your profile card
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showSafetyNumberPublicly}
                    onClick={() => setShowSafetyNumberPublicly((v) => !v)}
                    className={`min-h-[32px] min-w-[56px] px-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                      showSafetyNumberPublicly
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {showSafetyNumberPublicly ? 'On' : 'Off'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'region' && (
            <div className="space-y-5">
              {/* International Locale & Format */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#131922] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-emerald-500" />
                    <label
                      htmlFor="profile-locale"
                      className="text-xs font-semibold text-slate-800 dark:text-slate-200"
                    >
                      Worldwide Country, Language &amp; Date Format ({WORLDWIDE_LOCALES.length}+ Languages)
                    </label>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowLangPicker(true)}
                      className="min-h-[32px] px-2.5 rounded-xl bg-emerald-600 text-[11px] font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                    >
                      Search All Languages
                    </button>
                    <button
                      type="button"
                      onClick={() => setLocale(detectBrowserLocale())}
                      className="min-h-[32px] px-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                    >
                      Auto-Detect
                    </button>
                  </div>
                </div>
                <select
                  id="profile-locale"
                  value={locale}
                  onChange={(e) => setLocale(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F14] px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                >
                  {WORLDWIDE_LOCALES.map((loc) => (
                    <option key={loc.code} value={loc.code}>
                      {loc.label} · {loc.region} ({loc.code})
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  Example: {formattedSampleTime}
                </p>
              </div>

              {/* Chat Signals */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] divide-y divide-slate-200 dark:divide-slate-800">
                <label className="flex items-center justify-between gap-4 p-4 min-h-[56px] cursor-pointer">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      Typing Indicators
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Let people see when you are typing a message
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={typingIndicatorsEnabled}
                    onChange={(e) => setTypingIndicatorsEnabled(e.target.checked)}
                    className="h-5 w-5 accent-emerald-600 rounded cursor-pointer shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-4 p-4 min-h-[56px] cursor-pointer">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      Delivery Checkmarks
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Show sent and synced checkmarks on your messages
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={readReceiptsEnabled}
                    onChange={(e) => setReadReceiptsEnabled(e.target.checked)}
                    className="h-5 w-5 accent-emerald-600 rounded cursor-pointer shrink-0"
                  />
                </label>
              </div>

              {/* GPS City Helper */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <LocateFixed className="h-4 w-4 text-emerald-500" />
                    <span>Set City into Quick Status via GPS</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      setError(null);
                      try {
                        const geo = await detectDeviceGpsLocation({
                          highAccuracy: false,
                          coarsenForPrivacy: true,
                          resolveAddress: true,
                        });
                        setStatusMessage(`In ${geo.label}`.slice(0, 120));
                        setActiveTab('identity');
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : 'Unable to detect city via GPS.'
                        );
                      }
                    }}
                    className="min-h-[34px] px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                  >
                    Detect City
                  </button>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Uses coarse city-level GPS privacy (~10 km) to populate your Quick Status Line.
                </p>
              </div>

              {/* Safety Key Fingerprint */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                  <Shield className="h-4 w-4 text-emerald-500" />
                  <span>Your Encryption Safety Number</span>
                </div>
                <p className="mt-1.5 font-mono text-xs text-slate-700 dark:text-slate-300 break-all tabular-nums">
                  {myFingerprint || 'Initializing keypair...'}
                </p>
              </div>
            </div>
          )}
          </div>
        </div>

        {error && (
          <div className="px-4 sm:px-6 py-2.5 border-t border-rose-500/20 bg-rose-500/10 shrink-0">
            <p role="alert" className="max-w-4xl w-full mx-auto text-xs font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          </div>
        )}

        {/* Sticky Footer */}
        <footer className="px-4 sm:px-6 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md shrink-0">
          <div className="max-w-4xl w-full mx-auto flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] px-5 rounded-xl bg-emerald-600 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
          </div>
        </footer>
      </form>

      <LanguagePicker
        isOpen={showLangPicker}
        selectedLocale={locale}
        onSelect={(code) => setLocale(code)}
        onClose={() => setShowLangPicker(false)}
      />
    </div>
  );
};
