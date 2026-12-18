import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Ban,
  Bot,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Copy,
  Download,
  Edit3,
  Eye,
  Flag,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  MessageSquare,
  Mic,
  Phone,
  Pin,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Server,
  Shield,
  Sliders,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Video,
  Wrench,
} from 'lucide-react';
import { AdminProvidersTab } from './AdminProvidersTab';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import {
  adminDeleteContentItem,
  adminModerateUserDirectory,
  adminSetGlobalFeedPinned,
  adminUpdateReport,
  adminUpdateSupportTicket,
  deleteCommunityGroup,
  deleteCommunityGroupMessage,
  deleteCommunityPage,
  deleteGlobalFeedPost,
  deletePagePost,
  deleteReport,
  deleteStatusPost,
  deleteSupportTicket,
  deleteSystemAnnouncement,
  grantAdminAccess,
  logAdminQaCheck,
  lookupUserByEmailOrUid,
  publishSystemAnnouncement,
  revokeAdminAccess,
  saveWorkspaceSettings,
  toggleAnnouncementPublished,
  updateAdminMemberRole,
  updateSystemAnnouncement,
} from '../lib/chatService';
import {
  ACCOUNT_STATUS_LABELS,
  ADMIN_ROLE_DESCRIPTIONS,
  ADMIN_ROLE_LABELS,
  ANNOUNCEMENT_TEMPLATES,
  buildCsvDocument,
  downloadTextFile,
  TICKET_CANNED_REPLIES,
  WORKSPACE_POLICY_PRESETS,
} from '../lib/adminUtils';
import { encryptPayload, decryptPayload, generateRoomKey } from '../lib/crypto';
import { requestDemoAiRespond, runWebRtcLoopbackSelfTest } from '../lib/demoAiCall';
import {
  db,
  handleFirestoreError,
  isFirestoreUnavailableError,
  OperationType,
  testConnection,
} from '../lib/firebase';
import { resolveEffectivePresence } from '../lib/presence';
import { ProfileAvatar } from './ProfileMediaVisuals';
import type {
  AccountModerationStatus,
  AdminAuditLog,
  AdminRecord,
  AdminRole,
  AnnouncementCategory,
  CallMode,
  CommunityGroup,
  CommunityPage,
  ContentReport,
  GlobalFeedPost,
  ReportStatus,
  StatusPost,
  SupportTicket,
  SupportTicketPriority,
  SupportTicketStatus,
  SystemAnnouncement,
  UserDirectoryEntry,
  UserPrivateProfile,
  WorkspaceSettings,
} from '../types/chat';

type AdminTab =
  | 'overview'
  | 'policies'
  | 'updates'
  | 'content'
  | 'governance'
  | 'moderation'
  | 'providers'
  | 'tools';

type ContentSubTab = 'feed' | 'statuses' | 'pages' | 'groups';
type MemberFilterMode =
  | 'all'
  | 'online'
  | 'away'
  | 'offline'
  | 'admins'
  | 'verified'
  | 'flagged';

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserPrivateProfile;
  isBootstrappedAdmin: boolean;
  myAdminRecord?: AdminRecord | null;
  workspaceSettings: Omit<WorkspaceSettings, 'updatedBy' | 'updatedAt'>;
  announcements: SystemAnnouncement[];
  locale: string;
  pendingOutboxCount: number;
  onFlushOutbox: () => Promise<void>;
  onOpenUserProfile?: (uid: string) => void;
  onOpenDemoAiCall?: (mode: CallMode) => void;
}

interface ServerHealthCapabilities {
  ok: boolean;
  translationConfigured: boolean;
  aiCallConfigured: boolean;
  turnConfigured: boolean;
  pushVapidConfigured: boolean;
  model?: string;
  transcribeModel?: string;
  ttsModel?: string;
}

interface DiagnosticResult {
  firestoreOk: boolean | null;
  firestoreLatencyMs: number | null;
  cryptoOk: boolean | null;
  cryptoLatencyMs: number | null;
  voiceNoteE2eeOk: boolean | null;
  voiceNoteDetail: string;
  aiDemoApiOk: boolean | null;
  aiDemoDetail: string;
  voiceCallOk: boolean | null;
  voiceCallDetail: string;
  videoCallOk: boolean | null;
  videoCallDetail: string;
  serverHealth: ServerHealthCapabilities | null;
  swActive: boolean | null;
  notificationPermission: string;
  checkedAt: string | null;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  onClose,
  profile,
  isBootstrappedAdmin,
  myAdminRecord,
  workspaceSettings,
  announcements,
  locale,
  pendingOutboxCount,
  onFlushOutbox,
  onOpenUserProfile,
  onOpenDemoAiCall,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Policies form state
  const [allowVoiceCalls, setAllowVoiceCalls] = useState(workspaceSettings.allowVoiceCalls);
  const [allowVideoCalls, setAllowVideoCalls] = useState(
    workspaceSettings.allowVideoCalls !== false
  );
  const [allowMediaSharing, setAllowMediaSharing] = useState(workspaceSettings.allowMediaSharing);
  const [allowTypingIndicators, setAllowTypingIndicators] = useState(
    workspaceSettings.allowTypingIndicators
  );
  const [allowStatuses, setAllowStatuses] = useState(workspaceSettings.allowStatuses !== false);
  const [allowVoiceNotes, setAllowVoiceNotes] = useState(
    workspaceSettings.allowVoiceNotes !== false
  );
  const [allowStickersAndReactions, setAllowStickersAndReactions] = useState(
    workspaceSettings.allowStickersAndReactions !== false
  );
  const [allowLocationSharing, setAllowLocationSharing] = useState(
    workspaceSettings.allowLocationSharing !== false
  );
  const [requireBiometricPolicy, setRequireBiometricPolicy] = useState(
    workspaceSettings.requireBiometricPolicy
  );
  const [maintenanceMode, setMaintenanceMode] = useState(workspaceSettings.maintenanceMode);
  const [maintenanceNotice, setMaintenanceNotice] = useState(
    workspaceSettings.maintenanceNotice || ''
  );
  const [maxGroupMembers, setMaxGroupMembers] = useState(workspaceSettings.maxGroupMembers);
  const [latestVersion, setLatestVersion] = useState(workspaceSettings.latestVersion);

  // Live all-announcements list (includes hidden items so admins can re-publish or edit them)
  const [adminAnnouncements, setAdminAnnouncements] = useState<SystemAnnouncement[] | null>(null);
  const [updateTitle, setUpdateTitle] = useState('');
  const [updateVersion, setUpdateVersion] = useState(workspaceSettings.latestVersion);
  const [updateCategory, setUpdateCategory] = useState<AnnouncementCategory>('feature');
  const [updateSummary, setUpdateSummary] = useState('');
  const [updatePublished, setUpdatePublished] = useState(true);
  const [updateFilterQuery, setUpdateFilterQuery] = useState('');
  const [updateFilterStatus, setUpdateFilterStatus] = useState<'all' | 'live' | 'hidden'>('all');
  const [editingAnnouncementId, setEditingAnnouncementId] = useState<string | null>(null);
  const [editAnnTitle, setEditAnnTitle] = useState('');
  const [editAnnVersion, setEditAnnVersion] = useState('');
  const [editAnnCategory, setEditAnnCategory] = useState<AnnouncementCategory>('feature');
  const [editAnnSummary, setEditAnnSummary] = useState('');
  const [editAnnPublished, setEditAnnPublished] = useState(true);
  const [confirmDeleteAnnId, setConfirmDeleteAnnId] = useState<string | null>(null);

  // Content moderation explorer state
  const [contentSubTab, setContentSubTab] = useState<ContentSubTab>('feed');
  const [contentSearch, setContentSearch] = useState('');
  const [feedPosts, setFeedPosts] = useState<GlobalFeedPost[]>([]);
  const [statusPosts, setStatusPosts] = useState<StatusPost[]>([]);
  const [communityPages, setCommunityPages] = useState<CommunityPage[]>([]);
  const [communityGroups, setCommunityGroups] = useState<CommunityGroup[]>([]);
  const [confirmDeleteContentKey, setConfirmDeleteContentKey] = useState<string | null>(null);

  // Governance & Users state (accessible to Root Admin & Admin Team)
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<UserDirectoryEntry[]>([]);
  const [directorySearchQuery, setDirectorySearchQuery] = useState('');
  const [memberFilterMode, setMemberFilterMode] = useState<MemberFilterMode>('all');
  const [auditSearchQuery, setAuditSearchQuery] = useState('');
  const [copiedUid, setCopiedUid] = useState<string | null>(null);
  const [directoryCount, setDirectoryCount] = useState<number | null>(null);
  const [delegateInput, setDelegateInput] = useState('');
  const [delegateRole, setDelegateRole] = useState<AdminRole>('moderator');
  const [delegateTitle, setDelegateTitle] = useState('');
  const [foundUser, setFoundUser] = useState<UserDirectoryEntry | null>(null);
  const [editingMemberUid, setEditingMemberUid] = useState<string | null>(null);
  const [memberStatusDraft, setMemberStatusDraft] = useState<AccountModerationStatus>('active');
  const [memberNoteDraft, setMemberNoteDraft] = useState('');
  const [editingAdminUid, setEditingAdminUid] = useState<string | null>(null);
  const [adminRoleDraft, setAdminRoleDraft] = useState<AdminRole>('moderator');
  const [adminTitleDraft, setAdminTitleDraft] = useState('');
  const [confirmRevokeUid, setConfirmRevokeUid] = useState<string | null>(null);

  // Support & Reports moderation state
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [modSubTab, setModSubTab] = useState<'tickets' | 'reports'>('tickets');
  const [modSearch, setModSearch] = useState('');
  const [ticketStatusFilter, setTicketStatusFilter] = useState<'all' | SupportTicketStatus>('all');
  const [reportStatusFilter, setReportStatusFilter] = useState<'all' | ReportStatus>('all');
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [ticketReplyDraft, setTicketReplyDraft] = useState('');
  const [ticketNextStatus, setTicketNextStatus] = useState<SupportTicketStatus>('answered');
  const [ticketNextPriority, setTicketNextPriority] = useState<SupportTicketPriority>('normal');
  const [confirmDeleteTicketId, setConfirmDeleteTicketId] = useState<string | null>(null);
  const [activeReportId, setActiveReportId] = useState<string | null>(null);
  const [reportNoteDraft, setReportNoteDraft] = useState('');
  const [confirmRemoveReportId, setConfirmRemoveReportId] = useState<string | null>(null);
  const [confirmDeleteReportId, setConfirmDeleteReportId] = useState<string | null>(null);

  // Diagnostics state
  const [diagnostics, setDiagnostics] = useState<DiagnosticResult>({
    firestoreOk: null,
    firestoreLatencyMs: null,
    cryptoOk: null,
    cryptoLatencyMs: null,
    voiceNoteE2eeOk: null,
    voiceNoteDetail: 'Not tested',
    aiDemoApiOk: null,
    aiDemoDetail: 'Not tested',
    voiceCallOk: null,
    voiceCallDetail: 'Not tested',
    videoCallOk: null,
    videoCallDetail: 'Not tested',
    serverHealth: null,
    swActive: null,
    notificationPermission:
      typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
    checkedAt: null,
  });

  useEffect(() => {
    if (!isOpen) return;
    setAllowVoiceCalls(workspaceSettings.allowVoiceCalls);
    setAllowVideoCalls(workspaceSettings.allowVideoCalls !== false);
    setAllowMediaSharing(workspaceSettings.allowMediaSharing);
    setAllowTypingIndicators(workspaceSettings.allowTypingIndicators);
    setAllowStatuses(workspaceSettings.allowStatuses !== false);
    setAllowVoiceNotes(workspaceSettings.allowVoiceNotes !== false);
    setAllowStickersAndReactions(workspaceSettings.allowStickersAndReactions !== false);
    setAllowLocationSharing(workspaceSettings.allowLocationSharing !== false);
    setRequireBiometricPolicy(workspaceSettings.requireBiometricPolicy);
    setMaintenanceMode(workspaceSettings.maintenanceMode);
    setMaintenanceNotice(workspaceSettings.maintenanceNotice || '');
    setMaxGroupMembers(workspaceSettings.maxGroupMembers);
    setLatestVersion(workspaceSettings.latestVersion);
    setUpdateVersion(workspaceSettings.latestVersion);
    setStatusMessage(null);
    setErrorMessage(null);
  }, [isOpen, workspaceSettings]);

  // Core Admin + Team subscriptions (available to both Root Admin and Admin Team)
  useEffect(() => {
    if (!isOpen) return;

    const adminsQuery = query(collection(db, 'admins'), limit(50));
    const unsubAdmins = onSnapshot(
      adminsQuery,
      (snap) => {
        setAdmins(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AdminRecord, 'id'>),
          }))
        );
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'admins');
      }
    );

    const logsQuery = query(collection(db, 'auditLogs'), limit(100));
    const unsubLogs = onSnapshot(
      logsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AdminAuditLog, 'id'>),
          }))
          .sort(
            (a, b) =>
              (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
        setAuditLogs(list.slice(0, 80));
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'auditLogs');
      }
    );

    const dirQuery = query(collection(db, 'userDirectory'), limit(250));
    const unsubDir = onSnapshot(
      dirQuery,
      (snap) => {
        setDirectoryCount(snap.size);
        setDirectoryUsers(
          snap.docs
            .map((d) => d.data() as UserDirectoryEntry)
            .sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''))
        );
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'userDirectory');
      }
    );

    const annAllQuery = query(collection(db, 'systemAnnouncements'), limit(60));
    const unsubAnn = onSnapshot(
      annAllQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SystemAnnouncement, 'id'>),
          }))
          .sort(
            (a, b) =>
              (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
        setAdminAnnouncements(list);
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'systemAnnouncements');
      }
    );

    const ticketsQuery = query(collection(db, 'supportTickets'), limit(120));
    const unsubTickets = onSnapshot(
      ticketsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupportTicket, 'id'>),
          }))
          .sort(
            (a, b) =>
              (b.updatedAt?.toMillis?.() ?? b.createdAt?.toMillis?.() ?? 0) -
              (a.updatedAt?.toMillis?.() ?? a.createdAt?.toMillis?.() ?? 0)
          );
        setSupportTickets(list);
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'supportTickets');
      }
    );

    const reportsQuery = query(collection(db, 'reports'), limit(120));
    const unsubReports = onSnapshot(
      reportsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ContentReport, 'id'>),
          }))
          .sort(
            (a, b) =>
              (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
        setReports(list);
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'reports');
      }
    );

    return () => {
      unsubAdmins();
      unsubLogs();
      unsubDir();
      unsubAnn();
      unsubTickets();
      unsubReports();
    };
  }, [isOpen]);

  // Content & Communities Explorer listeners (attach only when Content tab or Overview needs them)
  useEffect(() => {
    if (!isOpen || activeTab !== 'content') return;

    const feedQuery = query(collection(db, 'globalFeedPosts'), limit(80));
    const unsubFeed = onSnapshot(
      feedQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<GlobalFeedPost, 'id'>),
          }))
          .sort(
            (a, b) =>
              (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
        setFeedPosts(list);
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'globalFeedPosts');
      }
    );

    const statusQuery = query(collection(db, 'statusPosts'), limit(80));
    const unsubStatuses = onSnapshot(
      statusQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StatusPost, 'id'>),
          }))
          .sort(
            (a, b) =>
              (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
          );
        setStatusPosts(list);
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'statusPosts');
      }
    );

    const pagesQuery = query(collection(db, 'pages'), limit(80));
    const unsubPages = onSnapshot(
      pagesQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CommunityPage, 'id'>),
          }))
          .sort((a, b) => (b.followersCount || 0) - (a.followersCount || 0));
        setCommunityPages(list);
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'pages');
      }
    );

    const groupsQuery = query(collection(db, 'communityGroups'), limit(80));
    const unsubGroups = onSnapshot(
      groupsQuery,
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CommunityGroup, 'id'>),
          }))
          .sort((a, b) => (b.membersCount || 0) - (a.membersCount || 0));
        setCommunityGroups(list);
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'communityGroups');
      }
    );

    return () => {
      unsubFeed();
      unsubStatuses();
      unsubPages();
      unsubGroups();
    };
  }, [isOpen, activeTab]);

  const effectiveAnnouncements = adminAnnouncements ?? announcements;
  const liveAnnouncementsCount = useMemo(
    () => effectiveAnnouncements.filter((a) => a.published).length,
    [effectiveAnnouncements]
  );

  const adminUidSet = useMemo(() => new Set(admins.map((a) => a.uid)), [admins]);
  const adminByUidMap = useMemo(() => {
    const m = new Map<string, AdminRecord>();
    for (const adm of admins) m.set(adm.uid, adm);
    return m;
  }, [admins]);

  const [presenceClockMs, setPresenceClockMs] = useState(() => Date.now());
  useEffect(() => {
    if (!isOpen) return;
    setPresenceClockMs(Date.now());
    const id = window.setInterval(() => setPresenceClockMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  const nowMs = presenceClockMs;
  const onlineUsersCount = useMemo(
    () => directoryUsers.filter((u) => resolveEffectivePresence(u, nowMs) === 'online').length,
    [directoryUsers, nowMs]
  );

  const flaggedUsersCount = useMemo(
    () =>
      directoryUsers.filter(
        (u) => u.accountStatus === 'restricted' || u.accountStatus === 'suspended'
      ).length,
    [directoryUsers]
  );

  const openTicketCount = useMemo(
    () => supportTickets.filter((t) => t.status === 'open' || t.status === 'in_review').length,
    [supportTickets]
  );

  const pendingReportCount = useMemo(
    () => reports.filter((r) => r.status === 'pending' || r.status === 'reviewing').length,
    [reports]
  );

  const hasUnsavedPolicies = useMemo(() => {
    return (
      allowVoiceCalls !== workspaceSettings.allowVoiceCalls ||
      allowVideoCalls !== (workspaceSettings.allowVideoCalls !== false) ||
      allowMediaSharing !== workspaceSettings.allowMediaSharing ||
      allowTypingIndicators !== workspaceSettings.allowTypingIndicators ||
      allowStatuses !== (workspaceSettings.allowStatuses !== false) ||
      allowVoiceNotes !== (workspaceSettings.allowVoiceNotes !== false) ||
      allowStickersAndReactions !== (workspaceSettings.allowStickersAndReactions !== false) ||
      allowLocationSharing !== (workspaceSettings.allowLocationSharing !== false) ||
      requireBiometricPolicy !== workspaceSettings.requireBiometricPolicy ||
      maintenanceMode !== workspaceSettings.maintenanceMode ||
      maintenanceNotice.trim() !== (workspaceSettings.maintenanceNotice || '').trim() ||
      maxGroupMembers !== workspaceSettings.maxGroupMembers ||
      latestVersion.trim() !== workspaceSettings.latestVersion.trim()
    );
  }, [
    allowVoiceCalls,
    allowVideoCalls,
    allowMediaSharing,
    allowTypingIndicators,
    allowStatuses,
    allowVoiceNotes,
    allowStickersAndReactions,
    allowLocationSharing,
    requireBiometricPolicy,
    maintenanceMode,
    maintenanceNotice,
    maxGroupMembers,
    latestVersion,
    workspaceSettings,
  ]);

  const filteredTickets = useMemo(() => {
    const q = modSearch.trim().toLowerCase();
    return supportTickets.filter((t) => {
      if (ticketStatusFilter !== 'all' && t.status !== ticketStatusFilter) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.message.toLowerCase().includes(q) ||
        t.authorName.toLowerCase().includes(q) ||
        (t.authorEmail || '').toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
      );
    });
  }, [supportTickets, modSearch, ticketStatusFilter]);

  const filteredReports = useMemo(() => {
    const q = modSearch.trim().toLowerCase();
    return reports.filter((r) => {
      if (reportStatusFilter !== 'all' && r.status !== reportStatusFilter) return false;
      if (!q) return true;
      return (
        r.targetTitle.toLowerCase().includes(q) ||
        r.reporterName.toLowerCase().includes(q) ||
        (r.targetOwnerName || '').toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q) ||
        r.targetType.toLowerCase().includes(q)
      );
    });
  }, [reports, modSearch, reportStatusFilter]);

  const filteredAnnouncements = useMemo(() => {
    const q = updateFilterQuery.trim().toLowerCase();
    return effectiveAnnouncements.filter((item) => {
      if (updateFilterStatus === 'live' && !item.published) return false;
      if (updateFilterStatus === 'hidden' && item.published) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.version.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [effectiveAnnouncements, updateFilterQuery, updateFilterStatus]);

  const filteredDirectoryUsers = useMemo(() => {
    const q = directorySearchQuery.trim().toLowerCase().replace(/^@+/, '');
    return directoryUsers.filter((u) => {
      const effPresence = resolveEffectivePresence(u, nowMs);
      if (memberFilterMode === 'online' && effPresence !== 'online') return false;
      if (memberFilterMode === 'away' && effPresence !== 'away') return false;
      if (memberFilterMode === 'offline' && effPresence !== 'offline') return false;
      if (memberFilterMode === 'admins' && !adminUidSet.has(u.uid) && u.uid !== profile.uid) {
        return false;
      }
      if (memberFilterMode === 'verified' && !u.verifiedBadge) return false;
      if (
        memberFilterMode === 'flagged' &&
        u.accountStatus !== 'restricted' &&
        u.accountStatus !== 'suspended'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        (u.moderationNote || '').toLowerCase().includes(q)
      );
    });
  }, [directoryUsers, directorySearchQuery, memberFilterMode, adminUidSet, profile.uid, nowMs]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditSearchQuery.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (log) =>
        log.action.toLowerCase().includes(q) ||
        log.detail.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearchQuery]);

  const filteredFeedPosts = useMemo(() => {
    const q = contentSearch.trim().toLowerCase();
    if (!q) return feedPosts;
    return feedPosts.filter(
      (p) =>
        p.text.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.locationLabel || '').toLowerCase().includes(q)
    );
  }, [feedPosts, contentSearch]);

  const filteredStatuses = useMemo(() => {
    const q = contentSearch.trim().toLowerCase();
    if (!q) return statusPosts;
    return statusPosts.filter(
      (s) =>
        (s.text || '').toLowerCase().includes(q) ||
        s.authorName.toLowerCase().includes(q) ||
        s.kind.toLowerCase().includes(q)
    );
  }, [statusPosts, contentSearch]);

  const filteredPages = useMemo(() => {
    const q = contentSearch.trim().toLowerCase();
    if (!q) return communityPages;
    return communityPages.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.ownerName.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.handle || '').toLowerCase().includes(q)
    );
  }, [communityPages, contentSearch]);

  const filteredGroups = useMemo(() => {
    const q = contentSearch.trim().toLowerCase();
    if (!q) return communityGroups;
    return communityGroups.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.ownerName.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q)
    );
  }, [communityGroups, contentSearch]);

  if (!isOpen) return null;

  const formatTimestamp = (ms?: number | null) => {
    if (!ms) return 'Pending sync';
    try {
      return new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(ms));
    } catch {
      return new Date(ms).toLocaleString();
    }
  };

  const resetPolicyDrafts = () => {
    setAllowVoiceCalls(workspaceSettings.allowVoiceCalls);
    setAllowVideoCalls(workspaceSettings.allowVideoCalls !== false);
    setAllowMediaSharing(workspaceSettings.allowMediaSharing);
    setAllowTypingIndicators(workspaceSettings.allowTypingIndicators);
    setAllowStatuses(workspaceSettings.allowStatuses !== false);
    setAllowVoiceNotes(workspaceSettings.allowVoiceNotes !== false);
    setAllowStickersAndReactions(workspaceSettings.allowStickersAndReactions !== false);
    setAllowLocationSharing(workspaceSettings.allowLocationSharing !== false);
    setRequireBiometricPolicy(workspaceSettings.requireBiometricPolicy);
    setMaintenanceMode(workspaceSettings.maintenanceMode);
    setMaintenanceNotice(workspaceSettings.maintenanceNotice || '');
    setMaxGroupMembers(workspaceSettings.maxGroupMembers);
    setLatestVersion(workspaceSettings.latestVersion);
    setStatusMessage('Policy draft reset to currently active saved settings.');
    setErrorMessage(null);
  };

  const applyPresetToForm = (presetId: 'standard' | 'strict_privacy' | 'maintenance_pause') => {
    const preset = WORKSPACE_POLICY_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const vals = preset.apply(latestVersion);
    setAllowVoiceCalls(vals.allowVoiceCalls);
    setAllowVideoCalls(vals.allowVideoCalls);
    setAllowMediaSharing(vals.allowMediaSharing);
    setAllowStatuses(vals.allowStatuses);
    setAllowVoiceNotes(vals.allowVoiceNotes);
    setAllowStickersAndReactions(vals.allowStickersAndReactions);
    setAllowLocationSharing(vals.allowLocationSharing);
    setAllowTypingIndicators(vals.allowTypingIndicators);
    setRequireBiometricPolicy(vals.requireBiometricPolicy);
    setMaintenanceMode(vals.maintenanceMode);
    setMaintenanceNotice(vals.maintenanceNotice);
    setMaxGroupMembers(vals.maxGroupMembers);
    setStatusMessage(`Loaded "${preset.label}" preset — click Save Workspace Controls to publish.`);
  };

  const handleQuickToggleMaintenance = async () => {
    setBusy(true);
    setStatusMessage(null);
    setErrorMessage(null);
    const nextMaint = !workspaceSettings.maintenanceMode;
    try {
      await saveWorkspaceSettings(
        {
          ...workspaceSettings,
          maintenanceMode: nextMaint,
          maintenanceNotice:
            workspaceSettings.maintenanceNotice ||
            (nextMaint
              ? 'Scheduled encryption maintenance in progress. Messaging will resume shortly.'
              : ''),
        },
        profile.uid,
        profile.displayName
      );
      setStatusMessage(
        nextMaint
          ? 'Maintenance pause enabled across the workspace.'
          : 'Maintenance pause lifted — normal messaging restored.'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to toggle maintenance mode.');
    } finally {
      setBusy(false);
    }
  };

  const handleSavePolicies = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await saveWorkspaceSettings(
        {
          allowVoiceCalls,
          allowVideoCalls,
          allowMediaSharing,
          allowTypingIndicators,
          allowStatuses,
          allowVoiceNotes,
          allowStickersAndReactions,
          allowLocationSharing,
          requireBiometricPolicy,
          maintenanceMode,
          maintenanceNotice: maintenanceNotice.trim(),
          maxGroupMembers,
          latestVersion: latestVersion.trim() || '2.4.0',
        },
        profile.uid,
        profile.displayName
      );
      setStatusMessage('Workspace controls saved and applied to all users.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save workspace settings.');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!updateTitle.trim() || !updateSummary.trim()) {
      setErrorMessage('Update title and summary are required.');
      return;
    }
    setBusy(true);
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await publishSystemAnnouncement(
        {
          title: updateTitle,
          version: updateVersion || latestVersion,
          category: updateCategory,
          summary: updateSummary,
          published: updatePublished,
        },
        profile.uid,
        profile.displayName
      );
      setUpdateTitle('');
      setUpdateSummary('');
      setStatusMessage(
        updatePublished
          ? 'Announcement published to all ClearLine users.'
          : 'Draft announcement saved as hidden.'
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to publish update.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAnnouncementEdit = async (id: string) => {
    if (!editAnnTitle.trim() || !editAnnSummary.trim()) {
      setErrorMessage('Announcement headline and summary cannot be empty.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await updateSystemAnnouncement(
        id,
        {
          title: editAnnTitle,
          version: editAnnVersion || latestVersion,
          category: editAnnCategory,
          summary: editAnnSummary,
          published: editAnnPublished,
        },
        profile.uid,
        profile.displayName
      );
      setEditingAnnouncementId(null);
      setStatusMessage('Announcement updated.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to update announcement.');
    } finally {
      setBusy(false);
    }
  };

  const handleLookupDelegate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);
    setFoundUser(null);
    if (!delegateInput.trim()) return;
    setBusy(true);
    try {
      const entry = await lookupUserByEmailOrUid(delegateInput, {
        viewerUid: profile.uid,
        bypassPrivacy: true,
      });
      if (!entry) {
        setErrorMessage(
          'No ClearLine account found for that @username, email, mobile number, or User ID.'
        );
      } else {
        setFoundUser(entry);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Lookup failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGrantAdmin = async (
    userEntry: UserDirectoryEntry,
    role: AdminRole = delegateRole,
    teamTitle: string = delegateTitle
  ) => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await grantAdminAccess(
        userEntry.uid,
        userEntry.displayName,
        profile.uid,
        profile.displayName,
        { role, teamTitle }
      );
      setFoundUser(null);
      setDelegateInput('');
      setDelegateTitle('');
      setStatusMessage(
        `${ADMIN_ROLE_LABELS[role]} access granted to ${userEntry.displayName}.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to grant admin role.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAdminRoleEdit = async (adm: AdminRecord) => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await updateAdminMemberRole(
        adm.uid,
        adm.displayName,
        { role: adminRoleDraft, teamTitle: adminTitleDraft },
        profile.uid,
        profile.displayName
      );
      setEditingAdminUid(null);
      setStatusMessage(`Updated team role for ${adm.displayName}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update admin team role.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeAdmin = async (targetUid: string) => {
    if (targetUid === profile.uid) {
      setErrorMessage('You cannot revoke your own active admin access.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await revokeAdminAccess(targetUid, profile.uid, profile.displayName);
      setConfirmRevokeUid(null);
      setStatusMessage('Admin role revoked and logged.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to revoke admin role.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleUserVerified = async (member: UserDirectoryEntry) => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const next = !member.verifiedBadge;
      await adminModerateUserDirectory(
        member.uid,
        member.displayName,
        { verifiedBadge: next },
        profile.uid,
        profile.displayName
      );
      setStatusMessage(
        next
          ? `Added Verified badge to ${member.displayName}.`
          : `Removed Verified badge from ${member.displayName}.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to update verification badge.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveUserModeration = async (member: UserDirectoryEntry) => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await adminModerateUserDirectory(
        member.uid,
        member.displayName,
        {
          accountStatus: memberStatusDraft,
          moderationNote: memberNoteDraft,
        },
        profile.uid,
        profile.displayName
      );
      setEditingMemberUid(null);
      setStatusMessage(
        `Account status for ${member.displayName} set to ${ACCOUNT_STATUS_LABELS[memberStatusDraft]}.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to update account moderation.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveContentExplorerItem = async (input: {
    targetType: 'post' | 'status' | 'page' | 'group';
    targetId: string;
    title: string;
    chunkCount?: number;
  }) => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await adminDeleteContentItem(input, profile.uid, profile.displayName);
      setConfirmDeleteContentKey(null);
      setStatusMessage(`Removed ${input.targetType}: "${input.title.slice(0, 60)}".`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to remove content item.');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePinFeedPost = async (post: GlobalFeedPost) => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await adminSetGlobalFeedPinned(
        post.id,
        !post.pinned,
        profile.uid,
        profile.displayName
      );
      setStatusMessage(post.pinned ? 'Feed post unpinned.' : 'Feed post pinned to top.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to toggle pin.');
    } finally {
      setBusy(false);
    }
  };

  const runDiagnostics = async () => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const dbStart = performance.now();
      const firestoreOk = await testConnection();
      const firestoreLatencyMs = Math.round(performance.now() - dbStart);

      const cryptoStart = performance.now();
      let cryptoOk = false;
      let voiceNoteE2eeOk = false;
      let voiceNoteDetail = 'Self-test failed';
      try {
        const key = await generateRoomKey();
        const enc = await encryptPayload(key, { text: 'clearline-e2ee-selftest' });
        const dec = await decryptPayload(key, enc.ciphertext, enc.iv);
        cryptoOk = dec.text === 'clearline-e2ee-selftest';

        const sampleAudioDataUrl =
          'data:audio/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH/////////';
        const voiceEnc = await encryptPayload(key, {
          text: 'Voice message QA probe (0:01)',
          mediaDataUrl: sampleAudioDataUrl,
        });
        const voiceDec = await decryptPayload(key, voiceEnc.ciphertext, voiceEnc.iv);
        const recorderReady = typeof MediaRecorder !== 'undefined';
        voiceNoteE2eeOk = voiceDec.mediaDataUrl === sampleAudioDataUrl && recorderReady;
        voiceNoteDetail = voiceNoteE2eeOk
          ? 'MediaRecorder + E2EE Ready'
          : !recorderReady
          ? 'MediaRecorder unsupported'
          : 'Audio payload test failed';
      } catch {
        cryptoOk = false;
        voiceNoteE2eeOk = false;
      }
      const cryptoLatencyMs = Math.round(performance.now() - cryptoStart);

      let serverHealth: ServerHealthCapabilities | null = null;
      try {
        const hResp = await fetch('/api/health');
        if (hResp.ok) {
          serverHealth = (await hResp.json()) as ServerHealthCapabilities;
        }
      } catch {
        serverHealth = null;
      }

      let aiDemoApiOk = false;
      let aiDemoDetail = 'Endpoint unreachable';
      try {
        const aiRes = await requestDemoAiRespond({
          kind: 'ping',
          locale,
          callerName: profile.displayName || 'Admin',
          includeTts: false,
        });
        aiDemoApiOk = Boolean(aiRes.replyText);
        aiDemoDetail = `Online (${aiRes.models?.text || 'Gemini'} Ready)`;
      } catch (err) {
        aiDemoApiOk = false;
        aiDemoDetail = err instanceof Error ? err.message : 'AI endpoint failed';
      }

      let hasMicDevice = false;
      let hasCamDevice = false;
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.enumerateDevices) {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          hasMicDevice = devices.some((d) => d.kind === 'audioinput');
          hasCamDevice = devices.some((d) => d.kind === 'videoinput');
        } catch {
          // enumerateDevices restricted
        }
      }

      const voiceRtc = await runWebRtcLoopbackSelfTest(false);
      const voiceCallOk = voiceRtc.ok;
      const voiceCallDetail = voiceRtc.ok
        ? `WebRTC OK (${voiceRtc.latencyMs} ms) · ${hasMicDevice ? 'Mic detected' : 'Check mic permission'}`
        : voiceRtc.detail;

      const videoRtc = await runWebRtcLoopbackSelfTest(true);
      const videoCallOk = videoRtc.ok;
      const videoCallDetail = videoRtc.ok
        ? `WebRTC OK (${videoRtc.latencyMs} ms) · ${hasCamDevice ? 'Cam detected' : 'Check camera permission'}`
        : videoRtc.detail;

      let swActive = false;
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        swActive = regs.length > 0;
      }

      const checkedAt = formatTimestamp(Date.now());
      setDiagnostics({
        firestoreOk,
        firestoreLatencyMs,
        cryptoOk,
        cryptoLatencyMs,
        voiceNoteE2eeOk,
        voiceNoteDetail,
        aiDemoApiOk,
        aiDemoDetail,
        voiceCallOk,
        voiceCallDetail,
        videoCallOk,
        videoCallDetail,
        serverHealth,
        swActive,
        notificationPermission:
          typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
        checkedAt,
      });

      if (firestoreOk) {
        void logAdminQaCheck(
          profile.uid,
          profile.displayName || 'Admin',
          `DB:${firestoreOk ? 'OK' : 'FAIL'} E2EE:${cryptoOk ? 'OK' : 'FAIL'} VoiceNote:${voiceNoteE2eeOk ? 'OK' : 'WARN'} VoiceRTC:${voiceCallOk ? 'OK' : 'FAIL'} VideoRTC:${videoCallOk ? 'OK' : 'FAIL'} AI:${aiDemoApiOk ? 'OK' : 'FAIL'}`
        ).catch(() => {});
      }
      setStatusMessage('Full Messaging, Voice/Video Call, Server & AI Health Check completed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTicketModeration = async (ticket: SupportTicket) => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await adminUpdateSupportTicket(ticket.id, {
        status: ticketNextStatus,
        priority: ticketNextPriority,
        adminReply: ticketReplyDraft,
        adminRepliedBy: profile.displayName || 'ClearLine Admin',
      });
      setActiveTicketId(null);
      setTicketReplyDraft('');
      setStatusMessage(`Updated support ticket "${ticket.subject}".`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update support ticket.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTicketRecord = async (ticketId: string) => {
    setBusy(true);
    setErrorMessage(null);
    try {
      await deleteSupportTicket(ticketId);
      setConfirmDeleteTicketId(null);
      setStatusMessage('Support ticket removed.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to delete ticket.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateReportStatus = async (
    report: ContentReport,
    nextStatus: ReportStatus,
    noteOverride?: string
  ) => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await adminUpdateReport(report.id, {
        status: nextStatus,
        adminNote: noteOverride !== undefined ? noteOverride : reportNoteDraft || report.adminNote,
        reviewedBy: profile.displayName || 'ClearLine Admin',
      });
      setActiveReportId(null);
      setReportNoteDraft('');
      setStatusMessage(`Report marked as ${nextStatus.replace('_', ' ')}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to update report.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveReportedTargetContent = async (report: ContentReport) => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      if (report.targetType === 'post') {
        await deleteGlobalFeedPost(report.targetId);
      } else if (report.targetType === 'page') {
        await deleteCommunityPage(report.targetId);
      } else if (report.targetType === 'group') {
        await deleteCommunityGroup(report.targetId);
      } else if (report.targetType === 'page_post' && report.parentId) {
        await deletePagePost(report.parentId, report.targetId);
      } else if (report.targetType === 'group_message' && report.parentId) {
        await deleteCommunityGroupMessage(report.parentId, report.targetId);
      } else if (report.targetType === 'status') {
        await deleteStatusPost(report.targetId, 0);
      }
      await adminUpdateReport(report.id, {
        status: 'action_taken',
        adminNote:
          (reportNoteDraft || report.adminNote || '').trim() ||
          'Reported content removed by administrator.',
        reviewedBy: profile.displayName || 'ClearLine Admin',
      });
      setConfirmRemoveReportId(null);
      setActiveReportId(null);
      setStatusMessage('Reported content deleted and report marked Action Taken.');
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Could not delete target content (it may have already been removed).'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSuspendReportedOwner = async (report: ContentReport, status: AccountModerationStatus) => {
    if (!report.targetOwnerId) return;
    if (report.targetOwnerId === profile.uid) {
      setErrorMessage('You cannot restrict or suspend your own active admin account.');
      return;
    }
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await adminModerateUserDirectory(
        report.targetOwnerId,
        report.targetOwnerName || report.targetOwnerId,
        {
          accountStatus: status,
          moderationNote: `Moderation action from report: ${report.reason.replace(/_/g, ' ')}`,
        },
        profile.uid,
        profile.displayName
      );
      await adminUpdateReport(report.id, {
        status: 'action_taken',
        adminNote:
          (reportNoteDraft || report.adminNote || '').trim() ||
          `Target account marked ${status}.`,
        reviewedBy: profile.displayName || 'ClearLine Admin',
      });
      setStatusMessage(`Target user marked ${status} and report marked Action Taken.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to moderate target user.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportDirectoryCsv = () => {
    const csv = buildCsvDocument(
      ['UID', 'Display Name', 'Username', 'Presence', 'Verified', 'Account Status', 'Profile Visibility', 'Moderation Note'],
      filteredDirectoryUsers.map((u) => [
        u.uid,
        u.displayName,
        u.username ? `@${u.username}` : '',
        resolveEffectivePresence(u, nowMs),
        u.verifiedBadge ? 'Yes' : 'No',
        u.accountStatus || 'active',
        u.profileVisibility || 'public',
        u.moderationNote || '',
      ])
    );
    downloadTextFile(`clearline-members-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
    setStatusMessage(`Exported ${filteredDirectoryUsers.length} member records to CSV.`);
  };

  const handleExportAuditCsv = () => {
    const csv = buildCsvDocument(
      ['Timestamp', 'Actor', 'Actor ID', 'Action', 'Detail'],
      filteredAuditLogs.map((l) => [
        l.createdAt?.toMillis?.() ? new Date(l.createdAt.toMillis()).toISOString() : '',
        l.actorName,
        l.actorId,
        l.action,
        l.detail,
      ])
    );
    downloadTextFile(`clearline-audit-log-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
    setStatusMessage(`Exported ${filteredAuditLogs.length} audit events to CSV.`);
  };

  const handleExportTicketsCsv = () => {
    const csv = buildCsvDocument(
      ['Ticket ID', 'Type', 'Category', 'Priority', 'Status', 'Author', 'Email', 'Subject', 'Admin Reply', 'Created At'],
      filteredTickets.map((t) => [
        t.id,
        t.type,
        t.category,
        t.priority,
        t.status,
        t.authorName,
        t.authorEmail || '',
        t.subject,
        t.adminReply || '',
        t.createdAt?.toMillis?.() ? new Date(t.createdAt.toMillis()).toISOString() : '',
      ])
    );
    downloadTextFile(`clearline-support-tickets-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
    setStatusMessage(`Exported ${filteredTickets.length} support tickets to CSV.`);
  };

  const handleExportReportsCsv = () => {
    const csv = buildCsvDocument(
      ['Report ID', 'Target Type', 'Target Title', 'Reason', 'Status', 'Reporter', 'Target Owner', 'Reviewed By', 'Admin Note', 'Created At'],
      filteredReports.map((r) => [
        r.id,
        r.targetType,
        r.targetTitle,
        r.reason,
        r.status,
        r.reporterName,
        r.targetOwnerName || r.targetOwnerId || '',
        r.reviewedBy || '',
        r.adminNote || '',
        r.createdAt?.toMillis?.() ? new Date(r.createdAt.toMillis()).toISOString() : '',
      ])
    );
    downloadTextFile(`clearline-reports-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
    setStatusMessage(`Exported ${filteredReports.length} safety reports to CSV.`);
  };

  const handleExportDiagnosticsJson = () => {
    const report = {
      exportedAt: new Date().toISOString(),
      appVersion: workspaceSettings.latestVersion,
      maintenanceMode: workspaceSettings.maintenanceMode,
      pendingOutboxCount,
      diagnostics,
    };
    downloadTextFile(
      `clearline-qa-diagnostics-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(report, null, 2),
      'application/json'
    );
    setStatusMessage('Diagnostic report downloaded as JSON.');
  };

  const handleCopyDiagnosticsSummary = async () => {
    const summary = [
      `ClearLine QA Diagnostics (v${workspaceSettings.latestVersion})`,
      `Checked: ${diagnostics.checkedAt || 'Not run yet'}`,
      `Database: ${diagnostics.firestoreOk ? `Online (${diagnostics.firestoreLatencyMs} ms)` : 'Unchecked/Offline'}`,
      `Text E2EE: ${diagnostics.cryptoOk ? `Verified (${diagnostics.cryptoLatencyMs} ms)` : 'Unchecked/Failed'}`,
      `Voice Note: ${diagnostics.voiceNoteDetail}`,
      `Voice Call: ${diagnostics.voiceCallDetail}`,
      `Video Call: ${diagnostics.videoCallDetail}`,
      `AI Robot: ${diagnostics.aiDemoDetail}`,
      `Server Health: ${
        diagnostics.serverHealth
          ? `AI=${diagnostics.serverHealth.aiCallConfigured} TURN=${diagnostics.serverHealth.turnConfigured} VAPID=${diagnostics.serverHealth.pushVapidConfigured}`
          : 'Unchecked'
      }`,
      `Outbox Queue: ${pendingOutboxCount}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setStatusMessage('Diagnostic summary copied to clipboard.');
    } catch {
      setErrorMessage('Clipboard access is restricted in this browser.');
    }
  };

  const enabledFeaturesCount = [
    allowVoiceCalls,
    allowVideoCalls,
    allowMediaSharing,
    allowTypingIndicators,
    allowStatuses,
    allowVoiceNotes,
    allowStickersAndReactions,
    allowLocationSharing,
  ].filter(Boolean).length;

  const activeRoleLabel = isBootstrappedAdmin
    ? 'Root Administrator'
    : myAdminRecord?.role
    ? `${ADMIN_ROLE_LABELS[myAdminRecord.role]}${
        myAdminRecord.teamTitle ? ` · ${myAdminRecord.teamTitle}` : ''
      }`
    : 'Workspace Administrator';

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Header */}
        <header className="sticky top-0 z-30 px-3 sm:px-6 min-h-[56px] py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md shrink-0">
          <div className="max-w-6xl w-full mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Back to chats"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <Shield className="h-5 w-5 text-emerald-500 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  Admin Control Center
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {activeRoleLabel} · Manage team, content, policies &amp; diagnostics
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleQuickToggleMaintenance()}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer disabled:opacity-50 ${
                  workspaceSettings.maintenanceMode
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {workspaceSettings.maintenanceMode ? 'Maintenance: ON' : 'Maintenance: OFF'}
              </button>
            </div>
          </div>
        </header>

        {/* Clean 4-Metric Summary Strip */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1219] shrink-0">
          <div className="max-w-6xl w-full mx-auto grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 py-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Release &amp; Features</p>
              <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                v{workspaceSettings.latestVersion} · {enabledFeaturesCount}/8
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 py-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Members Online</p>
              <p className="text-sm font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {directoryCount === null ? '—' : `${onlineUsersCount} / ${directoryCount}`}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 py-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Open Support &amp; Reports</p>
              <p
                className={`text-sm font-bold font-mono tabular-nums ${
                  openTicketCount + pendingReportCount > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {openTicketCount} tickets · {pendingReportCount} reports
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 py-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Admin Team &amp; Notices</p>
              <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {admins.length + 1} admins · {liveAnnouncementsCount} live
              </p>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 sm:px-6 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1219] overflow-x-auto shrink-0">
          <div className="max-w-6xl w-full mx-auto flex items-center gap-1">
            {(
              [
                { id: 'overview', label: 'Overview', icon: LayoutDashboard, badge: 0 },
                { id: 'policies', label: 'Workspace Controls', icon: Sliders, badge: 0 },
                { id: 'updates', label: 'Updates Feed', icon: Megaphone, badge: 0 },
                { id: 'content', label: 'Content & Communities', icon: Layers, badge: 0 },
                { id: 'governance', label: 'Users & Team', icon: Users, badge: flaggedUsersCount },
                {
                  id: 'moderation',
                  label: 'Support & Reports',
                  icon: LifeBuoy,
                  badge: openTicketCount + pendingReportCount,
                },
                { id: 'providers', label: 'Service Providers', icon: Server, badge: 0 },
                { id: 'tools', label: 'Health Check', icon: Wrench, badge: 0 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setStatusMessage(null);
                    setErrorMessage(null);
                  }}
                  className={`min-h-[42px] px-3.5 rounded-xl inline-flex items-center gap-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                  {tab.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-6xl w-full mx-auto space-y-5">
            {statusMessage && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{statusMessage}</span>
              </div>
            )}
            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
              >
                {errorMessage}
              </div>
            )}

            {/* TAB 0: Overview Command Center */}
            {activeTab === 'overview' && (
              <div className="space-y-5">
                {/* Quick Actions & Presets */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                          Quick Workspace Policy Presets
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Load a recommended policy bundle or open full feature switches
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('policies')}
                        className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Customize All
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {WORKSPACE_POLICY_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            applyPresetToForm(preset.id);
                            setActiveTab('policies');
                          }}
                          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-3 hover:border-emerald-500/50 transition-colors cursor-pointer space-y-1"
                        >
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            {preset.label}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                            {preset.description}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4 space-y-2.5">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Team Shortcuts
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab('updates')}
                        className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Megaphone className="h-3.5 w-3.5 text-emerald-500" />
                        <span>Post Update</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('content')}
                        className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Layers className="h-3.5 w-3.5 text-sky-500" />
                        <span>Browse Feed</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('governance')}
                        className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <UserPlus className="h-3.5 w-3.5 text-emerald-500" />
                        <span>Add Team</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('tools');
                          void runDiagnostics();
                        }}
                        className="min-h-[40px] px-3 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Activity className="h-3.5 w-3.5" />
                        <span>Run QA</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live Moderation Queue + Recent Team Log */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Active Moderation Queue
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('moderation')}
                        className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Open Queue
                      </button>
                    </div>
                    {openTicketCount === 0 && pendingReportCount === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                        All support tickets and safety reports are up to date.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922]">
                        {reports
                          .filter((r) => r.status === 'pending' || r.status === 'reviewing')
                          .slice(0, 3)
                          .map((r) => (
                            <div
                              key={r.id}
                              className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 dark:text-white truncate">
                                  Report · {r.targetTitle}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {r.reason.replace(/_/g, ' ')} · By {r.reporterName}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setModSubTab('reports');
                                  setActiveReportId(r.id);
                                  setReportNoteDraft(r.adminNote || '');
                                  setActiveTab('moderation');
                                }}
                                className="min-h-[30px] px-2.5 rounded-lg border border-rose-500/30 text-[11px] font-semibold text-rose-600 dark:text-rose-400 shrink-0 cursor-pointer"
                              >
                                Review
                              </button>
                            </div>
                          ))}
                        {supportTickets
                          .filter((t) => t.status === 'open' || t.status === 'in_review')
                          .slice(0, 3)
                          .map((t) => (
                            <div
                              key={t.id}
                              className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 dark:text-white truncate">
                                  Ticket · {t.subject}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                  {t.category} · From {t.authorName}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setModSubTab('tickets');
                                  setActiveTicketId(t.id);
                                  setTicketReplyDraft(t.adminReply || '');
                                  setTicketNextStatus(
                                    t.status === 'open' ? 'answered' : t.status
                                  );
                                  setTicketNextPriority(t.priority);
                                  setActiveTab('moderation');
                                }}
                                className="min-h-[30px] px-2.5 rounded-lg border border-emerald-500/30 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0 cursor-pointer"
                              >
                                Reply
                              </button>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Recent Team Activity
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('governance')}
                        className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Full Audit Log
                      </button>
                    </div>
                    {auditLogs.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                        No admin audit events recorded yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922]">
                        {auditLogs.slice(0, 5).map((log) => (
                          <div key={log.id} className="px-3 py-2 text-xs space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                                {log.action}
                              </span>
                              <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                                {formatTimestamp(log.createdAt?.toMillis?.())}
                              </span>
                            </div>
                            <p className="text-slate-700 dark:text-slate-200 truncate">
                              {log.detail}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              By {log.actorName}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 1: Workspace Controls */}
            {activeTab === 'policies' && (
              <form onSubmit={(e) => void handleSavePolicies(e)} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 mr-1">
                      Quick Presets:
                    </span>
                    {WORKSPACE_POLICY_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => applyPresetToForm(preset.id)}
                        className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  {hasUnsavedPolicies && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                        Unsaved changes
                      </span>
                      <button
                        type="button"
                        onClick={resetPolicyDrafts}
                        className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reset
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]">
                    <div className="px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Calls, Stories &amp; Messaging Features
                    </div>
                    {[
                      {
                        label: 'Encrypted Voice Calls',
                        desc: 'Let users place peer-to-peer WebRTC voice calls',
                        checked: allowVoiceCalls,
                        onChange: setAllowVoiceCalls,
                      },
                      {
                        label: 'Encrypted HD Video Calls',
                        desc: 'Let users start live peer-to-peer camera video calls',
                        checked: allowVideoCalls,
                        onChange: setAllowVideoCalls,
                      },
                      {
                        label: 'Photos & File Attachments',
                        desc: 'Allow users to upload and share encrypted photos, videos & files',
                        checked: allowMediaSharing,
                        onChange: setAllowMediaSharing,
                      },
                      {
                        label: 'Voice Notes & Audio Messages',
                        desc: 'Allow recording and sending encrypted voice messages',
                        checked: allowVoiceNotes,
                        onChange: setAllowVoiceNotes,
                      },
                      {
                        label: 'Statuses & Stories',
                        desc: 'Allow publishing and viewing ephemeral status stories',
                        checked: allowStatuses,
                        onChange: setAllowStatuses,
                      },
                      {
                        label: 'Stickers & Emoji Reactions',
                        desc: 'Allow custom SVG sticker packs and message emoji reactions',
                        checked: allowStickersAndReactions,
                        onChange: setAllowStickersAndReactions,
                      },
                      {
                        label: 'Location & Live GPS Sharing',
                        desc: 'Allow sharing pinned places and real-time GPS location in chats',
                        checked: allowLocationSharing,
                        onChange: setAllowLocationSharing,
                      },
                      {
                        label: 'Typing & Recording Indicators',
                        desc: 'Show "typing..." and "recording audio..." in chat headers in real time',
                        checked: allowTypingIndicators,
                        onChange: setAllowTypingIndicators,
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="flex items-center justify-between gap-4 px-4 py-3.5 min-h-[58px]"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">
                            {item.label}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.checked}
                          aria-label={item.label}
                          onClick={() => item.onChange(!item.checked)}
                          className={`min-h-[34px] min-w-[60px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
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

                  <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]">
                    <div className="px-4 py-2.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Security &amp; Maintenance
                    </div>
                    {[
                      {
                        label: 'Recommend App Lock (Passkey / PIN)',
                        desc: 'Show a gentle reminder in Settings to enable device lock',
                        checked: requireBiometricPolicy,
                        onChange: setRequireBiometricPolicy,
                      },
                      {
                        label: 'Maintenance Pause Mode',
                        desc: 'Temporarily pause outbound messages for non-admin users',
                        checked: maintenanceMode,
                        onChange: setMaintenanceMode,
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="flex items-center justify-between gap-4 px-4 py-3.5 min-h-[58px]"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-white">
                            {item.label}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.checked}
                          aria-label={item.label}
                          onClick={() => item.onChange(!item.checked)}
                          className={`min-h-[34px] min-w-[60px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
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
                </div>

                {maintenanceMode && (
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                      Banner Message Shown to Users
                    </label>
                    <input
                      type="text"
                      maxLength={200}
                      value={maintenanceNotice}
                      onChange={(e) => setMaintenanceNotice(e.target.value)}
                      placeholder="Scheduled encryption upgrade in progress."
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                      <span>Max Members per Encrypted Group</span>
                      <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {maxGroupMembers} / 25
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={2}
                        max={25}
                        value={maxGroupMembers}
                        onChange={(e) => setMaxGroupMembers(Number(e.target.value) || 2)}
                        className="flex-1 accent-emerald-600 cursor-pointer"
                      />
                      <input
                        type="number"
                        min={2}
                        max={25}
                        value={maxGroupMembers}
                        onChange={(e) =>
                          setMaxGroupMembers(Math.max(2, Math.min(25, Number(e.target.value) || 2)))
                        }
                        className="w-16 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-2.5 text-center text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                      Current App Version Tag
                    </label>
                    <input
                      type="text"
                      maxLength={32}
                      value={latestVersion}
                      onChange={(e) => setLatestVersion(e.target.value)}
                      placeholder="2.4.0"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  {hasUnsavedPolicies && (
                    <button
                      type="button"
                      onClick={resetPolicyDrafts}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Discard Changes
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[44px] px-5 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? 'Saving...' : 'Save Workspace Controls'}
                  </button>
                </div>
              </form>
            )}

            {/* TAB 2: Updates Feed */}
            {activeTab === 'updates' && (
              <div className="space-y-6">
                <form
                  onSubmit={(e) => void handlePublishUpdate(e)}
                  className="space-y-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Post Release Note or Announcement
                    </h3>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {ANNOUNCEMENT_TEMPLATES.map((tpl) => (
                        <button
                          key={tpl.label}
                          type="button"
                          onClick={() => {
                            setUpdateCategory(tpl.category);
                            setUpdateTitle(tpl.title);
                            setUpdateSummary(tpl.summary);
                          }}
                          className="min-h-[30px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 cursor-pointer"
                        >
                          {tpl.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      maxLength={100}
                      required
                      value={updateTitle}
                      onChange={(e) => setUpdateTitle(e.target.value)}
                      placeholder="What's new headline..."
                      className="sm:col-span-2 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={32}
                        value={updateVersion}
                        onChange={(e) => setUpdateVersion(e.target.value)}
                        placeholder="2.4.0"
                        className="w-24 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 text-xs font-mono text-slate-900 dark:text-white focus:outline-none"
                      />
                      <select
                        value={updateCategory}
                        onChange={(e) => setUpdateCategory(e.target.value as AnnouncementCategory)}
                        className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-2.5 text-xs text-slate-900 dark:text-white focus:outline-none"
                      >
                        <option value="feature">Feature</option>
                        <option value="security">Security</option>
                        <option value="maintenance">Maintenance</option>
                      </select>
                    </div>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={500}
                    required
                    value={updateSummary}
                    onChange={(e) => setUpdateSummary(e.target.value)}
                    placeholder="Describe the new feature or improvement clearly..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={updatePublished}
                        onChange={(e) => setUpdatePublished(e.target.checked)}
                        className="accent-emerald-600"
                      />
                      Publish live immediately
                    </label>
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[44px] px-5 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                    >
                      {updatePublished ? 'Publish Update' : 'Save Hidden Draft'}
                    </button>
                  </div>
                </form>

                <div className="space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      All Announcements ({filteredAnnouncements.length}/{effectiveAnnouncements.length})
                    </h3>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 sm:w-48">
                        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="search"
                          value={updateFilterQuery}
                          onChange={(e) => setUpdateFilterQuery(e.target.value)}
                          placeholder="Filter updates..."
                          className="w-full min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-8 pr-2.5 text-xs"
                        />
                      </div>
                      <select
                        value={updateFilterStatus}
                        onChange={(e) =>
                          setUpdateFilterStatus(e.target.value as 'all' | 'live' | 'hidden')
                        }
                        className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-2 text-xs"
                      >
                        <option value="all">All</option>
                        <option value="live">Live</option>
                        <option value="hidden">Hidden</option>
                      </select>
                    </div>
                  </div>

                  {filteredAnnouncements.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                      No matching updates found.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                      {filteredAnnouncements.map((item) => {
                        const isEditing = editingAnnouncementId === item.id;
                        return (
                          <div key={item.id} className="p-3.5 space-y-2.5">
                            {isEditing ? (
                              <div className="space-y-2.5">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                  <input
                                    type="text"
                                    maxLength={100}
                                    value={editAnnTitle}
                                    onChange={(e) => setEditAnnTitle(e.target.value)}
                                    className="sm:col-span-2 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs text-slate-900 dark:text-white"
                                  />
                                  <div className="flex gap-2">
                                    <input
                                      type="text"
                                      maxLength={32}
                                      value={editAnnVersion}
                                      onChange={(e) => setEditAnnVersion(e.target.value)}
                                      className="w-20 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-2 text-xs font-mono"
                                    />
                                    <select
                                      value={editAnnCategory}
                                      onChange={(e) =>
                                        setEditAnnCategory(e.target.value as AnnouncementCategory)
                                      }
                                      className="flex-1 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-2 text-xs"
                                    >
                                      <option value="feature">Feature</option>
                                      <option value="security">Security</option>
                                      <option value="maintenance">Maintenance</option>
                                    </select>
                                  </div>
                                </div>
                                <textarea
                                  rows={2}
                                  maxLength={500}
                                  value={editAnnSummary}
                                  onChange={(e) => setEditAnnSummary(e.target.value)}
                                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] p-2.5 text-xs text-slate-900 dark:text-white"
                                />
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={editAnnPublished}
                                      onChange={(e) => setEditAnnPublished(e.target.checked)}
                                      className="accent-emerald-600"
                                    />
                                    Visible to users
                                  </label>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setEditingAnnouncementId(null)}
                                      className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleSaveAnnouncementEdit(item.id)}
                                      className="min-h-[34px] px-3 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                                    >
                                      Save Changes
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                    <span className="font-semibold text-slate-900 dark:text-white">
                                      {item.title}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono text-emerald-600 dark:text-emerald-400">
                                      v{item.version}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="capitalize text-slate-500 dark:text-slate-400">
                                      {item.category}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={
                                        item.published
                                          ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                          : 'text-amber-600 dark:text-amber-400 font-medium'
                                      }
                                    >
                                      {item.published ? 'Live' : 'Hidden'}
                                    </span>
                                  </div>
                                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                    {item.summary}
                                  </p>
                                  <p className="mt-1 text-[11px] font-mono text-slate-400 tabular-nums">
                                    {formatTimestamp(item.createdAt?.toMillis?.())}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingAnnouncementId(item.id);
                                      setEditAnnTitle(item.title);
                                      setEditAnnVersion(item.version);
                                      setEditAnnCategory(item.category);
                                      setEditAnnSummary(item.summary);
                                      setEditAnnPublished(item.published);
                                    }}
                                    aria-label="Edit announcement"
                                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void toggleAnnouncementPublished(
                                        item.id,
                                        !item.published,
                                        profile.uid,
                                        profile.displayName
                                      )
                                    }
                                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    {item.published ? 'Hide' : 'Publish'}
                                  </button>
                                  {confirmDeleteAnnId === item.id ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setConfirmDeleteAnnId(null);
                                        void deleteSystemAnnouncement(
                                          item.id,
                                          profile.uid,
                                          profile.displayName
                                        );
                                      }}
                                      className="min-h-[36px] px-2.5 rounded-lg bg-rose-600 text-xs font-semibold text-white cursor-pointer"
                                    >
                                      Confirm
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteAnnId(item.id)}
                                      aria-label="Delete announcement"
                                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: Content & Communities Moderation Explorer */}
            {activeTab === 'content' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-1 gap-1">
                    {(
                      [
                        { id: 'feed', label: `Global Feed (${feedPosts.length})` },
                        { id: 'statuses', label: `Status Stories (${statusPosts.length})` },
                        { id: 'pages', label: `Pages (${communityPages.length})` },
                        { id: 'groups', label: `Groups (${communityGroups.length})` },
                      ] as const
                    ).map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setContentSubTab(sub.id)}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                          contentSubTab === sub.id
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                        }`}
                      >
                        {sub.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative min-w-[220px] flex-1 sm:flex-initial">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={contentSearch}
                      onChange={(e) => setContentSearch(e.target.value)}
                      placeholder="Search posts, statuses, pages, groups..."
                      className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] pl-8 pr-3 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {contentSubTab === 'feed' && (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]">
                    {filteredFeedPosts.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        No Global Feed posts match your search.
                      </p>
                    ) : (
                      filteredFeedPosts.map((post) => {
                        const key = `post_${post.id}`;
                        return (
                          <div key={post.id} className="p-4 flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <button
                                  type="button"
                                  onClick={() => onOpenUserProfile?.(post.authorId)}
                                  className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  {post.authorName}
                                </button>
                                <span aria-hidden="true">·</span>
                                <span className="text-slate-500 dark:text-slate-400 capitalize">
                                  {post.audienceType}
                                </span>
                                {post.category && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-slate-500 dark:text-slate-400">
                                      {post.category}
                                    </span>
                                  </>
                                )}
                                {post.pinned && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                      Pinned
                                    </span>
                                  </>
                                )}
                              </div>
                              <p className="text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
                                {post.text || '(Media attachment)'}
                              </p>
                              <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                                {formatTimestamp(post.createdAt?.toMillis?.())}
                                {post.locationLabel ? ` · ${post.locationLabel}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleTogglePinFeedPost(post)}
                                title={post.pinned ? 'Unpin Post' : 'Pin Post'}
                                className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                                  post.pinned
                                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                <Pin className="h-3.5 w-3.5" />
                                <span>{post.pinned ? 'Unpin' : 'Pin'}</span>
                              </button>
                              {confirmDeleteContentKey === key ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleRemoveContentExplorerItem({
                                        targetType: 'post',
                                        targetId: post.id,
                                        title: post.text || 'Global Feed Post',
                                      })
                                    }
                                    className="min-h-[34px] px-2.5 rounded-lg bg-rose-600 text-xs font-semibold text-white cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteContentKey(null)}
                                    className="min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteContentKey(key)}
                                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 cursor-pointer"
                                  aria-label="Delete post"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {contentSubTab === 'statuses' && (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]">
                    {filteredStatuses.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        No status stories match your search.
                      </p>
                    ) : (
                      filteredStatuses.map((st) => {
                        const key = `status_${st.id}`;
                        const expired =
                          st.expiresAt?.toMillis?.() ? st.expiresAt.toMillis() < nowMs : false;
                        return (
                          <div key={st.id} className="p-4 flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <button
                                  type="button"
                                  onClick={() => onOpenUserProfile?.(st.authorId)}
                                  className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  {st.authorName}
                                </button>
                                <span aria-hidden="true">·</span>
                                <span className="capitalize text-slate-500 dark:text-slate-400">
                                  {st.kind} story
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="text-slate-500 dark:text-slate-400 capitalize">
                                  {st.audienceType || 'everyone'}
                                </span>
                                {expired && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-amber-600 dark:text-amber-400">
                                      Expired
                                    </span>
                                  </>
                                )}
                              </div>
                              <p className="text-xs text-slate-800 dark:text-slate-200 break-words">
                                {st.text || `(${st.kind} status update)`}
                              </p>
                              <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                                {formatTimestamp(st.createdAt?.toMillis?.())} · Views:{' '}
                                {st.viewedBy?.length ?? 0}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {confirmDeleteContentKey === key ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleRemoveContentExplorerItem({
                                        targetType: 'status',
                                        targetId: st.id,
                                        title: st.text || `${st.kind} story`,
                                        chunkCount: st.videoChunkCount || 0,
                                      })
                                    }
                                    className="min-h-[34px] px-2.5 rounded-lg bg-rose-600 text-xs font-semibold text-white cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteContentKey(null)}
                                    className="min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteContentKey(key)}
                                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 cursor-pointer"
                                  aria-label="Delete status story"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {contentSubTab === 'pages' && (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]">
                    {filteredPages.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        No Community Pages match your search.
                      </p>
                    ) : (
                      filteredPages.map((pg) => {
                        const key = `page_${pg.id}`;
                        return (
                          <div key={pg.id} className="p-4 flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {pg.title}
                                {pg.handle ? ` · @${pg.handle}` : ''}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Owner:{' '}
                                <button
                                  type="button"
                                  onClick={() => onOpenUserProfile?.(pg.ownerId)}
                                  className="font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  {pg.ownerName}
                                </button>{' '}
                                · {pg.category} · <span className="capitalize">{pg.visibility}</span>{' '}
                                · <span className="tabular-nums">{pg.followersCount} followers</span>
                              </p>
                              {pg.description && (
                                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                                  {pg.description}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {confirmDeleteContentKey === key ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleRemoveContentExplorerItem({
                                        targetType: 'page',
                                        targetId: pg.id,
                                        title: pg.title,
                                      })
                                    }
                                    className="min-h-[34px] px-2.5 rounded-lg bg-rose-600 text-xs font-semibold text-white cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteContentKey(null)}
                                    className="min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteContentKey(key)}
                                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 cursor-pointer"
                                  aria-label="Delete page"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {contentSubTab === 'groups' && (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]">
                    {filteredGroups.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                        No Community Groups match your search.
                      </p>
                    ) : (
                      filteredGroups.map((grp) => {
                        const key = `group_${grp.id}`;
                        return (
                          <div key={grp.id} className="p-4 flex items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {grp.title}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Owner:{' '}
                                <button
                                  type="button"
                                  onClick={() => onOpenUserProfile?.(grp.ownerId)}
                                  className="font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  {grp.ownerName}
                                </button>{' '}
                                · {grp.category} ·{' '}
                                <span className="capitalize">
                                  {grp.visibility} ({grp.joinPolicy})
                                </span>{' '}
                                · <span className="tabular-nums">{grp.membersCount} members</span>
                              </p>
                              {grp.description && (
                                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                                  {grp.description}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {confirmDeleteContentKey === key ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleRemoveContentExplorerItem({
                                        targetType: 'group',
                                        targetId: grp.id,
                                        title: grp.title,
                                      })
                                    }
                                    className="min-h-[34px] px-2.5 rounded-lg bg-rose-600 text-xs font-semibold text-white cursor-pointer"
                                  >
                                    Confirm
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteContentKey(null)}
                                    className="min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteContentKey(key)}
                                  className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 cursor-pointer"
                                  aria-label="Delete group"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: Users & Admin Team Governance */}
            {activeTab === 'governance' && (
              <div className="space-y-6">
                {/* Find User & Grant Role */}
                <form
                  onSubmit={(e) => void handleLookupDelegate(e)}
                  className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4"
                >
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Add Admin Team Member (Lookup by @username, Email, Mobile Number, or User ID)
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {ADMIN_ROLE_DESCRIPTIONS[delegateRole]}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="relative sm:col-span-5">
                      <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={delegateInput}
                        onChange={(e) => setDelegateInput(e.target.value)}
                        placeholder="@username, colleague@gmail.com, or UID"
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] pl-10 pr-3.5 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                      />
                    </div>
                    <select
                      aria-label="Select team role"
                      value={delegateRole}
                      onChange={(e) => setDelegateRole(e.target.value as AdminRole)}
                      className="sm:col-span-3 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 text-xs text-slate-800 dark:text-slate-100"
                    >
                      <option value="moderator">Content Moderator</option>
                      <option value="support">Support Specialist</option>
                      <option value="operator">Operations Lead</option>
                      <option value="super_admin">Super Admin</option>
                    </select>
                    <input
                      type="text"
                      maxLength={60}
                      value={delegateTitle}
                      onChange={(e) => setDelegateTitle(e.target.value)}
                      placeholder="Team title (optional)"
                      className="sm:col-span-2 min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      disabled={busy}
                      className="sm:col-span-2 min-h-[42px] px-4 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                    >
                      Find User
                    </button>
                  </div>

                  {foundUser && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ProfileAvatar
                          avatarDataUrl={foundUser.avatarDataUrl}
                          photoURL={foundUser.photoURL}
                          displayName={foundUser.displayName}
                          photoFrameId={foundUser.photoFrameId}
                          photoFrameExpiresAtMs={foundUser.photoFrameExpiresAtMs}
                          className="h-9 w-9 rounded-full shrink-0"
                          textClassName="text-xs font-bold"
                          iconClassName="h-4 w-4"
                          emojiClassName="text-base leading-none"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {foundUser.displayName}
                            {foundUser.username ? ` · @${foundUser.username}` : ''}
                          </p>
                          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                            {foundUser.uid}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onOpenUserProfile && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenUserProfile(foundUser.uid);
                            }}
                            className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Profile
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy || adminUidSet.has(foundUser.uid)}
                          onClick={() => void handleGrantAdmin(foundUser)}
                          className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white inline-flex items-center gap-1.5 hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          {adminUidSet.has(foundUser.uid)
                            ? 'Already on Team'
                            : `Add as ${ADMIN_ROLE_LABELS[delegateRole]}`}
                        </button>
                      </div>
                    </div>
                  )}
                </form>

                {/* Registered Member Directory & Moderation */}
                <div className="space-y-3">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400 inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-emerald-500" />
                      Registered Member Directory ({filteredDirectoryUsers.length}/
                      {directoryUsers.length})
                    </h3>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative flex-1 sm:w-60">
                        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="search"
                          value={directorySearchQuery}
                          onChange={(e) => setDirectorySearchQuery(e.target.value)}
                          placeholder="Search name, @username, or UID..."
                          className="w-full min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-8 pr-3 text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleExportDirectoryCsv}
                        className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Export CSV
                      </button>
                    </div>
                  </div>

                  {/* Presence & Moderation Filters */}
                  <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14]">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'online', label: `Online (${onlineUsersCount})` },
                        { id: 'away', label: 'Away' },
                        { id: 'offline', label: 'Offline' },
                        { id: 'admins', label: 'Admin Team' },
                        { id: 'verified', label: 'Verified' },
                        { id: 'flagged', label: `Restricted/Suspended (${flaggedUsersCount})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setMemberFilterMode(f.id)}
                        className={`min-h-[30px] px-2.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                          memberFilterMode === f.id
                            ? 'bg-white dark:bg-[#131922] text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {filteredDirectoryUsers.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                      No registered members match your current filter.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 max-h-80 overflow-y-auto">
                      {filteredDirectoryUsers.map((member) => {
                        const isAlreadyAdmin = adminUidSet.has(member.uid);
                        const adminRec = adminByUidMap.get(member.uid);
                        const isSelf = member.uid === profile.uid;
                        const effPresence = resolveEffectivePresence(member, nowMs);
                        const acctStatus = member.accountStatus || 'active';
                        const isModerating = editingMemberUid === member.uid;

                        return (
                          <div key={member.uid} className="px-3.5 py-2.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <ProfileAvatar
                                  avatarDataUrl={member.avatarDataUrl}
                                  photoURL={member.photoURL}
                                  displayName={member.displayName}
                                  photoFrameId={member.photoFrameId}
                                  photoFrameExpiresAtMs={member.photoFrameExpiresAtMs}
                                  className="h-8 w-8 rounded-full shrink-0"
                                  textClassName="text-xs font-bold"
                                  iconClassName="h-4 w-4"
                                  emojiClassName="text-base leading-none"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate flex items-center gap-1">
                                    <span className="truncate">{member.displayName}</span>
                                    {member.verifiedBadge && (
                                      <BadgeCheck
                                        className="h-3.5 w-3.5 text-emerald-500 shrink-0"
                                        aria-label="Verified"
                                      />
                                    )}
                                    {member.username && (
                                      <span className="font-normal text-slate-500 dark:text-slate-400">
                                        · @{member.username}
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    <span className="capitalize">{effPresence}</span> ·{' '}
                                    <span>{member.profileVisibility || 'public'}</span>
                                    {isAlreadyAdmin && (
                                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                        {' '}
                                        · {ADMIN_ROLE_LABELS[adminRec?.role || 'moderator']}
                                      </span>
                                    )}
                                    {acctStatus !== 'active' && (
                                      <span
                                        className={
                                          acctStatus === 'suspended'
                                            ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                            : 'text-amber-600 dark:text-amber-400 font-semibold'
                                        }
                                      >
                                        {' '}
                                        · {ACCOUNT_STATUS_LABELS[acctStatus]}
                                      </span>
                                    )}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    void navigator.clipboard.writeText(member.uid);
                                    setCopiedUid(member.uid);
                                    window.setTimeout(() => setCopiedUid(null), 1800);
                                  }}
                                  title="Copy UID"
                                  className="min-h-[32px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                                >
                                  {copiedUid === member.uid ? (
                                    <Check className="h-3 w-3 text-emerald-500" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                  UID
                                </button>

                                {onOpenUserProfile && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onClose();
                                      onOpenUserProfile(member.uid);
                                    }}
                                    title="View Profile"
                                    className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                                  >
                                    <Eye className="h-3.5 w-3.5" />
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleToggleUserVerified(member)}
                                  title={
                                    member.verifiedBadge
                                      ? 'Remove Verified Badge'
                                      : 'Grant Verified Badge'
                                  }
                                  className={`min-h-[32px] px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                                    member.verifiedBadge
                                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                  }`}
                                >
                                  <UserCheck className="h-3 w-3" />
                                  {member.verifiedBadge ? 'Verified' : 'Verify'}
                                </button>

                                {!isSelf && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isModerating) {
                                        setEditingMemberUid(null);
                                      } else {
                                        setEditingMemberUid(member.uid);
                                        setMemberStatusDraft(member.accountStatus || 'active');
                                        setMemberNoteDraft(member.moderationNote || '');
                                      }
                                    }}
                                    className={`min-h-[32px] px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                                      acctStatus !== 'active'
                                        ? 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    <Ban className="h-3 w-3" />
                                    {isModerating ? 'Close' : 'Moderate'}
                                  </button>
                                )}

                                {!isSelf && !isAlreadyAdmin && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleGrantAdmin(member)}
                                    className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 text-[11px] font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                                  >
                                    Add to Team
                                  </button>
                                )}
                                {(isSelf || isAlreadyAdmin) && (
                                  <span className="px-2 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                    {isSelf ? 'You' : 'Team'}
                                  </span>
                                )}
                              </div>
                            </div>

                            {isModerating && (
                              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-2">
                                <select
                                  value={memberStatusDraft}
                                  onChange={(e) =>
                                    setMemberStatusDraft(e.target.value as AccountModerationStatus)
                                  }
                                  className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-2.5 text-xs"
                                >
                                  <option value="active">Active (Full Access)</option>
                                  <option value="restricted">Restricted (Notice Banner)</option>
                                  <option value="suspended">Suspended (Outbound Paused)</option>
                                </select>
                                <input
                                  type="text"
                                  maxLength={300}
                                  value={memberNoteDraft}
                                  onChange={(e) => setMemberNoteDraft(e.target.value)}
                                  placeholder="Optional moderation note visible on account..."
                                  className="flex-1 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs"
                                />
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleSaveUserModeration(member)}
                                  className="min-h-[34px] px-3 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer shrink-0"
                                >
                                  Apply Status
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Admin Team Roster with Role & Title Editor */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Admin Team Roster ({admins.length})
                  </h3>
                  {admins.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Only the root administrator is currently active. Add colleagues above to build your admin team.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                      {admins.map((adm) => {
                        const isEditingAdmin = editingAdminUid === adm.id;
                        const role: AdminRole = adm.role || 'moderator';
                        return (
                          <div key={adm.id} className="px-3.5 py-2.5 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                  {adm.displayName} ·{' '}
                                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                    {ADMIN_ROLE_LABELS[role]}
                                  </span>
                                  {adm.teamTitle ? (
                                    <span className="text-xs text-slate-500 dark:text-slate-400">
                                      {' '}
                                      · {adm.teamTitle}
                                    </span>
                                  ) : null}
                                </p>
                                <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                                  {adm.uid}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isEditingAdmin) {
                                      setEditingAdminUid(null);
                                    } else {
                                      setEditingAdminUid(adm.id);
                                      setAdminRoleDraft(role);
                                      setAdminTitleDraft(adm.teamTitle || '');
                                    }
                                  }}
                                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                                >
                                  {isEditingAdmin ? 'Close' : 'Edit Role'}
                                </button>
                                {confirmRevokeUid === adm.uid ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleRevokeAdmin(adm.uid)}
                                      className="min-h-[34px] px-2.5 rounded-lg bg-rose-600 text-xs font-semibold text-white cursor-pointer"
                                    >
                                      Confirm Revoke
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmRevokeUid(null)}
                                      className="min-h-[34px] px-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy || adm.uid === profile.uid}
                                    onClick={() => setConfirmRevokeUid(adm.uid)}
                                    className="min-h-[34px] px-3 rounded-lg border border-rose-500/30 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40 cursor-pointer"
                                  >
                                    Revoke
                                  </button>
                                )}
                              </div>
                            </div>

                            {isEditingAdmin && (
                              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row gap-2">
                                <select
                                  value={adminRoleDraft}
                                  onChange={(e) => setAdminRoleDraft(e.target.value as AdminRole)}
                                  className="min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-2.5 text-xs"
                                >
                                  <option value="moderator">Content Moderator</option>
                                  <option value="support">Support Specialist</option>
                                  <option value="operator">Operations Lead</option>
                                  <option value="super_admin">Super Admin</option>
                                </select>
                                <input
                                  type="text"
                                  maxLength={60}
                                  value={adminTitleDraft}
                                  onChange={(e) => setAdminTitleDraft(e.target.value)}
                                  placeholder="Optional team title (e.g. Shift Lead)"
                                  className="flex-1 min-h-[34px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs"
                                />
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleSaveAdminRoleEdit(adm)}
                                  className="min-h-[34px] px-3 rounded-lg bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer shrink-0"
                                >
                                  Save Role
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Activity & Audit Log */}
                <div className="space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Activity &amp; Audit History ({filteredAuditLogs.length})
                    </h3>
                    <div className="flex items-center gap-2">
                      {auditLogs.length > 0 && (
                        <>
                          <input
                            type="search"
                            value={auditSearchQuery}
                            onChange={(e) => setAuditSearchQuery(e.target.value)}
                            placeholder="Filter audit log..."
                            className="sm:w-52 min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs"
                          />
                          <button
                            type="button"
                            onClick={handleExportAuditCsv}
                            className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="h-3.5 w-3.5" />
                            CSV
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {filteredAuditLogs.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No matching admin actions recorded yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 max-h-60 overflow-y-auto">
                      {filteredAuditLogs.map((log) => (
                        <div key={log.id} className="px-3.5 py-2.5 text-xs space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                              {log.action}
                            </span>
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                              {formatTimestamp(log.createdAt?.toMillis?.())}
                            </span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-200">{log.detail}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            By {log.actorName}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 5: Support & Reports Moderation */}
            {activeTab === 'moderation' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-1 gap-1">
                    <button
                      type="button"
                      onClick={() => setModSubTab('tickets')}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                        modSubTab === 'tickets'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                      }`}
                    >
                      <LifeBuoy className="h-3.5 w-3.5" />
                      <span>Support &amp; Feedback ({supportTickets.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setModSubTab('reports')}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                        modSubTab === 'reports'
                          ? 'bg-rose-600 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Flag className="h-3.5 w-3.5" />
                      <span>Reports Queue ({reports.length})</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 flex-1 sm:flex-initial justify-end">
                    <div className="relative min-w-[200px] flex-1 sm:flex-initial">
                      <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={modSearch}
                        onChange={(e) => setModSearch(e.target.value)}
                        placeholder={
                          modSubTab === 'tickets'
                            ? 'Search tickets, users, topics...'
                            : 'Search reports, reasons, users...'
                        }
                        className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] pl-8 pr-3 text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    {modSubTab === 'tickets' ? (
                      <>
                        <select
                          aria-label="Filter tickets by status"
                          value={ticketStatusFilter}
                          onChange={(e) =>
                            setTicketStatusFilter(e.target.value as 'all' | SupportTicketStatus)
                          }
                          className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-2.5 text-xs text-slate-700 dark:text-slate-200"
                        >
                          <option value="all">All Statuses</option>
                          <option value="open">Open</option>
                          <option value="in_review">In Review</option>
                          <option value="answered">Answered</option>
                          <option value="planned">Planned</option>
                          <option value="resolved">Resolved</option>
                          <option value="closed">Closed</option>
                        </select>
                        <button
                          type="button"
                          onClick={handleExportTicketsCsv}
                          className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          CSV
                        </button>
                      </>
                    ) : (
                      <>
                        <select
                          aria-label="Filter reports by status"
                          value={reportStatusFilter}
                          onChange={(e) =>
                            setReportStatusFilter(e.target.value as 'all' | ReportStatus)
                          }
                          className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-2.5 text-xs text-slate-700 dark:text-slate-200"
                        >
                          <option value="all">All Statuses</option>
                          <option value="pending">Pending</option>
                          <option value="reviewing">Reviewing</option>
                          <option value="action_taken">Action Taken</option>
                          <option value="dismissed">Dismissed</option>
                        </select>
                        <button
                          type="button"
                          onClick={handleExportReportsCsv}
                          className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          CSV
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {modSubTab === 'tickets' ? (
                  <div className="space-y-3">
                    {filteredTickets.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        No support tickets or feedback requests match your filter.
                      </div>
                    ) : (
                      filteredTickets.map((ticket) => {
                        const editing = activeTicketId === ticket.id;
                        return (
                          <div
                            key={ticket.id}
                            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                  <span className="font-mono uppercase font-semibold text-emerald-600 dark:text-emerald-400">
                                    {ticket.type.replace('_', ' ')}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {ticket.category}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono uppercase text-amber-600 dark:text-amber-400">
                                    {ticket.priority}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono uppercase text-sky-600 dark:text-sky-400 font-semibold">
                                    {ticket.status.replace('_', ' ')}
                                  </span>
                                </div>
                                <h4 className="text-sm font-bold text-slate-900 dark:text-white break-words">
                                  {ticket.subject}
                                </h4>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  From{' '}
                                  <button
                                    type="button"
                                    onClick={() => onOpenUserProfile?.(ticket.authorId)}
                                    className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                  >
                                    {ticket.authorName}
                                  </button>
                                  {ticket.authorEmail ? ` (${ticket.authorEmail})` : ''} ·{' '}
                                  <span className="tabular-nums">
                                    {formatTimestamp(ticket.createdAt?.toMillis?.())}
                                  </span>
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editing) {
                                      setActiveTicketId(null);
                                    } else {
                                      setActiveTicketId(ticket.id);
                                      setTicketReplyDraft(ticket.adminReply || '');
                                      setTicketNextStatus(
                                        ticket.status === 'open' ? 'answered' : ticket.status
                                      );
                                      setTicketNextPriority(ticket.priority);
                                    }
                                  }}
                                  className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                  <MessageSquare className="h-3.5 w-3.5 text-emerald-500" />
                                  <span>{editing ? 'Close' : 'Reply / Status'}</span>
                                </button>
                                {confirmDeleteTicketId === ticket.id ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleDeleteTicketRecord(ticket.id)}
                                      className="min-h-[34px] px-2.5 rounded-xl bg-rose-600 text-xs font-semibold text-white cursor-pointer"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteTicketId(null)}
                                      className="min-h-[34px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setConfirmDeleteTicketId(ticket.id)}
                                    aria-label="Delete support ticket"
                                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">
                              {ticket.message}
                            </p>

                            {ticket.diagnosticsNote && (
                              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 bg-white dark:bg-[#131922] rounded-xl px-3 py-2 border border-slate-200 dark:border-slate-800">
                                Diagnostics: {ticket.diagnosticsNote}
                              </p>
                            )}

                            {ticket.adminReply && !editing && (
                              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200">
                                <p className="font-semibold text-[11px] mb-0.5">
                                  Admin Reply ({ticket.adminRepliedBy || 'ClearLine Admin'}):
                                </p>
                                <p className="whitespace-pre-wrap">{ticket.adminReply}</p>
                              </div>
                            )}

                            {editing && (
                              <div className="rounded-xl border border-emerald-500/30 bg-white dark:bg-[#131922] p-3 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                    Update Priority, Status &amp; Official Reply
                                  </label>
                                  <div className="flex items-center gap-2">
                                    <select
                                      aria-label="Ticket priority"
                                      value={ticketNextPriority}
                                      onChange={(e) =>
                                        setTicketNextPriority(
                                          e.target.value as SupportTicketPriority
                                        )
                                      }
                                      className="min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-2.5 text-xs text-slate-800 dark:text-slate-100"
                                    >
                                      <option value="low">Low Priority</option>
                                      <option value="normal">Normal Priority</option>
                                      <option value="high">High Priority</option>
                                    </select>
                                    <select
                                      aria-label="Ticket status"
                                      value={ticketNextStatus}
                                      onChange={(e) =>
                                        setTicketNextStatus(e.target.value as SupportTicketStatus)
                                      }
                                      className="min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-2.5 text-xs text-slate-800 dark:text-slate-100"
                                    >
                                      <option value="open">Open</option>
                                      <option value="in_review">In Review</option>
                                      <option value="answered">Answered</option>
                                      <option value="planned">Planned (Feature)</option>
                                      <option value="resolved">Resolved</option>
                                      <option value="closed">Closed</option>
                                    </select>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                    Canned replies:
                                  </span>
                                  {TICKET_CANNED_REPLIES.map((tpl) => (
                                    <button
                                      key={tpl.label}
                                      type="button"
                                      onClick={() => {
                                        setTicketReplyDraft(tpl.text);
                                        setTicketNextStatus(tpl.status);
                                      }}
                                      className="min-h-[28px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 cursor-pointer"
                                    >
                                      {tpl.label}
                                    </button>
                                  ))}
                                </div>

                                <textarea
                                  rows={3}
                                  maxLength={2000}
                                  value={ticketReplyDraft}
                                  onChange={(e) => setTicketReplyDraft(e.target.value)}
                                  placeholder="Write your reply to the user (visible live in their Support page)..."
                                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-3 py-2 text-xs text-slate-900 dark:text-white"
                                />
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setActiveTicketId(null)}
                                    className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleSaveTicketModeration(ticket)}
                                    className="min-h-[34px] px-3.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <Send className="h-3.5 w-3.5" />
                                    Save &amp; Reply
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredReports.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                        No user or content safety reports match your filter.
                      </div>
                    ) : (
                      filteredReports.map((report) => {
                        const reviewing = activeReportId === report.id;
                        const canDeleteTarget = [
                          'post',
                          'page',
                          'group',
                          'page_post',
                          'group_message',
                          'status',
                        ].includes(report.targetType);

                        return (
                          <div
                            key={report.id}
                            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                  <span className="font-mono uppercase font-semibold text-rose-600 dark:text-rose-400">
                                    {report.targetType.replace('_', ' ')}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-amber-600 dark:text-amber-400">
                                    Reason: {report.reason.replace(/_/g, ' ')}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono uppercase text-sky-600 dark:text-sky-400 font-semibold">
                                    {report.status.replace('_', ' ')}
                                  </span>
                                </div>
                                <h4 className="text-sm font-bold text-slate-900 dark:text-white break-words">
                                  {report.targetTitle}
                                </h4>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Reported by{' '}
                                  <button
                                    type="button"
                                    onClick={() => onOpenUserProfile?.(report.reporterId)}
                                    className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                  >
                                    {report.reporterName}
                                  </button>
                                  {report.targetOwnerId && (
                                    <>
                                      {' '}
                                      · Target Author:{' '}
                                      <button
                                        type="button"
                                        onClick={() => onOpenUserProfile?.(report.targetOwnerId!)}
                                        className="font-semibold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                                      >
                                        {report.targetOwnerName || report.targetOwnerId}
                                      </button>
                                    </>
                                  )}
                                  {' · '}
                                  <span className="tabular-nums">
                                    {formatTimestamp(report.createdAt?.toMillis?.())}
                                  </span>
                                </p>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (reviewing) {
                                      setActiveReportId(null);
                                    } else {
                                      setActiveReportId(report.id);
                                      setReportNoteDraft(report.adminNote || '');
                                    }
                                  }}
                                  className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 cursor-pointer"
                                >
                                  {reviewing ? 'Close' : 'Moderate'}
                                </button>
                                {confirmDeleteReportId === report.id ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => {
                                        setConfirmDeleteReportId(null);
                                        void deleteReport(report.id);
                                      }}
                                      className="min-h-[34px] px-2.5 rounded-xl bg-rose-600 text-xs font-semibold text-white cursor-pointer"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteReportId(null)}
                                      className="min-h-[34px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setConfirmDeleteReportId(report.id)}
                                    aria-label="Delete report entry"
                                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {report.details && (
                              <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words">
                                {report.details}
                              </p>
                            )}

                            {report.adminNote && !reviewing && (
                              <p className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 rounded-xl px-3 py-2 border border-emerald-500/20">
                                Moderation note: {report.adminNote}
                              </p>
                            )}

                            {reviewing && (
                              <div className="rounded-xl border border-rose-500/30 bg-white dark:bg-[#131922] p-3 space-y-2.5">
                                <textarea
                                  rows={2}
                                  maxLength={1000}
                                  value={reportNoteDraft}
                                  onChange={(e) => setReportNoteDraft(e.target.value)}
                                  placeholder="Optional moderation note visible to reporter..."
                                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-3 py-2 text-xs text-slate-900 dark:text-white"
                                />
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void handleUpdateReportStatus(report, 'reviewing')
                                      }
                                      className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                                    >
                                      Mark Reviewing
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void handleUpdateReportStatus(report, 'action_taken')
                                      }
                                      className="min-h-[34px] px-2.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                                    >
                                      Action Taken
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        void handleUpdateReportStatus(report, 'dismissed')
                                      }
                                      className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-500 dark:text-slate-400 cursor-pointer"
                                    >
                                      Dismiss
                                    </button>
                                    {report.targetOwnerId && report.targetOwnerId !== profile.uid && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            void handleSuspendReportedOwner(report, 'restricted')
                                          }
                                          className="min-h-[34px] px-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs font-semibold text-amber-700 dark:text-amber-300 cursor-pointer"
                                        >
                                          Restrict Author
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            void handleSuspendReportedOwner(report, 'suspended')
                                          }
                                          className="min-h-[34px] px-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer"
                                        >
                                          Suspend Author
                                        </button>
                                      </>
                                    )}
                                  </div>

                                  {canDeleteTarget && (
                                    <div className="flex items-center gap-1.5">
                                      {confirmRemoveReportId === report.id ? (
                                        <>
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() =>
                                              void handleRemoveReportedTargetContent(report)
                                            }
                                            className="min-h-[34px] px-3 rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-500 inline-flex items-center gap-1 cursor-pointer"
                                          >
                                            <AlertTriangle className="h-3.5 w-3.5" />
                                            Confirm Delete Content
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmRemoveReportId(null)}
                                            className="min-h-[34px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                                          >
                                            Cancel
                                          </button>
                                        </>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setConfirmRemoveReportId(report.id)}
                                          className="min-h-[34px] px-3 rounded-xl border border-rose-500/35 bg-rose-500/10 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 inline-flex items-center gap-1 cursor-pointer"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                          Remove Reported Content
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 6: Health Check */}
            {activeTab === 'tools' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        <Bot className="h-4 w-4 text-emerald-500" />
                        Interactive Demo AI Test Call (QA Robot)
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        Place a live AI test call to verify Voice Call mic/echo, Video Call camera frames, Voice Messages, and Text Messages before real users encounter issues.
                      </p>
                    </div>
                    {onOpenDemoAiCall && (
                      <div className="flex flex-wrap gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenDemoAiCall('voice');
                          }}
                          className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          Demo AI Voice Call
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenDemoAiCall('video');
                          }}
                          className="min-h-[42px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Video className="h-3.5 w-3.5" />
                          Demo AI Video Call
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Automated Messaging, Server &amp; Call Diagnostics
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Test database, text E2EE, voice note encryption, WebRTC voice/video loopback, server runtime flags, and AI call pipeline.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyDiagnosticsSummary()}
                      className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ClipboardCopy className="h-3.5 w-3.5" />
                      Copy Summary
                    </button>
                    <button
                      type="button"
                      onClick={handleExportDiagnosticsJson}
                      className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export JSON
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runDiagnostics()}
                      className="min-h-[42px] px-4 rounded-xl bg-emerald-600 text-xs font-semibold text-white inline-flex items-center gap-2 hover:bg-emerald-500 disabled:opacity-50 shrink-0 cursor-pointer"
                    >
                      <Activity className="h-4 w-4" />
                      Run Full QA Check
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]">
                  <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Cloud Database Connection
                    </span>
                    <span
                      className={`font-mono tabular-nums ${
                        diagnostics.firestoreOk === false
                          ? 'text-rose-500'
                          : diagnostics.firestoreOk
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {diagnostics.firestoreOk === null
                        ? 'Not tested'
                        : diagnostics.firestoreOk
                        ? `Online (${diagnostics.firestoreLatencyMs} ms)`
                        : 'Offline / Unreachable'}
                    </span>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <MessageSquare className="h-3.5 w-3.5 text-emerald-500" />
                      Text Message (AES-256-GCM E2EE)
                    </span>
                    <span
                      className={`font-mono tabular-nums ${
                        diagnostics.cryptoOk === false
                          ? 'text-rose-500'
                          : diagnostics.cryptoOk
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {diagnostics.cryptoOk === null
                        ? 'Not tested'
                        : diagnostics.cryptoOk
                        ? `Verified (${diagnostics.cryptoLatencyMs} ms)`
                        : 'Self-test failed'}
                    </span>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Mic className="h-3.5 w-3.5 text-amber-500" />
                      Voice Message Pipeline
                    </span>
                    <span
                      className={`font-mono text-right ${
                        diagnostics.voiceNoteE2eeOk === false
                          ? 'text-amber-500'
                          : diagnostics.voiceNoteE2eeOk
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {diagnostics.voiceNoteDetail}
                    </span>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Phone className="h-3.5 w-3.5 text-emerald-500" />
                      Voice Call (WebRTC + Audio Hardware)
                    </span>
                    <span
                      className={`font-mono text-right ${
                        diagnostics.voiceCallOk === false
                          ? 'text-rose-500'
                          : diagnostics.voiceCallOk
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {diagnostics.voiceCallDetail}
                    </span>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Video className="h-3.5 w-3.5 text-sky-500" />
                      Video Call (WebRTC Video + Camera)
                    </span>
                    <span
                      className={`font-mono text-right ${
                        diagnostics.videoCallOk === false
                          ? 'text-rose-500'
                          : diagnostics.videoCallOk
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {diagnostics.videoCallDetail}
                    </span>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Bot className="h-3.5 w-3.5 text-emerald-500" />
                      AI Call Robot (Speech / Reply API)
                    </span>
                    <span
                      className={`font-mono text-right ${
                        diagnostics.aiDemoApiOk === false
                          ? 'text-rose-500'
                          : diagnostics.aiDemoApiOk
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {diagnostics.aiDemoDetail}
                    </span>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Server className="h-3.5 w-3.5 text-sky-500" />
                      Server Capabilities (/api/health)
                    </span>
                    <span className="font-mono text-right text-slate-600 dark:text-slate-300">
                      {diagnostics.serverHealth
                        ? `AI:${diagnostics.serverHealth.aiCallConfigured ? 'Ready' : 'No Key'} · TURN:${diagnostics.serverHealth.turnConfigured ? 'Configured' : 'STUN-only'} · VAPID:${diagnostics.serverHealth.pushVapidConfigured ? 'Ready' : 'Standard'}`
                        : 'Not tested'}
                    </span>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Offline App &amp; Push Alerts
                    </span>
                    <span className="font-mono text-slate-600 dark:text-slate-300">
                      {diagnostics.swActive === null
                        ? `Push: ${diagnostics.notificationPermission}`
                        : `${diagnostics.swActive ? 'Ready' : 'Standard'} · Push: ${
                            diagnostics.notificationPermission
                          }`}
                    </span>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      Pending Outbox Messages
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {pendingOutboxCount} queued
                      </span>
                      <button
                        type="button"
                        onClick={() => void onFlushOutbox()}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center gap-1 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Sync Now
                      </button>
                    </div>
                  </div>
                </div>

                {diagnostics.checkedAt && (
                  <p className="text-[11px] font-mono text-slate-400">
                    Last checked: {diagnostics.checkedAt}
                  </p>
                )}
              </div>
            )}

            {/* TAB 7: Third-Party Service Providers */}
            {activeTab === 'providers' && (
              <AdminProvidersTab
                adminUid={profile.uid}
                onStatus={setStatusMessage}
                onError={setErrorMessage}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
