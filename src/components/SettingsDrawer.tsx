import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Ban,
  Bell,
  Bot,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  Fingerprint,
  Globe,
  HelpCircle,
  Image as ImageIcon,
  Keyboard,
  KeyRound,
  Languages,
  Layers,
  Lock,
  LogOut,
  Megaphone,
  Mic,
  Moon,
  Navigation,
  Palette,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  Sliders,
  Sparkles,
  Sun,
  Upload,
  User as UserIcon,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import {
  enrollBiometricPasskey,
  hashFallbackPin,
  isPlatformBiometricAvailable,
} from '../lib/biometrics';
import { CHAT_WALLPAPER_PRESETS, resolveChatWallpaperStyle } from '../lib/chatWallpapers';
import { compressImageToFit } from '../lib/crypto';
import { getLocaleOption } from '../lib/locales';
import { useTranslation } from '../lib/i18n';
import { savePushDeviceSubscription } from '../lib/chatService';
import {
  registerPushSubscription,
  requestPushPermission,
  showPushNotification,
} from '../lib/notifications';
import { ProfileAvatar, ProfileCoverBanner } from './ProfileMediaVisuals';
import type {
  CallMode,
  ChatBubbleStyle,
  ChatCustomization,
  ChatRoom,
  ChatWallpaperPatternId,
  PhoneContact,
  StatusDurationHours,
  SystemAnnouncement,
  ThemePreference,
  UserContact,
  UserPrivateProfile,
  WorkspaceSettings,
} from '../types/chat';
import { LanguagePicker } from './LanguagePicker';
import { PWAInstallButton } from './PWAInstallButton';
import type { SupportTab } from './SupportModal';

interface SettingsDrawerProps {
  isOpen: boolean;
  initialSection?: 'all' | 'customization';
  onClose: () => void;
  profile: UserPrivateProfile;
  locale: string;
  onChangeLocale?: (newLocale: string) => void | Promise<void>;
  isAdmin: boolean;
  workspaceSettings: Omit<WorkspaceSettings, 'updatedBy' | 'updatedAt'>;
  announcements: SystemAnnouncement[];
  chats: ChatRoom[];
  activeChatId: string | null;
  chatCustomizations: Record<string, ChatCustomization>;
  savedContacts: UserContact[];
  phoneContacts: PhoneContact[];
  theme: ThemePreference;
  soundEnabled: boolean;
  enterToSend: boolean;
  imageQualityPreset: 'standard' | 'saver';
  textScalePct: number;
  autoLockMinutes: number;
  defaultStatusHours: StatusDurationHours;
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onToggleEnterToSend: () => void;
  onChangeImageQuality: (preset: 'standard' | 'saver') => void;
  onChangeTextScale: (pct: number) => void;
  onChangeAutoLockMinutes: (mins: number) => void;
  onChangeDefaultStatusHours: (hours: StatusDurationHours) => void;
  onSaveChatCustomization: (
    chatId: string,
    input: {
      patternId: ChatWallpaperPatternId;
      customImageDataUrl?: string | null;
      dimOpacity: number;
      bubbleStyle?: ChatBubbleStyle;
    }
  ) => Promise<void>;
  onResetChatCustomization: (chatId: string) => Promise<void>;
  onOpenProfile: () => void;
  onOpenProfileViewer: () => void;
  onOpenDiscover: () => void;
  onOpenPagesGroups: () => void;
  onOpenAdmin: () => void;
  onOpenSupport?: (tab?: SupportTab) => void;
  onOpenDemoAiCall?: (mode: CallMode) => void;
  blockedCount?: number;
  hiddenCount?: number;
  onUpdateBiometric: (enabled: boolean, credentialId?: string) => Promise<void>;
  onUpdatePush: (enabled: boolean) => Promise<void>;
  onLockNow: () => void;
  onSignOut: () => void;
  pendingOutboxCount: number;
  onFlushOutbox: () => Promise<void>;
  liveLocationDefaultMins?: number;
  liveLocationPingSec?: number;
  distanceUnit?: 'km' | 'mi';
  onChangeLiveLocationDefaultMins?: (mins: number) => void;
  onChangeLiveLocationPingSec?: (sec: number) => void;
  onChangeDistanceUnit?: (unit: 'km' | 'mi') => void;
  onOpenUniversalSearch?: () => void;
  draftsCount?: number;
  onOpenMediaEditor?: () => void;
  unresolvedIssuesCount?: number;
  onOpenDiagnostics?: () => void;
  autoDiagnosticsEnabled?: boolean;
  onToggleAutoDiagnostics?: (enabled: boolean) => void;
  animatedReactionsEnabled?: boolean;
  onToggleAnimatedReactions?: (enabled: boolean) => void;
  hasKeyBackup?: boolean;
  onOpenKeyBackup?: () => void;
  privacyShieldEnabled?: boolean;
  onTogglePrivacyShield?: (enabled: boolean) => void;
  lockOnTabSwitch?: boolean;
  onToggleLockOnTabSwitch?: (enabled: boolean) => void;
  onClearDeviceCache?: () => Promise<void>;
  onSignOutAndWipeDevice?: () => Promise<void>;
  voicePlaybackSpeed?: 1 | 1.5 | 2;
  onChangeVoicePlaybackSpeed?: (speed: 1 | 1.5 | 2) => void;
  voiceAutoPlayNext?: boolean;
  onToggleVoiceAutoPlayNext?: (enabled: boolean) => void;
  autoAdvanceStories?: boolean;
  onToggleAutoAdvanceStories?: (enabled: boolean) => void;
  defaultCallDataSaver?: boolean;
  onToggleDefaultCallDataSaver?: (enabled: boolean) => void;
  onUpdatePrivacyPrefs?: (
    patch: Partial<
      Pick<
        UserPrivateProfile,
        | 'onlineVisibility'
        | 'onlineVisibleUids'
        | 'onlineExceptUids'
        | 'onlineShareMode'
        | 'readReceiptsEnabled'
        | 'typingIndicatorsEnabled'
        | 'statusVisibility'
        | 'callPermission'
      >
    >
  ) => Promise<void>;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  isOpen,
  initialSection = 'all',
  onClose,
  profile,
  locale,
  onChangeLocale,
  isAdmin,
  workspaceSettings,
  announcements,
  chats,
  activeChatId,
  chatCustomizations,
  savedContacts,
  phoneContacts,
  theme,
  soundEnabled,
  enterToSend,
  imageQualityPreset,
  textScalePct,
  autoLockMinutes,
  defaultStatusHours,
  onToggleTheme,
  onToggleSound,
  onToggleEnterToSend,
  onChangeImageQuality,
  onChangeTextScale,
  onChangeAutoLockMinutes,
  onChangeDefaultStatusHours,
  onSaveChatCustomization,
  onResetChatCustomization,
  onOpenProfile,
  onOpenProfileViewer,
  onOpenDiscover,
  onOpenPagesGroups,
  onOpenAdmin,
  onOpenSupport,
  onOpenDemoAiCall,
  blockedCount = 0,
  hiddenCount = 0,
  onUpdateBiometric,
  onUpdatePush,
  onLockNow,
  onSignOut,
  pendingOutboxCount,
  onFlushOutbox,
  liveLocationDefaultMins = 30,
  liveLocationPingSec = 10,
  distanceUnit = 'km',
  onChangeLiveLocationDefaultMins,
  onChangeLiveLocationPingSec,
  onChangeDistanceUnit,
  onOpenUniversalSearch,
  draftsCount = 0,
  onOpenMediaEditor,
  unresolvedIssuesCount = 0,
  onOpenDiagnostics,
  autoDiagnosticsEnabled = true,
  onToggleAutoDiagnostics,
  animatedReactionsEnabled = true,
  onToggleAnimatedReactions,
  hasKeyBackup = false,
  onOpenKeyBackup,
  privacyShieldEnabled = true,
  onTogglePrivacyShield,
  lockOnTabSwitch = false,
  onToggleLockOnTabSwitch,
  onClearDeviceCache,
  onSignOutAndWipeDevice,
  voicePlaybackSpeed = 1,
  onChangeVoicePlaybackSpeed,
  voiceAutoPlayNext = true,
  onToggleVoiceAutoPlayNext,
  autoAdvanceStories = true,
  onToggleAutoAdvanceStories,
  defaultCallDataSaver = false,
  onToggleDefaultCallDataSaver,
  onUpdatePrivacyPrefs,
}) => {
  const { t } = useTranslation(locale);
  const [settingsQuery, setSettingsQuery] = useState('');
  const [showLanguagePicker, setShowLanguagePicker] = useState(false);
  const [platformBioAvailable, setPlatformBioAvailable] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [confirmWipeArmed, setConfirmWipeArmed] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [privacyBusy, setPrivacyBusy] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const [showPrivacySection, setShowPrivacySection] = useState(true);
  const [showCustomizationSection, setShowCustomizationSection] = useState(
    initialSection === 'customization'
  );
  const [showSlidersSection, setShowSlidersSection] = useState(false);
  const [showMessagingSection, setShowMessagingSection] = useState(true);
  const [showToolsSection, setShowToolsSection] = useState(false);
  const [showUpdatesSection, setShowUpdatesSection] = useState(false);

  // Per-chat wallpaper customization editor state
  const [selectedChatId, setSelectedChatId] = useState<string>('');
  const [draftPatternId, setDraftPatternId] = useState<ChatWallpaperPatternId>('default');
  const [draftCustomImage, setDraftCustomImage] = useState<string | null>(null);
  const [draftDimOpacity, setDraftDimOpacity] = useState<number>(30);
  const [draftBubbleStyle, setDraftBubbleStyle] = useState<ChatBubbleStyle>('default');
  const [savingWallpaper, setSavingWallpaper] = useState(false);

  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const customizationSectionRef = useRef<HTMLDivElement | null>(null);

  const normalizedSettingsQuery = settingsQuery.trim().toLowerCase();
  const matchesSection = (keywords: string) =>
    !normalizedSettingsQuery || keywords.toLowerCase().includes(normalizedSettingsQuery);

  useEffect(() => {
    if (!isOpen) return;
    setStatusMsg(null);
    void isPlatformBiometricAvailable().then(setPlatformBioAvailable);

    const fallbackId = activeChatId || chats[0]?.id || '';
    setSelectedChatId(fallbackId);

    if (initialSection === 'customization') {
      setShowCustomizationSection(true);
      window.setTimeout(() => {
        customizationSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 90);
    }
  }, [isOpen, initialSection, activeChatId, chats]);

  // Sync draft editor values whenever selectedChatId or saved customizations update
  useEffect(() => {
    if (!selectedChatId) return;
    const saved = chatCustomizations[selectedChatId];
    if (saved) {
      setDraftPatternId(saved.patternId || 'default');
      setDraftCustomImage(saved.customImageDataUrl || null);
      setDraftDimOpacity(typeof saved.dimOpacity === 'number' ? saved.dimOpacity : 30);
      setDraftBubbleStyle(saved.bubbleStyle || 'default');
    } else {
      setDraftPatternId('default');
      setDraftCustomImage(null);
      setDraftDimOpacity(30);
      setDraftBubbleStyle('default');
    }
  }, [selectedChatId, chatCustomizations]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showLanguagePicker) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, showLanguagePicker, onClose]);

  if (!isOpen) return null;

  const formatDate = (ms?: number | null) => {
    if (!ms) return '';
    try {
      return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(ms));
    } catch {
      return new Date(ms).toLocaleDateString();
    }
  };

  const handlePickWallpaperPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusMsg(null);
    try {
      const compressed = await compressImageToFit(file, {
        maxDataUrlLength: 370000,
        maxDim: 1200,
        minDim: 420,
        initialQuality: 0.78,
        minQuality: 0.42,
      });
      setDraftCustomImage(compressed);
      setDraftPatternId('custom');
      setStatusMsg('Custom wallpaper loaded — tap "Save for This Chat" to apply.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to process wallpaper photo.');
    }
  };

  const handleSaveWallpaper = async () => {
    if (!selectedChatId) return;
    setSavingWallpaper(true);
    setStatusMsg(null);
    try {
      await onSaveChatCustomization(selectedChatId, {
        patternId: draftPatternId,
        customImageDataUrl: draftPatternId === 'custom' ? draftCustomImage : null,
        dimOpacity: draftDimOpacity,
        bubbleStyle: draftBubbleStyle,
      });
      const targetTitle = chats.find((c) => c.id === selectedChatId)?.title || 'this chat';
      setStatusMsg(`Saved chat theme & wallpaper for "${targetTitle}".`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to save chat customization.');
    } finally {
      setSavingWallpaper(false);
    }
  };

  const handleResetWallpaper = async () => {
    if (!selectedChatId) return;
    setSavingWallpaper(true);
    setStatusMsg(null);
    try {
      await onResetChatCustomization(selectedChatId);
      setDraftPatternId('default');
      setDraftCustomImage(null);
      setDraftDimOpacity(30);
      setDraftBubbleStyle('default');
      setStatusMsg('Reset this chat room back to Clean Default appearance.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to reset chat customization.');
    } finally {
      setSavingWallpaper(false);
    }
  };

  const handleEnrollBiometrics = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const { credentialId } = await enrollBiometricPasskey(
        profile.uid,
        profile.email,
        profile.displayName
      );
      await onUpdateBiometric(true, credentialId);
      setStatusMsg('Device biometric passkey enrolled (Fingerprint / Face ID).');
    } catch (err) {
      setStatusMsg(
        err instanceof Error
          ? `${err.message} You can still set a 6-digit device recovery PIN below.`
          : 'Biometric enrollment unavailable in this context.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput.trim().length < 4) {
      setStatusMsg('Enter at least 4 digits for the device PIN.');
      return;
    }
    const hashed = await hashFallbackPin(profile.uid, pinInput.trim());
    localStorage.setItem(`clearline_pin_${profile.uid}`, hashed);
    await onUpdateBiometric(true, profile.biometricCredentialId);
    setPinInput('');
    setStatusMsg('Device lock enabled with recovery PIN.');
  };

  const handleEnablePush = async () => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const perm = await requestPushPermission();
      if (perm === 'granted') {
        await onUpdatePush(true);
        const pushPayload = await registerPushSubscription();
        if (pushPayload) {
          await savePushDeviceSubscription(profile.uid, {
            deviceId: pushPayload.deviceId,
            endpoint: pushPayload.endpoint,
            p256dh: pushPayload.p256dh,
            auth: pushPayload.auth,
            permission: pushPayload.permission,
          }).catch(() => {});
        }
        await showPushNotification(
          'ClearLine Notifications Active',
          'You will receive real-time alerts for encrypted messages and voice or video calls.'
        );
        setStatusMsg('Real-time push notifications enabled & device registered.');
      } else {
        await onUpdatePush(false);
        setStatusMsg('Notification permission was denied in browser settings.');
      }
    } finally {
      setBusy(false);
    }
  };

  const profileLink = `${window.location.origin}/?connect=${encodeURIComponent(
    profile.username && profile.allowSearchByUsername !== false ? `@${profile.username}` : profile.uid
  )}`;

  const handleCopyHandleLink = async () => {
    try {
      await navigator.clipboard.writeText(profileLink);
      setCopiedLink(true);
      setStatusMsg('Copied your ClearLine profile invite link.');
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setStatusMsg('Could not copy invite link to clipboard.');
    }
  };

  const triggerDownload = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportVcf = () => {
    const cards: string[] = [];
    for (const c of savedContacts) {
      if (!c.phoneNumber && !c.displayName) continue;
      cards.push(
        [
          'BEGIN:VCARD',
          'VERSION:3.0',
          `FN:${c.displayName}`,
          c.phoneNumber ? `TEL;TYPE=CELL:${c.phoneNumber}` : '',
          (c.listTags || []).length > 0 ? `CATEGORIES:${(c.listTags || []).join(',')}` : '',
          'END:VCARD',
        ]
          .filter(Boolean)
          .join('\n')
      );
    }
    for (const p of phoneContacts) {
      cards.push(
        [
          'BEGIN:VCARD',
          'VERSION:3.0',
          `FN:${p.name}`,
          `TEL;TYPE=CELL:${p.phoneNumber}`,
          (p.listTags || []).length > 0 ? `CATEGORIES:${(p.listTags || []).join(',')}` : '',
          'END:VCARD',
        ]
          .filter(Boolean)
          .join('\n')
      );
    }
    if (cards.length === 0) {
      setStatusMsg('No contacts available to export yet.');
      return;
    }
    triggerDownload('clearline-contacts.vcf', cards.join('\n'), 'text/vcard;charset=utf-8');
    setStatusMsg(`Exported ${cards.length} contact(s) as clearline-contacts.vcf.`);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      account: {
        uid: profile.uid,
        displayName: profile.displayName,
        username: profile.username || null,
      },
      savedContacts: savedContacts.map((c) => ({
        displayName: c.displayName,
        phoneNumber: c.phoneNumber || null,
        listTags: c.listTags || [],
        safetyFingerprint: c.safetyFingerprint,
      })),
      phoneContacts: phoneContacts.map((p) => ({
        name: p.name,
        phoneNumber: p.phoneNumber,
        listTags: p.listTags || [],
        matchedOnClearLine: Boolean(p.matchedUid),
      })),
    };
    triggerDownload(
      'clearline-contacts-backup.json',
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8'
    );
    setStatusMsg('Downloaded JSON contacts backup.');
  };

  const privacyLabel =
    profile.profileVisibility === 'private'
      ? 'Private Profile'
      : profile.profileVisibility === 'specific'
      ? `Specific Contacts (${profile.profileVisibleUids?.length || 0})`
      : 'Public Profile';

  const previewResolved = resolveChatWallpaperStyle(
    {
      patternId: draftPatternId,
      customImageDataUrl: draftCustomImage || undefined,
      dimOpacity: draftDimOpacity,
    },
    theme
  );

  const previewRadiusClass =
    draftBubbleStyle === 'classic' ? 'rounded-xl' : 'rounded-2xl';
  const previewPaddingClass =
    draftBubbleStyle === 'compact' ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs';

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md px-3 sm:px-6 min-h-[56px] py-2.5 shrink-0">
          <div className="max-w-4xl w-full mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Back to chats"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  Settings &amp; Personalization
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Theme, language, wallpapers, alerts &amp; app lock
                </p>
              </div>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-4xl w-full mx-auto space-y-6">
          {/* Instant Settings Search */}
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={settingsQuery}
              onChange={(e) => setSettingsQuery(e.target.value)}
              placeholder="Search settings (privacy, voice speed, stories, calls, wallpapers, app lock)..."
              aria-label="Search settings"
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-10 pr-9 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
            />
            {settingsQuery && (
              <button
                type="button"
                onClick={() => setSettingsQuery('')}
                aria-label="Clear settings search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Account Banner Card */}
          {matchesSection('account profile card edit pages groups discover admin') && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-[#0B0F14]">
            <div className="h-20 w-full relative overflow-hidden">
              <ProfileCoverBanner coverDataUrl={profile.coverDataUrl} alt="Profile wall cover" />
            </div>

            <div className="px-4 pb-4">
              <div className="-mt-7 flex items-end justify-between gap-2 relative z-10">
                <ProfileAvatar
                  avatarDataUrl={profile.avatarDataUrl}
                  photoURL={profile.photoURL}
                  displayName={profile.displayName}
                  photoFrameId={profile.photoFrameId}
                  photoFrameExpiresAtMs={profile.photoFrameExpiresAtMs}
                  className="h-14 w-14 rounded-2xl border-2 border-white dark:border-[#0B0F14] shrink-0 shadow-md"
                  textClassName="text-base font-bold"
                  iconClassName="h-6 w-6"
                  emojiClassName="text-2xl leading-none"
                  fallbackBgClassName="bg-slate-800 text-white"
                />

                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  {privacyLabel}
                </span>
              </div>

              <div className="mt-2.5">
                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {profile.displayName}
                </p>
                <p className="text-xs font-mono text-emerald-600 dark:text-emerald-400 truncate">
                  {profile.username ? `@${profile.username}` : 'No @username registered yet'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {profile.email}
                </p>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfileViewer();
                  }}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171F2B] px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5 text-emerald-500" />
                  My Profile Card
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenProfile();
                  }}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171F2B] px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <UserIcon className="h-3.5 w-3.5 text-emerald-500" />
                  Edit Profile
                </button>
              </div>

              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPagesGroups();
                  }}
                  className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600/15 border border-emerald-500/30 px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/25 cursor-pointer"
                >
                  <Layers className="h-3.5 w-3.5" />
                  Pages &amp; Groups
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDiscover();
                  }}
                  className="min-h-[40px] flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#171F2B] px-3 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Compass className="h-3.5 w-3.5 text-sky-500" />
                  Discover People
                </button>

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAdmin();
                    }}
                    className="min-h-[40px] w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                  >
                    <Shield className="h-3.5 w-3.5" />
                    Admin Control Center
                  </button>
                )}
              </div>
            </div>
          </div>
          )}

          {/* Privacy & Visibility Controls */}
          {onUpdatePrivacyPrefs &&
            matchesSection(
              'privacy last seen online read receipts blue ticks typing recording status visibility call permission nobody contacts'
            ) && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <button
                  type="button"
                  onClick={() => setShowPrivacySection((prev) => !prev)}
                  aria-expanded={showPrivacySection || Boolean(normalizedSettingsQuery)}
                  className="w-full flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-emerald-500" />
                    <span>Privacy &amp; Visibility</span>
                  </span>
                  {showPrivacySection || Boolean(normalizedSettingsQuery) ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>

                {(showPrivacySection || Boolean(normalizedSettingsQuery)) && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] divide-y divide-slate-200 dark:divide-slate-800">
                    <div className="p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">
                            Last Seen &amp; Online
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {profile.onlineVisibility === 'nobody'
                              ? 'Hidden from everyone'
                              : profile.onlineVisibility === 'contacts'
                              ? 'Visible only to your saved contacts'
                              : profile.onlineVisibility === 'except'
                              ? `Contacts except ${(profile.onlineExceptUids || []).length} excluded`
                              : profile.onlineVisibility === 'specific'
                              ? `Visible only to ${(profile.onlineVisibleUids || []).length} selected contact${(profile.onlineVisibleUids || []).length === 1 ? '' : 's'}`
                              : 'Visible to everyone'}
                          </p>
                        </div>
                        <select
                          disabled={privacyBusy}
                          value={profile.onlineVisibility || 'everyone'}
                          aria-label="Last Seen and Online visibility"
                          onChange={async (e) => {
                            setPrivacyBusy(true);
                            try {
                              await onUpdatePrivacyPrefs({
                                onlineVisibility: e.target.value as UserPrivateProfile['onlineVisibility'],
                              });
                              setStatusMsg('Updated Last Seen & Online privacy.');
                            } finally {
                              setPrivacyBusy(false);
                            }
                          }}
                          className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 shrink-0"
                        >
                          <option value="everyone">Everyone</option>
                          <option value="contacts">My Contacts</option>
                          <option value="except">Contacts Except...</option>
                          <option value="specific">Selected Contacts</option>
                          <option value="nobody">Nobody</option>
                        </select>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-1">
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          Who can see when I&apos;m online
                        </span>
                        <select
                          disabled={privacyBusy}
                          value={
                            profile.onlineShareMode === 'everyone' ? 'everyone' : 'same_as_last_seen'
                          }
                          aria-label="Who can see when I am online"
                          onChange={async (e) => {
                            setPrivacyBusy(true);
                            try {
                              await onUpdatePrivacyPrefs({
                                onlineShareMode: e.target.value as UserPrivateProfile['onlineShareMode'],
                              });
                              setStatusMsg('Updated online visibility mode.');
                            } finally {
                              setPrivacyBusy(false);
                            }
                          }}
                          className="min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 shrink-0"
                        >
                          <option value="everyone">Everyone</option>
                          <option value="same_as_last_seen">Same as last seen</option>
                        </select>
                      </div>

                      {profile.onlineVisibility === 'specific' && (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] p-2.5 space-y-2">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-slate-700 dark:text-slate-200">
                              People who can see Online &amp; Last Seen ({(profile.onlineVisibleUids || []).length})
                            </span>
                            {savedContacts.length > 0 && (
                              <button
                                type="button"
                                disabled={privacyBusy}
                                onClick={async () => {
                                  setPrivacyBusy(true);
                                  const allIds = savedContacts.map((c) => c.contactUid);
                                  const currentIds = profile.onlineVisibleUids || [];
                                  const nextIds = currentIds.length === allIds.length ? [] : allIds;
                                  try {
                                    await onUpdatePrivacyPrefs({ onlineVisibleUids: nextIds });
                                    setStatusMsg('Updated selected online visibility contacts.');
                                  } finally {
                                    setPrivacyBusy(false);
                                  }
                                }}
                                className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                              >
                                {(profile.onlineVisibleUids || []).length === savedContacts.length
                                  ? 'Clear all'
                                  : 'Select all'}
                              </button>
                            )}
                          </div>
                          {savedContacts.length === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Save contacts first to choose specific viewers.
                            </p>
                          ) : (
                            <div className="max-h-32 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                              {savedContacts.map((c) => {
                                const checked = (profile.onlineVisibleUids || []).includes(c.contactUid);
                                return (
                                  <label
                                    key={c.contactUid}
                                    className="flex items-center justify-between gap-2 py-1.5 text-xs cursor-pointer"
                                  >
                                    <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                                      {c.displayName}
                                    </span>
                                    <input
                                      type="checkbox"
                                      disabled={privacyBusy}
                                      checked={checked}
                                      onChange={async () => {
                                        setPrivacyBusy(true);
                                        const curr = profile.onlineVisibleUids || [];
                                        const next = checked
                                          ? curr.filter((id) => id !== c.contactUid)
                                          : [...curr, c.contactUid];
                                        try {
                                          await onUpdatePrivacyPrefs({ onlineVisibleUids: next });
                                        } finally {
                                          setPrivacyBusy(false);
                                        }
                                      }}
                                      className="h-4 w-4 accent-emerald-600 rounded cursor-pointer shrink-0"
                                    />
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          Read Receipts
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Show blue read checkmarks when you open messages
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        disabled={privacyBusy}
                        aria-checked={profile.readReceiptsEnabled !== false}
                        onClick={async () => {
                          setPrivacyBusy(true);
                          const nextVal = profile.readReceiptsEnabled === false;
                          try {
                            await onUpdatePrivacyPrefs({ readReceiptsEnabled: nextVal });
                            setStatusMsg(`Read receipts ${nextVal ? 'enabled' : 'disabled'}.`);
                          } finally {
                            setPrivacyBusy(false);
                          }
                        }}
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                          profile.readReceiptsEnabled !== false
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {profile.readReceiptsEnabled !== false ? 'On' : 'Off'}
                      </button>
                    </div>

                    <div className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          Typing &amp; Recording Indicators
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Share live typing &amp; recording audio status in chats
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        disabled={privacyBusy}
                        aria-checked={profile.typingIndicatorsEnabled !== false}
                        onClick={async () => {
                          setPrivacyBusy(true);
                          const nextVal = profile.typingIndicatorsEnabled === false;
                          try {
                            await onUpdatePrivacyPrefs({ typingIndicatorsEnabled: nextVal });
                            setStatusMsg(
                              `Typing & recording indicators ${nextVal ? 'enabled' : 'disabled'}.`
                            );
                          } finally {
                            setPrivacyBusy(false);
                          }
                        }}
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                          profile.typingIndicatorsEnabled !== false
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {profile.typingIndicatorsEnabled !== false ? 'On' : 'Off'}
                      </button>
                    </div>

                    <div className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          Status Privacy
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Default visibility for your status updates
                        </p>
                      </div>
                      <select
                        disabled={privacyBusy}
                        value={profile.statusVisibility || 'everyone'}
                        aria-label="Who can see my status"
                        onChange={async (e) => {
                          setPrivacyBusy(true);
                          try {
                            await onUpdatePrivacyPrefs({
                              statusVisibility: e.target.value as UserPrivateProfile['statusVisibility'],
                            });
                            setStatusMsg('Updated default status visibility.');
                          } finally {
                            setPrivacyBusy(false);
                          }
                        }}
                        className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 shrink-0"
                      >
                        <option value="everyone">Everyone</option>
                        <option value="contacts">My Contacts</option>
                        <option value="specific">Selected Contacts</option>
                        <option value="nobody">Only Me</option>
                      </select>
                    </div>

                    <div className="p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          Who Can Call Me
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Allow incoming voice &amp; video calls from
                        </p>
                      </div>
                      <select
                        disabled={privacyBusy}
                        value={profile.callPermission || 'everyone'}
                        aria-label="Who can call me"
                        onChange={async (e) => {
                          setPrivacyBusy(true);
                          try {
                            await onUpdatePrivacyPrefs({
                              callPermission: e.target.value as UserPrivateProfile['callPermission'],
                            });
                            setStatusMsg('Updated call privacy.');
                          } finally {
                            setPrivacyBusy(false);
                          }
                        }}
                        className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 shrink-0"
                      >
                        <option value="everyone">Everyone</option>
                        <option value="contacts">My Contacts</option>
                        <option value="nobody">Nobody</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
            )}

          {/* Quick Controls Bar */}
          {matchesSection('theme sounds alerts push photo studio enter key quick controls') && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] hover:border-emerald-500/40 px-3 py-2 flex items-center gap-2 text-left transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-500 shrink-0" />
              ) : (
                <Moon className="h-4 w-4 text-slate-700 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-none">
                  Theme
                </p>
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                  {theme === 'dark' ? 'Dark' : 'Light'}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={onToggleSound}
              className="min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] hover:border-emerald-500/40 px-3 py-2 flex items-center gap-2 text-left transition-colors cursor-pointer"
            >
              <Volume2
                className={`h-4 w-4 shrink-0 ${
                  soundEnabled ? 'text-emerald-500' : 'text-slate-400'
                }`}
              />
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-none">
                  Sounds
                </p>
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                  {soundEnabled ? 'On' : 'Muted'}
                </p>
              </div>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEnablePush()}
              className="min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] hover:border-emerald-500/40 px-3 py-2 flex items-center gap-2 text-left transition-colors cursor-pointer disabled:opacity-50"
            >
              <Bell
                className={`h-4 w-4 shrink-0 ${
                  profile.pushEnabled ? 'text-emerald-500' : 'text-slate-400'
                }`}
              />
              <div className="min-w-0">
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-none">
                  Alerts
                </p>
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                  {profile.pushEnabled ? 'Active' : 'Turn On'}
                </p>
              </div>
            </button>

            {onOpenMediaEditor ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMediaEditor();
                }}
                className="min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] hover:border-emerald-500/40 px-3 py-2 flex items-center gap-2 text-left transition-colors cursor-pointer"
              >
                <Sparkles className="h-4 w-4 text-emerald-500 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-none">
                    Media
                  </p>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                    Photo Studio
                  </p>
                </div>
              </button>
            ) : (
              <button
                type="button"
                onClick={onToggleEnterToSend}
                className="min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#131922] hover:border-emerald-500/40 px-3 py-2 flex items-center gap-2 text-left transition-colors cursor-pointer"
              >
                <Keyboard className="h-4 w-4 text-emerald-500 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-none">
                    Enter Key
                  </p>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                    {enterToSend ? 'Sends' : 'New Line'}
                  </p>
                </div>
              </button>
            )}
          </div>
          )}

          {/* App Language & Live Chat Translation */}
          {onChangeLocale && matchesSection('language translation locale') && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <Languages className="h-3.5 w-3.5 text-emerald-500" />
                  <span>{t('languageAndTranslation')}</span>
                </span>
                <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                  {locale}
                </span>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-4 space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t('languageCardDescription')}
                </p>
                <button
                  type="button"
                  onClick={() => setShowLanguagePicker(true)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-emerald-500/40 bg-white dark:bg-[#131922] hover:border-emerald-500 flex items-center justify-between gap-2 text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Globe className="h-4 w-4 text-emerald-500 shrink-0" />
                    <span className="truncate">
                      {getLocaleOption(locale)?.nativeName || locale} ·{' '}
                      <span className="text-slate-500 dark:text-slate-400 font-normal">
                        {getLocaleOption(locale)?.englishName || ''}
                      </span>
                    </span>
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400 shrink-0">
                    {t('chooseLanguage')}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Chat Customization (Per-Room Wallpapers, Patterns & Bubble Style) */}
          {matchesSection('chat wallpapers bubbles pattern custom theme') && (
          <div
            ref={customizationSectionRef}
            className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
          >
            <button
              type="button"
              onClick={() => setShowCustomizationSection((prev) => !prev)}
              aria-expanded={showCustomizationSection || Boolean(normalizedSettingsQuery)}
              className="w-full flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Palette className="h-3.5 w-3.5 text-emerald-500" />
                <span>Chat Wallpapers &amp; Bubbles</span>
              </span>
              {showCustomizationSection || Boolean(normalizedSettingsQuery) ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>

            {(showCustomizationSection || Boolean(normalizedSettingsQuery)) && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-4 space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Choose a wallpaper pattern, scenic backdrop, or upload your own photo for any
                  individual chat room. Saved to your account.
                </p>

                <input
                  ref={wallpaperInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handlePickWallpaperPhoto(e)}
                  className="hidden"
                />

                {chats.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Start or open a chat room first to customize its wallpaper.
                  </p>
                ) : (
                  <>
                    <div>
                      <label
                        htmlFor="chat-custom-room"
                        className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1.5"
                      >
                        Chat Room to Customize
                      </label>
                      <select
                        id="chat-custom-room"
                        value={selectedChatId}
                        onChange={(e) => setSelectedChatId(e.target.value)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                      >
                        {chats.map((c) => {
                          const hasCustom = Boolean(chatCustomizations[c.id]);
                          return (
                            <option key={c.id} value={c.id}>
                              {c.title}
                              {hasCustom ? ' (Customized)' : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {/* Live Wallpaper & Bubble Preview */}
                    <div
                      style={previewResolved.backgroundStyle}
                      className="relative rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0E141C] overflow-hidden p-3 space-y-2"
                    >
                      {previewResolved.hasCustomWallpaper && (
                        <div
                          style={previewResolved.dimLayerStyle}
                          className="absolute inset-0 pointer-events-none"
                        />
                      )}
                      <div className="relative z-10 flex items-center justify-between">
                        <span className="rounded-md bg-black/50 text-white px-2 py-0.5 text-[10px] font-medium backdrop-blur-xs">
                          Preview · {previewResolved.presetLabel}
                        </span>
                      </div>
                      <div className="relative z-10 flex flex-col gap-1.5">
                        <div
                          className={`self-start max-w-[82%] ${previewRadiusClass} rounded-bl-sm ${previewPaddingClass} bg-white/95 dark:bg-[#151D28]/95 text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-800 shadow-xs`}
                        >
                          Hey! Ready for a quick call?
                        </div>
                        <div
                          className={`self-end max-w-[82%] ${previewRadiusClass} rounded-br-sm ${previewPaddingClass} bg-emerald-600 text-white shadow-xs`}
                        >
                          Yes, love this custom wallpaper!
                        </div>
                      </div>
                    </div>

                    {/* Preset Patterns & Scenic Wallpapers Grid */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                          Patterns &amp; Wallpapers
                        </span>
                        <button
                          type="button"
                          onClick={() => wallpaperInputRef.current?.click()}
                          className="min-h-[32px] px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                        >
                          <Upload className="h-3 w-3" />
                          <span>Upload Photo</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        {CHAT_WALLPAPER_PRESETS.map((preset) => {
                          const selected = draftPatternId === preset.id;
                          const thumbResolved = resolveChatWallpaperStyle(
                            { patternId: preset.id, dimOpacity: 15 },
                            theme
                          );
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => setDraftPatternId(preset.id)}
                              title={preset.description}
                              className={`relative h-16 rounded-xl overflow-hidden border text-left p-1.5 flex items-end transition-all cursor-pointer ${
                                selected
                                  ? 'border-emerald-500 ring-2 ring-emerald-500/50'
                                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                              }`}
                              style={thumbResolved.backgroundStyle}
                            >
                              {preset.id === 'default' && (
                                <div className="absolute inset-0 bg-slate-100 dark:bg-[#131922]" />
                              )}
                              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                              <span className="relative z-10 text-[10px] font-semibold text-white leading-tight line-clamp-2">
                                {preset.label}
                              </span>
                            </button>
                          );
                        })}

                        {draftCustomImage && (
                          <button
                            type="button"
                            onClick={() => setDraftPatternId('custom')}
                            className={`relative h-16 rounded-xl overflow-hidden border text-left p-1.5 flex items-end transition-all cursor-pointer ${
                              draftPatternId === 'custom'
                                ? 'border-emerald-500 ring-2 ring-emerald-500/50'
                                : 'border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <img
                              src={draftCustomImage}
                              alt="Uploaded custom wallpaper"
                              className="absolute inset-0 h-full w-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                            <span className="relative z-10 text-[10px] font-semibold text-white leading-tight">
                              Custom Photo
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Dim / Readability Slider */}
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          Wallpaper Dim &amp; Contrast
                        </span>
                        <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {draftDimOpacity}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={80}
                        step={5}
                        value={draftDimOpacity}
                        onChange={(e) => setDraftDimOpacity(Number(e.target.value))}
                        aria-label="Wallpaper dim opacity percentage"
                        className="w-full accent-emerald-600 cursor-pointer"
                      />
                    </div>

                    {/* Bubble Style Selector */}
                    <div>
                      <span className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                        Message Bubble Style
                      </span>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-[#131922]">
                        {(
                          [
                            ['default', 'Modern'],
                            ['compact', 'Compact'],
                            ['classic', 'Classic'],
                          ] as [ChatBubbleStyle, string][]
                        ).map(([styleKey, label]) => (
                          <button
                            key={styleKey}
                            type="button"
                            onClick={() => setDraftBubbleStyle(styleKey)}
                            className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              draftBubbleStyle === styleKey
                                ? 'bg-white dark:bg-[#1E2734] text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={savingWallpaper || !selectedChatId}
                        onClick={() => void handleSaveWallpaper()}
                        className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="h-4 w-4" />
                        <span>{savingWallpaper ? 'Saving...' : 'Save for This Chat'}</span>
                      </button>

                      {chatCustomizations[selectedChatId] && (
                        <button
                          type="button"
                          disabled={savingWallpaper}
                          onClick={() => void handleResetWallpaper()}
                          aria-label="Reset wallpaper to default"
                          title="Reset to Clean Default"
                          className="min-h-[42px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Reset</span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
          )}

          {/* Display & Security Sliders (Collapsible) */}
          {matchesSection('readability text size auto lock status expiry timer') && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <button
              type="button"
              onClick={() => setShowSlidersSection((prev) => !prev)}
              aria-expanded={showSlidersSection || Boolean(normalizedSettingsQuery)}
              className="w-full flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-emerald-500" />
                <span>Readability &amp; Timers</span>
              </span>
              {showSlidersSection || Boolean(normalizedSettingsQuery) ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>

            {(showSlidersSection || Boolean(normalizedSettingsQuery)) && (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-4 space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Text Size
                    </span>
                    <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {textScalePct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={90}
                    max={120}
                    step={5}
                    value={textScalePct}
                    onChange={(e) => onChangeTextScale(Number(e.target.value))}
                    aria-label="Interface text scale percentage"
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Auto-Lock App After Idle
                    </span>
                    <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {autoLockMinutes === 0 ? 'Manual' : `${autoLockMinutes} min`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={30}
                    step={5}
                    value={autoLockMinutes}
                    onChange={(e) => onChangeAutoLockMinutes(Number(e.target.value))}
                    aria-label="Auto-lock inactivity timer in minutes"
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Default Status Expiry
                    </span>
                    <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {defaultStatusHours === 24
                        ? '24 Hours'
                        : `${Math.round(defaultStatusHours / 24)} Days`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={24}
                    max={168}
                    step={24}
                    value={defaultStatusHours}
                    onChange={(e) =>
                      onChangeDefaultStatusHours(Number(e.target.value) as StatusDurationHours)
                    }
                    aria-label="Default status update expiration in hours"
                    className="w-full accent-emerald-600 cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>
          )}

          {/* Messaging, Voice, Stories & Media Options (Collapsible) */}
          {matchesSection(
            'chats media sound enter key photo quality voice speed autoplay stories auto-advance call data saver live location distance gps search'
          ) && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3.5">
            <button
              type="button"
              onClick={() => setShowMessagingSection((prev) => !prev)}
              aria-expanded={showMessagingSection || Boolean(normalizedSettingsQuery)}
              className="w-full flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              <span>Chats, Voice, Stories &amp; Media</span>
              {showMessagingSection || Boolean(normalizedSettingsQuery) ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>

            {(showMessagingSection || Boolean(normalizedSettingsQuery)) && (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Volume2 className="h-4 w-4 text-emerald-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        Message Sound Alerts
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        Play chime on incoming messages
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={soundEnabled}
                    onClick={onToggleSound}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                      soundEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {soundEnabled ? 'On' : 'Muted'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Keyboard className="h-4 w-4 text-emerald-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        Enter Key Sends Message
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {enterToSend ? 'Enter sends · Shift+Enter new line' : 'Use Send button only'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={enterToSend}
                    onClick={onToggleEnterToSend}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                      enterToSend
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {enterToSend ? 'On' : 'Off'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ImageIcon className="h-4 w-4 text-emerald-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">
                        Photo Upload Quality
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {imageQualityPreset === 'saver' ? 'Data Saver (640px)' : 'Standard HD (960px)'}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14] shrink-0">
                    {(['standard', 'saver'] as const).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onChangeImageQuality(preset)}
                        className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          imageQualityPreset === preset
                            ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {preset === 'standard' ? 'HD' : 'Saver'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Voice, Stories & Call Playback Preferences */}
                {(onChangeVoicePlaybackSpeed ||
                  onToggleVoiceAutoPlayNext ||
                  onToggleAutoAdvanceStories ||
                  onToggleDefaultCallDataSaver) && (
                  <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3">
                    {onChangeVoicePlaybackSpeed && (
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Mic className="h-4 w-4 text-emerald-500 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-white">
                              Voice Message Speed
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              Default playback speed for incoming voice notes
                            </p>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14] shrink-0">
                          {([1, 1.5, 2] as const).map((spd) => (
                            <button
                              key={spd}
                              type="button"
                              onClick={() => onChangeVoicePlaybackSpeed(spd)}
                              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold tabular-nums cursor-pointer ${
                                voicePlaybackSpeed === spd
                                  ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {spd}×
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {onToggleVoiceAutoPlayNext && (
                      <div className="flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">
                            Auto-Play Consecutive Voice Notes
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            Play the next voice message automatically when one finishes
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={voiceAutoPlayNext}
                          onClick={() => onToggleVoiceAutoPlayNext(!voiceAutoPlayNext)}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                            voiceAutoPlayNext
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {voiceAutoPlayNext ? 'On' : 'Off'}
                        </button>
                      </div>
                    )}

                    {onToggleAutoAdvanceStories && (
                      <div className="flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">
                            Auto-Advance Stories
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            Move automatically to next status update while viewing
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={autoAdvanceStories}
                          onClick={() => onToggleAutoAdvanceStories(!autoAdvanceStories)}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                            autoAdvanceStories
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {autoAdvanceStories ? 'On' : 'Manual'}
                        </button>
                      </div>
                    )}

                    {onToggleDefaultCallDataSaver && (
                      <div className="flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">
                            Low Data Mode for Calls
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            Save bandwidth on voice &amp; video calls by default
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={defaultCallDataSaver}
                          onClick={() => onToggleDefaultCallDataSaver(!defaultCallDataSaver)}
                          className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                            defaultCallDataSaver
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {defaultCallDataSaver ? 'Saver' : 'HD'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Live Location & Search Tools */}
                <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Navigation className="h-4 w-4 text-emerald-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          Default Live Location Timer
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          1 min up to 24 hours max
                        </p>
                      </div>
                    </div>
                    {onChangeLiveLocationDefaultMins && (
                      <select
                        value={liveLocationDefaultMins}
                        onChange={(e) => onChangeLiveLocationDefaultMins(Number(e.target.value))}
                        aria-label="Default live location duration"
                        className="min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100"
                      >
                        <option value={1}>1 min</option>
                        <option value={15}>15 min</option>
                        <option value={30}>30 min</option>
                        <option value={60}>1 hour</option>
                        <option value={180}>3 hours</option>
                        <option value={480}>8 hours</option>
                        <option value={1440}>24 hours</option>
                      </select>
                    )}
                  </div>

                  {onChangeLiveLocationPingSec && (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          GPS Auto-Update Speed
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          How often coordinates refresh during tracking
                        </p>
                      </div>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14] shrink-0">
                        {[5, 10, 30].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => onChangeLiveLocationPingSec(sec)}
                            className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                              liveLocationPingSec === sec
                                ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {sec}s
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {onChangeDistanceUnit && (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          Distance Units
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          Used in mutual live radar &amp; feed distance tags
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14] shrink-0">
                        {(['km', 'mi'] as const).map((unit) => (
                          <button
                            key={unit}
                            type="button"
                            onClick={() => onChangeDistanceUnit(unit)}
                            className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold uppercase cursor-pointer ${
                              distanceUnit === unit
                                ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {unit}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {onOpenUniversalSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenUniversalSearch();
                      }}
                      className="w-full min-h-[40px] rounded-xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Sparkles className="h-4 w-4 text-emerald-500" />
                      <span>Open Universal Search &amp; Explore (⌘K)</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
          )}

          {/* Tools & Data Backup (Collapsible) */}
          {matchesSection('contacts backup export vcf json share link invite') && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <button
              type="button"
              onClick={() => setShowToolsSection((prev) => !prev)}
              aria-expanded={showToolsSection || Boolean(normalizedSettingsQuery)}
              className="w-full flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              <span>Contacts Backup &amp; Share Link</span>
              {showToolsSection || Boolean(normalizedSettingsQuery) ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>

            {(showToolsSection || Boolean(normalizedSettingsQuery)) && (
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyHandleLink()}
                  className="min-h-[40px] w-full inline-flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span className="truncate">
                    {profile.username
                      ? `Copy Share Link (@${profile.username})`
                      : 'Copy ClearLine Connect Link'}
                  </span>
                  {copiedLink ? (
                    <Check className="h-4 w-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Copy className="h-4 w-4 text-slate-400 shrink-0" />
                  )}
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleExportVcf}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-500" />
                    Export .VCF
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-sky-500" />
                    Backup .JSON
                  </button>
                </div>
              </div>
            )}
          </div>
          )}

          {/* Theme */}
          {matchesSection('app theme dark light mode appearance') && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                App Theme
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {theme === 'dark' ? 'Dark Mode active' : 'Light Mode active'}
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {theme === 'dark' ? 'Switch to Light' : 'Switch to Dark'}
            </button>
          </div>
          )}

          {/* Animated Emoji Reactions & Media Studio */}
          {(onToggleAnimatedReactions || onOpenMediaEditor || onOpenDiagnostics || onToggleAutoDiagnostics) &&
            matchesSection('animated emoji reactions stickers photo video editor studio health check diagnostics') && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              {onToggleAnimatedReactions && (
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      Animated Emoji Reactions &amp; Stickers
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {workspaceSettings.allowStickersAndReactions === false
                        ? 'Stickers & reactions are currently paused by workspace admin'
                        : 'Spring bursts, floating particles & double-tap hearts in chats & posts'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={animatedReactionsEnabled}
                    onClick={() => onToggleAnimatedReactions(!animatedReactionsEnabled)}
                    className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold cursor-pointer shrink-0 ${
                      animatedReactionsEnabled
                        ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {animatedReactionsEnabled ? 'Enabled' : 'Minimal'}
                  </button>
                </div>
              )}

              {onOpenMediaEditor && (
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      Photo &amp; Video Editor Studio
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Edit before uploading with automatic Drafts ({draftsCount} saved)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenMediaEditor();
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Sparkles className="h-4 w-4" />
                    Open Studio
                  </button>
                </div>
              )}

              {(onToggleAutoDiagnostics || onOpenDiagnostics) && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                        <Activity className="h-3.5 w-3.5 text-emerald-500" />
                        <span>Automatic Health Check</span>
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {unresolvedIssuesCount > 0
                          ? `${unresolvedIssuesCount} issue(s) found with 1-click fixes`
                          : 'Checks connection, backups & media automatically'}
                      </p>
                    </div>
                    {onToggleAutoDiagnostics && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={autoDiagnosticsEnabled}
                        onClick={() => onToggleAutoDiagnostics(!autoDiagnosticsEnabled)}
                        className={`min-h-[34px] px-3 rounded-lg border text-[11px] font-semibold cursor-pointer shrink-0 ${
                          autoDiagnosticsEnabled
                            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 text-slate-500'
                        }`}
                      >
                        {autoDiagnosticsEnabled ? 'Active' : 'Paused'}
                      </button>
                    )}
                  </div>

                  {onOpenDiagnostics && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDiagnostics();
                      }}
                      className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161E29] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-emerald-500/50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Activity className="h-3.5 w-3.5 text-emerald-500" />
                      <span>
                        Open Health Monitor &amp; Auto-Fix
                        {unresolvedIssuesCount > 0 ? ` (${unresolvedIssuesCount})` : ''}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Biometric Lock */}
          {matchesSection('app lock passkey pin biometric fingerprint face id privacy shield cache') && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            {workspaceSettings.requireBiometricPolicy && !profile.biometricEnabled && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300">
                Workspace policy recommends enabling Fingerprint, Face ID, or a recovery PIN on
                this device.
              </div>
            )}

            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  App Lock (Passkey &amp; PIN)
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {platformBioAvailable
                    ? 'Touch ID, Face ID, or Fingerprint sensor ready on this device.'
                    : 'Set a 4–6 digit recovery PIN to lock chats on this device.'}
                </p>
              </div>
              {profile.biometricEnabled && (
                <button
                  type="button"
                  onClick={onLockNow}
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Lock Now
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleEnrollBiometrics()}
                className="min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
              >
                <Fingerprint className="h-4 w-4" />
                {profile.biometricEnabled ? 'Re-enroll Biometric Key' : 'Enable Fingerprint / Face ID'}
              </button>
              {profile.biometricEnabled && (
                <button
                  type="button"
                  onClick={() => void onUpdateBiometric(false)}
                  className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Disable
                </button>
              )}
            </div>

            <form onSubmit={(e) => void handleSavePin(e)} autoComplete="off" className="flex gap-2">
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Set 6-digit recovery PIN"
                className="flex-1 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-mono"
              />
              <button
                type="submit"
                className="min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Save PIN
              </button>
            </form>

            {(onTogglePrivacyShield || onToggleLockOnTabSwitch || onClearDeviceCache) && (
              <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2.5">
                {onTogglePrivacyShield && (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Privacy Screen Shield
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Blur chats automatically in app switchers &amp; background tabs
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={privacyShieldEnabled}
                      onClick={() => onTogglePrivacyShield(!privacyShieldEnabled)}
                      className={`min-h-[32px] px-3 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0 ${
                        privacyShieldEnabled
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {privacyShieldEnabled ? 'Protected' : 'Off'}
                    </button>
                  </div>
                )}

                {onToggleLockOnTabSwitch && profile.biometricEnabled && (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Lock Immediately on Tab Switch
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Require Face ID / PIN every time you return from another tab
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={lockOnTabSwitch}
                      onClick={() => onToggleLockOnTabSwitch(!lockOnTabSwitch)}
                      className={`min-h-[32px] px-3 rounded-lg text-[11px] font-semibold cursor-pointer shrink-0 ${
                        lockOnTabSwitch
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {lockOnTabSwitch ? 'Always' : 'Off'}
                    </button>
                  </div>
                )}

                {onClearDeviceCache && (
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Clear Temporary Cache
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Clears cached searches &amp; translations (keeps private keys safe)
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onClearDeviceCache();
                          setStatusMsg('Cleared transient translation & search caches.');
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
                    >
                      Clear Cache
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
          )}

          {/* Chat History Backup & Recovery */}
          {onOpenKeyBackup && matchesSection('chat history backup recovery passphrase pin restore') && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-white flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>Chat History Backup &amp; Recovery</span>
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {hasKeyBackup
                    ? 'Backup saved · Ready to restore on any device'
                    : 'Save a passphrase or 6-digit PIN to restore chats anytime'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenKeyBackup();
                }}
                className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer shrink-0"
              >
                {hasKeyBackup ? 'Manage' : 'Back Up'}
              </button>
            </div>
          )}

          {/* Push Notifications */}
          {matchesSection('real-time push notifications alerts test') && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Real-Time Push Alerts
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {profile.pushEnabled ? 'Notifications active' : 'Enable browser / mobile call & message alerts'}
              </p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEnablePush()}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <Bell className="h-4 w-4 text-emerald-500" />
              {profile.pushEnabled ? 'Test Alert' : 'Enable Push'}
            </button>
          </div>
          )}

          {/* Offline Sync */}
          {matchesSection('offline outbox queue sync messages') && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-white">
                Offline Outbox Queue
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                {pendingOutboxCount} message(s) waiting for sync
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onFlushOutbox()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              Sync
            </button>
          </div>
          )}

          {/* PWA Install */}
          {matchesSection('install clearline pwa app desktop android ios') && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <p className="text-sm font-medium text-slate-900 dark:text-white">
              Install ClearLine App
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Install on Android, iOS Home Screen, or desktop for standalone offline use.
            </p>
            <PWAInstallButton />
          </div>
          )}

          {/* Demo AI Call & Audio/Video Self-Test */}
          {onOpenDemoAiCall && matchesSection('test mic speaker camera voice video check') && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white flex items-center gap-2">
                  <Bot className="h-4 w-4 text-emerald-500" />
                  Test Mic, Speaker &amp; Camera
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Try a quick self-check for your microphone, audio, and camera before calling anyone.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDemoAiCall('voice');
                  }}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Phone className="h-4 w-4" />
                  Voice Check
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenDemoAiCall('video');
                  }}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 hover:bg-sky-500 px-3.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <Video className="h-4 w-4" />
                  Video Check
                </button>
              </div>
            </div>
          )}

          {/* Support, Help & Safety Center */}
          {onOpenSupport && matchesSection('support feedback safety blocked hidden reports help') && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-white flex items-center gap-2">
                  <HelpCircle className="h-4 w-4 text-blue-500" />
                  Support, Feedback & Safety
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Ask questions, request features, check reports, or manage blocked users & hidden posts.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSupport('ask');
                  }}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 px-3.5 text-xs font-semibold text-white cursor-pointer"
                >
                  <HelpCircle className="h-4 w-4" />
                  Ask Support / Request Feature
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSupport('safety');
                  }}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Ban className="h-3.5 w-3.5 text-rose-500" />
                  <span>Blocked ({blockedCount})</span>
                  <span>·</span>
                  <EyeOff className="h-3.5 w-3.5 text-amber-500" />
                  <span>Hidden ({hiddenCount})</span>
                </button>
              </div>
            </div>
          )}

          {/* Latest Updates & Releases (Collapsible) */}
          {matchesSection('whats new releases changelog version announcements') && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <button
              type="button"
              onClick={() => setShowUpdatesSection((prev) => !prev)}
              aria-expanded={showUpdatesSection || Boolean(normalizedSettingsQuery)}
              className="w-full flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-emerald-500" />
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  What&apos;s New &amp; Releases
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  v{workspaceSettings.latestVersion}
                </span>
                {showUpdatesSection || Boolean(normalizedSettingsQuery) ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </div>
            </button>

            {(showUpdatesSection || Boolean(normalizedSettingsQuery)) && (
              <>
                {announcements.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Custom chat wallpapers, HD video &amp; voice calls, live typing indicators,
                    and public or private Pages &amp; Groups are active.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {announcements.slice(0, 4).map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 py-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white truncate">
                            {item.title}
                          </span>
                          <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 shrink-0">
                            v{item.version}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600 dark:text-slate-300 leading-relaxed">
                          {item.summary}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-400 capitalize">
                          {item.category}
                          {item.createdAt ? ` · ${formatDate(item.createdAt.toMillis?.())}` : ''}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
          )}

          {statusMsg && (
            <p className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              {statusMsg}
            </p>
          )}
          </div>
        </div>

        <footer className="border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 px-4 sm:px-6 py-3 shrink-0">
          <div className="max-w-4xl w-full mx-auto space-y-2">
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-sm font-medium transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              {t('signOut')}
            </button>
            {onSignOutAndWipeDevice && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {!confirmWipeArmed ? (
                  <button
                    type="button"
                    onClick={() => setConfirmWipeArmed(true)}
                    className="w-full min-h-[34px] rounded-xl text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                  >
                    Shared device? Sign out &amp; wipe all keys &amp; local data
                  </button>
                ) : (
                  <div className="w-full rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-rose-700 dark:text-rose-300 font-medium">
                      Erase local E2EE keys &amp; caches on this browser? (Back up key first!)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmWipeArmed(false)}
                        className="min-h-[30px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onSignOutAndWipeDevice()}
                        className="min-h-[30px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Wipe &amp; Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </footer>
      </div>

      {onChangeLocale && (
        <LanguagePicker
          isOpen={showLanguagePicker}
          selectedLocale={locale}
          onSelect={onChangeLocale}
          onClose={() => setShowLanguagePicker(false)}
        />
      )}
    </div>
  );
};
