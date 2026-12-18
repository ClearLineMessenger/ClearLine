import type { Timestamp } from 'firebase/firestore';

export type ThemePreference = 'dark' | 'light';
export type UserPresence = 'online' | 'away' | 'offline';
export type OnlineVisibility = 'everyone' | 'contacts' | 'except' | 'nobody' | 'specific';
export type OnlineShareMode = 'everyone' | 'same_as_last_seen';
export type ProfileVisibility = 'public' | 'private' | 'specific';
export type MessagePermission = 'everyone' | 'contacts' | 'followers';
export type CallPermission = 'everyone' | 'contacts' | 'nobody';
export type GroupInvitePermission = 'everyone' | 'contacts' | 'nobody';
export type StatusVisibility = 'everyone' | 'contacts' | 'specific' | 'nobody';

export type SocialLinkPlatform =
  | 'whatsapp'
  | 'signal'
  | 'telegram'
  | 'discord'
  | 'instagram'
  | 'x'
  | 'facebook'
  | 'youtube'
  | 'tiktok'
  | 'linkedin'
  | 'github'
  | 'snapchat'
  | 'website';

export interface SocialProfileLink {
  id: string;
  platform: SocialLinkPlatform;
  value: string;
  label?: string;
}

export const DEFAULT_CONTACT_LISTS = [
  'Family',
  'Friends',
  'Business',
  'Relatives',
  'Neighborhood',
] as const;

export interface RegistrationDraft {
  displayName?: string;
  username?: string;
  phoneNumber?: string;
  onlineVisibility?: OnlineVisibility;
  profileVisibility?: ProfileVisibility;
  allowSearchByUsername?: boolean;
  allowSearchByEmail?: boolean;
  allowSearchByPhone?: boolean;
  messagePermission?: MessagePermission;
  callPermission?: CallPermission;
  groupInvitePermission?: GroupInvitePermission;
  statusVisibility?: StatusVisibility;
  showSafetyNumberPublicly?: boolean;
}

export interface UserPrivateProfile {
  uid: string;
  email: string;
  displayName: string;
  username?: string;
  usernameChangeCount?: number;
  profileCreatedAtMs?: number;
  bio?: string;
  socialLinks?: SocialProfileLink[];
  statusMessage?: string;
  locale?: string;
  photoURL?: string;
  avatarDataUrl?: string;
  photoFrameId?: string;
  photoFrameExpiresAtMs?: number;
  coverDataUrl?: string;
  biometricEnabled: boolean;
  biometricCredentialId?: string;
  pushEnabled: boolean;
  typingIndicatorsEnabled?: boolean;
  readReceiptsEnabled?: boolean;
  phoneNumber?: string;
  onlineVisibility?: OnlineVisibility;
  onlineVisibleUids?: string[];
  onlineExceptUids?: string[];
  onlineShareMode?: OnlineShareMode;
  profileVisibility?: ProfileVisibility;
  profileVisibleUids?: string[];
  allowSearchByUsername?: boolean;
  allowSearchByEmail?: boolean;
  allowSearchByPhone?: boolean;
  messagePermission?: MessagePermission;
  callPermission?: CallPermission;
  groupInvitePermission?: GroupInvitePermission;
  statusVisibility?: StatusVisibility;
  statusVisibleUids?: string[];
  showSafetyNumberPublicly?: boolean;
  profileViewsEnabled?: boolean;
  notifyOnFollow?: boolean;
  notifyOnOnline?: boolean;
  notifyOnOffline?: boolean;
  notifySubscribedContent?: boolean;
  notifyOnProfileView?: boolean;
  watchedPresenceUids?: string[];
  archivedChatIds?: string[];
  customContactLists?: string[];
  themePreference: ThemePreference;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface UserDirectoryEntry {
  uid: string;
  displayName: string;
  username?: string;
  usernameChangeCount?: number;
  profileCreatedAtMs?: number;
  bio?: string;
  socialLinks?: SocialProfileLink[];
  statusMessage?: string;
  photoURL?: string;
  avatarDataUrl?: string;
  photoFrameId?: string;
  photoFrameExpiresAtMs?: number;
  coverDataUrl?: string;
  publicKeyJwk: JsonWebKey;
  safetyFingerprint: string;
  presence: UserPresence;
  onlineVisibility?: OnlineVisibility;
  onlineVisibleUids?: string[];
  onlineExceptUids?: string[];
  onlineShareMode?: OnlineShareMode;
  profileVisibility?: ProfileVisibility;
  profileVisibleUids?: string[];
  allowSearchByUsername?: boolean;
  allowSearchByEmail?: boolean;
  allowSearchByPhone?: boolean;
  messagePermission?: MessagePermission;
  callPermission?: CallPermission;
  groupInvitePermission?: GroupInvitePermission;
  statusVisibility?: StatusVisibility;
  statusVisibleUids?: string[];
  showSafetyNumberPublicly?: boolean;
  profileViewsEnabled?: boolean;
  verifiedBadge?: boolean;
  accountStatus?: AccountModerationStatus;
  moderationNote?: string;
  updatedAt: Timestamp;
}

export interface ProfileViewRecord {
  id: string;
  targetUid: string;
  viewerUid: string;
  viewerName: string;
  viewerUsername?: string;
  viewerPhotoRef?: string;
  viewCount: number;
  viewedAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type AccountModerationStatus = 'active' | 'restricted' | 'suspended';

export interface FollowEdge {
  id: string;
  followerUid: string;
  targetUid: string;
  followerName: string;
  targetName: string;
  subscribed: boolean;
  isPublic: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserContact {
  id: string;
  ownerId: string;
  contactUid: string;
  displayName: string;
  safetyFingerprint: string;
  phoneNumber?: string;
  listTags?: string[];
  verified: boolean;
  addedAt: Timestamp;
}

export interface PhoneContact {
  id: string;
  ownerId: string;
  name: string;
  phoneNumber: string;
  phoneHash: string;
  matchedUid?: string;
  listTags?: string[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type ChatType = 'direct' | 'group' | 'self';

export interface ChatRoom {
  id: string;
  type: ChatType;
  title: string;
  createdBy: string;
  memberUids: string[];
  disappearingTimerSec?: number;
  lastMessageCiphertext?: string;
  lastMessageIv?: string;
  lastMessageSenderId?: string;
  lastMessageDeliveredTo?: string[];
  lastMessageReadBy?: string[];
  lastMessageAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ChatMember {
  id: string;
  uid: string;
  displayName: string;
  role: 'admin' | 'member';
  memberUids: string[];
  wrappedRoomKeyCiphertext: string;
  wrappedRoomKeyIv: string;
  senderPublicKeyJwk: JsonWebKey;
  recipientPublicKeyFingerprint?: string;
  joinedAt: Timestamp;
}

export type TypingActivity = 'typing' | 'recording';

export interface TypingIndicatorDoc {
  id: string;
  uid: string;
  displayName: string;
  memberUids: string[];
  isTyping: boolean;
  activity?: TypingActivity;
  updatedAt: Timestamp | null;
}

export type MessageKind = 'text' | 'image' | 'audio' | 'file';

export interface EncryptedMessageDoc {
  id: string;
  senderId: string;
  senderName: string;
  memberUids: string[];
  kind: MessageKind;
  ciphertext: string;
  iv: string;
  mediaMimeType?: string;
  mediaName?: string;
  mediaSize?: number;
  chunkCount?: number;
  replyToId?: string;
  clientMessageId: string;
  reactions?: Record<string, string[]>;
  deliveredTo?: string[];
  readBy?: string[];
  editCount?: number;
  lastEditedAtMs?: number;
  expiresAtMs?: number;
  createdAt: Timestamp | null;
}

export interface EncryptedMediaChunk {
  index: number;
  ciphertext: string;
  iv: string;
}

export interface StickerMessageMeta {
  id: string;
  packId: string;
  label: string;
}

export interface GifMessageMeta {
  id: string;
  title: string;
  category: string;
  caption?: string;
  palette?: string;
}

export interface DecryptedPayload {
  text: string;
  mediaDataUrl?: string;
  forwarded?: boolean;
  sticker?: StickerMessageMeta;
  gif?: GifMessageMeta;
  clientCreatedAtMs?: number;
  mediaDurationSec?: number;
  mediaWidth?: number;
  mediaHeight?: number;
  videoPosterDataUrl?: string;
  waveform?: number[];
}

export interface DecryptedMessage {
  id: string;
  clientMessageId: string;
  senderId: string;
  senderName: string;
  kind: MessageKind;
  text: string;
  mediaDataUrl?: string;
  mediaMimeType?: string;
  mediaName?: string;
  mediaSize?: number;
  mediaDurationSec?: number;
  mediaWidth?: number;
  mediaHeight?: number;
  videoPosterDataUrl?: string;
  waveform?: number[];
  chunkCount?: number;
  replyToId?: string;
  forwarded?: boolean;
  sticker?: StickerMessageMeta;
  gif?: GifMessageMeta;
  reactions?: Record<string, string[]>;
  deliveredTo?: string[];
  readBy?: string[];
  editCount?: number;
  lastEditedAtMs?: number;
  expiresAtMs?: number;
  createdAtMs: number;
  status: 'queued' | 'sent' | 'failed';
  errorMessage?: string;
  decryptionError?: boolean;
}

export interface ArchivedMessage {
  id: string;
  ownerId: string;
  chatId: string;
  chatTitle: string;
  messageId: string;
  senderName: string;
  kind: MessageKind;
  text: string;
  mediaName?: string;
  originalCreatedAtMs: number;
  archivedAt: Timestamp | null;
}

export type CallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed';
export type CallMode = 'voice' | 'video';

export interface VoiceCallSession {
  id: string;
  chatId: string;
  callerId: string;
  callerName: string;
  memberUids: string[];
  status: CallStatus;
  callMode?: CallMode;
  offerSdp?: string;
  answerSdp?: string;
  startedAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CallLogEntry {
  id: string;
  chatId: string;
  peerUid?: string;
  peerName: string;
  peerAvatarDataUrl?: string;
  callMode: CallMode;
  direction: 'outgoing' | 'incoming' | 'missed';
  startedAtMs: number;
}

export type ChatWallpaperPatternId =
  | 'default'
  | 'whatsapp-doodle'
  | 'signal-topo'
  | 'emerald-grid'
  | 'signal-dots'
  | 'midnight-waves'
  | 'botanical-mist'
  | 'dune-horizon'
  | 'ocean-abyss'
  | 'custom';

export type ChatBubbleStyle = 'default' | 'compact' | 'classic';

export interface ChatCustomization {
  id: string;
  ownerId: string;
  chatId: string;
  patternId: ChatWallpaperPatternId;
  customImageDataUrl?: string;
  dimOpacity: number;
  bubbleStyle?: ChatBubbleStyle;
  clearedAtMs?: number;
  muted?: boolean;
  pinned?: boolean;
  updatedAt: Timestamp | null;
}

export type LiveLocationPrecisionMode = 'exact' | 'city';
export type LiveLocationTransportMode = 'stationary' | 'walking' | 'driving' | 'transit';
export type LiveLocationStatus = 'active' | 'paused' | 'stopped';

export interface LiveLocationShare {
  id: string;
  chatId: string;
  uid: string;
  displayName: string;
  memberUids: string[];
  lat: number;
  lng: number;
  accuracyMeters?: number;
  headingDeg?: number;
  speedKmh?: number;
  label?: string;
  precisionMode: LiveLocationPrecisionMode;
  transportMode: LiveLocationTransportMode;
  durationMinutes: number;
  updatesCount: number;
  status: LiveLocationStatus;
  startedAtMs: number;
  expiresAtMs: number;
  lastPingAtMs: number;
  updatedAt: Timestamp | null;
}

export interface EditHistoryEntry {
  text: string;
  editedAtMs: number;
}

export interface OfflineOutboxItem {
  id: string;
  chatId: string;
  clientMessageId: string;
  senderId: string;
  senderName: string;
  memberUids: string[];
  kind: MessageKind;
  ciphertext: string;
  iv: string;
  previewCiphertext: string;
  previewIv: string;
  mediaMimeType?: string;
  mediaName?: string;
  mediaSize?: number;
  chunkCount?: number;
  encryptedChunks?: EncryptedMediaChunk[];
  replyToId?: string;
  forwarded?: boolean;
  sticker?: StickerMessageMeta;
  gif?: GifMessageMeta;
  localTextPreview: string;
  localMediaDataUrl?: string;
  localVideoPosterDataUrl?: string;
  localMediaDurationSec?: number;
  localMediaWidth?: number;
  localMediaHeight?: number;
  localWaveform?: number[];
  expiresAtMs?: number;
  createdAtMs: number;
}

export interface WorkspaceSettings {
  allowVoiceCalls: boolean;
  allowVideoCalls?: boolean;
  allowMediaSharing: boolean;
  allowStatuses?: boolean;
  allowVoiceNotes?: boolean;
  allowStickersAndReactions?: boolean;
  allowLocationSharing?: boolean;
  allowTypingIndicators: boolean;
  requireBiometricPolicy: boolean;
  maintenanceMode: boolean;
  maintenanceNotice?: string;
  maxGroupMembers: number;
  latestVersion: string;
  updatedBy: string;
  updatedAt: Timestamp | null;
}

export type AnnouncementCategory = 'feature' | 'security' | 'maintenance';

export interface SystemAnnouncement {
  id: string;
  title: string;
  version: string;
  category: AnnouncementCategory;
  summary: string;
  published: boolean;
  authorId: string;
  createdAt: Timestamp | null;
}

export type AdminRole = 'super_admin' | 'moderator' | 'support' | 'operator';

export interface AdminRecord {
  id: string;
  uid: string;
  displayName: string;
  grantedBy: string;
  role?: AdminRole;
  teamTitle?: string;
  createdAt: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AdminAuditLog {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  detail: string;
  createdAt: Timestamp | null;
}

export type StatusPostKind = 'text' | 'image' | 'video';
export type StatusDurationHours = 24 | 48 | 72 | 96 | 120 | 144 | 168;
export type StatusAudienceType = 'everyone' | 'contacts' | 'friends' | 'family' | 'specific';
export type StatusFontStyle = 'sans' | 'serif' | 'mono';

export interface StatusPost {
  id: string;
  authorId: string;
  authorName: string;
  authorPhotoURL?: string;
  authorUsername?: string;
  kind: StatusPostKind;
  text?: string;
  bgStyle?: string;
  fontStyle?: StatusFontStyle;
  locationLabel?: string;
  audienceType?: StatusAudienceType;
  allowedUids?: string[];
  imageDataUrl?: string;
  videoMimeType?: string;
  videoChunkCount?: number;
  videoDurationSec?: number;
  durationHours: StatusDurationHours;
  active?: boolean;
  reactions?: Record<string, string[]>;
  viewedBy?: string[];
  createdAt: Timestamp | null;
  expiresAt: Timestamp | null;
}

export interface StatusVideoChunk {
  id: string;
  authorId: string;
  index: number;
  data: string;
}

export type PageVisibility = 'public' | 'private';

export const PAGE_CATEGORIES = [
  'Community',
  'Creator',
  'Tech',
  'Business',
  'News',
  'Education',
  'Lifestyle',
  'Support',
] as const;

export interface CommunityPage {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  handle?: string;
  category: string;
  description?: string;
  rules?: string;
  welcomeNote?: string;
  location?: string;
  website?: string;
  tags?: string[];
  visibility: PageVisibility;
  coverDataUrl?: string;
  avatarDataUrl?: string;
  allowReactions: boolean;
  allowComments: boolean;
  allowMemberPosts: boolean;
  allowPolls?: boolean;
  allowEvents?: boolean;
  requirePostApproval?: boolean;
  slowModeSec: number;
  memberUids: string[];
  followersCount: number;
  postsCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PageFollower {
  id: string;
  pageId: string;
  pageOwnerId: string;
  isPublic: boolean;
  uid: string;
  displayName: string;
  role: 'owner' | 'moderator' | 'subscriber';
  subscribed: boolean;
  status: 'active' | 'pending';
  joinedAt: Timestamp | null;
}

export type CommunityItemKind = 'text' | 'image' | 'poll' | 'event';

export interface PagePost {
  id: string;
  pageId: string;
  pageOwnerId: string;
  isPublic: boolean;
  pageMemberUids: string[];
  authorId: string;
  authorName: string;
  kind: CommunityItemKind;
  text: string;
  imageDataUrl?: string;
  topicTag?: string;
  replyToId?: string;
  replyToAuthor?: string;
  replyToSnippet?: string;
  pollQuestion?: string;
  pollOptions?: string[];
  pollVotes?: Record<string, string[]>;
  pollMultiple?: boolean;
  eventTitle?: string;
  eventDateMs?: number;
  eventLocation?: string;
  eventRsvps?: Record<string, string[]>;
  commentsCount?: number;
  pinned: boolean;
  reactions?: Record<string, string[]>;
  editCount?: number;
  lastEditedAtMs?: number;
  editHistory?: EditHistoryEntry[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type GroupVisibility = 'public' | 'private';
export type GroupJoinPolicy = 'open' | 'approval' | 'invite_only';

export const GROUP_CATEGORIES = [
  'General',
  'Friends',
  'Family',
  'Business',
  'Neighborhood',
  'Tech',
  'Gaming',
  'Study',
] as const;

export interface CommunityGroup {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  category: string;
  description?: string;
  rules?: string;
  welcomeNote?: string;
  location?: string;
  tags?: string[];
  inviteCode?: string;
  visibility: GroupVisibility;
  joinPolicy: GroupJoinPolicy;
  coverDataUrl?: string;
  avatarDataUrl?: string;
  slowModeSec: number;
  maxMembers: number;
  allowMediaSharing: boolean;
  allowReactions: boolean;
  allowComments?: boolean;
  allowMemberInvites: boolean;
  allowPolls?: boolean;
  allowEvents?: boolean;
  linkedChatId?: string;
  memberUids: string[];
  membersCount: number;
  messagesCount: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface CommunityGroupMember {
  id: string;
  groupId: string;
  groupOwnerId: string;
  isPublic: boolean;
  uid: string;
  displayName: string;
  role: 'owner' | 'admin' | 'member';
  status: 'active' | 'pending';
  joinedAt: Timestamp | null;
}

export interface CommunityGroupMessage {
  id: string;
  groupId: string;
  groupOwnerId: string;
  isPublic: boolean;
  groupMemberUids: string[];
  senderId: string;
  senderName: string;
  kind: CommunityItemKind;
  text: string;
  imageDataUrl?: string;
  topicTag?: string;
  replyToId?: string;
  replyToAuthor?: string;
  replyToSnippet?: string;
  pollQuestion?: string;
  pollOptions?: string[];
  pollVotes?: Record<string, string[]>;
  pollMultiple?: boolean;
  eventTitle?: string;
  eventDateMs?: number;
  eventLocation?: string;
  eventRsvps?: Record<string, string[]>;
  commentsCount?: number;
  pinned: boolean;
  reactions?: Record<string, string[]>;
  editCount?: number;
  lastEditedAtMs?: number;
  editHistory?: EditHistoryEntry[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface CommunityComment {
  id: string;
  parentId: string;
  targetId: string;
  communityOwnerId: string;
  isPublic: boolean;
  communityMemberUids: string[];
  authorId: string;
  authorName: string;
  text: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type ScheduledMessageStatus = 'pending' | 'processing' | 'sent' | 'cancelled' | 'failed';

export interface ScheduledMessage {
  id: string;
  ownerId: string;
  ownerName: string;
  chatId: string;
  chatTitle: string;
  memberUids: string[];
  kind: MessageKind;
  ciphertext: string;
  iv: string;
  previewCiphertext: string;
  previewIv: string;
  mediaMimeType?: string;
  mediaName?: string;
  mediaSize?: number;
  replyToId?: string;
  clientMessageId: string;
  scheduledForMs: number;
  scheduledFor: Timestamp | null;
  status: ScheduledMessageStatus;
  errorMessage?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  sentAt?: Timestamp | null;
}

export type GlobalFeedAudience =
  | 'public'
  | 'followers'
  | 'subscribers'
  | 'friends'
  | 'family'
  | 'custom_list'
  | 'specific';

export type GlobalFeedCategory =
  | 'General'
  | 'Local Update'
  | 'Event'
  | 'Question'
  | 'Marketplace'
  | 'Safety Alert';

export interface GlobalFeedPost {
  id: string;
  authorId: string;
  authorName: string;
  authorUsername?: string;
  authorPhotoURL?: string;
  text: string;
  imageDataUrl?: string;
  locationLabel?: string;
  locationLat?: number;
  locationLng?: number;
  category?: GlobalFeedCategory | string;
  audienceType: GlobalFeedAudience;
  customListName?: string;
  allowedUids: string[];
  allowReactions: boolean;
  allowComments?: boolean;
  pinned?: boolean;
  reactions?: Record<string, string[]>;
  editCount?: number;
  lastEditedAtMs?: number;
  editHistory?: EditHistoryEntry[];
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface GlobalFeedComment {
  id: string;
  postId: string;
  postAuthorId: string;
  postAudienceType: GlobalFeedAudience;
  postAllowedUids: string[];
  authorId: string;
  authorName: string;
  authorUsername?: string;
  authorPhotoURL?: string;
  text: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type SupportTicketType =
  | 'question'
  | 'feedback'
  | 'feature_request'
  | 'bug_report'
  | 'general';

export type SupportTicketCategory =
  | 'Messaging & E2EE'
  | 'Voice & Video Calls'
  | 'Global Feed & GPS'
  | 'Status Stories'
  | 'Pages & Groups'
  | 'Privacy & Safety'
  | 'Account & Sync'
  | 'Other';

export type SupportTicketPriority = 'low' | 'normal' | 'high';

export type SupportTicketStatus =
  | 'open'
  | 'in_review'
  | 'answered'
  | 'planned'
  | 'resolved'
  | 'closed';

export interface SupportTicket {
  id: string;
  authorId: string;
  authorName: string;
  authorEmail?: string;
  type: SupportTicketType;
  category: SupportTicketCategory;
  subject: string;
  message: string;
  priority: SupportTicketPriority;
  status: SupportTicketStatus;
  diagnosticsNote?: string;
  adminReply?: string;
  adminRepliedBy?: string;
  adminRepliedAt?: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type ReportTargetType =
  | 'post'
  | 'user'
  | 'page'
  | 'page_post'
  | 'group'
  | 'group_message'
  | 'status'
  | 'message';

export type ReportReason =
  | 'spam'
  | 'harassment'
  | 'hate_or_abuse'
  | 'misinformation'
  | 'impersonation'
  | 'scam'
  | 'inappropriate'
  | 'privacy_violation'
  | 'other';

export type ReportStatus = 'pending' | 'reviewing' | 'action_taken' | 'dismissed';

export interface ContentReport {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: ReportTargetType;
  targetId: string;
  parentId?: string;
  targetTitle: string;
  targetOwnerId?: string;
  targetOwnerName?: string;
  reason: ReportReason;
  details?: string;
  status: ReportStatus;
  adminNote?: string;
  reviewedBy?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ReportTargetInput {
  targetType: ReportTargetType;
  targetId: string;
  parentId?: string;
  targetTitle: string;
  targetOwnerId?: string;
  targetOwnerName?: string;
  hideTargetType?: HiddenContentTargetType;
}

export interface BlockedUser {
  id: string;
  ownerId: string;
  blockedUid: string;
  blockedName: string;
  blockedUsername?: string;
  reason?: string;
  createdAt: Timestamp | null;
}

export type HideDurationMode = '1h' | '24h' | '7d' | '30d' | 'custom' | 'forever';

export type HiddenContentTargetType = 'post' | 'page_post' | 'group_message' | 'status';

export interface HiddenContentItem {
  id: string;
  ownerId: string;
  targetType: HiddenContentTargetType;
  targetId: string;
  parentId?: string;
  authorId?: string;
  authorName?: string;
  previewText?: string;
  durationMode: HideDurationMode;
  hiddenUntilMs: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserKeyBackup {
  id: string;
  ownerId: string;
  algorithm: 'AES-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  iv: string;
  wrappedKeyCiphertext: string;
  publicKeyJwk: JsonWebKey;
  safetyFingerprint: string;
  hint?: string;
  createdAt?: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PushDeviceSubscription {
  id: string;
  ownerId: string;
  deviceId: string;
  endpoint: string;
  p256dh?: string;
  auth?: string;
  permission: NotificationPermission;
  userAgent: string;
  createdAt?: Timestamp | null;
  updatedAt: Timestamp | null;
}


