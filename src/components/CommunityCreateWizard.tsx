import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AtSign,
  Building2,
  Camera,
  Check,
  FilePlus2,
  Globe,
  Hash,
  Home,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Lock,
  MapPin,
  Megaphone,
  RefreshCw,
  Search,
  Shield,
  Sliders,
  Sparkles,
  Terminal,
  Users,
  X,
} from 'lucide-react';
import {
  checkPageHandleAvailability,
  createCommunityGroup,
  createCommunityPage,
  generateCommunityInviteCode,
  lookupUserByEmailOrUid,
  normalizeUsername,
} from '../lib/chatService';
import { compressImageToFit } from '../lib/crypto';
import { resolveCoverVisual, WALL_COVER_PRESETS } from '../lib/profileVisuals';
import {
  GROUP_CATEGORIES,
  PAGE_CATEGORIES,
  type CommunityGroup,
  type CommunityPage,
  type GroupJoinPolicy,
  type PageVisibility,
  type UserContact,
  type UserDirectoryEntry,
  type UserPrivateProfile,
} from '../types/chat';

interface CreationTemplate {
  id: string;
  kind: 'page' | 'group';
  label: string;
  tagline: string;
  icon: React.ReactNode;
  visibility: PageVisibility;
  joinPolicy?: GroupJoinPolicy;
  category: string;
  cover: string;
  description: string;
  welcomeNote: string;
  rules: string;
  tags: string[];
  slowModeSec: number;
  maxMembers?: number;
  allowReactions: boolean;
  allowComments: boolean;
  allowMemberPosts: boolean;
  allowMediaSharing: boolean;
  allowMemberInvites: boolean;
  allowPolls: boolean;
  allowEvents: boolean;
}

const CREATION_TEMPLATES: CreationTemplate[] = [
  {
    id: 'page-creator',
    kind: 'page',
    label: 'Creator Broadcast',
    tagline: 'Share updates, polls & events with followers',
    icon: <Megaphone className="h-4 w-4 text-emerald-500" />,
    visibility: 'public',
    category: 'Creator',
    cover: 'preset:emerald',
    description: 'Official announcements, behind-the-scenes updates, polls, and live community Q&As.',
    welcomeNote: 'Welcome! Turn on notifications to stay updated with new posts and polls.',
    rules: '1. Be respectful in replies.\n2. Stay on topic.\n3. No spam or promotional links.',
    tags: ['updates', 'announcements', 'community'],
    slowModeSec: 0,
    allowReactions: true,
    allowComments: true,
    allowMemberPosts: false,
    allowMediaSharing: true,
    allowMemberInvites: true,
    allowPolls: true,
    allowEvents: true,
  },
  {
    id: 'page-business',
    kind: 'page',
    label: 'Local Business',
    tagline: 'Showcase offers, hours, location & events',
    icon: <Building2 className="h-4 w-4 text-sky-500" />,
    visibility: 'public',
    category: 'Business',
    cover: 'preset:ocean',
    description: 'Latest releases, store hours, neighborhood specials, and customer announcements.',
    welcomeNote: 'Thanks for following our page! Check pinned posts for current hours and specials.',
    rules: '1. Ask product questions politely.\n2. No unrelated solicitation.',
    tags: ['business', 'offers', 'local'],
    slowModeSec: 0,
    allowReactions: true,
    allowComments: true,
    allowMemberPosts: false,
    allowMediaSharing: true,
    allowMemberInvites: true,
    allowPolls: true,
    allowEvents: true,
  },
  {
    id: 'page-tech',
    kind: 'page',
    label: 'Tech & Builders',
    tagline: 'Changelogs, feature polls & open discussion',
    icon: <Terminal className="h-4 w-4 text-violet-500" />,
    visibility: 'public',
    category: 'Tech',
    cover: 'preset:plum',
    description: 'Release notes, architecture deep-dives, roadmap polls, and community feedback.',
    welcomeNote: 'Builders welcome! Vote on upcoming feature polls and share feedback in threads.',
    rules: '1. Share reproducible details.\n2. Constructive feedback only.\n3. Tag posts by topic.',
    tags: ['tech', 'builders', 'changelog'],
    slowModeSec: 5,
    allowReactions: true,
    allowComments: true,
    allowMemberPosts: true,
    allowMediaSharing: true,
    allowMemberInvites: true,
    allowPolls: true,
    allowEvents: true,
  },
  {
    id: 'page-vip',
    kind: 'page',
    label: 'Private VIP / Support',
    tagline: 'Approval-gated private updates & resources',
    icon: <Lock className="h-4 w-4 text-amber-500" />,
    visibility: 'private',
    category: 'Support',
    cover: 'preset:slate',
    description: 'Private member-only announcements, troubleshooting guides, and verified discussions.',
    welcomeNote: 'Request access to view private guides and post support questions.',
    rules: '1. Keep private resources confidential.\n2. One question per post thread.',
    tags: ['vip', 'support', 'private'],
    slowModeSec: 10,
    allowReactions: true,
    allowComments: true,
    allowMemberPosts: true,
    allowMediaSharing: true,
    allowMemberInvites: false,
    allowPolls: true,
    allowEvents: true,
  },
  {
    id: 'group-neighborhood',
    kind: 'group',
    label: 'Neighborhood Hub',
    tagline: 'Open local chat, meetups & neighborhood polls',
    icon: <Home className="h-4 w-4 text-emerald-500" />,
    visibility: 'public',
    joinPolicy: 'open',
    category: 'Neighborhood',
    cover: 'preset:teal',
    description: 'Connect with neighbors for local updates, recommendations, lost & found, and meetups.',
    welcomeNote: 'Introduce yourself and your street/area when you join!',
    rules: '1. Neighborly kindness always.\n2. Verify local alerts before sharing.\n3. No spam.',
    tags: ['local', 'neighborhood', 'events'],
    slowModeSec: 0,
    maxMembers: 60,
    allowReactions: true,
    allowComments: true,
    allowMemberPosts: true,
    allowMediaSharing: true,
    allowMemberInvites: true,
    allowPolls: true,
    allowEvents: true,
  },
  {
    id: 'group-study',
    kind: 'group',
    label: 'Study & Class Hub',
    tagline: 'Approval-based notes, deadlines & study polls',
    icon: <Sparkles className="h-4 w-4 text-sky-500" />,
    visibility: 'public',
    joinPolicy: 'approval',
    category: 'Study',
    cover: 'preset:ocean',
    description: 'Collaborative study sessions, shared notes, exam prep polls, and project coordination.',
    welcomeNote: 'Welcome to the study hub! Check pinned schedule events for upcoming sessions.',
    rules: '1. Share helpful resources.\n2. Respect academic integrity.\n3. Keep topics tagged.',
    tags: ['study', 'notes', 'qna'],
    slowModeSec: 5,
    maxMembers: 50,
    allowReactions: true,
    allowComments: true,
    allowMemberPosts: true,
    allowMediaSharing: true,
    allowMemberInvites: true,
    allowPolls: true,
    allowEvents: true,
  },
  {
    id: 'group-friends',
    kind: 'group',
    label: 'Friends & Family',
    tagline: 'Private invite-only space with optional E2EE chat',
    icon: <Shield className="h-4 w-4 text-amber-500" />,
    visibility: 'private',
    joinPolicy: 'invite_only',
    category: 'Family',
    cover: 'preset:amber',
    description: 'Private family & close friends space for photos, trip polls, and weekend plans.',
    welcomeNote: 'Our private corner for photos, trip voting, and family events.',
    rules: 'Private group — keep photos and updates within family & friends.',
    tags: ['family', 'trips', 'photos'],
    slowModeSec: 0,
    maxMembers: 30,
    allowReactions: true,
    allowComments: true,
    allowMemberPosts: true,
    allowMediaSharing: true,
    allowMemberInvites: false,
    allowPolls: true,
    allowEvents: true,
  },
  {
    id: 'group-team',
    kind: 'group',
    label: 'Project & Business Team',
    tagline: 'Private team room with events, polls & E2EE chat',
    icon: <Users className="h-4 w-4 text-violet-500" />,
    visibility: 'private',
    joinPolicy: 'approval',
    category: 'Business',
    cover: 'preset:slate',
    description: 'Team coordination, sprint polls, standup events, and file/photo discussions.',
    welcomeNote: 'Welcome to the team! Pin critical updates and RSVP to scheduled syncs.',
    rules: '1. Keep threads focused.\n2. Tag blockers clearly.\n3. Vote on team polls on time.',
    tags: ['team', 'projects', 'sync'],
    slowModeSec: 0,
    maxMembers: 40,
    allowReactions: true,
    allowComments: true,
    allowMemberPosts: true,
    allowMediaSharing: true,
    allowMemberInvites: true,
    allowPolls: true,
    allowEvents: true,
  },
];

export interface CommunityCreateWizardProps {
  initialKind: 'page' | 'group';
  profile: UserPrivateProfile;
  savedContacts: UserContact[];
  onCreateEncryptedGroupFromPeers?: (
    title: string,
    peers: UserDirectoryEntry[]
  ) => Promise<string>;
  onCreatedPage: (page: CommunityPage) => void;
  onCreatedGroup: (group: CommunityGroup) => void;
  onError: (msg: string | null) => void;
}

export const CommunityCreateWizard: React.FC<CommunityCreateWizardProps> = ({
  initialKind,
  profile,
  savedContacts,
  onCreateEncryptedGroupFromPeers,
  onCreatedPage,
  onCreatedGroup,
  onError,
}) => {
  const [createKind, setCreateKind] = useState<'page' | 'group'>(initialKind);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('custom');

  const [formTitle, setFormTitle] = useState('');
  const [formHandle, setFormHandle] = useState('');
  const [handleEditedManually, setHandleEditedManually] = useState(false);
  const [handleStatus, setHandleStatus] = useState<'idle' | 'checking' | 'available' | 'taken' | 'invalid'>('idle');

  const [formCategory, setFormCategory] = useState<string>(
    initialKind === 'page' ? 'Community' : 'General'
  );
  const [formDescription, setFormDescription] = useState('');
  const [formWelcomeNote, setFormWelcomeNote] = useState('');
  const [formRules, setFormRules] = useState('');
  const [formLocation, setFormLocation] = useState('');
  const [formWebsite, setFormWebsite] = useState('');
  const [formTags, setFormTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');

  const [formVisibility, setFormVisibility] = useState<PageVisibility>('public');
  const [formJoinPolicy, setFormJoinPolicy] = useState<GroupJoinPolicy>('open');
  const [formInviteCode, setFormInviteCode] = useState<string>(() => generateCommunityInviteCode());
  const [formCover, setFormCover] = useState<string>('preset:emerald');
  const [formAvatar, setFormAvatar] = useState<string | null>(null);

  const [formAllowReactions, setFormAllowReactions] = useState(true);
  const [formAllowComments, setFormAllowComments] = useState(true);
  const [formAllowMemberPosts, setFormAllowMemberPosts] = useState(false);
  const [formAllowMediaSharing, setFormAllowMediaSharing] = useState(true);
  const [formAllowMemberInvites, setFormAllowMemberInvites] = useState(true);
  const [formAllowPolls, setFormAllowPolls] = useState(true);
  const [formAllowEvents, setFormAllowEvents] = useState(true);
  const [formRequirePostApproval, setFormRequirePostApproval] = useState(false);
  const [formSlowModeSec, setFormSlowModeSec] = useState(0);
  const [formMaxMembers, setFormMaxMembers] = useState(30);
  const [formLinkE2EE, setFormLinkE2EE] = useState(false);

  const [contactSearch, setContactSearch] = useState('');
  const [formInvitedUids, setFormInvitedUids] = useState<string[]>([]);
  const [showAdvancedDetails, setShowAdvancedDetails] = useState(true);
  const [creating, setCreating] = useState(false);

  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setCreateKind(initialKind);
    setFormCategory(initialKind === 'page' ? 'Community' : 'General');
  }, [initialKind]);

  // Auto-suggest @handle from Page title unless user edited handle manually
  useEffect(() => {
    if (createKind !== 'page' || handleEditedManually) return;
    const suggested = normalizeUsername(formTitle.replace(/\s+/g, '_'));
    setFormHandle(suggested.slice(0, 24));
  }, [formTitle, createKind, handleEditedManually]);

  // Live debounced handle availability check
  useEffect(() => {
    if (createKind !== 'page' || !formHandle.trim()) {
      setHandleStatus('idle');
      return;
    }
    const clean = normalizeUsername(formHandle);
    if (clean.length < 3 || !/^[a-z0-9_]{3,24}$/.test(clean)) {
      setHandleStatus('invalid');
      return;
    }
    setHandleStatus('checking');
    const timer = window.setTimeout(() => {
      void checkPageHandleAvailability(clean).then((ok) => {
        setHandleStatus(ok ? 'available' : 'taken');
      });
    }, 380);
    return () => window.clearTimeout(timer);
  }, [createKind, formHandle]);

  const templatesForKind = useMemo(
    () => CREATION_TEMPLATES.filter((tpl) => tpl.kind === createKind),
    [createKind]
  );

  const applyTemplate = (tpl: CreationTemplate) => {
    setSelectedTemplateId(tpl.id);
    setCreateKind(tpl.kind);
    setFormVisibility(tpl.visibility);
    if (tpl.joinPolicy) setFormJoinPolicy(tpl.joinPolicy);
    setFormCategory(tpl.category);
    setFormCover(tpl.cover);
    setFormDescription(tpl.description);
    setFormWelcomeNote(tpl.welcomeNote);
    setFormRules(tpl.rules);
    setFormTags(tpl.tags);
    setFormSlowModeSec(tpl.slowModeSec);
    if (tpl.maxMembers) setFormMaxMembers(tpl.maxMembers);
    setFormAllowReactions(tpl.allowReactions);
    setFormAllowComments(tpl.allowComments);
    setFormAllowMemberPosts(tpl.allowMemberPosts);
    setFormAllowMediaSharing(tpl.allowMediaSharing);
    setFormAllowMemberInvites(tpl.allowMemberInvites);
    setFormAllowPolls(tpl.allowPolls);
    setFormAllowEvents(tpl.allowEvents);
    setFormLinkE2EE(tpl.visibility === 'private' && tpl.kind === 'group');
  };

  const handleImagePick = async (
    file: File | undefined,
    maxWidth: number,
    quality: number,
    maxBytes: number,
    onSuccess: (dataUrl: string) => void
  ) => {
    if (!file) return;
    onError(null);
    try {
      const dataUrl = await compressImageToFit(file, {
        maxDataUrlLength: maxBytes,
        maxDim: maxWidth,
        minDim: Math.min(200, maxWidth),
        initialQuality: quality,
        minQuality: 0.4,
      });
      onSuccess(dataUrl);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const addTag = (raw: string) => {
    const clean = raw.trim().replace(/^#+/, '').toLowerCase().slice(0, 28);
    if (!clean) return;
    setFormTags((prev) => Array.from(new Set([...prev, clean])).slice(0, 8));
    setTagDraft('');
  };

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return savedContacts;
    return savedContacts.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        (c.phoneNumber || '').toLowerCase().includes(q)
    );
  }, [savedContacts, contactSearch]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      onError(`Please enter a ${createKind === 'page' ? 'Page' : 'Group'} name.`);
      return;
    }
    if (createKind === 'page' && formHandle.trim() && handleStatus === 'taken') {
      onError(`@${formHandle} is already taken. Choose another handle.`);
      return;
    }

    setCreating(true);
    onError(null);

    const nameMap: Record<string, string> = {};
    for (const c of savedContacts) {
      nameMap[c.contactUid] = c.displayName;
    }

    try {
      if (createKind === 'page') {
        const created = await createCommunityPage({
          ownerId: profile.uid,
          ownerName: profile.displayName,
          title: formTitle.trim(),
          handle: formHandle.trim() || undefined,
          category: formCategory,
          description: formDescription.trim(),
          rules: formRules.trim() || undefined,
          welcomeNote: formWelcomeNote.trim() || undefined,
          location: formLocation.trim() || undefined,
          website: formWebsite.trim() || undefined,
          tags: formTags,
          visibility: formVisibility,
          coverDataUrl: formCover,
          avatarDataUrl: formAvatar || undefined,
          allowReactions: formAllowReactions,
          allowComments: formAllowComments,
          allowMemberPosts: formAllowMemberPosts,
          allowPolls: formAllowPolls,
          allowEvents: formAllowEvents,
          requirePostApproval: formRequirePostApproval,
          slowModeSec: formSlowModeSec,
          initialMemberUids: formInvitedUids,
          initialMemberNames: nameMap,
        });
        onCreatedPage(created);
      } else {
        let linkedChatId: string | undefined;
        if (
          formVisibility === 'private' &&
          formLinkE2EE &&
          onCreateEncryptedGroupFromPeers &&
          formInvitedUids.length > 0
        ) {
          const resolvedPeers = (
            await Promise.all(formInvitedUids.map((uid) => lookupUserByEmailOrUid(uid)))
          ).filter((u): u is UserDirectoryEntry => Boolean(u));
          if (resolvedPeers.length > 0) {
            linkedChatId = await onCreateEncryptedGroupFromPeers(formTitle.trim(), resolvedPeers);
          }
        }

        const created = await createCommunityGroup({
          ownerId: profile.uid,
          ownerName: profile.displayName,
          title: formTitle.trim(),
          category: formCategory,
          description: formDescription.trim(),
          rules: formRules.trim() || undefined,
          welcomeNote: formWelcomeNote.trim() || undefined,
          location: formLocation.trim() || undefined,
          tags: formTags,
          inviteCode: formInviteCode,
          visibility: formVisibility,
          joinPolicy: formJoinPolicy,
          coverDataUrl: formCover,
          avatarDataUrl: formAvatar || undefined,
          slowModeSec: formSlowModeSec,
          maxMembers: formMaxMembers,
          allowMediaSharing: formAllowMediaSharing,
          allowReactions: formAllowReactions,
          allowComments: formAllowComments,
          allowMemberInvites: formAllowMemberInvites,
          allowPolls: formAllowPolls,
          allowEvents: formAllowEvents,
          linkedChatId,
          initialMemberUids: formInvitedUids,
          initialMemberNames: nameMap,
        });
        onCreatedGroup(created);
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Unable to create.');
    } finally {
      setCreating(false);
    }
  };

  const previewCover = resolveCoverVisual(formCover);
  const previewInitials = (formTitle.trim() || (createKind === 'page' ? 'ClearLine Page' : 'New Group'))
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Main Form Column */}
      <form onSubmit={(e) => void handleCreateSubmit(e)} className="lg:col-span-8 space-y-4">
        {/* Step 1: Choose Page vs Group */}
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => {
              setCreateKind('page');
              setFormCategory('Community');
              setSelectedTemplateId('custom');
            }}
            className={`min-h-[56px] rounded-2xl border p-3.5 text-left cursor-pointer transition-colors ${
              createKind === 'page'
                ? 'border-emerald-500 bg-emerald-500/10'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FilePlus2 className="h-4 w-4 text-emerald-500" />
              <span>Create Page</span>
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Creator hub, business showcase, news feed &amp; @handle
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setCreateKind('group');
              setFormCategory('General');
              setSelectedTemplateId('custom');
            }}
            className={`min-h-[56px] rounded-2xl border p-3.5 text-left cursor-pointer transition-colors ${
              createKind === 'group'
                ? 'border-emerald-500 bg-emerald-500/10'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <p className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-500" />
              <span>Create Group</span>
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Community room, study club, family chat &amp; invite codes
            </p>
          </button>
        </div>

        {/* Step 2: 1-Click Quick-Start Templates */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]/80 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
              <span>Quick-Start Templates (Optional 1-Tap Setup)</span>
            </p>
            {selectedTemplateId !== 'custom' && (
              <button
                type="button"
                onClick={() => {
                  setSelectedTemplateId('custom');
                  setFormDescription('');
                  setFormWelcomeNote('');
                  setFormRules('');
                  setFormTags([]);
                }}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                Clear Template
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {templatesForKind.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className={`min-h-[48px] rounded-xl border p-2.5 text-left transition-colors cursor-pointer flex items-start gap-2.5 ${
                  selectedTemplateId === tpl.id
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] hover:border-emerald-500/50'
                }`}
              >
                <span className="mt-0.5 shrink-0">{tpl.icon}</span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-slate-900 dark:text-white truncate">
                    {tpl.label}
                  </span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                    {tpl.tagline}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Step 3: Branding (Cover + Avatar) */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] overflow-hidden">
          <input
            ref={coverInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              void handleImagePick(file, 960, 0.72, 340000, setFormCover);
            }}
            className="hidden"
          />
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              void handleImagePick(file, 320, 0.8, 190000, setFormAvatar);
            }}
            className="hidden"
          />

          <div className="relative h-28 w-full bg-slate-900">
            {previewCover.imageSrc ? (
              <img
                src={previewCover.imageSrc}
                alt="Cover preview"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className={`h-full w-full ${previewCover.gradientClass}`} />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 to-transparent" />
            <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="min-h-[34px] px-3 rounded-lg bg-black/65 hover:bg-black/80 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>Upload Cover</span>
              </button>
              {previewCover.imageSrc && (
                <button
                  type="button"
                  onClick={() => setFormCover('preset:emerald')}
                  aria-label="Reset cover image"
                  className="min-h-[34px] min-w-[34px] rounded-lg bg-black/65 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Avatar Overlay */}
            <div className="absolute -bottom-6 left-4 flex items-end gap-3">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                aria-label="Upload avatar icon"
                className="relative h-14 w-14 rounded-2xl border-2 border-white dark:border-[#0B0F14] bg-emerald-600 text-white font-bold text-base flex items-center justify-center overflow-hidden shadow-md cursor-pointer group"
              >
                {formAvatar ? (
                  <img
                    src={formAvatar}
                    alt="Avatar preview"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{previewInitials || 'CL'}</span>
                )}
                <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                  <Camera className="h-4 w-4 text-white" />
                </span>
              </button>
            </div>
          </div>

          <div className="pt-8 pb-3 px-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{formAvatar ? 'Change Avatar' : 'Upload Avatar'}</span>
              </button>
              {formAvatar && (
                <button
                  type="button"
                  onClick={() => setFormAvatar(null)}
                  className="text-xs font-medium text-rose-500 hover:underline cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5" aria-label="Cover theme presets">
              {WALL_COVER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setFormCover(preset.id)}
                  aria-label={`Select ${preset.label}`}
                  title={preset.label}
                  className={`h-6 w-6 rounded-full ${preset.className} cursor-pointer transition-transform ${
                    formCover === preset.id ? 'ring-2 ring-emerald-500 scale-110' : 'opacity-80 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Step 4: Identity, Visibility & Access */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] p-4 space-y-3.5">
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14]">
            {(['public', 'private'] as const).map((vis) => (
              <button
                key={vis}
                type="button"
                onClick={() => setFormVisibility(vis)}
                className={`min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  formVisibility === vis
                    ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {vis === 'public' ? (
                  <Globe className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-amber-500" />
                )}
                <span className="capitalize">
                  {vis} {createKind}
                </span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {createKind === 'page' ? 'Page Name *' : 'Group Name *'}
              </label>
              <input
                type="text"
                required
                dir="auto"
                maxLength={80}
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder={
                  createKind === 'page'
                    ? 'e.g. ClearLine Builders Hub'
                    : 'e.g. Downtown Neighbors'
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>

            {createKind === 'page' ? (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Page @handle (auto-generated)
                  </label>
                  {handleStatus === 'checking' && (
                    <span className="text-[11px] text-slate-400">Checking...</span>
                  )}
                  {handleStatus === 'available' && (
                    <span className="text-[11px] font-semibold text-emerald-500 flex items-center gap-0.5">
                      <Check className="h-3 w-3" /> Available
                    </span>
                  )}
                  {handleStatus === 'taken' && (
                    <span className="text-[11px] font-semibold text-rose-500">
                      Already taken
                    </span>
                  )}
                  {handleStatus === 'invalid' && (
                    <span className="text-[11px] text-amber-500">3–24 a-z, 0-9, _</span>
                  )}
                </div>
                <div className="relative">
                  <AtSign className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    maxLength={24}
                    value={formHandle}
                    onChange={(e) => {
                      setHandleEditedManually(true);
                      setFormHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''));
                    }}
                    placeholder="builders_hub"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-8 pr-3 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Join Policy
                </label>
                <select
                  value={formJoinPolicy}
                  onChange={(e) => setFormJoinPolicy(e.target.value as GroupJoinPolicy)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-sm text-slate-900 dark:text-white"
                >
                  <option value="open">Open (Instant Join)</option>
                  <option value="approval">Approval Required</option>
                  <option value="invite_only">Invite Only</option>
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-sm text-slate-900 dark:text-white"
              >
                {(createKind === 'page' ? PAGE_CATEGORIES : GROUP_CATEGORIES).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {createKind === 'group' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Quick Invite Code
                </label>
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <KeyRound className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      maxLength={16}
                      value={formInviteCode}
                      onChange={(e) =>
                        setFormInviteCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                      }
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-8 pr-3 text-sm font-mono uppercase text-slate-900 dark:text-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormInviteCode(generateCommunityInviteCode())}
                    aria-label="Generate new invite code"
                    title="Regenerate code"
                    className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] flex items-center justify-center text-slate-600 dark:text-slate-300 hover:text-emerald-500 cursor-pointer"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  City / Location (Optional)
                </label>
                <div className="relative">
                  <MapPin className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    maxLength={80}
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    placeholder="e.g. Global, Austin TX, London"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-8 pr-3 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Description &amp; Purpose
            </label>
            <textarea
              rows={2}
              dir="auto"
              maxLength={400}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Tell visitors what this community is about and what updates they can expect..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-3 text-sm text-slate-900 dark:text-white resize-none"
            />
          </div>

          {/* Topic Tags */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Topic Tags (up to 8)
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {formTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setFormTags((prev) => prev.filter((x) => x !== tag))}
                  className="min-h-[30px] px-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs font-medium text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>#{tag}</span>
                  <X className="h-3 w-3" />
                </button>
              ))}
              <div className="flex items-center gap-1 flex-1 min-w-[160px]">
                <div className="relative flex-1">
                  <Hash className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    maxLength={28}
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        addTag(tagDraft);
                      }
                    }}
                    placeholder="Add tag & press Enter"
                    className="w-full min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-7 pr-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                {tagDraft.trim() && (
                  <button
                    type="button"
                    onClick={() => addTag(tagDraft)}
                    className="min-h-[36px] px-3 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Add
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Step 5: Welcome Message, Rules & Links (Collapsible) */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-4 space-y-3">
          <button
            type="button"
            onClick={() => setShowAdvancedDetails((prev) => !prev)}
            className="w-full flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <span>Welcome Message, Guidelines &amp; Info</span>
            <span className="text-emerald-600 dark:text-emerald-400">
              {showAdvancedDetails ? 'Hide' : 'Expand'}
            </span>
          </button>

          {showAdvancedDetails && (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {createKind === 'page' ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Website / Link (https://)
                    </label>
                    <div className="relative">
                      <Link2 className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="url"
                        maxLength={200}
                        value={formWebsite}
                        onChange={(e) => setFormWebsite(e.target.value)}
                        placeholder="https://example.com"
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] pl-8 pr-3 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      City / Location (Optional)
                    </label>
                    <div className="relative">
                      <MapPin className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        maxLength={80}
                        value={formLocation}
                        onChange={(e) => setFormLocation(e.target.value)}
                        placeholder="e.g. Midtown, Online"
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] pl-8 pr-3 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Pinned Welcome Greeting
                  </label>
                  <input
                    type="text"
                    dir="auto"
                    maxLength={400}
                    value={formWelcomeNote}
                    onChange={(e) => setFormWelcomeNote(e.target.value)}
                    placeholder="Shown to new visitors & members..."
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Community Rules &amp; Code of Conduct
                </label>
                <textarea
                  rows={2}
                  dir="auto"
                  maxLength={1000}
                  value={formRules}
                  onChange={(e) => setFormRules(e.target.value)}
                  placeholder="1. Be respectful&#10;2. Stay on topic&#10;3. No spam or self-promotion"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-3 text-xs text-slate-900 dark:text-white resize-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Step 6: Sliders & Feature Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
              <Sliders className="h-3.5 w-3.5 text-emerald-500" />
              <span>Rate Limits &amp; Capacity</span>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-600 dark:text-slate-400">Slow-Mode Cooldown</span>
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formSlowModeSec === 0 ? 'Off' : `${formSlowModeSec}s`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                step={5}
                value={formSlowModeSec}
                onChange={(e) => setFormSlowModeSec(Number(e.target.value))}
                className="w-full accent-emerald-600 cursor-pointer"
              />
            </div>

            {createKind === 'group' && (
              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-slate-600 dark:text-slate-400">Max Group Members</span>
                  <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formMaxMembers}
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  step={5}
                  value={formMaxMembers}
                  onChange={(e) => setFormMaxMembers(Number(e.target.value))}
                  className="w-full accent-emerald-600 cursor-pointer"
                />
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-4 space-y-2.5">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
              Tools &amp; Interactive Features
            </p>
            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-slate-700 dark:text-slate-200">Animated Reactions</span>
              <input
                type="checkbox"
                checked={formAllowReactions}
                onChange={(e) => setFormAllowReactions(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
            </label>
            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-slate-700 dark:text-slate-200">Threaded Replies / Comments</span>
              <input
                type="checkbox"
                checked={formAllowComments}
                onChange={(e) => setFormAllowComments(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
            </label>
            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-slate-700 dark:text-slate-200">Interactive Polls &amp; Voting</span>
              <input
                type="checkbox"
                checked={formAllowPolls}
                onChange={(e) => setFormAllowPolls(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
            </label>
            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="text-slate-700 dark:text-slate-200">Events &amp; RSVPs</span>
              <input
                type="checkbox"
                checked={formAllowEvents}
                onChange={(e) => setFormAllowEvents(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
            </label>

            {createKind === 'page' ? (
              <label className="flex items-center justify-between text-xs cursor-pointer">
                <span className="text-slate-700 dark:text-slate-200">Allow Follower Posts</span>
                <input
                  type="checkbox"
                  checked={formAllowMemberPosts}
                  onChange={(e) => setFormAllowMemberPosts(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
              </label>
            ) : (
              <>
                <label className="flex items-center justify-between text-xs cursor-pointer">
                  <span className="text-slate-700 dark:text-slate-200">Allow Photo Sharing</span>
                  <input
                    type="checkbox"
                    checked={formAllowMediaSharing}
                    onChange={(e) => setFormAllowMediaSharing(e.target.checked)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                </label>
                <label className="flex items-center justify-between text-xs cursor-pointer">
                  <span className="text-slate-700 dark:text-slate-200">Allow Member Invites</span>
                  <input
                    type="checkbox"
                    checked={formAllowMemberInvites}
                    onChange={(e) => setFormAllowMemberInvites(e.target.checked)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                </label>
                {formVisibility === 'private' && onCreateEncryptedGroupFromPeers && (
                  <label className="flex items-center justify-between text-xs cursor-pointer pt-1 border-t border-slate-200 dark:border-slate-800">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <Shield className="h-3.5 w-3.5" />
                      <span>Link E2EE Encrypted Chat</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={formLinkE2EE}
                      onChange={(e) => setFormLinkE2EE(e.target.checked)}
                      className="h-4 w-4 accent-emerald-600"
                    />
                  </label>
                )}
              </>
            )}
          </div>
        </div>

        {/* Step 7: Quick Invite Contacts */}
        {savedContacts.length > 0 && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                Invite Saved Contacts ({formInvitedUids.length} selected)
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setFormInvitedUids(savedContacts.slice(0, 40).map((c) => c.contactUid))
                  }
                  className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Select All
                </button>
                {formInvitedUids.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFormInvitedUids([])}
                    className="text-[11px] font-semibold text-slate-500 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {savedContacts.length > 5 && (
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={contactSearch}
                  onChange={(e) => setContactSearch(e.target.value)}
                  placeholder="Filter contacts to invite..."
                  className="w-full min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] pl-8 pr-3 text-xs"
                />
              </div>
            )}

            <div className="max-h-36 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800">
              {filteredContacts.map((c) => (
                <label
                  key={c.contactUid}
                  className="flex items-center justify-between py-2 text-xs cursor-pointer"
                >
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {c.displayName}
                  </span>
                  <input
                    type="checkbox"
                    checked={formInvitedUids.includes(c.contactUid)}
                    onChange={() =>
                      setFormInvitedUids((prev) =>
                        prev.includes(c.contactUid)
                          ? prev.filter((id) => id !== c.contactUid)
                          : [...prev, c.contactUid]
                      )
                    }
                    className="h-4 w-4 accent-emerald-600"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={creating || (createKind === 'page' && handleStatus === 'taken')}
          className="min-h-[48px] w-full rounded-2xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-500 disabled:opacity-50 cursor-pointer shadow-sm"
        >
          {creating
            ? 'Creating & Publishing...'
            : `Launch ${formVisibility === 'public' ? 'Public' : 'Private'} ${
                createKind === 'page' ? 'Page' : 'Group'
              }`}
        </button>
      </form>

      {/* Right Column: Live Card & Header Preview */}
      <aside className="lg:col-span-4 lg:sticky lg:top-4 space-y-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111720] overflow-hidden shadow-xs">
          <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Live Directory Preview
            </span>
            <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              {formVisibility === 'public' ? 'Discoverable' : 'Invite / Approval'}
            </span>
          </div>

          <div className="relative h-24 w-full bg-slate-900">
            {previewCover.imageSrc ? (
              <img
                src={previewCover.imageSrc}
                alt="Preview banner"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className={`h-full w-full ${previewCover.gradientClass}`} />
            )}
            <div className="absolute -bottom-5 left-4 h-12 w-12 rounded-2xl border-2 border-white dark:border-[#111720] bg-emerald-600 text-white font-bold text-sm flex items-center justify-center overflow-hidden shadow-sm">
              {formAvatar ? (
                <img src={formAvatar} alt="Preview icon" className="h-full w-full object-cover" />
              ) : (
                <span>{previewInitials || 'CL'}</span>
              )}
            </div>
          </div>

          <div className="pt-7 px-4 pb-4 space-y-2.5">
            <div>
              <h4 className="text-base font-bold text-slate-900 dark:text-white truncate">
                {formTitle.trim() ||
                  (createKind === 'page' ? 'Your New Page' : 'Your New Community Group')}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {createKind === 'page' && formHandle ? `@${formHandle} · ` : ''}
                {formCategory} ·{' '}
                <span className="font-mono tabular-nums">
                  {1 + formInvitedUids.length}{' '}
                  {createKind === 'page' ? 'followers' : `/ ${formMaxMembers} members`}
                </span>
              </p>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-3">
              {formDescription.trim() ||
                'Your description appears here so people immediately know what your community shares.'}
            </p>

            {formTags.length > 0 && (
              <p className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 truncate">
                {formTags.map((t) => `#${t}`).join(' · ')}
              </p>
            )}

            {formLocation.trim() && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <MapPin className="h-3 w-3 shrink-0" />
                <span className="truncate">{formLocation.trim()}</span>
              </p>
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
              <p>
                Tools:{' '}
                {[
                  formAllowPolls && 'Polls',
                  formAllowEvents && 'Events',
                  formAllowReactions && 'Reactions',
                  formAllowComments && 'Replies',
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Standard'}
              </p>
              {createKind === 'group' && (
                <p>
                  Policy: <span className="capitalize">{formJoinPolicy.replace('_', ' ')}</span> ·
                  Code <span className="font-mono">{formInviteCode || 'AUTO'}</span>
                </p>
              )}
              {formSlowModeSec > 0 && (
                <p className="font-mono tabular-nums">Slow mode: {formSlowModeSec}s</p>
              )}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
