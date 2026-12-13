import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Eye,
  Flag,
  LifeBuoy,
  Lock,
  Megaphone,
  MessageSquare,
  Mic,
  Phone,
  RefreshCw,
  Search,
  Send,
  Server,
  Shield,
  Sliders,
  Trash2,
  UserPlus,
  Users,
  Video,
  Wrench,
  X,
} from 'lucide-react';
import { AdminProvidersTab } from './AdminProvidersTab';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import {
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
} from '../lib/chatService';
import { encryptPayload, decryptPayload, generateRoomKey } from '../lib/crypto';
import { requestDemoAiRespond, runWebRtcLoopbackSelfTest } from '../lib/demoAiCall';
import {
  db,
  handleFirestoreError,
  isFirestoreUnavailableError,
  OperationType,
  testConnection,
} from '../lib/firebase';
import { ProfileAvatar } from './ProfileMediaVisuals';
import type {
  AdminAuditLog,
  AdminRecord,
  AnnouncementCategory,
  CallMode,
  ContentReport,
  ReportStatus,
  SupportTicket,
  SupportTicketStatus,
  SystemAnnouncement,
  UserDirectoryEntry,
  UserPrivateProfile,
  WorkspaceSettings,
} from '../types/chat';

type AdminTab = 'policies' | 'updates' | 'governance' | 'moderation' | 'providers' | 'tools';

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserPrivateProfile;
  isBootstrappedAdmin: boolean;
  workspaceSettings: Omit<WorkspaceSettings, 'updatedBy' | 'updatedAt'>;
  announcements: SystemAnnouncement[];
  locale: string;
  pendingOutboxCount: number;
  onFlushOutbox: () => Promise<void>;
  onOpenUserProfile?: (uid: string) => void;
  onOpenDemoAiCall?: (mode: CallMode) => void;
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
  swActive: boolean | null;
  notificationPermission: string;
  checkedAt: string | null;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  onClose,
  profile,
  isBootstrappedAdmin,
  workspaceSettings,
  announcements,
  locale,
  pendingOutboxCount,
  onFlushOutbox,
  onOpenUserProfile,
  onOpenDemoAiCall,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('policies');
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

  // Updates publisher + filter state
  const [updateTitle, setUpdateTitle] = useState('');
  const [updateVersion, setUpdateVersion] = useState(workspaceSettings.latestVersion);
  const [updateCategory, setUpdateCategory] = useState<AnnouncementCategory>('feature');
  const [updateSummary, setUpdateSummary] = useState('');
  const [updateFilterQuery, setUpdateFilterQuery] = useState('');
  const [updateFilterStatus, setUpdateFilterStatus] = useState<'all' | 'live' | 'hidden'>('all');

  // Governance state (root admin lists, member directory & delegate lookup)
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<UserDirectoryEntry[]>([]);
  const [directorySearchQuery, setDirectorySearchQuery] = useState('');
  const [auditSearchQuery, setAuditSearchQuery] = useState('');
  const [copiedUid, setCopiedUid] = useState<string | null>(null);
  const [directoryCount, setDirectoryCount] = useState<number | null>(null);
  const [delegateInput, setDelegateInput] = useState('');
  const [foundUser, setFoundUser] = useState<UserDirectoryEntry | null>(null);

  // Support & Reports moderation state (root admin)
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [reports, setReports] = useState<ContentReport[]>([]);
  const [modSubTab, setModSubTab] = useState<'tickets' | 'reports'>('tickets');
  const [modSearch, setModSearch] = useState('');
  const [ticketStatusFilter, setTicketStatusFilter] = useState<'all' | SupportTicketStatus>('all');
  const [reportStatusFilter, setReportStatusFilter] = useState<'all' | ReportStatus>('all');
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [ticketReplyDraft, setTicketReplyDraft] = useState('');
  const [ticketNextStatus, setTicketNextStatus] = useState<SupportTicketStatus>('answered');
  const [activeReportId, setActiveReportId] = useState<string | null>(null);
  const [reportNoteDraft, setReportNoteDraft] = useState('');
  const [confirmRemoveReportId, setConfirmRemoveReportId] = useState<string | null>(null);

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

  // Root admin subscriptions for admins, audit logs, and directory users
  useEffect(() => {
    if (!isOpen || !isBootstrappedAdmin) return;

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

    const logsQuery = query(collection(db, 'auditLogs'), limit(80));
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
        setAuditLogs(list.slice(0, 60));
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'auditLogs');
      }
    );

    const dirQuery = query(collection(db, 'userDirectory'), limit(200));
    const unsubDir = onSnapshot(
      dirQuery,
      (snap) => {
        setDirectoryCount(snap.size);
        setDirectoryUsers(
          snap.docs
            .map((d) => d.data() as UserDirectoryEntry)
            .sort((a, b) => a.displayName.localeCompare(b.displayName))
        );
      },
      (error) => {
        if (isFirestoreUnavailableError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'userDirectory');
      }
    );

    const ticketsQuery = query(collection(db, 'supportTickets'), limit(100));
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

    const reportsQuery = query(collection(db, 'reports'), limit(100));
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
      unsubTickets();
      unsubReports();
    };
  }, [isOpen, isBootstrappedAdmin]);

  const adminUidSet = useMemo(() => new Set(admins.map((a) => a.uid)), [admins]);

  const openTicketCount = useMemo(
    () => supportTickets.filter((t) => t.status === 'open' || t.status === 'in_review').length,
    [supportTickets]
  );

  const pendingReportCount = useMemo(
    () => reports.filter((r) => r.status === 'pending' || r.status === 'reviewing').length,
    [reports]
  );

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
    return announcements.filter((item) => {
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
  }, [announcements, updateFilterQuery, updateFilterStatus]);

  const filteredDirectoryUsers = useMemo(() => {
    const q = directorySearchQuery.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return directoryUsers;
    return directoryUsers.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
    );
  }, [directoryUsers, directorySearchQuery]);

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
          published: true,
        },
        profile.uid,
        profile.displayName
      );
      setUpdateTitle('');
      setUpdateSummary('');
      setStatusMessage('Announcement published to all ClearLine users.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to publish update.');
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
        bypassPrivacy: isBootstrappedAdmin,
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

  const handleGrantAdmin = async (userEntry: UserDirectoryEntry) => {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await grantAdminAccess(
        userEntry.uid,
        userEntry.displayName,
        profile.uid,
        profile.displayName
      );
      setFoundUser(null);
      setDelegateInput('');
      setStatusMessage(`Admin access granted to ${userEntry.displayName}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to grant admin role.');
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
      setStatusMessage('Admin role revoked and logged.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to revoke admin role.');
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

        // Test encrypted voice message payload round-trip + MediaRecorder support
        const sampleAudioDataUrl = 'data:audio/webm;base64,GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQRChYECGFOAZwH/////////';
        const voiceEnc = await encryptPayload(key, {
          text: 'Voice message QA probe (0:01)',
          mediaDataUrl: sampleAudioDataUrl,
        });
        const voiceDec = await decryptPayload(key, voiceEnc.ciphertext, voiceEnc.iv);
        const recorderReady = typeof MediaRecorder !== 'undefined';
        voiceNoteE2eeOk =
          voiceDec.mediaDataUrl === sampleAudioDataUrl && recorderReady;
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

      // Test AI Call & TTS/Transcribe pipeline endpoint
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

      // Check MediaDevices & WebRTC loopback for Voice and Video calls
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
      setStatusMessage('Full Messaging, Voice/Video Call & AI Health Check completed.');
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
                  {isBootstrappedAdmin ? 'Root Administrator' : 'Workspace Administrator'} · Manage
                  calls, media, updates &amp; health
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Clean 4-Metric Summary Strip */}
        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1219] shrink-0">
          <div className="max-w-6xl w-full mx-auto grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 py-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">App Version</p>
              <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                v{workspaceSettings.latestVersion}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 py-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Active Features</p>
              <p className="text-sm font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {enabledFeaturesCount}/8 Enabled
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 py-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Registered Users</p>
              <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {directoryCount === null ? '—' : directoryCount}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 py-2">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Live Notices</p>
              <p className="text-sm font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                {announcements.length}
              </p>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 sm:px-6 py-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1219] overflow-x-auto shrink-0">
          <div className="max-w-6xl w-full mx-auto flex items-center gap-1">
            {(
              [
                { id: 'policies', label: 'Workspace Controls', icon: Sliders, badge: 0 },
                { id: 'updates', label: 'Updates Feed', icon: Megaphone, badge: 0 },
                { id: 'governance', label: 'Admins & Log', icon: ClipboardList, badge: 0 },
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
                  className={`min-h-[44px] px-3.5 rounded-xl inline-flex items-center gap-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                  {tab.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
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

          {/* TAB 1: Workspace Controls */}
          {activeTab === 'policies' && (
            <form onSubmit={(e) => void handleSavePolicies(e)} className="space-y-4">
              <div className="space-y-4">
                <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]">
                  <div className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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
                      desc: 'Allow publishing and viewing ephemeral 24-hour status stories',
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
                  <div className="px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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

              <div className="flex justify-end pt-1">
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
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Post Release Note or Announcement
                </h3>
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
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[44px] px-5 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                  >
                    Publish Update
                  </button>
                </div>
              </form>

              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Published Updates ({filteredAnnouncements.length}/{announcements.length})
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
                    {filteredAnnouncements.map((item) => (
                      <div key={item.id} className="p-3.5 flex items-start justify-between gap-3">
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
                                  : 'text-slate-400'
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
                          <button
                            type="button"
                            onClick={() =>
                              void deleteSystemAnnouncement(
                                item.id,
                                profile.uid,
                                profile.displayName
                              )
                            }
                            aria-label="Delete announcement"
                            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: Admins & Log */}
          {activeTab === 'governance' && (
            <div className="space-y-6">
              <form
                onSubmit={(e) => void handleLookupDelegate(e)}
                className="space-y-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4"
              >
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Find User by @username, Email, Mobile Number, or User ID
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={delegateInput}
                      onChange={(e) => setDelegateInput(e.target.value)}
                      placeholder="@username, colleague@gmail.com, +1..., or UID"
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] pl-10 pr-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    Find User
                  </button>
                </div>

                {foundUser && (
                  <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ProfileAvatar
                        avatarDataUrl={foundUser.avatarDataUrl}
                        photoURL={foundUser.photoURL}
                        displayName={foundUser.displayName}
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
                        {adminUidSet.has(foundUser.uid) ? 'Already Admin' : 'Grant Admin'}
                      </button>
                    </div>
                  </div>
                )}
              </form>

              {isBootstrappedAdmin ? (
                <>
                  {/* Searchable Member Directory */}
                  <div className="space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400 inline-flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-emerald-500" />
                        Registered Member Directory ({filteredDirectoryUsers.length}/
                        {directoryUsers.length})
                      </h3>
                      <div className="relative sm:w-64">
                        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="search"
                          value={directorySearchQuery}
                          onChange={(e) => setDirectorySearchQuery(e.target.value)}
                          placeholder="Search name, @username, or UID..."
                          className="w-full min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-8 pr-3 text-xs"
                        />
                      </div>
                    </div>

                    {filteredDirectoryUsers.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                        No registered members match "{directorySearchQuery}".
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 max-h-60 overflow-y-auto">
                        {filteredDirectoryUsers.map((member) => {
                          const isAlreadyAdmin = adminUidSet.has(member.uid);
                          const isSelf = member.uid === profile.uid;
                          return (
                            <div
                              key={member.uid}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <ProfileAvatar
                                  avatarDataUrl={member.avatarDataUrl}
                                  photoURL={member.photoURL}
                                  displayName={member.displayName}
                                  className="h-8 w-8 rounded-full shrink-0"
                                  textClassName="text-xs font-bold"
                                  iconClassName="h-4 w-4"
                                  emojiClassName="text-base leading-none"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                    {member.displayName}
                                    {member.username ? ` · @${member.username}` : ''}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate capitalize">
                                    {member.presence} · {member.profileVisibility || 'public'} profile
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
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
                                {!isSelf && !isAlreadyAdmin && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleGrantAdmin(member)}
                                    className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 text-[11px] font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                                  >
                                    Make Admin
                                  </button>
                                )}
                                {(isSelf || isAlreadyAdmin) && (
                                  <span className="px-2 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                    {isSelf ? 'You' : 'Admin'}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Team Administrators ({admins.length})
                    </h3>
                    {admins.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Only the root administrator is currently active.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                        {admins.map((adm) => (
                          <div
                            key={adm.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                {adm.displayName}
                              </p>
                              <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                                {adm.uid}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={busy || adm.uid === profile.uid}
                              onClick={() => void handleRevokeAdmin(adm.uid)}
                              className="min-h-[36px] px-3 rounded-lg border border-rose-500/30 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 disabled:opacity-40 cursor-pointer shrink-0"
                            >
                              Revoke
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                        Activity &amp; Audit History ({filteredAuditLogs.length})
                      </h3>
                      {auditLogs.length > 0 && (
                        <input
                          type="search"
                          value={auditSearchQuery}
                          onChange={(e) => setAuditSearchQuery(e.target.value)}
                          placeholder="Filter audit log..."
                          className="sm:w-52 min-h-[34px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs"
                        />
                      )}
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
                </>
              ) : (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-4 text-xs text-slate-600 dark:text-slate-400 flex items-center gap-2.5">
                  <Lock className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>
                    Full member directory, admin roster, and audit log history is reserved for the
                    root administrator account.
                  </span>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Support & Reports Moderation */}
          {activeTab === 'moderation' && (
            <div className="space-y-4">
              {!isBootstrappedAdmin ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-4 text-xs text-slate-600 dark:text-slate-400 flex items-center gap-2.5">
                  <Lock className="h-4 w-4 text-emerald-500 shrink-0" />
                  <span>
                    Organization-wide support inbox and safety report queue are reserved for the
                    root administrator account.
                  </span>
                </div>
              ) : (
                <>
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
                      ) : (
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
                                    {formatTimestamp(ticket.createdAt?.toMillis?.())}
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
                                      }
                                    }}
                                    className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500/50 inline-flex items-center gap-1.5 cursor-pointer"
                                  >
                                    <MessageSquare className="h-3.5 w-3.5 text-emerald-500" />
                                    <span>{editing ? 'Close' : 'Reply / Status'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleDeleteTicketRecord(ticket.id)}
                                    aria-label="Delete support ticket"
                                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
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
                                      Update Status &amp; Send Official Reply
                                    </label>
                                    <select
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
                                    {formatTimestamp(report.createdAt?.toMillis?.())}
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
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void deleteReport(report.id)}
                                    aria-label="Delete report entry"
                                    className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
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
                </>
              )}
            </div>
          )}

          {/* TAB 5: Health Check */}
          {activeTab === 'tools' && (
            <div className="space-y-4">
              {/* Interactive Demo AI Call Suite (Skype-style QA robot) */}
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <Bot className="h-4 w-4 text-emerald-500" />
                      Interactive Demo AI Test Call (Skype-Style QA Robot)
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

              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Automated Messaging &amp; Call Diagnostics
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Test database, text E2EE, voice note encryption, WebRTC voice/video loopback, and AI call pipeline.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runDiagnostics()}
                  className="min-h-[44px] px-4 rounded-xl bg-emerald-600 text-xs font-semibold text-white inline-flex items-center gap-2 hover:bg-emerald-500 disabled:opacity-50 shrink-0 cursor-pointer"
                >
                  <Activity className="h-4 w-4" />
                  Run Full QA Check
                </button>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]">
                <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Cloud Database Connection
                  </span>
                  <span className={`font-mono tabular-nums ${diagnostics.firestoreOk === false ? 'text-rose-500' : diagnostics.firestoreOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}`}>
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
                  <span className={`font-mono tabular-nums ${diagnostics.cryptoOk === false ? 'text-rose-500' : diagnostics.cryptoOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}`}>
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
                  <span className={`font-mono text-right ${diagnostics.voiceNoteE2eeOk === false ? 'text-amber-500' : diagnostics.voiceNoteE2eeOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}`}>
                    {diagnostics.voiceNoteDetail}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-emerald-500" />
                    Voice Call (WebRTC + Audio Hardware)
                  </span>
                  <span className={`font-mono text-right ${diagnostics.voiceCallOk === false ? 'text-rose-500' : diagnostics.voiceCallOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}`}>
                    {diagnostics.voiceCallDetail}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Video className="h-3.5 w-3.5 text-sky-500" />
                    Video Call (WebRTC Video + Camera)
                  </span>
                  <span className={`font-mono text-right ${diagnostics.videoCallOk === false ? 'text-rose-500' : diagnostics.videoCallOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}`}>
                    {diagnostics.videoCallDetail}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Bot className="h-3.5 w-3.5 text-emerald-500" />
                    AI Call Robot (Speech / Reply API)
                  </span>
                  <span className={`font-mono text-right ${diagnostics.aiDemoApiOk === false ? 'text-rose-500' : diagnostics.aiDemoApiOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}`}>
                    {diagnostics.aiDemoDetail}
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

          {/* TAB 6: Third-Party Service Providers */}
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
