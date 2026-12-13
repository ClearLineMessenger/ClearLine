import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  ArrowUp,
  BookUser,
  CheckCircle2,
  ChevronDown,
  EyeOff,
  Fingerprint,
  Image as ImageIcon,
  KeyRound,
  Languages,
  Lock,
  Moon,
  PhoneCall,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  UserPlus,
  Users,
  Video,
  WifiOff,
} from 'lucide-react';
import { LanguagePicker } from './LanguagePicker';
import { PWAInstallButton } from './PWAInstallButton';
import { prewarmGoogleAuthPopup } from '../lib/firebase';
import { getLocaleOption } from '../lib/locales';
import { useTranslation } from '../lib/i18n';
import type { RegistrationDraft } from '../types/chat';

interface AuthScreenProps {
  onSignIn: (draft?: RegistrationDraft) => Promise<void>;
  loading: boolean;
  error: string | null;
  theme: 'dark' | 'light';
  locale?: string;
  onChangeLocale?: (locale: string) => void | Promise<void>;
  onToggleTheme: () => void;
}

type ShowcaseTab = 'encryption' | 'lists' | 'phone' | 'privacy';

const SHOWCASE_CONTENT: Record<
  ShowcaseTab,
  {
    eyebrow: string;
    title: string;
    description: string;
    bullets: string[];
  }
> = {
  encryption: {
    eyebrow: 'Private by Default',
    title: 'Messages & calls that stay strictly between you',
    description:
      'Every text, voice note, photo, and file is locked on your device before it leaves. Not even ClearLine can read your private chats.',
    bullets: [
      'Compare a simple safety code with friends for extra peace of mind',
      'Send messages even without signal — they deliver automatically once back online',
      'Crystal-clear voice & video calls with live typing indicators',
    ],
  },
  lists: {
    eyebrow: 'Simple People Lists',
    title: 'Keep Family, Friends, Work & Communities organized',
    description:
      'Sort saved people and phone contacts into clear folders so you always find the right person or group fast.',
    bullets: [
      'Ready-made lists for Family, Friends, Business, Relatives & Neighborhood',
      'Filter your chats and feed posts by group in one tap',
      'Start a private group chat from any list in seconds',
    ],
  },
  phone: {
    eyebrow: 'Safe Contact Sync',
    title: 'Find friends from your phone without exposing your address book',
    description:
      'Import contacts from your phone or a backup file. ClearLine scrambles numbers privately on your device so only mutual contacts match.',
    bullets: [
      'Works directly with your phone contacts or .vcf / .csv backups',
      'Finds people you already know on ClearLine automatically',
      'Your contact list stays private and tied only to your account',
    ],
  },
  privacy: {
    eyebrow: 'Your Profile, Your Rules',
    title: 'Choose who sees your photo, cover, and online status',
    description:
      'Show when you are online to everyone, hide it completely, or share it only with specific people you trust.',
    bullets: [
      'One-tap Public, Contacts Only, or Private presets',
      'Pick a free profile icon, cover banner, photo, or skip and edit anytime',
      'Optional screen lock with Fingerprint, Face ID, or Windows Hello',
    ],
  },
};

const CAPABILITIES_GRID = [
  {
    num: '01',
    icon: KeyRound,
    title: '1-Tap Sign-In & Easy Device Transfer',
    summary:
      'Start immediately with your Google account — no extra password needed. Save an optional backup phrase or move to a new phone in seconds using a 6-digit code.',
    spec: 'No Passwords · 6-Digit Phone Transfer · Backup Phrase',
  },
  {
    num: '02',
    icon: Languages,
    title: 'Chat Naturally in 125+ Languages',
    summary:
      'Read messages in your own language automatically, translate your replies before sending, and read voice notes as clear text whenever you cannot listen out loud.',
    spec: '125+ Languages · Instant Translation · Voice-to-Text',
  },
  {
    num: '03',
    icon: Video,
    title: 'Clear HD Voice & Video Calls',
    summary:
      'Tap once to voice or video call any friend or group. Includes background blur, low-light brightness boost, background noise removal, and a quick mic & camera test.',
    spec: 'HD Voice & Video · Noise Removal · Background Blur',
  },
  {
    num: '04',
    icon: WifiOff,
    title: 'Works Offline, Global Feed & Live Locations',
    summary:
      'Write messages anywhere—even on a flight or weak signal—and they send automatically when connected. Share 24-hour Status updates, Global Feed posts, and live map pins.',
    spec: 'Offline Outbox · Global Feed · Optional Live Location',
  },
];

interface TranslationSample {
  id: string;
  sender: string;
  sourceLabel: string;
  sourceText: string;
  targetLabel: string;
  translatedText: string;
  replyOriginal: string;
  replyTranslated: string;
  timestamp: string;
}

const TRANSLATION_SAMPLES: TranslationSample[] = [
  {
    id: 'es',
    sender: 'Mateo · Madrid',
    sourceLabel: 'Spanish (es-ES)',
    sourceText: '¿Confirmamos la reunión de diseño a las 16:00? Te envié el archivo cifrado.',
    targetLabel: 'English (en-US)',
    translatedText: 'Shall we confirm the design meeting at 16:00? I sent you the private file.',
    replyOriginal: 'Confirmed — I just reviewed the file and everything looks great.',
    replyTranslated: 'Confirmado: acabo de revisar el archivo y todo se ve muy bien.',
    timestamp: '10:24 AM',
  },
  {
    id: 'ja',
    sender: 'Haruto · Tokyo',
    sourceLabel: 'Japanese (ja-JP)',
    sourceText: '駅に着きました。ライブ位置情報を15分間だけ共有しますね。',
    targetLabel: 'English (en-US)',
    translatedText: 'I arrived at the station. Sharing my live location for 15 minutes now.',
    replyOriginal: 'On my way now — see you near the north exit in 5 minutes.',
    replyTranslated: '今向かっています。5分後に北口付近で会いましょう。',
    timestamp: '07:42 PM',
  },
  {
    id: 'ar',
    sender: 'Layla · Cairo',
    sourceLabel: 'Arabic (ar-EG)',
    sourceText: 'هل يمكنك سماع الرسالة الصوتية بوضوح؟ تم تشغيل عزل الضوضاء بنجاح.',
    targetLabel: 'English (en-US)',
    translatedText: 'Can you hear the voice note clearly? Background noise removal is working well.',
    replyOriginal: 'Crystal clear! Switching to HD video call in a moment.',
    replyTranslated: 'واضح تماماً! سأنتقل إلى مكالمة الفيديو عالية الدقة بعد لحظات.',
    timestamp: '02:15 PM',
  },
  {
    id: 'hi',
    sender: 'Aarav · Mumbai',
    sourceLabel: 'Hindi (hi-IN)',
    sourceText: 'ऑफ़लाइन संदेश सुरक्षित रूप से कतार में थे और नेटवर्क आते ही भेज दिए गए।',
    targetLabel: 'English (en-US)',
    translatedText: 'Offline messages waited safely and sent automatically as soon as signal returned.',
    replyOriginal: 'Received cleanly — glad we are connected!',
    replyTranslated: 'संदेश साफ-साफ मिल गया — जुड़कर अच्छा लगा!',
    timestamp: '06:08 PM',
  },
];

const SECURITY_COLUMNS = [
  {
    title: 'Private on Your Device',
    description:
      'Your secret keys are created right on your phone or computer so private chats stay private.',
    points: [
      'Messages, photos, and voice notes are locked before leaving your device',
      'Passkey & device lock protection keeps open browsers private',
      'Automatic screen blur option when you switch tabs',
    ],
  },
  {
    title: 'Easy Backup & New Phone Setup',
    description:
      'Never lose your chats when you upgrade your phone or open ClearLine on a laptop.',
    points: [
      'Check a simple safety code with any friend to confirm their identity',
      'Optional cloud key backup protected by your own personal passphrase',
      'Move your account to a second device fast with a one-time 6-digit code',
    ],
  },
  {
    title: 'You Control Everything',
    description:
      'Connect comfortably without sharing more than you want.',
    points: [
      'Phone numbers are scrambled locally so strangers cannot look you up randomly',
      'Show your online status to Everyone, Nobody, or Selected contacts only',
      'Zero ads, zero tracking profiles, and instant sign-out cleanup',
    ],
  },
];

const FAQ_ITEMS = [
  {
    q: 'How fast is registration and setting up my profile?',
    a: 'Tap Sign In or Create Account with Google once and your messenger opens right away. Right after joining, you can pick a free avatar, choose a wall cover, upload your own photo or video cover, and write a short About bio—or tap Skip and set it up anytime later.',
  },
  {
    q: 'How do I keep my messages when switching to a new phone or computer?',
    a: 'Open Settings inside ClearLine and save a personal Backup Passphrase, or tap Generate 6-Digit Transfer Code on your current device. When you sign in on your new phone or laptop, enter that code or passphrase to unlock everything.',
  },
  {
    q: 'Is syncing my phone contacts safe?',
    a: 'Yes. ClearLine converts numbers privately on your device before checking for friends already using ClearLine. Nothing is shared publicly, and you always control who can see your profile and online status.',
  },
  {
    q: 'Can I install ClearLine like a normal app on iPhone, Android, or Desktop?',
    a: 'Yes! Tap Install App at the top on Android, Chrome, or Edge — or tap Share > Add to Home Screen in iPhone Safari — to get full-screen launch, app icon, and offline message queuing.',
  },
];

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onSignIn,
  loading,
  error,
  theme,
  locale = 'en-US',
  onChangeLocale,
  onToggleTheme,
}) => {
  const { t } = useTranslation(locale);
  const [authTab, setAuthTab] = useState<'signin' | 'register'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [showcaseTab, setShowcaseTab] = useState<ShowcaseTab>('encryption');
  const [sampleLangId, setSampleLangId] = useState<string>('es');
  const [sampleAutoTranslate, setSampleAutoTranslate] = useState<boolean>(true);
  const [sampleBilingual, setSampleBilingual] = useState<boolean>(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [heroLoaded, setHeroLoaded] = useState(true);
  const [logoLoaded, setLogoLoaded] = useState(true);
  const [passkeySupported, setPasskeySupported] = useState(false);
  const [showLanguagePicker, setShowLanguagePicker] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'PublicKeyCredential' in window) {
      setPasskeySupported(true);
    }
    prewarmGoogleAuthPopup();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || submittingRef.current) return;
    submittingRef.current = true;
    try {
      if (authTab === 'register') {
        await onSignIn({
          displayName: displayName.trim() || undefined,
          username: username.trim().replace(/^@+/, '').toLowerCase() || undefined,
          onlineVisibility: 'everyone',
          profileVisibility: 'public',
        });
      } else {
        await onSignIn();
      }
    } finally {
      submittingRef.current = false;
    }
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const activeShowcase = SHOWCASE_CONTENT[showcaseTab];
  const activeSample =
    TRANSLATION_SAMPLES.find((s) => s.id === sampleLangId) || TRANSLATION_SAMPLES[0];

  return (
    <div
      id="top"
      className="min-h-dvh bg-[#F6F8FB] dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 flex flex-col"
    >
      {/* Clean Sticky Navigation Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 sm:px-8 lg:px-12 py-3 border-b border-slate-200/90 dark:border-slate-800/80 bg-white/90 dark:bg-[#0F141B]/90 backdrop-blur-md">
        <a
          href="#top"
          className="flex items-center gap-3 whitespace-nowrap shrink-0 focus:outline-none rounded-xl"
        >
          <div className="h-9 w-9 rounded-xl overflow-hidden bg-slate-900 flex items-center justify-center border border-slate-200 dark:border-slate-800 shrink-0">
            {logoLoaded ? (
              <img
                src="/src/assets/images/clearline_brand_mark_1795954727793.jpg"
                alt="ClearLine brand emblem"
                referrerPolicy="no-referrer"
                onError={() => setLogoLoaded(false)}
                className="h-full w-full object-cover"
              />
            ) : (
              <Lock className="h-4 w-4 text-emerald-500" />
            )}
          </div>
          <span className="text-lg font-bold tracking-tight leading-none text-slate-900 dark:text-white">
            ClearLine
          </span>
        </a>

        <nav
          aria-label="Primary website sections"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
        >
          <button
            type="button"
            onClick={() => scrollToSection('capabilities')}
            className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Features
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('translate-preview')}
            className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Translate
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('security')}
            className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Privacy
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('faq')}
            className="hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            FAQ
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {onChangeLocale && (
            <button
              type="button"
              onClick={() => setShowLanguagePicker(true)}
              aria-label={t('chooseLanguage')}
              title={t('chooseLanguage')}
              className="min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141B25] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/60 transition-colors cursor-pointer"
            >
              <Languages className="h-4 w-4 text-emerald-500 shrink-0" />
              <span className="hidden sm:inline truncate max-w-[120px]">
                {getLocaleOption(locale)?.nativeName || locale}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141B25] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <PWAInstallButton compact />
        </div>
      </header>

      <main className="flex-1">
        {/* Hero & Effortless Account Entry */}
        <section className="mx-auto w-full max-w-6xl px-4 sm:px-8 lg:px-12 py-6 sm:py-9 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left Column: Clear Headline + 1-Tap Sign In / Register Card */}
          <div className="lg:col-span-6 space-y-5">
            <div className="space-y-2.5">
              <p className="text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                {t('appTagline')} · Simple Chat, Calls &amp; Global Feed
              </p>
              <h1
                className="text-3xl sm:text-4xl lg:text-[2.6rem] font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12]"
                style={{ textWrap: 'balance' }}
              >
                Easy, private messaging &amp; calls for everyone.
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                Join in one tap on any phone, tablet, or computer. Pick a profile photo and cover
                right away—or skip and add them later.
              </p>
            </div>

            {/* Easy 1-2-3 Starter Bar */}
            <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-[#111720]/90 p-3 shadow-xs">
              <div className="space-y-0.5">
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  1 · Sign In
                </span>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                  1 tap with Google
                </p>
              </div>
              <div className="space-y-0.5 border-l border-slate-200 dark:border-slate-800 pl-2.5">
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  2 · Personalize
                </span>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                  Photo &amp; cover or skip
                </p>
              </div>
              <div className="space-y-0.5 border-l border-slate-200 dark:border-slate-800 pl-2.5">
                <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                  3 · Connect
                </span>
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                  Chat, call &amp; translate
                </p>
              </div>
            </div>

            {/* Auth Card */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] p-5 sm:p-6 shadow-sm">
              {/* Sign In / Create Account Tabs */}
              <div
                role="tablist"
                aria-label="Account access mode"
                className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === 'signin'}
                  onClick={() => setAuthTab('signin')}
                  className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    authTab === 'signin'
                      ? 'bg-white dark:bg-[#1B2432] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t('signIn')}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authTab === 'register'}
                  onClick={() => setAuthTab('register')}
                  className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    authTab === 'register'
                      ? 'bg-white dark:bg-[#1B2432] text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t('createAccount')}
                </button>
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
                <AnimatePresence mode="wait">
                  {authTab === 'signin' ? (
                    <motion.div
                      key="signin"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-4"
                    >
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        Sign in with one tap using Google to open your chats, contacts, and saved
                        feed right away.
                      </p>

                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-3.5 flex items-start gap-3">
                        <Fingerprint className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />
                        <div className="space-y-0.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {passkeySupported
                              ? 'Ready for Touch ID, Face ID & Screen Lock'
                              : 'Protected Automatically on Your Device'}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                            First time here? Both Sign In and Create Account set up your ClearLine
                            profile automatically.
                          </p>
                        </div>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="register"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                      className="space-y-3.5"
                    >
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
                        <ImageIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        <p className="leading-relaxed">
                          <strong>Quick 1-step registration:</strong> Right after Google sign-up, you
                          can add your profile photo, cover banner &amp; bio—or tap{' '}
                          <strong>Skip</strong> and fill them in anytime later.
                        </p>
                      </div>

                      <div>
                        <label
                          htmlFor="reg-display-name"
                          className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                        >
                          Display Name <span className="font-normal text-slate-500 dark:text-slate-400">(Optional — uses your Google name if blank)</span>
                        </label>
                        <input
                          id="reg-display-name"
                          type="text"
                          maxLength={80}
                          autoComplete="name"
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="e.g. Alex Rivera"
                          className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-3.5 text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/70"
                        />
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={() => setShowMoreOptions((prev) => !prev)}
                          aria-expanded={showMoreOptions}
                          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          <UserPlus className="h-4 w-4" />
                          <span>
                            {showMoreOptions
                              ? 'Hide optional @username field'
                              : 'Reserve a @username now (optional)'}
                          </span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform ${
                              showMoreOptions ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {showMoreOptions && (
                          <div className="mt-2.5">
                            <label
                              htmlFor="reg-username"
                              className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                            >
                              Unique @username
                            </label>
                            <div className="relative">
                              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-mono text-slate-500 dark:text-slate-400">
                                @
                              </span>
                              <input
                                id="reg-username"
                                type="text"
                                maxLength={24}
                                autoComplete="username"
                                value={username}
                                onChange={(e) =>
                                  setUsername(
                                    e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '')
                                  )
                                }
                                placeholder="alex_clearline"
                                className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] pl-8 pr-3.5 text-sm font-mono text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/70"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <button
                  type="submit"
                  disabled={loading}
                  aria-busy={loading}
                  className="w-full min-h-[50px] inline-flex items-center justify-center gap-2.5 rounded-xl bg-emerald-600 px-6 py-3 text-sm sm:text-base font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 transition-colors cursor-pointer shadow-sm"
                >
                  {loading ? (
                    <>
                      <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                      <span>{t('connectingAccount')}</span>
                    </>
                  ) : (
                    <>
                      <span>
                        {authTab === 'register'
                          ? t('createAccountWithGoogle')
                          : t('signInWithGoogle')}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                {loading && (
                  <p className="text-xs text-center text-slate-600 dark:text-slate-300">
                    Finish choosing your Google account in the popup window…
                  </p>
                )}

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-200 leading-relaxed"
                  >
                    {error}
                  </div>
                )}

                <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    No passwords to remember
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setAuthTab((prev) => (prev === 'signin' ? 'register' : 'signin'))
                    }
                    className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {authTab === 'signin'
                      ? 'New user? Create account'
                      : 'Already registered? Sign in'}
                  </button>
                </div>
              </form>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>Private Chats</span>
              </div>
              <div className="flex items-center gap-2">
                <PhoneCall className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>HD Voice &amp; Video</span>
              </div>
              <div className="flex items-center gap-2">
                <WifiOff className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>Works Offline</span>
              </div>
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>Any Device</span>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Capability Showcase + Brand Visual */}
          <div className="lg:col-span-6 flex flex-col gap-4">
            <div className="relative h-60 sm:h-72 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[#0B0F14] shadow-sm">
              {heroLoaded ? (
                <img
                  src="/src/assets/images/clearline_welcome_visual_1795954727656.jpg"
                  alt="ClearLine private communication illustration"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroLoaded(false)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-[#0F172A] to-[#0B0F14] text-slate-200">
                  <Lock className="h-10 w-10 text-emerald-400 mb-3" />
                  <p className="text-sm font-semibold">ClearLine Private Messenger</p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/90 via-black/55 to-transparent">
                <p className="text-xs font-semibold text-emerald-300">
                  Private Chats · HD Calls · 125+ Languages · Install as App
                </p>
                <p className="mt-1 text-sm sm:text-base font-semibold text-white">
                  Works smoothly on Chrome, Safari, Firefox, Edge, Android, and iPhone.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] p-5 space-y-4 shadow-sm">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14]">
                {(
                  [
                    ['encryption', 'Privacy', ShieldCheck],
                    ['lists', 'Lists', Users],
                    ['phone', 'Contacts', BookUser],
                    ['privacy', 'Profile', EyeOff],
                  ] as [ShowcaseTab, string, React.ComponentType<{ className?: string }>][]
                ).map(([key, label, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setShowcaseTab(key)}
                    className={`min-h-[42px] px-2 inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      showcaseTab === key
                        ? 'bg-white dark:bg-[#1B2432] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={showcaseTab}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16 }}
                  className="space-y-2.5"
                >
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    {activeShowcase.eyebrow}
                  </p>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    {activeShowcase.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {activeShowcase.description}
                  </p>
                  <ul className="pt-1 space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                    {activeShowcase.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-500 shrink-0" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </section>

        {/* Section 01-04: Core Platform Capabilities */}
        <section
          id="capabilities"
          className="border-t border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-[#0D1219]"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-8 lg:px-12 py-12 lg:py-16 space-y-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Made Simple From Start to Finish</span>
              </p>
              <h2
                className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                Everything you need for daily chats, calls, and updates — kept effortless.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {CAPABILITIES_GRID.map((item) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.num}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] p-6 flex flex-col justify-between gap-4 shadow-xs"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {item.num}
                        </span>
                        <Icon className="h-5 w-5 text-emerald-500 shrink-0" />
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.summary}
                      </p>
                    </div>
                    <p className="pt-3 border-t border-slate-200/80 dark:border-slate-800 font-mono text-xs text-slate-600 dark:text-slate-400">
                      {item.spec}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Interactive Borderless Translation Sandbox */}
        <section
          id="translate-preview"
          className="border-t border-slate-200 dark:border-slate-800/80"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-8 lg:px-12 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                125+ Languages · Live Translation
              </p>
              <h2
                className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                Write naturally. Communicate across any language.
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Toggle per-chat auto-translation or translate outgoing drafts before encrypting.
                Preview how ClearLine turns multilingual threads into clear conversations:
              </p>

              <div className="space-y-2 pt-1">
                <span className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Select Sample Peer Language
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
                  {TRANSLATION_SAMPLES.map((sample) => (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => setSampleLangId(sample.id)}
                      className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold text-left transition-colors cursor-pointer ${
                        sampleLangId === sample.id
                          ? 'border-emerald-500 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      {sample.sourceLabel}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSampleAutoTranslate((v) => !v)}
                  className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    sampleAutoTranslate
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  Auto-Translate: {sampleAutoTranslate ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  onClick={() => setSampleBilingual((v) => !v)}
                  className={`min-h-[42px] px-3.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                    sampleBilingual
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  Include Original Text: {sampleBilingual ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] shadow-sm overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0F141B]">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {activeSample.sender}
                    </p>
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      Private Chat · {activeSample.sourceLabel} ↔ {activeSample.targetLabel}
                    </p>
                  </div>
                  <Languages className="h-4 w-4 text-emerald-500 shrink-0" />
                </div>

                <div className="p-4 sm:p-5 space-y-4 bg-slate-50/80 dark:bg-[#0B0F14]/80">
                  <div className="flex justify-start">
                    <div className="max-w-[88%] rounded-2xl rounded-tl-sm border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151D27] px-4 py-3 space-y-1.5">
                      <p dir="auto" className="text-sm sm:text-base text-slate-900 dark:text-slate-100 leading-relaxed">
                        {sampleAutoTranslate ? activeSample.translatedText : activeSample.sourceText}
                      </p>
                      {(sampleBilingual || sampleAutoTranslate) && (
                        <p dir="auto" className="text-xs text-slate-600 dark:text-slate-300 border-t border-slate-100 dark:border-slate-800 pt-1.5">
                          {sampleAutoTranslate
                            ? `${activeSample.sourceLabel}: ${activeSample.sourceText}`
                            : 'Tap Translate to view in English'}
                        </p>
                      )}
                      <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {activeSample.timestamp}
                      </p>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <div className="max-w-[88%] rounded-2xl rounded-tr-sm bg-emerald-600 px-4 py-3 text-white space-y-1.5">
                      <p dir="auto" className="text-sm sm:text-base leading-relaxed">
                        {sampleAutoTranslate ? activeSample.replyTranslated : activeSample.replyOriginal}
                      </p>
                      {sampleBilingual && (
                        <p dir="auto" className="text-xs text-emerald-50 border-t border-emerald-500/40 pt-1.5">
                          Original: {activeSample.replyOriginal}
                        </p>
                      )}
                      <p className="text-[11px] font-mono text-emerald-100 text-right tabular-nums">
                        {activeSample.timestamp} · Private
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Security & Privacy Architecture */}
        <section
          id="security"
          className="border-t border-slate-200 dark:border-slate-800/80 bg-white/80 dark:bg-[#0D1219]"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-8 lg:px-12 py-12 lg:py-16 space-y-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Privacy &amp; Safety
              </p>
              <h2
                className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white"
                style={{ textWrap: 'balance' }}
              >
                Simple, clear privacy you can rely on every day.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {SECURITY_COLUMNS.map((col) => (
                <div
                  key={col.title}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] p-6 space-y-4 shadow-xs"
                >
                  <div className="space-y-2">
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                      {col.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {col.description}
                    </p>
                  </div>
                  <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                    {col.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-500 shrink-0" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ Accordion */}
        <section id="faq" className="border-t border-slate-200 dark:border-slate-800/80">
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-8 lg:px-12 py-12 lg:py-16 space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                Frequently Asked Questions
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
                Getting started, profile setup, and recovery
              </h2>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] overflow-hidden shadow-xs">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      className="w-full min-h-[56px] px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-[#151D27] transition-colors cursor-pointer"
                    >
                      <span className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-emerald-500' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0F141B] pb-[max(2rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-8 lg:px-12 pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              ClearLine Messenger
            </p>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Private chats, live translation in 125+ languages, and HD calls across web &amp; mobile.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => scrollToSection('top')}
              className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-500 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Sign In / Get Started</span>
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </footer>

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
