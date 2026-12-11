import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  FileWarning,
  Flag,
  HelpCircle,
  Infinity as InfinityIcon,
  Lightbulb,
  MessageSquare,
  Phone,
  Search,
  Send,
  Shield,
  ShieldAlert,
  Sparkles,
  Trash2,
  UserCheck,
  Video,
  XCircle,
} from 'lucide-react';
import {
  deleteReport,
  deleteSupportTicket,
  hideContentItem,
  isHiddenItemActive,
  submitSupportTicket,
  unblockUserAccount,
  unhideContentItem,
  updateOwnSupportTicket,
} from '../lib/chatService';
import type {
  BlockedUser,
  CallMode,
  ContentReport,
  HiddenContentItem,
  HideDurationMode,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketType,
} from '../types/chat';

export type SupportTab = 'ask' | 'guides' | 'tickets' | 'safety';

interface SupportModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: SupportTab;
  currentUid: string;
  currentName: string;
  currentEmail?: string;
  tickets: SupportTicket[];
  reports: ContentReport[];
  blockedUsers: BlockedUser[];
  hiddenItems: HiddenContentItem[];
  onToast?: (message: string) => void;
  onOpenDemoAiCall?: (mode: CallMode) => void;
}

interface GuideEntry {
  id: string;
  title: string;
  category: SupportTicketCategory;
  summary: string;
  steps: string[];
}

const GUIDE_ENTRIES: GuideEntry[] = [
  {
    id: 'guide-e2ee',
    title: 'End-to-End Encryption & Safety Numbers',
    category: 'Messaging & E2EE',
    summary:
      'Every direct and group chat uses browser-generated ECDH P-256 + AES-GCM room keys stored locally on your device.',
    steps: [
      'Open any 1-on-1 chat and tap the header or Three-Dot (⋮) menu -> View Contact Profile to compare your Safety Fingerprint.',
      'Your private keys never leave your browser in plaintext.',
      'Enable Biometric Lock in Settings -> Security to guard local encrypted storage.',
    ],
  },
  {
    id: 'guide-chat-actions',
    title: 'Private Chat Three-Dot (⋮) Menu, Reply, Forward & Vault',
    category: 'Messaging & E2EE',
    summary:
      'Manage every conversation with full-screen header controls, message replies, forwarding, and encrypted saving.',
    steps: [
      'Tap the Three-Dot (⋮) button in the top-right of any chat header to open View Profile, Audio/Video Call, Saved Vault, Archive, Wallpaper, Schedule Message, Clear History, Report User, or Block User.',
      'Tap any message action bar to Reply, Forward to another chat, Copy, or Save to your private Saved Vault.',
    ],
  },
  {
    id: 'guide-scheduled',
    title: 'Scheduled Encrypted Messages',
    category: 'Messaging & E2EE',
    summary:
      'Queue future encrypted deliveries inside any chat and track pending/sent items in real time.',
    steps: [
      'Click the clock icon in the chat composer or choose Scheduled Messages in the chat menu.',
      'Pick a date and time; ClearLine encrypts the payload in advance and delivers it automatically when due.',
    ],
  },
  {
    id: 'guide-global-feed',
    title: 'Global Feed, Worldwide Locations & Custom Lists',
    category: 'Global Feed & GPS',
    summary:
      'Share updates globally across every country, island, city, state, province, or village, or narrow audience to Friends, Family, Followers, Subscribers, or Custom Lists.',
    steps: [
      'Open Global Feed from the sidebar or quick actions, tap Post, and pick your Audience (Public, Followers, Subscribers, Friends, Family, Custom List, or Specific Users).',
      'Use GPS Auto-Detect or type any global place name so nearby or regional readers can filter by radius or city.',
      'Use the Three-Dot (⋮) menu on any post to Save, Forward, Share, Hide for a limited time or forever, Block Author, or Report.',
    ],
  },
  {
    id: 'guide-status',
    title: 'Photo, Text & Video Status Stories',
    category: 'Status Stories',
    summary:
      'Publish rich text, photo, or chunked 30s/60s video stories with fine-grained audience controls.',
    steps: [
      'Open Status Stories -> New Status, select Text, Photo, or Video, and set visibility (Everyone, Contacts, Specific Users, or Only Me).',
      'From any story viewer menu (⋮), you can Report a story, Hide it for 24h / Forever, or Block the author.',
    ],
  },
  {
    id: 'guide-pages-groups',
    title: 'Pages & Community Groups',
    category: 'Pages & Groups',
    summary:
      'Create public or private creator Pages and topic Groups with roles, slow mode, media permissions, and moderation.',
    steps: [
      'Open Pages & Groups to browse communities or launch your own.',
      'Use the Three-Dot (⋮) menu inside a Page, Group, or post to Report inappropriate content, Hide posts, or Block abusive accounts.',
    ],
  },
  {
    id: 'guide-safety',
    title: 'Reporting, Blocking Users & Hiding Posts',
    category: 'Privacy & Safety',
    summary:
      'Control your feed and inbox with instant timed or permanent content hiding, user blocking, and admin moderation reports.',
    steps: [
      'Hide any post for 1 Hour, 24 Hours, 7 Days, 30 Days, Custom Hours, or Forever—and unhide anytime under Support -> Blocked & Hidden.',
      'Block any user from their Profile, a 1:1 DM Three-Dot menu, or a Post menu to immediately hide their posts/statuses and pause DMs.',
      'Submit a Report on any Post, User Profile, Page, Group, or Status so admins can investigate and take action.',
    ],
  },
  {
    id: 'guide-privacy',
    title: 'Privacy Permissions & Search Visibility',
    category: 'Privacy & Safety',
    summary:
      'Decide who can view your profile, online status, safety number, or find you by @username, email, or phone number.',
    steps: [
      'Open Settings -> Privacy & Safety to configure Profile Visibility, Online Visibility, Who Can Message/Call/Invite You, and Search Toggles.',
    ],
  },
];

const TICKET_TYPES: Array<{
  id: SupportTicketType;
  label: string;
  desc: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'question',
    label: 'Ask a Question',
    desc: 'How something works or account help',
    icon: <HelpCircle className="w-4 h-4" />,
  },
  {
    id: 'feedback',
    label: 'Give Feedback',
    desc: 'Share thoughts on design or usability',
    icon: <MessageSquare className="w-4 h-4" />,
  },
  {
    id: 'feature_request',
    label: 'Request Feature',
    desc: 'Propose new tools, options or functions',
    icon: <Lightbulb className="w-4 h-4" />,
  },
  {
    id: 'bug_report',
    label: 'Report a Bug',
    desc: 'Something broken or unexpected error',
    icon: <AlertTriangle className="w-4 h-4" />,
  },
];

const CATEGORIES: SupportTicketCategory[] = [
  'Messaging & E2EE',
  'Voice & Video Calls',
  'Global Feed & GPS',
  'Status Stories',
  'Pages & Groups',
  'Privacy & Safety',
  'Account & Sync',
  'Other',
];

function formatRemainingTime(item: HiddenContentItem): string {
  if (item.durationMode === 'forever' || item.hiddenUntilMs === 0) {
    return 'Hidden forever';
  }
  const diff = item.hiddenUntilMs - Date.now();
  if (diff <= 0) return 'Expired (visible again)';
  const mins = Math.ceil(diff / (60 * 1000));
  if (mins < 60) return `${mins}m remaining`;
  const hours = Math.ceil(diff / (60 * 60 * 1000));
  if (hours < 48) return `${hours}h remaining`;
  const days = Math.ceil(hours / 24);
  return `${days}d remaining`;
}

function ticketStatusClass(status: SupportTicket['status']): string {
  switch (status) {
    case 'answered':
    case 'resolved':
      return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
    case 'planned':
      return 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30';
    case 'in_review':
      return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30';
    case 'closed':
      return 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30';
    case 'open':
    default:
      return 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30';
  }
}

function reportStatusClass(status: ContentReport['status']): string {
  switch (status) {
    case 'action_taken':
      return 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30';
    case 'reviewing':
      return 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30';
    case 'dismissed':
      return 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30';
    case 'pending':
    default:
      return 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30';
  }
}

export const SupportModal: React.FC<SupportModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'ask',
  currentUid,
  currentName,
  currentEmail,
  tickets,
  reports,
  blockedUsers,
  hiddenItems,
  onToast,
  onOpenDemoAiCall,
}) => {
  const [activeTab, setActiveTab] = useState<SupportTab>(initialTab);
  const [ticketType, setTicketType] = useState<SupportTicketType>('question');
  const [category, setCategory] = useState<SupportTicketCategory>('Messaging & E2EE');
  const [priority, setPriority] = useState<SupportTicketPriority>('normal');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const [guideQuery, setGuideQuery] = useState('');
  const [guideCategoryFilter, setGuideCategoryFilter] = useState<string>('ALL');
  const [expandedGuideId, setExpandedGuideId] = useState<string>('guide-e2ee');

  const [historySubTab, setHistorySubTab] = useState<'tickets' | 'reports'>('tickets');
  const [busyId, setBusyId] = useState<string | null>(null);

  React.useEffect(() => {
    if (isOpen && initialTab) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const diagnosticsSnapshot = useMemo(() => {
    if (typeof window === 'undefined') return 'Platform: Web';
    const w = window.innerWidth;
    const h = window.innerHeight;
    const cryptoOk = typeof window.crypto?.subtle !== 'undefined';
    const online = navigator.onLine;
    return `Viewport ${w}x${h} | WebCrypto:${cryptoOk ? 'OK' : 'Missing'} | Net:${online ? 'Online' : 'Offline'} | Blocked:${blockedUsers.length} | Hidden:${hiddenItems.length}`;
  }, [blockedUsers.length, hiddenItems.length]);

  const filteredGuides = useMemo(() => {
    const q = guideQuery.trim().toLowerCase();
    return GUIDE_ENTRIES.filter((entry) => {
      if (guideCategoryFilter !== 'ALL' && entry.category !== guideCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.steps.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [guideQuery, guideCategoryFilter]);

  const activeHiddenItems = useMemo(() => {
    return [...hiddenItems].sort((a, b) => {
      const am = a.updatedAt?.toMillis() || 0;
      const bm = b.updatedAt?.toMillis() || 0;
      return bm - am;
    });
  }, [hiddenItems]);

  if (!isOpen) return null;

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    if (!subject.trim() || !message.trim()) {
      setFormError('Please fill in both a subject and your question, feedback, or request.');
      return;
    }
    setSubmitting(true);
    try {
      await submitSupportTicket({
        authorId: currentUid,
        authorName: currentName,
        authorEmail: currentEmail,
        type: ticketType,
        category,
        subject,
        message,
        priority,
        diagnosticsNote: includeDiagnostics ? diagnosticsSnapshot : undefined,
      });
      setSubject('');
      setMessage('');
      setFormSuccess(
        'Submitted! Your request is tracked under "My Requests & Reports", where admin answers and status updates appear live.'
      );
      onToast?.('Support request submitted.');
      setActiveTab('tickets');
      setHistorySubTab('tickets');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit support request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleTicketStatus = async (ticket: SupportTicket) => {
    setBusyId(ticket.id);
    try {
      const next = ticket.status === 'closed' ? 'open' : 'closed';
      await updateOwnSupportTicket(ticket.id, { status: next });
      onToast?.(next === 'closed' ? 'Request marked closed.' : 'Request reopened.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteTicket = async (ticketId: string) => {
    setBusyId(ticketId);
    try {
      await deleteSupportTicket(ticketId);
      onToast?.('Support request deleted.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    setBusyId(reportId);
    try {
      await deleteReport(reportId);
      onToast?.('Report removed.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnblock = async (blocked: BlockedUser) => {
    setBusyId(blocked.blockedUid);
    try {
      await unblockUserAccount(currentUid, blocked.blockedUid);
      onToast?.(`${blocked.blockedName} unblocked.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleUnhide = async (item: HiddenContentItem) => {
    setBusyId(item.id);
    try {
      await unhideContentItem(currentUid, item.id);
      onToast?.('Content restored to your feeds.');
    } finally {
      setBusyId(null);
    }
  };

  const handleChangeHideDuration = async (
    item: HiddenContentItem,
    durationMode: HideDurationMode
  ) => {
    setBusyId(item.id);
    try {
      await hideContentItem({
        ownerId: currentUid,
        targetType: item.targetType,
        targetId: item.targetId,
        parentId: item.parentId,
        authorId: item.authorId,
        authorName: item.authorName,
        previewText: item.previewText,
        durationMode,
      });
      onToast?.(
        durationMode === 'forever'
          ? 'Updated to hide forever.'
          : `Updated hide timer to ${durationMode}.`
      );
    } finally {
      setBusyId(null);
    }
  };

  const askAboutGuide = (guide: GuideEntry) => {
    setTicketType('question');
    setCategory(guide.category);
    setSubject(`Question: ${guide.title}`.slice(0, 120));
    setActiveTab('ask');
  };

  const openTicketCount = tickets.filter(
    (t) => t.status !== 'closed' && t.status !== 'resolved'
  ).length;
  const activeHiddenCount = hiddenItems.filter((item) => isHiddenItemActive(item)).length;

  return (
    <div className="fixed inset-0 z-[60] bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden text-slate-900 dark:text-slate-100">
      {/* Top App Bar */}
      <header className="shrink-0 border-b border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#0B0F14]/95 backdrop-blur-md px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-2 truncate">
              <HelpCircle className="w-5 h-5 text-blue-500 shrink-0" />
              <span className="truncate">Support, Help & Safety Center</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Ask questions, share feedback, request features, and manage blocks & hidden posts
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('ask')}
          className="hidden sm:inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold transition-colors shrink-0"
        >
          <Sparkles className="w-4 h-4" />
          New Question / Request
        </button>
      </header>

      {/* Primary Section Tabs */}
      <nav className="shrink-0 border-b border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] px-3 sm:px-6 overflow-x-auto">
        <div className="max-w-5xl mx-auto flex items-center gap-1.5 py-2">
          <button
            type="button"
            onClick={() => setActiveTab('ask')}
            className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === 'ask'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
            }`}
          >
            <Send className="w-4 h-4" />
            Ask & Feedback
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('guides')}
            className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === 'guides'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            Help & FAQs
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('tickets')}
            className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === 'tickets'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
            }`}
          >
            <Flag className="w-4 h-4" />
            My Requests & Reports
            {(openTicketCount > 0 || reports.length > 0) && (
              <span className="px-1.5 py-0.5 rounded-md bg-black/15 dark:bg-white/15 text-[11px] font-bold">
                {tickets.length + reports.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('safety')}
            className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors ${
              activeTab === 'safety'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10'
            }`}
          >
            <Shield className="w-4 h-4" />
            Blocked & Hidden
            {(blockedUsers.length > 0 || activeHiddenCount > 0) && (
              <span className="px-1.5 py-0.5 rounded-md bg-black/15 dark:bg-white/15 text-[11px] font-bold">
                {blockedUsers.length + activeHiddenCount}
              </span>
            )}
          </button>
        </div>
      </nav>

      {/* Main Scrollable Body */}
      <main className="flex-1 overflow-y-auto px-3 sm:px-6 py-5">
        <div className="max-w-5xl mx-auto space-y-6">
          {/* TAB 1: ASK, FEEDBACK, FEATURE REQUESTS */}
          {activeTab === 'ask' && (
            <div className="space-y-5">
              {onOpenDemoAiCall && (
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                      <Bot className="w-4 h-4 text-emerald-500" />
                      Demo AI Call Self-Test (Voice, Video, Voice Note &amp; Text)
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      Run a live Skype-style robot test call first to check your microphone, speaker echo, camera, and encrypted messages.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDemoAiCall('voice');
                      }}
                      className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Demo AI Voice Call
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDemoAiCall('video');
                      }}
                      className="min-h-[42px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Video className="w-3.5 h-3.5" />
                      Demo AI Video Call
                    </button>
                  </div>
                </div>
              )}

            <form onSubmit={handleSubmitTicket} className="space-y-5">
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 sm:p-6 space-y-5">
                <div>
                  <h2 className="text-base font-bold">What would you like to send?</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Ask anything about ClearLine, give design/app feedback, suggest new features & functions, or report a technical bug.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {TICKET_TYPES.map((item) => {
                    const selected = ticketType === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTicketType(item.id)}
                        className={`text-left p-3.5 rounded-xl border transition-all min-h-[72px] flex flex-col justify-between ${
                          selected
                            ? 'border-blue-500 bg-blue-500/10 dark:bg-blue-500/15 ring-1 ring-blue-500'
                            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#111722] hover:border-blue-400/50'
                        }`}
                      >
                        <div className="flex items-center gap-2 font-semibold text-sm">
                          <span className={selected ? 'text-blue-500' : 'text-slate-500 dark:text-slate-400'}>
                            {item.icon}
                          </span>
                          <span>{item.label}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                          {item.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      Feature / App Area
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as SupportTicketCategory)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111722] px-3 text-sm outline-none focus:border-blue-500"
                    >
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      Priority
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(['low', 'normal', 'high'] as SupportTicketPriority[]).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setPriority(p)}
                          className={`min-h-[44px] rounded-xl border text-xs font-semibold capitalize transition-colors ${
                            priority === p
                              ? 'border-blue-500 bg-blue-600 text-white'
                              : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#111722] hover:bg-slate-100 dark:hover:bg-white/5'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Subject
                    </label>
                    <span className="text-[11px] text-slate-400">{subject.length}/120</span>
                  </div>
                  <input
                    type="text"
                    maxLength={120}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={
                      ticketType === 'feature_request'
                        ? 'e.g., Add custom alert tones per group or chat'
                        : ticketType === 'feedback'
                        ? 'e.g., Loving the full-screen Global Feed controls'
                        : ticketType === 'bug_report'
                        ? 'e.g., Video status upload pauses on slow connection'
                        : 'e.g., How do I unhide a post I hid for 7 days?'
                    }
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111722] px-3.5 text-sm outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Details
                    </label>
                    <span className="text-[11px] text-slate-400">{message.length}/3000</span>
                  </div>
                  <textarea
                    rows={5}
                    maxLength={3000}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Explain your question, feedback, feature idea, or steps to reproduce in detail..."
                    className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111722] p-3.5 text-sm outline-none focus:border-blue-500 resize-y"
                  />
                </div>

                <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111722] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeDiagnostics}
                    onChange={(e) => setIncludeDiagnostics(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-blue-600"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold">
                      Attach non-sensitive environment diagnostics
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                      {diagnosticsSnapshot} (Zero private keys or message contents included)
                    </p>
                  </div>
                </label>

                {formError && (
                  <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-medium">
                    {formError}
                  </div>
                )}

                {formSuccess && (
                  <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{formSuccess}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('guides')}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-white/10 text-sm font-medium hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
                  >
                    Browse Help Guides First
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] px-6 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    {submitting ? 'Sending...' : 'Submit to ClearLine Support'}
                  </button>
                </div>
              </div>
            </form>
            </div>
          )}

          {/* TAB 2: HELP CENTER & INTERACTIVE GUIDES */}
          {activeTab === 'guides' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={guideQuery}
                    onChange={(e) => setGuideQuery(e.target.value)}
                    placeholder="Search help articles (e.g., E2EE, hide post, block, schedule, GPS, status)..."
                    className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <select
                  value={guideCategoryFilter}
                  onChange={(e) => setGuideCategoryFilter(e.target.value)}
                  className="min-h-[44px] rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] px-3 text-sm outline-none focus:border-blue-500"
                >
                  <option value="ALL">All App Topics</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-3">
                {filteredGuides.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-8 text-center space-y-3">
                    <p className="text-sm font-semibold">No matching help topic found.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setTicketType('question');
                        setSubject(guideQuery.slice(0, 120));
                        setActiveTab('ask');
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold"
                    >
                      Ask Support About "{guideQuery || 'this topic'}"
                    </button>
                  </div>
                ) : (
                  filteredGuides.map((guide) => {
                    const isExpanded = expandedGuideId === guide.id;
                    return (
                      <div
                        key={guide.id}
                        className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedGuideId(isExpanded ? '' : guide.id)}
                          className="w-full min-h-[56px] px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-100/70 dark:hover:bg-white/5 transition-colors"
                        >
                          <div className="min-w-0">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                              {guide.category}
                            </span>
                            <h3 className="text-sm sm:text-base font-bold mt-0.5">
                              {guide.title}
                            </h3>
                          </div>
                          {isExpanded ? (
                            <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
                          ) : (
                            <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
                          )}
                        </button>

                        {isExpanded && (
                          <div className="px-4 pb-4 pt-1 border-t border-slate-200/80 dark:border-white/10 space-y-3">
                            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                              {guide.summary}
                            </p>
                            <ol className="space-y-1.5 list-decimal list-inside text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                              {guide.steps.map((step, idx) => (
                                <li key={idx} className="leading-relaxed">
                                  {step}
                                </li>
                              ))}
                            </ol>
                            <div className="pt-1">
                              <button
                                type="button"
                                onClick={() => askAboutGuide(guide)}
                                className="min-h-[40px] px-3.5 rounded-xl border border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-semibold hover:bg-blue-500/20 transition-colors"
                              >
                                Still have a question about this? Ask Support
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 3: MY TICKETS & REPORTS */}
          {activeTab === 'tickets' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex rounded-xl border border-slate-200 dark:border-white/10 p-1 bg-slate-100/70 dark:bg-white/[0.04]">
                  <button
                    type="button"
                    onClick={() => setHistorySubTab('tickets')}
                    className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                      historySubTab === 'tickets'
                        ? 'bg-white dark:bg-[#161E2C] shadow-sm text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Questions, Feedback & Features ({tickets.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistorySubTab('reports')}
                    className={`min-h-[40px] px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
                      historySubTab === 'reports'
                        ? 'bg-white dark:bg-[#161E2C] shadow-sm text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Submitted Reports ({reports.length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('ask')}
                  className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold"
                >
                  + New Support Request
                </button>
              </div>

              {historySubTab === 'tickets' && (
                <div className="space-y-3">
                  {tickets.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-8 text-center space-y-2">
                      <MessageSquare className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-sm font-semibold">No support requests yet</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Ask a question, send feedback, or propose a new feature anytime.
                      </p>
                    </div>
                  ) : (
                    tickets.map((t) => (
                      <div
                        key={t.id}
                        className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                              <span className="uppercase tracking-wider text-blue-600 dark:text-blue-400">
                                {t.type.replace('_', ' ')}
                              </span>
                              <span className="text-slate-400">•</span>
                              <span className="text-slate-500 dark:text-slate-400">{t.category}</span>
                              <span className="text-slate-400">•</span>
                              <span className="capitalize text-slate-500 dark:text-slate-400">
                                Priority: {t.priority}
                              </span>
                            </div>
                            <h3 className="text-sm sm:text-base font-bold mt-1">{t.subject}</h3>
                          </div>

                          <span
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold uppercase tracking-wide ${ticketStatusClass(
                              t.status
                            )}`}
                          >
                            {t.status.replace('_', ' ')}
                          </span>
                        </div>

                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                          {t.message}
                        </p>

                        {t.adminReply && (
                          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 space-y-1">
                            <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                              Official Reply {t.adminRepliedBy ? `from ${t.adminRepliedBy}` : ''}
                            </div>
                            <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                              {t.adminReply}
                            </p>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-white/10 text-xs text-slate-500">
                          <span>
                            {t.createdAt?.toDate().toLocaleString() || 'Just now'}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busyId === t.id}
                              onClick={() => handleToggleTicketStatus(t)}
                              className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 font-medium"
                            >
                              {t.status === 'closed' ? 'Reopen' : 'Mark Closed'}
                            </button>
                            <button
                              type="button"
                              disabled={busyId === t.id}
                              onClick={() => handleDeleteTicket(t.id)}
                              className="min-h-[36px] px-3 rounded-lg border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1 font-medium"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {historySubTab === 'reports' && (
                <div className="space-y-3">
                  {reports.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-8 text-center space-y-2">
                      <FileWarning className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-sm font-semibold">No safety reports submitted</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        You can report any post, user profile, page, group, or status from its Three-Dot (⋮) menu.
                      </p>
                    </div>
                  ) : (
                    reports.map((rep) => (
                      <div
                        key={rep.id}
                        className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                              {rep.targetType.replace('_', ' ')} • {rep.reason.replace('_', ' ')}
                            </div>
                            <h3 className="text-sm font-bold mt-0.5 truncate">
                              {rep.targetTitle}
                            </h3>
                            {rep.targetOwnerName && (
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Account: {rep.targetOwnerName}
                              </p>
                            )}
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold uppercase ${reportStatusClass(
                              rep.status
                            )}`}
                          >
                            {rep.status.replace('_', ' ')}
                          </span>
                        </div>

                        {rep.details && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                            {rep.details}
                          </p>
                        )}

                        {rep.adminNote && (
                          <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3 text-xs">
                            <span className="font-bold">Moderator Update: </span>
                            {rep.adminNote}
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-1 border-t border-slate-200/70 dark:border-white/10 text-xs text-slate-500">
                          <span>{rep.createdAt?.toDate().toLocaleString() || 'Just now'}</span>
                          <button
                            type="button"
                            disabled={busyId === rep.id}
                            onClick={() => handleDeleteReport(rep.id)}
                            className="min-h-[36px] px-3 rounded-lg border border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1 font-medium"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Withdraw Report
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: BLOCKED USERS & HIDDEN CONTENT */}
          {activeTab === 'safety' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Blocked Users Panel */}
              <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold flex items-center gap-2">
                      <Ban className="w-4 h-4 text-rose-500" />
                      Blocked Users ({blockedUsers.length})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Blocked users are hidden from Global Feed, Statuses & Discover, and DMs/calls are paused.
                    </p>
                  </div>
                </div>

                {blockedUsers.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 p-6 text-center space-y-1">
                    <UserCheck className="w-7 h-7 text-emerald-500 mx-auto" />
                    <p className="text-sm font-semibold">No blocked users</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      You can block anyone from their Profile, a 1:1 DM Three-Dot menu, or any Post.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {blockedUsers.map((bu) => (
                      <div
                        key={bu.id}
                        className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111722] p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-sm truncate">
                            {bu.blockedName}
                          </div>
                          {bu.blockedUsername && (
                            <div className="text-xs text-slate-500">@{bu.blockedUsername}</div>
                          )}
                          {bu.reason && (
                            <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                              Note: {bu.reason}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={busyId === bu.blockedUid}
                          onClick={() => handleUnblock(bu)}
                          className="min-h-[40px] px-3.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 text-xs font-semibold shrink-0"
                        >
                          {busyId === bu.blockedUid ? 'Updating...' : 'Unblock'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Hidden Posts & Statuses Panel */}
              <section className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 sm:p-5 space-y-4">
                <div>
                  <h2 className="text-base font-bold flex items-center gap-2">
                    <EyeOff className="w-4 h-4 text-amber-500" />
                    Hidden Posts & Statuses ({activeHiddenItems.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Switch any hidden item between a limited timer or Forever, or restore it immediately.
                  </p>
                </div>

                {activeHiddenItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 p-6 text-center space-y-1">
                    <Eye className="w-7 h-7 text-blue-500 mx-auto" />
                    <p className="text-sm font-semibold">No hidden posts</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Choose "Hide Post" in any Global Feed, Page, Group, or Status menu to hide it temporarily or forever.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {activeHiddenItems.map((item) => {
                      const active = isHiddenItemActive(item);
                      return (
                        <div
                          key={item.id}
                          className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111722] p-3.5 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                {item.durationMode === 'forever' ? (
                                  <InfinityIcon className="w-3.5 h-3.5 text-rose-500" />
                                ) : (
                                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                                )}
                                <span>{item.targetType.replace('_', ' ')}</span>
                                <span>•</span>
                                <span className={active ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-500'}>
                                  {formatRemainingTime(item)}
                                </span>
                              </div>
                              <p className="text-xs sm:text-sm font-medium mt-1 line-clamp-2">
                                {item.previewText || `Hidden ${item.targetType.replace('_', ' ')}`}
                              </p>
                              {item.authorName && (
                                <p className="text-[11px] text-slate-400 mt-0.5">
                                  Author: {item.authorName}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => handleUnhide(item)}
                              className="min-h-[38px] px-3 rounded-xl border border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:bg-blue-500/20 text-xs font-semibold shrink-0 inline-flex items-center gap-1"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Unhide
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/70 dark:border-white/10">
                            <span className="text-[11px] text-slate-400 mr-1">Set timer:</span>
                            {(['1h', '24h', '7d', '30d', 'forever'] as HideDurationMode[]).map(
                              (mode) => (
                                <button
                                  key={mode}
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={() => handleChangeHideDuration(item, mode)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                                    item.durationMode === mode
                                      ? 'border-blue-500 bg-blue-600 text-white'
                                      : 'border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10'
                                  }`}
                                >
                                  {mode === 'forever' ? 'Forever' : mode.toUpperCase()}
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
