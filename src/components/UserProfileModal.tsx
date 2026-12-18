import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  AtSign,
  Bell,
  CalendarClock,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crop,
  Eye,
  EyeOff,
  FileText,
  Globe,
  History,
  Image as ImageIcon,
  LocateFixed,
  Lock,
  Palette,
  Phone,
  Search,
  Shield,
  Sparkles,
  Trash2,
  User as UserIcon,
  Users,
  Wifi,
} from 'lucide-react';
import { AvatarCropModal } from './AvatarCropModal';
import { LanguagePicker } from './LanguagePicker';
import {
  AvatarPresetSelector,
  CoverPresetSelector,
  ProfileFrameSelector,
  SocialLinksEditor,
} from './ProfileMediaPickers';
import { ProfileAvatar, ProfileCoverBanner } from './ProfileMediaVisuals';
import { VerifiedBadge } from './VerifiedBadge';
import { checkUsernameAvailability, isValidUsernameFormat, normalizeUsername } from '../lib/chatService';
import { normalizePhoneNumber } from '../lib/crypto';
import { detectDeviceGpsLocation } from '../lib/geolocation';
import { detectBrowserLocale, WORLDWIDE_LOCALES } from '../lib/locales';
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
  OnlineShareMode,
  OnlineVisibility,
  ProfileVisibility,
  SocialProfileLink,
  StatusVisibility,
  UserContact,
  UserPresence,
  UserPrivateProfile,
} from '../types/chat';

export type ProfileTab = 'identity' | 'privacy' | 'alerts' | 'region';

interface UserProfileModalProps {
  isOpen: boolean;
  initialTab?: ProfileTab;
  onClose: () => void;
  profile: UserPrivateProfile;
  currentPresence: UserPresence;
  myVerifiedBadge?: boolean;
  myFingerprint: string;
  myProfileViewsCount?: number;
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
    onlineExceptUids: string[];
    onlineShareMode: OnlineShareMode;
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
    profileViewsEnabled: boolean;
    notifyOnFollow: boolean;
    notifyOnOnline: boolean;
    notifyOnOffline: boolean;
    notifySubscribedContent: boolean;
    notifyOnProfileView: boolean;
    watchedPresenceUids: string[];
  }) => Promise<void>;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  initialTab = 'identity',
  onClose,
  profile,
  currentPresence,
  myVerifiedBadge = false,
  myFingerprint,
  myProfileViewsCount = 0,
  savedContacts,
  onPreviewOwnProfile,
  onSaveProfile,
}) => {
  const [activeTab, setActiveTab] = useState<ProfileTab>(initialTab);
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
  const [onlineExceptUids, setOnlineExceptUids] = useState<string[]>(
    profile.onlineExceptUids || []
  );
  const [onlineShareMode, setOnlineShareMode] = useState<OnlineShareMode>(
    profile.onlineShareMode === 'everyone' ? 'everyone' : 'same_as_last_seen'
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
  const [photoFrameId, setPhotoFrameId] = useState<string | null>(
    profile.photoFrameId || null
  );
  const [photoFrameExpiresAtMs, setPhotoFrameExpiresAtMs] = useState<number | null>(
    typeof profile.photoFrameExpiresAtMs === 'number' ? profile.photoFrameExpiresAtMs : null
  );
  const [typingIndicatorsEnabled, setTypingIndicatorsEnabled] = useState(
    profile.typingIndicatorsEnabled !== false
  );
  const [readReceiptsEnabled, setReadReceiptsEnabled] = useState(
    profile.readReceiptsEnabled !== false
  );
  const [profileViewsEnabled, setProfileViewsEnabled] = useState(
    profile.profileViewsEnabled !== false
  );
  const [notifyOnFollow, setNotifyOnFollow] = useState(profile.notifyOnFollow !== false);
  const [notifyOnOnline, setNotifyOnOnline] = useState(profile.notifyOnOnline !== false);
  const [notifyOnOffline, setNotifyOnOffline] = useState(profile.notifyOnOffline !== false);
  const [notifySubscribedContent, setNotifySubscribedContent] = useState(
    profile.notifySubscribedContent !== false
  );
  const [notifyOnProfileView, setNotifyOnProfileView] = useState(
    profile.notifyOnProfileView !== false
  );
  const [watchedPresenceUids, setWatchedPresenceUids] = useState<string[]>(
    profile.watchedPresenceUids || []
  );
  const [watchSearch, setWatchSearch] = useState('');
  const [showPresetsGallery, setShowPresetsGallery] = useState(false);
  const [showFrameGallery, setShowFrameGallery] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);
  const [copiedHandle, setCopiedHandle] = useState(false);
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
    setActiveTab(initialTab || 'identity');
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
    setOnlineExceptUids(profile.onlineExceptUids || []);
    setOnlineShareMode(
      profile.onlineShareMode === 'everyone' ? 'everyone' : 'same_as_last_seen'
    );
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
    setPhotoFrameId(profile.photoFrameId || null);
    setPhotoFrameExpiresAtMs(
      typeof profile.photoFrameExpiresAtMs === 'number' ? profile.photoFrameExpiresAtMs : null
    );
    setTypingIndicatorsEnabled(profile.typingIndicatorsEnabled !== false);
    setReadReceiptsEnabled(profile.readReceiptsEnabled !== false);
    setProfileViewsEnabled(profile.profileViewsEnabled !== false);
    setNotifyOnFollow(profile.notifyOnFollow !== false);
    setNotifyOnOnline(profile.notifyOnOnline !== false);
    setNotifyOnOffline(profile.notifyOnOffline !== false);
    setNotifySubscribedContent(profile.notifySubscribedContent !== false);
    setNotifyOnProfileView(profile.notifyOnProfileView !== false);
    setWatchedPresenceUids(profile.watchedPresenceUids || []);
    setWatchSearch('');
    setShowPresetsGallery(false);
    setShowFrameGallery(true);
    setError(null);
  }, [isOpen, initialTab, profile, currentPresence]);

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

  const toggleOnlineUid = (uid: string) => {
    setOnlineVisibleUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const toggleExceptOnlineUid = (uid: string) => {
    setOnlineExceptUids((prev) =>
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
    const committedSocialLinks = socialDraftRef.current?.() ?? socialLinks;
    try {
      await onSaveProfile({
        displayName: trimmedName,
        username: cleanedUsername,
        bio: bio.trim(),
        socialLinks: committedSocialLinks,
        statusMessage: statusMessage.trim(),
        phoneNumber: normalizedPhone,
        locale,
        presence,
        onlineVisibility,
        onlineVisibleUids,
        onlineExceptUids,
        onlineShareMode,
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
        photoFrameId,
        photoFrameExpiresAtMs: photoFrameId ? photoFrameExpiresAtMs : null,
        typingIndicatorsEnabled,
        readReceiptsEnabled,
        profileViewsEnabled,
        notifyOnFollow,
        notifyOnOnline,
        notifyOnOffline,
        notifySubscribedContent,
        notifyOnProfileView,
        watchedPresenceUids,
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
    <div className="fixed inset-0 z-50 bg-[#F0F2F5] dark:bg-[#0B141A] flex flex-col w-full h-[100dvh] overflow-hidden">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full h-full flex flex-col overflow-hidden"
      >
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-2 sm:px-6 min-h-[58px] py-2 border-b border-[#E9EDEF] dark:border-[#222E35] bg-[#F0F2F5] dark:bg-[#202C33] shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to chats"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#54656F] hover:text-[#111B21] dark:text-[#AEBAC1] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                Profile &amp; Privacy
              </h2>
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
                className="min-h-[38px] px-3.5 inline-flex items-center gap-1.5 rounded-full border border-[#E9EDEF] dark:border-[#2A3942] bg-white dark:bg-[#111B21] text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] hover:opacity-90 cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5 text-[#008069] dark:text-[#00A884]" />
                <span className="hidden sm:inline">View Profile</span>
                <span className="sm:hidden">Preview</span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="min-h-[38px] px-4 inline-flex items-center gap-1.5 rounded-full bg-[#008069] hover:bg-[#017561] dark:bg-[#00A884] dark:hover:bg-[#06CF9C] text-xs font-semibold text-white dark:text-[#111B21] disabled:opacity-50 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save'}</span>
            </button>
          </div>
        </header>

        {/* Underlined Tab Strip */}
        <div className="border-b border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#111B21] shrink-0">
          <div className="max-w-3xl w-full mx-auto grid grid-cols-4">
            {(
              [
                { id: 'identity', label: 'Profile', icon: UserIcon },
                { id: 'privacy', label: 'Privacy', icon: Lock },
                { id: 'alerts', label: 'Alerts & Views', icon: Bell },
                { id: 'region', label: 'Language', icon: Globe },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[46px] px-1.5 sm:px-2 inline-flex items-center justify-center gap-1.5 text-[11px] sm:text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-[#008069] dark:border-[#00A884] text-[#008069] dark:text-[#00A884]'
                      : 'border-transparent text-[#667781] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-white'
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
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-3xl w-full mx-auto space-y-2.5 pb-6">
            {activeTab === 'identity' && (
              <>
                {/* Centered Avatar + Wall Cover Block */}
                <section className="bg-white dark:bg-[#111B21] border-b border-[#E9EDEF] dark:border-[#222E35] overflow-hidden">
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

                  <div className="relative h-36 sm:h-48 w-full bg-slate-900">
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      aria-label="Upload custom wall cover photo, GIF, or animated video"
                      className="block h-full w-full cursor-pointer group focus:outline-none"
                    >
                      <ProfileCoverBanner coverDataUrl={coverDataUrl} alt="Wall cover preview" />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/15 to-black/20 group-hover:bg-black/25 transition-colors" />
                    </button>

                    <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
                      <button
                        type="button"
                        onClick={() => coverInputRef.current?.click()}
                        className="min-h-[36px] px-3 inline-flex items-center gap-1.5 rounded-full bg-black/65 text-white text-xs font-medium hover:bg-black/80 backdrop-blur-xs cursor-pointer"
                      >
                        <ImageIcon className="h-3.5 w-3.5 text-[#25D366]" />
                        <span>
                          {isCustomUploadedMedia(coverDataUrl)
                            ? 'Change Cover'
                            : 'Wall Cover / GIF / Video'}
                        </span>
                      </button>
                      {isCustomUploadedMedia(coverDataUrl) && (
                        <button
                          type="button"
                          onClick={() => setCoverDataUrl('preset:emerald')}
                          aria-label="Reset custom wall cover"
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full bg-black/65 text-white hover:bg-rose-600 backdrop-blur-xs cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Centered Avatar with Floating Camera Badge */}
                  <div className="px-4 sm:px-6 pb-5 flex flex-col items-center">
                    <div className="-mt-14 relative z-10 h-28 w-28 sm:h-32 sm:w-32 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          if (
                            avatarDataUrl &&
                            avatarDataUrl.startsWith('data:image/') &&
                            !avatarDataUrl.startsWith('data:image/gif')
                          ) {
                            setCropSource({ src: avatarDataUrl, revokeOnClose: false, mediaKind: 'image' });
                          } else if (avatarDataUrl && avatarDataUrl.startsWith('data:video/')) {
                            setCropSource({ src: avatarDataUrl, revokeOnClose: false, mediaKind: 'video' });
                          } else {
                            avatarInputRef.current?.click();
                          }
                        }}
                        aria-label={
                          avatarDataUrl &&
                          ((avatarDataUrl.startsWith('data:image/') &&
                            !avatarDataUrl.startsWith('data:image/gif')) ||
                            avatarDataUrl.startsWith('data:video/'))
                            ? 'Adjust profile picture crop, trim, and zoom'
                            : 'Upload profile photo'
                        }
                        className="group relative h-full w-full rounded-full border-4 border-white dark:border-[#111B21] shadow-lg cursor-pointer block focus:outline-none focus:ring-2 focus:ring-[#00A884]"
                      >
                        <ProfileAvatar
                          avatarDataUrl={avatarDataUrl}
                          photoURL={profile.photoURL}
                          displayName={displayName || profile.displayName}
                          photoFrameId={photoFrameId}
                          photoFrameExpiresAtMs={photoFrameExpiresAtMs}
                          className="h-full w-full rounded-full"
                          iconClassName="h-11 w-11"
                          emojiClassName="text-5xl leading-none"
                          textClassName="text-3xl font-bold"
                          fallbackBgClassName="bg-[#008069] text-white"
                        />
                        <span className="pointer-events-none absolute inset-0 rounded-full overflow-hidden bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold uppercase tracking-wider text-white">
                          {avatarDataUrl &&
                          ((avatarDataUrl.startsWith('data:image/') &&
                            !avatarDataUrl.startsWith('data:image/gif')) ||
                            avatarDataUrl.startsWith('data:video/')) ? (
                            <>
                              <Crop className="h-4 w-4" />
                              <span>Adjust</span>
                            </>
                          ) : (
                            <>
                              <Camera className="h-4 w-4" />
                              <span>Change</span>
                            </>
                          )}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        aria-label="Change profile photo, GIF, or 10s animated video"
                        className="absolute bottom-0.5 right-0.5 z-20 h-10 w-10 rounded-full bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21] flex items-center justify-center ring-2 ring-white dark:ring-[#111B21] hover:opacity-95 cursor-pointer shadow-md"
                      >
                        <Camera className="h-5 w-5" />
                      </button>
                    </div>

                    <div className="mt-3 flex flex-col items-center max-w-full px-2 text-center">
                      <div className="flex items-center justify-center gap-1.5 max-w-full">
                        <h3 className="text-lg font-bold text-[#111B21] dark:text-[#E9EDEF] truncate">
                          {displayName || profile.displayName}
                        </h3>
                        {myVerifiedBadge && <VerifiedBadge size="sm" />}
                      </div>
                      {(normalizeUsername(username) || statusMessage.trim()) && (
                        <p className="mt-0.5 text-xs text-[#667781] dark:text-[#8696A0] truncate max-w-full">
                          {normalizeUsername(username) ? (
                            <span className="font-mono text-[#008069] dark:text-[#00A884] font-semibold">
                              @{normalizeUsername(username)}
                            </span>
                          ) : null}
                          {normalizeUsername(username) && statusMessage.trim() ? ' · ' : ''}
                          {statusMessage.trim() || ''}
                        </p>
                      )}
                      {!avatarDataUrl && profile.photoURL && (
                        <p className="mt-1 text-[11px] text-[#667781] dark:text-[#8696A0]">
                          Using your Google account photo as default
                        </p>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        className="min-h-[36px] px-3.5 rounded-full border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] text-xs font-medium text-[#111B21] dark:text-[#E9EDEF] hover:border-[#008069]/50 cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <Camera className="h-3.5 w-3.5 text-[#008069] dark:text-[#00A884]" />
                        <span>Upload Photo / GIF / 10s Video</span>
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
                            className="min-h-[36px] px-3.5 rounded-full border border-[#008069]/40 bg-[#E7FCE3]/70 dark:bg-[#0A332C] text-xs font-medium text-[#008069] dark:text-[#00A884] hover:opacity-90 cursor-pointer inline-flex items-center gap-1.5"
                          >
                            <Crop className="h-3.5 w-3.5" />
                            <span>
                              {avatarDataUrl.startsWith('data:video/')
                                ? 'Trim & Crop Video'
                                : 'Adjust & Crop'}
                            </span>
                          </button>
                        )}
                      <button
                        type="button"
                        onClick={() => setShowFrameGallery((prev) => !prev)}
                        aria-expanded={showFrameGallery}
                        className={`min-h-[36px] px-3.5 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          showFrameGallery || photoFrameId
                            ? 'border-[#008069] bg-[#E7FCE3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                            : 'border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] text-[#111B21] dark:text-[#E9EDEF] hover:border-[#008069]/50'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5 text-[#008069] dark:text-[#00A884]" />
                        <span>Seasons &amp; Mood Frames</span>
                        {showFrameGallery ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowPresetsGallery((prev) => !prev)}
                        aria-expanded={showPresetsGallery}
                        className={`min-h-[36px] px-3.5 rounded-full border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                          showPresetsGallery
                            ? 'border-[#008069] bg-[#E7FCE3] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                            : 'border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] text-[#111B21] dark:text-[#E9EDEF] hover:border-[#008069]/50'
                        }`}
                      >
                        <Palette className="h-3.5 w-3.5 text-[#008069] dark:text-[#00A884]" />
                        <span>Animated Avatars &amp; Covers</span>
                        {showPresetsGallery ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                      {avatarDataUrl && (
                        <button
                          type="button"
                          onClick={() => setAvatarDataUrl(null)}
                          className="min-h-[36px] px-3 rounded-full text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          Remove Photo
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleCopyUid()}
                        className="min-h-[36px] px-3 inline-flex items-center gap-1 rounded-full text-xs font-mono font-medium text-[#008069] dark:text-[#00A884] hover:bg-[#00A884]/10 cursor-pointer"
                      >
                        {copiedUid ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copiedUid ? 'UID Copied' : 'Copy UID'}
                      </button>
                    </div>

                    {showFrameGallery && (
                      <div className="w-full mt-4 pt-4 border-t border-[#E9EDEF] dark:border-[#222E35]">
                        <ProfileFrameSelector
                          frameId={photoFrameId}
                          expiresAtMs={photoFrameExpiresAtMs}
                          previewAvatarDataUrl={avatarDataUrl}
                          previewPhotoURL={profile.photoURL}
                          previewDisplayName={displayName || profile.displayName}
                          onChange={(nextFrameId, nextExpiresAtMs) => {
                            setPhotoFrameId(nextFrameId);
                            setPhotoFrameExpiresAtMs(nextExpiresAtMs);
                          }}
                        />
                      </div>
                    )}

                    {/* Free Profile Icons, Emojis & Animated Covers */}
                    {showPresetsGallery && (
                      <div className="w-full mt-4 pt-4 border-t border-[#E9EDEF] dark:border-[#222E35] space-y-5">
                        <AvatarPresetSelector
                          value={avatarDataUrl}
                          onSelect={(id) => setAvatarDataUrl(id)}
                        />

                        <div className="pt-4 border-t border-[#E9EDEF] dark:border-[#222E35] space-y-2">
                          <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                            Active Wall Cover:{' '}
                            <span className="font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                              {coverVisual.label}
                            </span>
                          </p>
                          <CoverPresetSelector
                            value={coverDataUrl}
                            onSelect={(id) => setCoverDataUrl(id)}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </section>

                {/* Grouped Profile Rows */}
                <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
                  {/* Name Row */}
                  <div className="px-4 sm:px-6 py-4 flex items-start gap-4">
                    <UserIcon className="h-5 w-5 text-[#667781] dark:text-[#8696A0] mt-2.5 shrink-0" />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <label
                        htmlFor="profile-display-name"
                        className="block text-xs font-medium text-[#667781] dark:text-[#8696A0]"
                      >
                        Name
                      </label>
                      <input
                        id="profile-display-name"
                        type="text"
                        maxLength={80}
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-[#E9EDEF] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 text-sm font-medium text-[#111B21] dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#00A884]/60"
                      />
                      <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                        This is not your username or pin. This name will be visible to your ClearLine contacts.
                      </p>
                    </div>
                  </div>

                  {/* Quick About Line */}
                  <div className="px-4 sm:px-6 py-4 flex items-start gap-4">
                    <Sparkles className="h-5 w-5 text-[#667781] dark:text-[#8696A0] mt-2.5 shrink-0" />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="profile-status-msg"
                          className="text-xs font-medium text-[#667781] dark:text-[#8696A0]"
                        >
                          About
                        </label>
                        <span className="text-[11px] font-mono tabular-nums text-[#667781]">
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
                        className="w-full min-h-[42px] rounded-xl border border-[#E9EDEF] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 text-sm text-[#111B21] dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#00A884]/60"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {['Available on ClearLine', 'Open to chat', 'Working remotely', 'Busy'].map(
                          (quick) => (
                            <button
                              key={quick}
                              type="button"
                              onClick={() => setStatusMessage(quick)}
                              className={`min-h-[28px] px-2.5 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
                                statusMessage === quick
                                  ? 'border-[#008069] bg-[#008069]/12 text-[#008069] dark:border-[#00A884] dark:text-[#00A884]'
                                  : 'border-[#E9EDEF] dark:border-[#2A3942] text-[#54656F] dark:text-[#AEBAC1]'
                              }`}
                            >
                              {quick}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Public @username Row */}
                  <div className="px-4 sm:px-6 py-4 flex items-start gap-4">
                    <AtSign className="h-5 w-5 text-[#667781] dark:text-[#8696A0] mt-2.5 shrink-0" />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="profile-username"
                          className="text-xs font-medium text-[#667781] dark:text-[#8696A0]"
                        >
                          Username
                        </label>
                        {isValidUsernameFormat(username) && (
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard.writeText(`@${normalizeUsername(username)}`);
                              setCopiedHandle(true);
                              window.setTimeout(() => setCopiedHandle(false), 1800);
                            }}
                            className="text-[11px] font-mono text-[#008069] dark:text-[#00A884] hover:underline cursor-pointer"
                          >
                            {copiedHandle ? 'Copied' : 'Copy @handle'}
                          </button>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <div className="relative flex-1">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-[#667781]">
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
                            className="w-full min-h-[42px] rounded-xl border border-[#E9EDEF] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#202C33] pl-8 pr-3 text-sm font-mono text-[#111B21] dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#00A884]/60"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCheckUsername()}
                          className="min-h-[42px] px-3.5 rounded-xl border border-[#E9EDEF] dark:border-[#2A3942] text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] hover:bg-[#F5F6F6] dark:hover:bg-[#202C33] cursor-pointer shrink-0"
                        >
                          {usernameStatus.state === 'checking' ? '...' : 'Check'}
                        </button>
                      </div>
                      {usernameStatus.message && (
                        <p
                          className={`text-[11px] ${
                            usernameStatus.state === 'available'
                              ? 'text-[#008069] dark:text-[#00A884]'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {usernameStatus.message}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Detailed Bio / Links up to 5,000 words */}
                  <div className="px-4 sm:px-6 py-4 flex items-start gap-4">
                    <FileText className="h-5 w-5 text-[#667781] dark:text-[#8696A0] mt-2.5 shrink-0" />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="profile-bio"
                          className="text-xs font-medium text-[#667781] dark:text-[#8696A0]"
                        >
                          Detailed Bio &amp; Links (up to 5,000 words)
                        </label>
                        <span
                          className={`text-[11px] font-mono tabular-nums ${
                            bioWordCount >= MAX_PROFILE_BIO_WORDS
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-[#667781] dark:text-[#8696A0]'
                          }`}
                        >
                          {bioWordCount.toLocaleString()} / {MAX_PROFILE_BIO_WORDS.toLocaleString()}
                        </span>
                      </div>
                      <textarea
                        id="profile-bio"
                        rows={4}
                        maxLength={MAX_PROFILE_BIO_CHARS}
                        value={bio}
                        onChange={(e) => setBio(truncateToMaxWords(e.target.value, MAX_PROFILE_BIO_WORDS))}
                        placeholder="Add your short bio, interests, https:// links, or messenger handles..."
                        className="w-full rounded-xl border border-[#E9EDEF] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 py-2.5 text-sm text-[#111B21] dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#00A884]/60 resize-y leading-relaxed"
                      />
                    </div>
                  </div>

                  {/* Phone Row */}
                  <div className="px-4 sm:px-6 py-4 flex items-start gap-4">
                    <Phone className="h-5 w-5 text-[#667781] dark:text-[#8696A0] mt-2.5 shrink-0" />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="profile-phone-number"
                          className="text-xs font-medium text-[#667781] dark:text-[#8696A0]"
                        >
                          Phone (Optional)
                        </label>
                        <button
                          type="button"
                          onClick={() => setActiveTab('privacy')}
                          className="text-[11px] text-[#008069] dark:text-[#00A884] hover:underline cursor-pointer"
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
                        className="w-full min-h-[42px] rounded-xl border border-[#E9EDEF] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 text-sm font-mono text-[#111B21] dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#00A884]/60"
                      />
                    </div>
                  </div>
                </section>

                {/* Social Media & Messenger Links Editor */}
                <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] p-4 sm:p-6">
                  <SocialLinksEditor
                    links={socialLinks}
                    onChange={setSocialLinks}
                    commitDraftRef={socialDraftRef}
                  />
                </section>

                {/* Account Created & Username History */}
                <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] px-4 sm:px-6 py-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="flex items-center gap-3">
                    <CalendarClock className="h-5 w-5 text-[#00A884] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                        Profile Created
                      </p>
                      <p className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                        {formattedCreatedAt}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <History className="h-5 w-5 text-[#00A884] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                        @username Changes
                      </p>
                      <p className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                        Changed {usernameChangeCount} {usernameChangeCount === 1 ? 'time' : 'times'}
                      </p>
                    </div>
                  </div>
                </section>
              </>
            )}

            {activeTab === 'privacy' && (
              <div className="space-y-2.5 pt-2">
                {/* 1-Tap Privacy Presets */}
                <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                      1-Tap Privacy Templates
                    </span>
                    <span className="text-xs text-[#667781] dark:text-[#8696A0]">
                      Or customize below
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
                          ? 'border-[#008069] bg-[#008069]/10 text-[#008069] dark:border-[#00A884] dark:text-[#00A884]'
                          : 'border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] text-[#111B21] dark:text-[#E9EDEF]'
                      }`}
                    >
                      <p className="text-xs font-bold">Public &amp; Open</p>
                      <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                        Easy for friends &amp; peers to find you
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
                          ? 'border-[#008069] bg-[#008069]/10 text-[#008069] dark:border-[#00A884] dark:text-[#00A884]'
                          : 'border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] text-[#111B21] dark:text-[#E9EDEF]'
                      }`}
                    >
                      <p className="text-xs font-bold">Contacts Balanced</p>
                      <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                        Calls &amp; stories for saved contacts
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
                          ? 'border-[#008069] bg-[#008069]/10 text-[#008069] dark:border-[#00A884] dark:text-[#00A884]'
                          : 'border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] text-[#111B21] dark:text-[#E9EDEF]'
                      }`}
                    >
                      <p className="text-xs font-bold">Private / Stealth</p>
                      <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                        Hide presence, cover &amp; public search
                      </p>
                    </button>
                  </div>
                </section>

                {/* Presence & Visibility Controls */}
                <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
                  <div className="p-4 sm:p-5 space-y-2">
                    <span className="block text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                      My Current Presence
                    </span>
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33]">
                      {(['online', 'away', 'offline'] as UserPresence[]).map((state) => (
                        <button
                          key={state}
                          type="button"
                          onClick={() => setPresence(state)}
                          className={`min-h-[40px] rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                            presence === state
                              ? 'bg-white dark:bg-[#111B21] text-[#008069] dark:text-[#00A884] shadow-xs'
                              : 'text-[#667781] dark:text-[#8696A0]'
                          }`}
                        >
                          {state}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Who Sees Online */}
                  <div className="p-4 sm:p-5 space-y-2.5">
                    <div className="flex items-center gap-2">
                      {onlineVisibility === 'nobody' ? (
                        <EyeOff className="h-4 w-4 text-[#00A884]" />
                      ) : onlineVisibility === 'specific' ? (
                        <Users className="h-4 w-4 text-[#00A884]" />
                      ) : (
                        <Eye className="h-4 w-4 text-[#00A884]" />
                      )}
                      <span className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                        Last Seen &amp; Online Visibility
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 p-1 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33]">
                      {(
                        [
                          ['everyone', 'Everyone'],
                          ['contacts', 'My Contacts'],
                          ['except', 'Except...'],
                          ['specific', 'Selected'],
                          ['nobody', 'Nobody'],
                        ] as [OnlineVisibility, string][]
                      ).map(([vis, label]) => (
                        <button
                          key={vis}
                          type="button"
                          onClick={() => setOnlineVisibility(vis)}
                          className={`min-h-[40px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            onlineVisibility === vis
                              ? 'bg-white dark:bg-[#111B21] text-[#008069] dark:text-[#00A884] shadow-xs'
                              : 'text-[#667781] dark:text-[#8696A0]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                      {onlineVisibility === 'everyone'
                        ? 'Anyone messaging or viewing your profile can see your live online state and last seen time.'
                        : onlineVisibility === 'contacts'
                        ? 'Only people saved in your contacts list can see when you are online or last seen.'
                        : onlineVisibility === 'except'
                        ? 'All saved contacts except the people excluded below can see your last seen time.'
                        : onlineVisibility === 'specific'
                        ? 'Only the contacts checked below can see your online indicator and last seen time.'
                        : 'Your last seen timestamp is hidden from everyone.'}
                    </p>

                    <div className="pt-1 space-y-1.5">
                      <span className="block text-[11px] font-semibold text-[#667781] dark:text-[#8696A0]">
                        Who can see when I&apos;m online
                      </span>
                      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33]">
                        {(
                          [
                            ['everyone', 'Everyone'],
                            ['same_as_last_seen', 'Same as last seen'],
                          ] as [OnlineShareMode, string][]
                        ).map(([mode, label]) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setOnlineShareMode(mode)}
                            className={`min-h-[36px] px-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              onlineShareMode === mode
                                ? 'bg-white dark:bg-[#111B21] text-[#008069] dark:text-[#00A884] shadow-xs'
                                : 'text-[#667781] dark:text-[#8696A0]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {onlineVisibility === 'except' && (
                      <div className="rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#111B21] dark:text-[#E9EDEF]">
                            Excluded Contacts ({onlineExceptUids.length})
                          </span>
                          {savedContacts.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setOnlineExceptUids(
                                  onlineExceptUids.length === savedContacts.length
                                    ? []
                                    : savedContacts.map((c) => c.contactUid)
                                )
                              }
                              className="text-[#008069] dark:text-[#00A884] font-semibold hover:underline cursor-pointer"
                            >
                              {onlineExceptUids.length === savedContacts.length
                                ? 'Clear all'
                                : 'Exclude all'}
                            </button>
                          )}
                        </div>
                        {savedContacts.length === 0 ? (
                          <p className="text-xs text-[#667781]">Save contacts first to exclude people.</p>
                        ) : (
                          <div className="max-h-32 overflow-y-auto divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
                            {savedContacts.map((c) => (
                              <label
                                key={c.contactUid}
                                className="flex items-center justify-between gap-3 py-2 text-xs cursor-pointer"
                              >
                                <span className="text-[#111B21] dark:text-[#E9EDEF] truncate font-medium">
                                  {c.displayName}
                                </span>
                                <input
                                  type="checkbox"
                                  checked={onlineExceptUids.includes(c.contactUid)}
                                  onChange={() => toggleExceptOnlineUid(c.contactUid)}
                                  className="h-4 w-4 accent-[#008069] rounded cursor-pointer shrink-0"
                                />
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {onlineVisibility === 'specific' && (
                      <div className="rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#111B21] dark:text-[#E9EDEF]">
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
                              className="text-[#008069] dark:text-[#00A884] font-semibold hover:underline cursor-pointer"
                            >
                              {onlineVisibleUids.length === savedContacts.length
                                ? 'Clear all'
                                : 'Select all'}
                            </button>
                          )}
                        </div>
                        {savedContacts.length === 0 ? (
                          <p className="text-xs text-[#667781]">Save contacts first to select viewers.</p>
                        ) : (
                          <div className="max-h-32 overflow-y-auto divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
                            {savedContacts.map((c) => (
                              <label
                                key={c.contactUid}
                                className="flex items-center justify-between gap-3 py-2 text-xs cursor-pointer"
                              >
                                <span className="text-[#111B21] dark:text-[#E9EDEF] truncate font-medium">
                                  {c.displayName}
                                </span>
                                <input
                                  type="checkbox"
                                  checked={onlineVisibleUids.includes(c.contactUid)}
                                  onChange={() => toggleOnlineUid(c.contactUid)}
                                  className="h-4 w-4 accent-[#008069] rounded cursor-pointer shrink-0"
                                />
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Who Sees Profile & Wall Cover */}
                  <div className="p-4 sm:p-5 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Lock className="h-4 w-4 text-[#00A884]" />
                      <span className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                        Profile Photo, Wall Cover &amp; About Visibility
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33]">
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
                              ? 'bg-white dark:bg-[#111B21] text-[#008069] dark:text-[#00A884] shadow-xs'
                              : 'text-[#667781] dark:text-[#8696A0]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {profileVisibility === 'specific' && (
                      <div className="rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#111B21] dark:text-[#E9EDEF]">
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
                              className="text-[#008069] dark:text-[#00A884] font-semibold hover:underline cursor-pointer"
                            >
                              {profileVisibleUids.length === savedContacts.length
                                ? 'Clear all'
                                : 'Select all'}
                            </button>
                          )}
                        </div>
                        {savedContacts.length === 0 ? (
                          <p className="text-xs text-[#667781]">Save contacts first to select viewers.</p>
                        ) : (
                          <div className="max-h-32 overflow-y-auto divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
                            {savedContacts.map((c) => (
                              <label
                                key={c.contactUid}
                                className="flex items-center justify-between gap-3 py-2 text-xs cursor-pointer"
                              >
                                <span className="text-[#111B21] dark:text-[#E9EDEF] truncate font-medium">
                                  {c.displayName}
                                </span>
                                <input
                                  type="checkbox"
                                  checked={profileVisibleUids.includes(c.contactUid)}
                                  onChange={() => toggleProfileUid(c.contactUid)}
                                  className="h-4 w-4 accent-[#008069] rounded cursor-pointer shrink-0"
                                />
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </section>

                {/* Discovery Switches */}
                <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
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
                        : 'Allow discovery via your mobile number',
                      checked: allowSearchByPhone,
                      onToggle: () => setAllowSearchByPhone((v) => !v),
                    },
                    {
                      label: 'Find me by Email Address',
                      desc: `Allow people who know ${profile.email} to find you`,
                      checked: allowSearchByEmail,
                      onToggle: () => setAllowSearchByEmail((v) => !v),
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-4 p-4 sm:px-5 min-h-[56px]"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-[#667781] dark:text-[#8696A0] truncate">
                          {item.desc}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={item.checked}
                        aria-label={item.label}
                        onClick={item.onToggle}
                        className={`min-h-[32px] min-w-[56px] px-2.5 rounded-full text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                          item.checked
                            ? 'bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21]'
                            : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#667781] dark:text-[#8696A0]'
                        }`}
                      >
                        {item.checked ? 'On' : 'Off'}
                      </button>
                    </div>
                  ))}
                </section>

                {/* Messages, Calls, Groups, Status */}
                <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] p-4 sm:p-5 space-y-4">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[#667781] dark:text-[#8696A0]">
                      Who Can Message Me
                    </span>
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33]">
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
                              ? 'bg-white dark:bg-[#111B21] text-[#008069] dark:text-[#00A884] shadow-xs'
                              : 'text-[#667781] dark:text-[#8696A0]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[#667781] dark:text-[#8696A0]">
                      Calls Privacy
                    </span>
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33]">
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
                              ? 'bg-white dark:bg-[#111B21] text-[#008069] dark:text-[#00A884] shadow-xs'
                              : 'text-[#667781] dark:text-[#8696A0]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[#667781] dark:text-[#8696A0]">
                      Groups Invites
                    </span>
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33]">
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
                              ? 'bg-white dark:bg-[#111B21] text-[#008069] dark:text-[#00A884] shadow-xs'
                              : 'text-[#667781] dark:text-[#8696A0]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 pt-1">
                    <span className="block text-xs font-medium text-[#667781] dark:text-[#8696A0]">
                      Status Updates Privacy
                    </span>
                    <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33]">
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
                              ? 'bg-white dark:bg-[#111B21] text-[#008069] dark:text-[#00A884] shadow-xs'
                              : 'text-[#667781] dark:text-[#8696A0]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {statusVisibility === 'specific' && (
                      <div className="rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-3 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#111B21] dark:text-[#E9EDEF]">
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
                              className="text-[#008069] dark:text-[#00A884] font-semibold hover:underline cursor-pointer"
                            >
                              {statusVisibleUids.length === savedContacts.length
                                ? 'Clear all'
                                : 'Select all'}
                            </button>
                          )}
                        </div>
                        {savedContacts.length === 0 ? (
                          <p className="text-xs text-[#667781]">Save contacts first to pick viewers.</p>
                        ) : (
                          <div className="max-h-28 overflow-y-auto divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
                            {savedContacts.map((c) => (
                              <label
                                key={c.contactUid}
                                className="flex items-center justify-between gap-3 py-2 text-xs cursor-pointer"
                              >
                                <span className="text-[#111B21] dark:text-[#E9EDEF] truncate font-medium">
                                  {c.displayName}
                                </span>
                                <input
                                  type="checkbox"
                                  checked={statusVisibleUids.includes(c.contactUid)}
                                  onChange={() => toggleStatusUid(c.contactUid)}
                                  className="h-4 w-4 accent-[#008069] rounded cursor-pointer shrink-0"
                                />
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-4 pt-3 border-t border-[#E9EDEF] dark:border-[#222E35]">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                        Show Safety Number Publicly
                      </p>
                      <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                        Let contacts confirm your E2E fingerprint on your profile card
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={showSafetyNumberPublicly}
                      onClick={() => setShowSafetyNumberPublicly((v) => !v)}
                      className={`min-h-[32px] min-w-[56px] px-2.5 rounded-full text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                        showSafetyNumberPublicly
                          ? 'bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21]'
                          : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#667781]'
                      }`}
                    >
                      {showSafetyNumberPublicly ? 'On' : 'Off'}
                    </button>
                  </div>
                </section>
              </div>
            )}

            {activeTab === 'alerts' && (
              <div className="space-y-2.5 pt-2">
                <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] p-4 sm:p-5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-[#111B21] dark:text-[#E9EDEF]">
                      Profile Views &amp; Real-Time Alerts
                    </p>
                    <p className="text-xs text-[#667781] dark:text-[#8696A0] mt-0.5">
                      {myProfileViewsCount} recorded visit{myProfileViewsCount === 1 ? '' : 's'} on your profile · {watchedPresenceUids.length} watched contact{watchedPresenceUids.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  {onPreviewOwnProfile && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onPreviewOwnProfile();
                      }}
                      className="min-h-[36px] px-3.5 rounded-full bg-[#E7FCE3] dark:bg-[#0A332C] text-xs font-semibold text-[#008069] dark:text-[#00A884] shrink-0 whitespace-nowrap cursor-pointer"
                    >
                      See Viewers
                    </button>
                  )}
                </section>

                <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
                  {[
                    {
                      label: 'Track & Share Profile Views',
                      desc: 'See who visited your profile and let others see when you visit theirs',
                      checked: profileViewsEnabled,
                      onToggle: () => setProfileViewsEnabled((v) => !v),
                    },
                    {
                      label: 'Profile View Alerts',
                      desc: 'Notify me in real time when someone views my profile',
                      checked: notifyOnProfileView && profileViewsEnabled,
                      disabled: !profileViewsEnabled,
                      onToggle: () => setNotifyOnProfileView((v) => !v),
                    },
                    {
                      label: 'New Follower & Subscriber Alerts',
                      desc: 'Alert me when someone follows or subscribes to my profile',
                      checked: notifyOnFollow,
                      onToggle: () => setNotifyOnFollow((v) => !v),
                    },
                    {
                      label: 'Contact Came Online Alerts',
                      desc: 'Alert me when a watched or subscribed contact comes online',
                      checked: notifyOnOnline,
                      onToggle: () => setNotifyOnOnline((v) => !v),
                    },
                    {
                      label: 'Contact Went Offline Alerts',
                      desc: 'Alert me when a watched or subscribed contact goes offline',
                      checked: notifyOnOffline,
                      onToggle: () => setNotifyOnOffline((v) => !v),
                    },
                    {
                      label: 'Subscribed Stories & Feed Alerts',
                      desc: 'Alert me when people I subscribe to publish a story or feed post',
                      checked: notifySubscribedContent,
                      onToggle: () => setNotifySubscribedContent((v) => !v),
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-4 p-4 sm:px-5 min-h-[58px]"
                    >
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                          {item.desc}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        disabled={item.disabled}
                        aria-checked={item.checked}
                        aria-label={item.label}
                        onClick={item.onToggle}
                        className={`min-h-[32px] min-w-[56px] px-2.5 rounded-full text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-45 ${
                          item.checked
                            ? 'bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21]'
                            : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#667781] dark:text-[#8696A0]'
                        }`}
                      >
                        {item.checked ? 'On' : 'Off'}
                      </button>
                    </div>
                  ))}
                </section>

                {/* Watched Contacts Checklist */}
                <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Wifi className="h-4 w-4 text-[#00A884]" />
                      <span className="text-xs sm:text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                        Watched Contacts ({watchedPresenceUids.length})
                      </span>
                    </div>
                    {savedContacts.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setWatchedPresenceUids(
                            watchedPresenceUids.length === savedContacts.length
                              ? []
                              : savedContacts.map((c) => c.contactUid).slice(0, 100)
                          )
                        }
                        className="text-xs font-semibold text-[#008069] dark:text-[#00A884] hover:underline cursor-pointer"
                      >
                        {watchedPresenceUids.length === savedContacts.length
                          ? 'Clear all'
                          : 'Watch all contacts'}
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                    Subscribed contacts are alerted automatically. Select extra contacts below for 1-tap Online/Offline alerts.
                  </p>
                  {savedContacts.length > 4 && (
                    <div className="relative">
                      <Search className="h-3.5 w-3.5 text-[#667781] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={watchSearch}
                        onChange={(e) => setWatchSearch(e.target.value)}
                        placeholder="Filter contacts..."
                        className="w-full min-h-[38px] rounded-xl bg-[#F7F8FA] dark:bg-[#182229] border border-[#E9EDEF] dark:border-[#222E35] pl-8 pr-3 text-xs text-[#111B21] dark:text-[#E9EDEF]"
                      />
                    </div>
                  )}
                  {savedContacts.length === 0 ? (
                    <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                      Save contacts or open any user profile to toggle Online/Offline alerts.
                    </p>
                  ) : (
                    <div className="max-h-56 overflow-y-auto divide-y divide-[#E9EDEF] dark:divide-[#222E35] rounded-xl border border-[#E9EDEF] dark:border-[#222E35] px-3">
                      {savedContacts
                        .filter((c) =>
                          !watchSearch.trim()
                            ? true
                            : c.displayName.toLowerCase().includes(watchSearch.trim().toLowerCase()) ||
                              (c.phoneNumber || '').toLowerCase().includes(watchSearch.trim().toLowerCase())
                        )
                        .map((c) => {
                          const checked = watchedPresenceUids.includes(c.contactUid);
                          return (
                            <label
                              key={c.contactUid}
                              className="flex items-center justify-between gap-3 py-2.5 text-xs cursor-pointer"
                            >
                              <span className="min-w-0 truncate font-medium text-[#111B21] dark:text-[#E9EDEF]">
                                {c.displayName}
                                {c.phoneNumber ? (
                                  <span className="ml-1.5 font-mono text-[11px] text-[#667781]">
                                    {c.phoneNumber}
                                  </span>
                                ) : null}
                              </span>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setWatchedPresenceUids((prev) =>
                                    prev.includes(c.contactUid)
                                      ? prev.filter((id) => id !== c.contactUid)
                                      : [...prev, c.contactUid].slice(0, 100)
                                  )
                                }
                                className="h-4 w-4 accent-[#008069] rounded cursor-pointer shrink-0"
                              />
                            </label>
                          );
                        })}
                    </div>
                  )}
                </section>
              </div>
            )}

            {activeTab === 'region' && (
              <div className="space-y-2.5 pt-2">
                <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] p-4 sm:p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Globe className="h-4 w-4 text-[#00A884]" />
                      <label
                        htmlFor="profile-locale"
                        className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]"
                      >
                        App Language &amp; Region ({WORLDWIDE_LOCALES.length}+)
                      </label>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowLangPicker(true)}
                        className="min-h-[32px] px-3 rounded-full bg-[#008069] dark:bg-[#00A884] text-[11px] font-semibold text-white dark:text-[#111B21] cursor-pointer"
                      >
                        Search Languages
                      </button>
                      <button
                        type="button"
                        onClick={() => setLocale(detectBrowserLocale())}
                        className="min-h-[32px] px-3 rounded-full border border-[#008069]/40 text-[11px] font-semibold text-[#008069] dark:text-[#00A884] cursor-pointer"
                      >
                        Auto-Detect
                      </button>
                    </div>
                  </div>
                  <select
                    id="profile-locale"
                    value={locale}
                    onChange={(e) => setLocale(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#E9EDEF] dark:border-[#2A3942] bg-[#F7F8FA] dark:bg-[#202C33] px-3.5 text-sm text-[#111B21] dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#00A884]/60"
                  >
                    {WORLDWIDE_LOCALES.map((loc) => (
                      <option key={loc.code} value={loc.code}>
                        {loc.label} · {loc.region} ({loc.code})
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-[#667781] font-mono tabular-nums">
                    Date sample: {formattedSampleTime}
                  </p>
                </section>

                <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
                  <label className="flex items-center justify-between gap-4 p-4 sm:px-5 min-h-[56px] cursor-pointer">
                    <div>
                      <p className="text-sm font-medium text-[#111B21] dark:text-[#E9EDEF]">
                        Typing Indicators
                      </p>
                      <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                        Let contacts see when you are typing
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={typingIndicatorsEnabled}
                      onChange={(e) => setTypingIndicatorsEnabled(e.target.checked)}
                      className="h-5 w-5 accent-[#008069] rounded cursor-pointer shrink-0"
                    />
                  </label>

                  <label className="flex items-center justify-between gap-4 p-4 sm:px-5 min-h-[56px] cursor-pointer">
                    <div>
                      <p className="text-sm font-medium text-[#111B21] dark:text-[#E9EDEF]">
                        Read Receipts
                      </p>
                      <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                        Show blue/emerald delivery checkmarks on messages
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={readReceiptsEnabled}
                      onChange={(e) => setReadReceiptsEnabled(e.target.checked)}
                      className="h-5 w-5 accent-[#008069] rounded cursor-pointer shrink-0"
                    />
                  </label>
                </section>

                <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] p-4 sm:p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                      <LocateFixed className="h-4 w-4 text-[#00A884]" />
                      <span>Set City in About Line via GPS</span>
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
                      className="min-h-[34px] px-3 rounded-full border border-[#008069]/40 text-xs font-semibold text-[#008069] dark:text-[#00A884] cursor-pointer"
                    >
                      Detect City
                    </button>
                  </div>
                  <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                    Uses city-level privacy (~10 km) to update your About line.
                  </p>
                </section>

                <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] p-4 sm:p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                    <Shield className="h-4 w-4 text-[#00A884]" />
                    <span>Your Private Safety Number</span>
                  </div>
                  <p className="mt-1.5 font-mono text-xs text-[#667781] dark:text-[#8696A0] break-all tabular-nums">
                    {myFingerprint || 'Initializing keypair...'}
                  </p>
                </section>
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="px-4 sm:px-6 py-2.5 border-t border-rose-500/20 bg-rose-500/10 shrink-0">
            <p role="alert" className="max-w-3xl w-full mx-auto text-xs font-medium text-rose-600 dark:text-rose-400">
              {error}
            </p>
          </div>
        )}

        {/* Sticky Footer */}
        <footer className="px-4 sm:px-6 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-[#E9EDEF] dark:border-[#222E35] bg-[#F0F2F5] dark:bg-[#202C33] shrink-0">
          <div className="max-w-3xl w-full mx-auto flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-full border border-[#E9EDEF] dark:border-[#2A3942] bg-white dark:bg-[#111B21] text-xs sm:text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF] hover:opacity-90 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-6 rounded-full bg-[#008069] hover:bg-[#017561] dark:bg-[#00A884] dark:hover:bg-[#06CF9C] text-xs sm:text-sm font-semibold text-white dark:text-[#111B21] disabled:opacity-50 cursor-pointer"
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
