import type { AdminRole, AccountModerationStatus } from '../types/chat';

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: 'Super Admin',
  moderator: 'Content Moderator',
  support: 'Support Specialist',
  operator: 'Operations Lead',
};

export const ADMIN_ROLE_DESCRIPTIONS: Record<AdminRole, string> = {
  super_admin: 'Full workspace controls, team grants, moderation, and service configuration',
  moderator: 'Content moderation, safety reports, status & feed enforcement, and user reviews',
  support: 'Support inbox replies, ticket triage, announcements, and QA health diagnostics',
  operator: 'Policy toggles, maintenance controls, group limits, and provider setup',
};

export const ACCOUNT_STATUS_LABELS: Record<AccountModerationStatus, string> = {
  active: 'Active',
  restricted: 'Restricted',
  suspended: 'Suspended',
};

export interface WorkspacePolicyValues {
  allowVoiceCalls: boolean;
  allowVideoCalls: boolean;
  allowMediaSharing: boolean;
  allowStatuses: boolean;
  allowVoiceNotes: boolean;
  allowStickersAndReactions: boolean;
  allowLocationSharing: boolean;
  allowTypingIndicators: boolean;
  requireBiometricPolicy: boolean;
  maintenanceMode: boolean;
  maintenanceNotice: string;
  maxGroupMembers: number;
  latestVersion: string;
}

export interface WorkspacePreset {
  id: 'standard' | 'strict_privacy' | 'maintenance_pause';
  label: string;
  description: string;
  apply: (currentVersion: string) => WorkspacePolicyValues;
}

export const WORKSPACE_POLICY_PRESETS: WorkspacePreset[] = [
  {
    id: 'standard',
    label: 'Full Collaboration',
    description: 'Enable voice/video calls, media, voice notes, stories, stickers, and live GPS',
    apply: (currentVersion) => ({
      allowVoiceCalls: true,
      allowVideoCalls: true,
      allowMediaSharing: true,
      allowStatuses: true,
      allowVoiceNotes: true,
      allowStickersAndReactions: true,
      allowLocationSharing: true,
      allowTypingIndicators: true,
      requireBiometricPolicy: false,
      maintenanceMode: false,
      maintenanceNotice: '',
      maxGroupMembers: 25,
      latestVersion: currentVersion || '2.4.0',
    }),
  },
  {
    id: 'strict_privacy',
    label: 'Strict Privacy',
    description: 'Require app lock reminder, disable typing/location sharing, keep E2EE messaging & calls',
    apply: (currentVersion) => ({
      allowVoiceCalls: true,
      allowVideoCalls: true,
      allowMediaSharing: true,
      allowStatuses: true,
      allowVoiceNotes: true,
      allowStickersAndReactions: true,
      allowLocationSharing: false,
      allowTypingIndicators: false,
      requireBiometricPolicy: true,
      maintenanceMode: false,
      maintenanceNotice: '',
      maxGroupMembers: 15,
      latestVersion: currentVersion || '2.4.0',
    }),
  },
  {
    id: 'maintenance_pause',
    label: 'Maintenance Pause',
    description: 'Pause outbound non-admin messages with an active maintenance banner',
    apply: (currentVersion) => ({
      allowVoiceCalls: false,
      allowVideoCalls: false,
      allowMediaSharing: false,
      allowStatuses: false,
      allowVoiceNotes: false,
      allowStickersAndReactions: true,
      allowLocationSharing: false,
      allowTypingIndicators: false,
      requireBiometricPolicy: true,
      maintenanceMode: true,
      maintenanceNotice: 'Scheduled encryption maintenance in progress. Messaging will resume shortly.',
      maxGroupMembers: 25,
      latestVersion: currentVersion || '2.4.0',
    }),
  },
];

export const TICKET_CANNED_REPLIES: Array<{ label: string; status: 'in_review' | 'answered' | 'planned' | 'resolved'; text: string }> = [
  {
    label: 'Investigating',
    status: 'in_review',
    text: 'Thanks for reaching out to the ClearLine team. We have picked up your request and are investigating this now.',
  },
  {
    label: 'Resolved — Refresh',
    status: 'resolved',
    text: 'This issue has been resolved. Please refresh ClearLine to pick up the latest update and let us know if anything remains.',
  },
  {
    label: 'Added to Roadmap',
    status: 'planned',
    text: 'Thank you for the suggestion! We have logged this on the ClearLine roadmap for an upcoming release.',
  },
  {
    label: 'Need More Details',
    status: 'answered',
    text: 'Could you share the device/browser you are using and any exact steps to reproduce so our team can verify this quickly?',
  },
];

export const ANNOUNCEMENT_TEMPLATES: Array<{
  label: string;
  category: 'feature' | 'security' | 'maintenance';
  title: string;
  summary: string;
}> = [
  {
    label: 'Feature Release',
    category: 'feature',
    title: 'New Messaging & Call Enhancements',
    summary: 'Improved voice and video call reliability, smoother status stories, and faster real-time presence updates across devices.',
  },
  {
    label: 'Security Advisory',
    category: 'security',
    title: 'Key Backup & Privacy Checkup',
    summary: 'Recommended: verify your safety fingerprint and back up your E2EE identity key in Settings for seamless multi-device recovery.',
  },
  {
    label: 'Maintenance Notice',
    category: 'maintenance',
    title: 'Scheduled Infrastructure Upgrade',
    summary: 'Brief signaling and database maintenance window scheduled. Existing encrypted chats remain safe and intact.',
  },
];

export function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildCsvDocument(headers: string[], rows: Array<Array<unknown>>): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  return [headerLine, ...dataLines].join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
