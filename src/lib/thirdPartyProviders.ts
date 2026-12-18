import { sanitizeSafeExternalUrl } from './urlSafety';

export type ProviderCategory =
  | 'video_call'
  | 'voice_call'
  | 'instant_messaging'
  | 'notification_alerts'
  | 'mobile_sms_verification'
  | 'data_store';

export type ProviderStatus = 'unconfigured' | 'planned' | 'standby' | 'active' | 'disabled';

export interface ProviderCatalogEntry {
  id: string;
  name: string;
  category: ProviderCategory;
  websiteUrl: string;
  docsUrl: string;
  summary: string;
  highlights: string[];
  recommendedEnvVars: string[];
  isCustom?: boolean;
}

export interface SavedProviderConfig {
  providerId: string;
  status: Exclude<ProviderStatus, 'unconfigured'>;
  isPrimary: boolean;
  customName?: string;
  category: ProviderCategory;
  websiteUrl: string;
  docsUrl?: string;
  apiEndpoint?: string;
  publicAppId?: string;
  region?: string;
  envVars: string[];
  adminNotes?: string;
  updatedAt: string;
  isCustom?: boolean;
}

export interface AdminProviderRegistryState {
  configs: Record<string, SavedProviderConfig>;
  customProviders: ProviderCatalogEntry[];
}

export const PROVIDER_CATEGORY_META: Record<
  ProviderCategory,
  {
    label: string;
    shortLabel: string;
    description: string;
  }
> = {
  video_call: {
    label: 'Video Call Providers',
    shortLabel: 'Video Call',
    description: 'WebRTC & SFU platforms for 1:1 HD video, group rooms, and screen sharing.',
  },
  voice_call: {
    label: 'Voice Call Providers',
    shortLabel: 'Voice Call',
    description: 'Programmable VoIP, SIP trunking, TURN relays, and low-latency audio APIs.',
  },
  instant_messaging: {
    label: 'Instant Messaging Providers',
    shortLabel: 'Messaging',
    description: 'Real-time chat SDKs, pub/sub channels, presence, and message delivery APIs.',
  },
  notification_alerts: {
    label: 'Notification Alerts Providers',
    shortLabel: 'Notifications',
    description: 'Web Push, mobile push (FCM/APNs), and multi-channel alert orchestration.',
  },
  mobile_sms_verification: {
    label: 'Mobile Number & SMS Verification',
    shortLabel: 'Mobile & SMS OTP',
    description: 'Phone OTP verification, SMS gateways, carrier lookup, and 2FA APIs.',
  },
  data_store: {
    label: 'Data Store Service Providers',
    shortLabel: 'Data Store',
    description: 'Managed NoSQL/SQL databases, real-time sync stores, Redis, and object storage.',
  },
};

export const PROVIDER_CATEGORIES: ProviderCategory[] = [
  'video_call',
  'voice_call',
  'instant_messaging',
  'notification_alerts',
  'mobile_sms_verification',
  'data_store',
];

export const FAMOUS_THIRD_PARTY_PROVIDERS: ProviderCatalogEntry[] = [
  // 1. Video Call Providers
  {
    id: 'agora-video',
    name: 'Agora Video',
    category: 'video_call',
    websiteUrl: 'https://www.agora.io',
    docsUrl: 'https://docs.agora.io/en/video-calling/overview/product-overview',
    summary: 'Ultra-low-latency SD-RTN global video calling, live streaming, and spatial audio SDK.',
    highlights: ['HD Group Video', 'Global SD-RTN', 'Screen Share & Recording'],
    recommendedEnvVars: ['AGORA_APP_ID', 'AGORA_APP_CERTIFICATE'],
  },
  {
    id: 'daily-co',
    name: 'Daily.co',
    category: 'video_call',
    websiteUrl: 'https://www.daily.co',
    docsUrl: 'https://docs.daily.co/',
    summary: 'Developer-friendly WebRTC video & audio rooms with prebuilt UI and custom SFU APIs.',
    highlights: ['Prebuilt & Custom SDK', 'Cloud Recording', 'AI Transcription Ready'],
    recommendedEnvVars: ['DAILY_API_KEY', 'DAILY_DOMAIN'],
  },
  {
    id: 'livekit-video',
    name: 'LiveKit',
    category: 'video_call',
    websiteUrl: 'https://livekit.io',
    docsUrl: 'https://docs.livekit.io/',
    summary: 'Open-source WebRTC SFU cloud for real-time video, voice, and multimodal AI agents.',
    highlights: ['Open-Source SFU', 'E2EE Frames Support', 'AI Agent SDK'],
    recommendedEnvVars: ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET'],
  },
  {
    id: 'twilio-video',
    name: 'Twilio Video',
    category: 'video_call',
    websiteUrl: 'https://www.twilio.com',
    docsUrl: 'https://www.twilio.com/docs/video',
    summary: 'Enterprise WebRTC video rooms with global media servers and network quality APIs.',
    highlights: ['Global Media Regions', 'Adaptive Simulcast', 'Compositions API'],
    recommendedEnvVars: ['TWILIO_ACCOUNT_SID', 'TWILIO_API_KEY_SID', 'TWILIO_API_KEY_SECRET'],
  },
  {
    id: 'vonage-video',
    name: 'Vonage Video API (OpenTok)',
    category: 'video_call',
    websiteUrl: 'https://www.vonage.com',
    docsUrl: 'https://developer.vonage.com/en/video/overview',
    summary: 'Mature WebRTC video platform (formerly TokBox) with encryption and archive mixing.',
    highlights: ['AES-256 Media Encryption', 'SIP Interconnect', 'Multiparty Rooms'],
    recommendedEnvVars: ['VONAGE_VIDEO_API_KEY', 'VONAGE_VIDEO_API_SECRET'],
  },
  {
    id: 'zoom-video-sdk',
    name: 'Zoom Video SDK',
    category: 'video_call',
    websiteUrl: 'https://developers.zoom.us',
    docsUrl: 'https://developers.zoom.us/docs/video-sdk/',
    summary: 'Embed Zoom’s HD video, audio, and noise cancellation engine inside custom apps.',
    highlights: ['1080p HD Video', 'Background Noise Suppression', 'Cloud Recording'],
    recommendedEnvVars: ['ZOOM_SDK_KEY', 'ZOOM_SDK_SECRET'],
  },
  {
    id: '100ms',
    name: '100ms',
    category: 'video_call',
    websiteUrl: 'https://www.100ms.live',
    docsUrl: 'https://www.100ms.live/docs/',
    summary: 'Live video conferencing and interactive room SDK with role-based permissions.',
    highlights: ['Role Templates', 'HLS Streaming', 'Web & Mobile SDKs'],
    recommendedEnvVars: ['HMS_ACCESS_KEY', 'HMS_APP_SECRET', 'HMS_TEMPLATE_ID'],
  },
  {
    id: 'zegocloud',
    name: 'ZEGOCLOUD',
    category: 'video_call',
    websiteUrl: 'https://www.zegocloud.com',
    docsUrl: 'https://www.zegocloud.com/docs',
    summary: 'Global real-time video call, UIKit, and call invitation SDK for web and mobile.',
    highlights: ['CallKit / UIKit', 'Beauty Filters', 'Low-Bandwidth Mode'],
    recommendedEnvVars: ['ZEGO_APP_ID', 'ZEGO_SERVER_SECRET'],
  },
  {
    id: 'stream-video',
    name: 'Stream Video',
    category: 'video_call',
    websiteUrl: 'https://getstream.io',
    docsUrl: 'https://getstream.io/video/docs/',
    summary: 'Edge-routed WebRTC calling and livestreaming SDK built for React and mobile.',
    highlights: ['Edge Network', 'Ringing & Call State', 'React Native & Web'],
    recommendedEnvVars: ['STREAM_API_KEY', 'STREAM_API_SECRET'],
  },
  {
    id: 'dyte',
    name: 'Dyte',
    category: 'video_call',
    websiteUrl: 'https://dyte.io',
    docsUrl: 'https://docs.dyte.io/',
    summary: 'Modular WebRTC video & audio SDK with collaborative plugins and recording.',
    highlights: ['UI Components', 'Collaborative Plugins', 'Webhooks'],
    recommendedEnvVars: ['DYTE_ORG_ID', 'DYTE_API_KEY'],
  },
  {
    id: 'jitsi-jaas',
    name: 'Jitsi as a Service (8x8 JaaS)',
    category: 'video_call',
    websiteUrl: 'https://jaas.8x8.vc',
    docsUrl: 'https://developer.8x8.com/jaas/docs/jaas-onboarding',
    summary: 'Hosted Jitsi Meet video infrastructure with JWT auth and E2EE room support.',
    highlights: ['E2EE Meetings', 'JWT Auth', 'Open-Source Core'],
    recommendedEnvVars: ['JAAS_APP_ID', 'JAAS_API_KEY_ID', 'JAAS_PRIVATE_KEY'],
  },
  {
    id: 'cloudflare-calls',
    name: 'Cloudflare Calls',
    category: 'video_call',
    websiteUrl: 'https://www.cloudflare.com',
    docsUrl: 'https://developers.cloudflare.com/calls/',
    summary: 'Serverless anycast WebRTC SFU & TURN service running on Cloudflare’s global edge.',
    highlights: ['Anycast Edge SFU', 'Built-in TURN', 'Pay-per-GB'],
    recommendedEnvVars: ['CLOUDFLARE_CALLS_APP_ID', 'CLOUDFLARE_CALLS_APP_SECRET'],
  },
  {
    id: 'metered-video',
    name: 'Metered Video & Global TURN',
    category: 'video_call',
    websiteUrl: 'https://www.metered.ca',
    docsUrl: 'https://www.metered.ca/docs/',
    summary: 'WebRTC video SDK plus global TURN/STUN relay servers for strict NAT traversal.',
    highlights: ['Global TURN Relay', 'Port 443 Fallback', 'Drop-in WebRTC'],
    recommendedEnvVars: ['TURN_URLS', 'TURN_USERNAME', 'TURN_CREDENTIAL', 'METERED_APP_NAME', 'METERED_API_KEY'],
  },

  // 2. Voice Call Providers
  {
    id: 'twilio-voice',
    name: 'Twilio Voice',
    category: 'voice_call',
    websiteUrl: 'https://www.twilio.com',
    docsUrl: 'https://www.twilio.com/docs/voice',
    summary: 'Global programmable voice, WebRTC browser-to-phone calling, SIP, and call recording.',
    highlights: ['Browser & PSTN Calling', 'SIP Trunking', 'Call Masking'],
    recommendedEnvVars: ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_VOICE_APP_SID'],
  },
  {
    id: 'agora-voice',
    name: 'Agora Voice',
    category: 'voice_call',
    websiteUrl: 'https://www.agora.io',
    docsUrl: 'https://docs.agora.io/en/voice-calling/overview/product-overview',
    summary: '48kHz HD voice calling with AI noise suppression and global packet loss recovery.',
    highlights: ['48kHz Super-Wideband', 'AI Noise Reduction', 'Spatial Audio'],
    recommendedEnvVars: ['AGORA_APP_ID', 'AGORA_APP_CERTIFICATE'],
  },
  {
    id: 'vonage-voice',
    name: 'Vonage Voice API',
    category: 'voice_call',
    websiteUrl: 'https://www.vonage.com',
    docsUrl: 'https://developer.vonage.com/en/voice/voice-api/overview',
    summary: 'Programmable PSTN, WebRTC in-app voice, IVR, and real-time audio WebSockets.',
    highlights: ['WebSocket Audio Stream', 'Virtual Numbers', 'IVR & Conferencing'],
    recommendedEnvVars: ['VONAGE_API_KEY', 'VONAGE_API_SECRET', 'VONAGE_APPLICATION_ID'],
  },
  {
    id: 'plivo-voice',
    name: 'Plivo Voice',
    category: 'voice_call',
    websiteUrl: 'https://www.plivo.com',
    docsUrl: 'https://www.plivo.com/docs/voice/',
    summary: 'Cloud voice calling, SIP trunking, and browser SDK with carrier coverage in 190+ countries.',
    highlights: ['Global Carrier Network', 'Browser & Mobile SDK', 'Number Masking'],
    recommendedEnvVars: ['PLIVO_AUTH_ID', 'PLIVO_AUTH_TOKEN'],
  },
  {
    id: 'telnyx-voice',
    name: 'Telnyx Voice & WebRTC',
    category: 'voice_call',
    websiteUrl: 'https://telnyx.com',
    docsUrl: 'https://developers.telnyx.com/docs/voice/programmable-voice',
    summary: 'Private global IP voice backbone with WebRTC SDK, SIP, and ultra-low call latency.',
    highlights: ['Private IP Backbone', 'WebRTC + SIP', 'HD Audio Codecs'],
    recommendedEnvVars: ['TELNYX_API_KEY', 'TELNYX_CONNECTION_ID'],
  },
  {
    id: 'sinch-voice',
    name: 'Sinch Voice & Calling',
    category: 'voice_call',
    websiteUrl: 'https://www.sinch.com',
    docsUrl: 'https://developers.sinch.com/docs/voice/',
    summary: 'App-to-app VoIP and PSTN voice calling with number masking and call verification.',
    highlights: ['App-to-App VoIP', 'Number Masking', 'Global PSTN'],
    recommendedEnvVars: ['SINCH_APP_KEY', 'SINCH_APP_SECRET'],
  },
  {
    id: 'bandwidth-voice',
    name: 'Bandwidth Voice',
    category: 'voice_call',
    websiteUrl: 'https://www.bandwidth.com',
    docsUrl: 'https://dev.bandwidth.com/docs/voice/',
    summary: 'Carrier-owned cloud voice API, emergency calling (E911), and enterprise SIP.',
    highlights: ['Tier-1 Carrier', 'Programmable Voice', 'E911 Support'],
    recommendedEnvVars: ['BANDWIDTH_ACCOUNT_ID', 'BANDWIDTH_USERNAME', 'BANDWIDTH_PASSWORD'],
  },
  {
    id: 'exotel-voice',
    name: 'Exotel',
    category: 'voice_call',
    websiteUrl: 'https://exotel.com',
    docsUrl: 'https://developer.exotel.com/',
    summary: 'Cloud telephony, call masking, and voice streaming widely used across India & APAC.',
    highlights: ['India & APAC Coverage', 'Number Masking', 'Cloud IVR'],
    recommendedEnvVars: ['EXOTEL_SID', 'EXOTEL_API_KEY', 'EXOTEL_API_TOKEN'],
  },
  {
    id: 'infobip-voice',
    name: 'Infobip Voice & WebRTC',
    category: 'voice_call',
    websiteUrl: 'https://www.infobip.com',
    docsUrl: 'https://www.infobip.com/docs/voice-and-video',
    summary: 'Global omnichannel voice and WebRTC calling with number masking and call alerts.',
    highlights: ['WebRTC + PSTN', '190+ Countries', 'Call Analytics'],
    recommendedEnvVars: ['INFOBIP_BASE_URL', 'INFOBIP_API_KEY'],
  },
  {
    id: 'aws-chime-voice',
    name: 'Amazon Chime SDK',
    category: 'voice_call',
    websiteUrl: 'https://aws.amazon.com/chime/chime-sdk/',
    docsUrl: 'https://docs.aws.amazon.com/chime-sdk/',
    summary: 'AWS-managed WebRTC audio/video media pipelines with Amazon Voice Focus noise removal.',
    highlights: ['Amazon Voice Focus', 'PSTN Audio', 'IAM Integration'],
    recommendedEnvVars: ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_REGION'],
  },

  // 3. Instant Messaging Service Providers
  {
    id: 'stream-chat',
    name: 'Stream Chat',
    category: 'instant_messaging',
    websiteUrl: 'https://getstream.io',
    docsUrl: 'https://getstream.io/chat/docs/',
    summary: 'High-throughput messaging API with threads, reactions, typing, unread counts, and moderation.',
    highlights: ['Threads & Reactions', 'Offline Sync', 'Built-in Moderation'],
    recommendedEnvVars: ['STREAM_API_KEY', 'STREAM_API_SECRET'],
  },
  {
    id: 'sendbird-chat',
    name: 'Sendbird',
    category: 'instant_messaging',
    websiteUrl: 'https://sendbird.com',
    docsUrl: 'https://sendbird.com/docs/chat',
    summary: 'Enterprise real-time chat SDK supporting 1:1, group channels, translation, and AI bots.',
    highlights: ['Up to 20k+ Group Chat', 'Read Receipts', 'Auto-Moderation'],
    recommendedEnvVars: ['SENDBIRD_APP_ID', 'SENDBIRD_API_TOKEN'],
  },
  {
    id: 'pubnub',
    name: 'PubNub',
    category: 'instant_messaging',
    websiteUrl: 'https://www.pubnub.com',
    docsUrl: 'https://www.pubnub.com/docs/',
    summary: 'Sub-100ms global pub/sub messaging network with presence, message persistence, and E2EE.',
    highlights: ['Global Edge Pub/Sub', 'Online Presence', 'AES Encryption'],
    recommendedEnvVars: ['PUBNUB_PUBLISH_KEY', 'PUBNUB_SUBSCRIBE_KEY', 'PUBNUB_SECRET_KEY'],
  },
  {
    id: 'ably',
    name: 'Ably Realtime',
    category: 'instant_messaging',
    websiteUrl: 'https://ably.com',
    docsUrl: 'https://ably.com/docs',
    summary: 'Fault-tolerant WebSocket & pub/sub messaging infrastructure with strict ordering guarantees.',
    highlights: ['99.999% Uptime SLA', 'Message Ordering', 'Push & Presence'],
    recommendedEnvVars: ['ABLY_API_KEY'],
  },
  {
    id: 'pusher-channels',
    name: 'Pusher Channels',
    category: 'instant_messaging',
    websiteUrl: 'https://pusher.com',
    docsUrl: 'https://pusher.com/docs/channels/',
    summary: 'Hosted WebSocket channels for real-time chat events, typing indicators, and private rooms.',
    highlights: ['Encrypted Channels', 'Presence Channels', 'Simple WebSockets'],
    recommendedEnvVars: ['PUSHER_APP_ID', 'PUSHER_KEY', 'PUSHER_SECRET', 'PUSHER_CLUSTER'],
  },
  {
    id: 'cometchat',
    name: 'CometChat',
    category: 'instant_messaging',
    websiteUrl: 'https://www.cometchat.com',
    docsUrl: 'https://www.cometchat.com/docs/home',
    summary: 'Drop-in chat and calling widgets with attachments, reactions, and AI smart replies.',
    highlights: ['UI Kits', 'Group & DM Chat', 'Webhook Moderation'],
    recommendedEnvVars: ['COMETCHAT_APP_ID', 'COMETCHAT_REGION', 'COMETCHAT_API_KEY'],
  },
  {
    id: 'talkjs',
    name: 'TalkJS',
    category: 'instant_messaging',
    websiteUrl: 'https://talkjs.com',
    docsUrl: 'https://talkjs.com/docs/',
    summary: 'Pre-built embeddable chat UI & REST API with email/SMS fallback notifications.',
    highlights: ['Prebuilt Inbox UI', 'Notification Fallback', 'Fast Integration'],
    recommendedEnvVars: ['TALKJS_APP_ID', 'TALKJS_SECRET_KEY'],
  },
  {
    id: 'mirrorfly',
    name: 'MirrorFly',
    category: 'instant_messaging',
    websiteUrl: 'https://www.mirrorfly.com',
    docsUrl: 'https://www.mirrorfly.com/docs/',
    summary: 'Self-hosted or SaaS chat & call SDK with end-to-end encryption and HIPAA readiness.',
    highlights: ['Self-Hosted Option', 'E2EE Ready', 'Chat + Voice + Video'],
    recommendedEnvVars: ['MIRRORFLY_LICENSE_KEY', 'MIRRORFLY_API_BASE_URL'],
  },
  {
    id: 'twilio-conversations',
    name: 'Twilio Conversations',
    category: 'instant_messaging',
    websiteUrl: 'https://www.twilio.com',
    docsUrl: 'https://www.twilio.com/docs/conversations',
    summary: 'Unified messaging threads bridging in-app WebSockets, SMS, and external chat channels.',
    highlights: ['Cross-Channel Threads', 'SMS + Chat Bridge', 'Media Attachments'],
    recommendedEnvVars: ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_CONVERSATIONS_SERVICE_SID'],
  },
  {
    id: 'matrix-org',
    name: 'Matrix / Synapse Homeserver',
    category: 'instant_messaging',
    websiteUrl: 'https://matrix.org',
    docsUrl: 'https://spec.matrix.org/',
    summary: 'Open federated protocol for E2EE messaging using Olm/Megolm cryptography.',
    highlights: ['Federated Open Protocol', 'Olm/Megolm E2EE', 'Self-Hostable'],
    recommendedEnvVars: ['MATRIX_HOMESERVER_URL', 'MATRIX_ACCESS_TOKEN'],
  },

  // 4. Notification Alerts Providers
  {
    id: 'fcm-push',
    name: 'Firebase Cloud Messaging (FCM)',
    category: 'notification_alerts',
    websiteUrl: 'https://firebase.google.com',
    docsUrl: 'https://firebase.google.com/docs/cloud-messaging',
    summary: 'Free cross-platform push notification delivery for Web Push, Android, and iOS.',
    highlights: ['Web + Android + iOS', 'Topic Broadcasts', 'VAPID Web Push'],
    recommendedEnvVars: ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'FCM_SERVER_PROJECT_ID'],
  },
  {
    id: 'onesignal',
    name: 'OneSignal',
    category: 'notification_alerts',
    websiteUrl: 'https://onesignal.com',
    docsUrl: 'https://documentation.onesignal.com/',
    summary: 'Full-featured push notification, in-app alert, SMS, and email engagement platform.',
    highlights: ['Web & Mobile Push', 'Audience Segments', 'Delivery Analytics'],
    recommendedEnvVars: ['ONESIGNAL_APP_ID', 'ONESIGNAL_REST_API_KEY'],
  },
  {
    id: 'pusher-beams',
    name: 'Pusher Beams',
    category: 'notification_alerts',
    websiteUrl: 'https://pusher.com',
    docsUrl: 'https://pusher.com/docs/beams/',
    summary: 'Hosted push notification API built for authenticated per-user device alerts.',
    highlights: ['Authenticated User Push', 'APNs + FCM Unified', 'Device Token Mgmt'],
    recommendedEnvVars: ['PUSHER_BEAMS_INSTANCE_ID', 'PUSHER_BEAMS_SECRET_KEY'],
  },
  {
    id: 'novu',
    name: 'Novu',
    category: 'notification_alerts',
    websiteUrl: 'https://novu.co',
    docsUrl: 'https://docs.novu.co/',
    summary: 'Open-source notification infrastructure orchestrating in-app inbox, push, SMS, and email.',
    highlights: ['Open-Source', 'In-App Inbox Component', 'Digest & Preferences'],
    recommendedEnvVars: ['NOVU_API_KEY', 'NOVU_APP_IDENTIFIER'],
  },
  {
    id: 'knock',
    name: 'Knock',
    category: 'notification_alerts',
    websiteUrl: 'https://knock.app',
    docsUrl: 'https://docs.knock.app/',
    summary: 'Developer notification engine with workflows, batching, user preferences, and audit logs.',
    highlights: ['Workflow Builder', 'Smart Batching', 'Per-User Preferences'],
    recommendedEnvVars: ['KNOCK_API_KEY', 'KNOCK_PUBLIC_API_KEY'],
  },
  {
    id: 'courier',
    name: 'Courier',
    category: 'notification_alerts',
    websiteUrl: 'https://www.courier.com',
    docsUrl: 'https://www.courier.com/docs/',
    summary: 'Unified API routing alerts across Web Push, FCM, APNs, SMS, Slack, and email.',
    highlights: ['Multi-Provider Failover', 'Template Studio', 'Delivery Tracking'],
    recommendedEnvVars: ['COURIER_AUTH_TOKEN'],
  },
  {
    id: 'aws-sns-alerts',
    name: 'Amazon SNS',
    category: 'notification_alerts',
    websiteUrl: 'https://aws.amazon.com/sns/',
    docsUrl: 'https://docs.aws.amazon.com/sns/',
    summary: 'High-scale AWS pub/sub alerts, mobile push endpoints, and worldwide SMS delivery.',
    highlights: ['Massive Fan-Out', 'APNs/FCM Topics', 'Pay-As-You-Go'],
    recommendedEnvVars: ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SNS_PLATFORM_ARN'],
  },
  {
    id: 'braze',
    name: 'Braze',
    category: 'notification_alerts',
    websiteUrl: 'https://www.braze.com',
    docsUrl: 'https://www.braze.com/docs/',
    summary: 'Enterprise customer messaging for real-time push alerts, in-app banners, and journeys.',
    highlights: ['Real-Time Triggers', 'In-App Alerts', 'Enterprise Scale'],
    recommendedEnvVars: ['BRAZE_API_KEY', 'BRAZE_REST_ENDPOINT'],
  },
  {
    id: 'clevertap',
    name: 'CleverTap',
    category: 'notification_alerts',
    websiteUrl: 'https://clevertap.com',
    docsUrl: 'https://developer.clevertap.com/',
    summary: 'Mobile-first push amplification, in-app alerts, and retention messaging suite.',
    highlights: ['Push Amplification', 'Rich Media Alerts', 'Cohort Triggers'],
    recommendedEnvVars: ['CLEVERTAP_ACCOUNT_ID', 'CLEVERTAP_PASSCODE'],
  },
  {
    id: 'expo-push',
    name: 'Expo Push Service',
    category: 'notification_alerts',
    websiteUrl: 'https://expo.dev',
    docsUrl: 'https://docs.expo.dev/push-notifications/overview/',
    summary: 'Unified push gateway for React Native / Expo mobile apps on iOS and Android.',
    highlights: ['Zero Config Mobile', 'Receipt Checking', 'Batch Sending'],
    recommendedEnvVars: ['EXPO_ACCESS_TOKEN'],
  },

  // 5. Mobile Number & SMS Verification Providers
  {
    id: 'twilio-verify',
    name: 'Twilio Verify',
    category: 'mobile_sms_verification',
    websiteUrl: 'https://www.twilio.com',
    docsUrl: 'https://www.twilio.com/docs/verify/api',
    summary: 'Turnkey phone number OTP verification via SMS, Chat Apps, Voice, and Silent Network Auth.',
    highlights: ['Global OTP Templates', 'Fraud Guard', 'SMS + Voice + Chat'],
    recommendedEnvVars: ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_VERIFY_SERVICE_SID'],
  },
  {
    id: 'firebase-phone-auth',
    name: 'Firebase Phone Auth',
    category: 'mobile_sms_verification',
    websiteUrl: 'https://firebase.google.com',
    docsUrl: 'https://firebase.google.com/docs/auth/web/phone-auth',
    summary: 'Built-in Firebase SMS OTP verification with invisible reCAPTCHA and quota protection.',
    highlights: ['Native Firebase Auth', 'reCAPTCHA Protection', 'Zero Extra SDK'],
    recommendedEnvVars: ['FIREBASE_API_KEY', 'FIREBASE_RECAPTCHA_SITE_KEY'],
  },
  {
    id: 'vonage-verify',
    name: 'Vonage Verify',
    category: 'mobile_sms_verification',
    websiteUrl: 'https://www.vonage.com',
    docsUrl: 'https://developer.vonage.com/en/verify/overview',
    summary: 'Multi-channel OTP verification with automatic SMS-to-voice failover and number insight.',
    highlights: ['Auto Failover', 'Silent Auth', 'Number Lookup'],
    recommendedEnvVars: ['VONAGE_API_KEY', 'VONAGE_API_SECRET'],
  },
  {
    id: 'bird-messagebird',
    name: 'Bird (MessageBird)',
    category: 'mobile_sms_verification',
    websiteUrl: 'https://bird.com',
    docsUrl: 'https://docs.bird.com/',
    summary: 'Global SMS gateway, phone verification, and omnichannel business messaging API.',
    highlights: ['Direct Carrier Routes', 'OTP Verify API', 'Global Compliance'],
    recommendedEnvVars: ['BIRD_ACCESS_KEY', 'BIRD_WORKSPACE_ID', 'BIRD_CHANNEL_ID'],
  },
  {
    id: 'sinch-verify',
    name: 'Sinch Verification',
    category: 'mobile_sms_verification',
    websiteUrl: 'https://www.sinch.com',
    docsUrl: 'https://developers.sinch.com/docs/verification/',
    summary: 'SMS OTP, Flash Call, and seamless mobile carrier verification across 200+ territories.',
    highlights: ['SMS + Flash Call', 'Carrier Lookup', 'High Delivery Rate'],
    recommendedEnvVars: ['SINCH_APP_KEY', 'SINCH_APP_SECRET'],
  },
  {
    id: 'infobip-sms',
    name: 'Infobip SMS & 2FA',
    category: 'mobile_sms_verification',
    websiteUrl: 'https://www.infobip.com',
    docsUrl: 'https://www.infobip.com/docs/2fa',
    summary: 'Enterprise SMS OTP, Number Lookup, and localized sender ID registration worldwide.',
    highlights: ['Number Lookup', 'Sender ID Management', '2FA PIN API'],
    recommendedEnvVars: ['INFOBIP_BASE_URL', 'INFOBIP_API_KEY'],
  },
  {
    id: 'plivo-sms',
    name: 'Plivo SMS & Verify',
    category: 'mobile_sms_verification',
    websiteUrl: 'https://www.plivo.com',
    docsUrl: 'https://www.plivo.com/docs/verify/',
    summary: 'Cost-effective global SMS OTP API with built-in fraud shield and delivery webhooks.',
    highlights: ['Fraud Shield', 'DLT / A2P Ready', 'Low Per-SMS Cost'],
    recommendedEnvVars: ['PLIVO_AUTH_ID', 'PLIVO_AUTH_TOKEN', 'PLIVO_VERIFY_APP_UUID'],
  },
  {
    id: 'telnyx-verify',
    name: 'Telnyx Verify',
    category: 'mobile_sms_verification',
    websiteUrl: 'https://telnyx.com',
    docsUrl: 'https://developers.telnyx.com/docs/verify',
    summary: 'Carrier-direct SMS, Flash Call, and phone number lookup API with transparent pricing.',
    highlights: ['Direct Carrier', 'Number Lookup', 'SMS & Flash Call'],
    recommendedEnvVars: ['TELNYX_API_KEY', 'TELNYX_VERIFY_PROFILE_ID'],
  },
  {
    id: 'msg91',
    name: 'MSG91',
    category: 'mobile_sms_verification',
    websiteUrl: 'https://msg91.com',
    docsUrl: 'https://docs.msg91.com/',
    summary: 'Popular SMS OTP, DLT-compliant Indian/global messaging, and SendOTP widget platform.',
    highlights: ['DLT Compliant (India)', 'OTP Retry via Voice', 'Multi-Channel Fallback'],
    recommendedEnvVars: ['MSG91_AUTH_KEY', 'MSG91_TEMPLATE_ID'],
  },
  {
    id: 'gupshup',
    name: 'Gupshup',
    category: 'mobile_sms_verification',
    websiteUrl: 'https://www.gupshup.io',
    docsUrl: 'https://docs.gupshup.io/',
    summary: 'High-volume transactional SMS OTP and chat verification API for emerging markets.',
    highlights: ['High Throughput OTP', 'Chat + SMS', 'Regional Carriers'],
    recommendedEnvVars: ['GUPSHUP_API_KEY', 'GUPSHUP_APP_NAME'],
  },
  {
    id: 'telesign',
    name: 'Telesign',
    category: 'mobile_sms_verification',
    websiteUrl: 'https://www.telesign.com',
    docsUrl: 'https://developer.telesign.com/',
    summary: 'Phone number reputation scoring, SIM-swap detection, and SMS OTP verification.',
    highlights: ['SIM-Swap Detection', 'Phone Risk Score', 'Global SMS OTP'],
    recommendedEnvVars: ['TELESIGN_CUSTOMER_ID', 'TELESIGN_API_KEY'],
  },
  {
    id: 'fast2sms',
    name: 'Fast2SMS',
    category: 'mobile_sms_verification',
    websiteUrl: 'https://www.fast2sms.com',
    docsUrl: 'https://docs.fast2sms.com/',
    summary: 'Simple developer OTP & transactional SMS API popular for Indian mobile numbers.',
    highlights: ['Fast OTP Route', 'DLT Support', 'Simple REST API'],
    recommendedEnvVars: ['FAST2SMS_API_KEY'],
  },

  // 6. Data Store Service Providers
  {
    id: 'firebase-firestore',
    name: 'Firebase Firestore & Storage',
    category: 'data_store',
    websiteUrl: 'https://firebase.google.com',
    docsUrl: 'https://firebase.google.com/docs/firestore',
    summary: 'Real-time NoSQL document database with offline persistence and Firebase Cloud Storage.',
    highlights: ['Live Snapshot Sync', 'Offline Persistence', 'Security Rules'],
    recommendedEnvVars: ['FIREBASE_PROJECT_ID', 'FIREBASE_STORAGE_BUCKET'],
  },
  {
    id: 'supabase',
    name: 'Supabase',
    category: 'data_store',
    websiteUrl: 'https://supabase.com',
    docsUrl: 'https://supabase.com/docs',
    summary: 'Managed Postgres database, S3-compatible object storage, realtime subscriptions, and RLS.',
    highlights: ['Managed PostgreSQL', 'S3 Object Storage', 'Row-Level Security'],
    recommendedEnvVars: ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'],
  },
  {
    id: 'google-cloud-sql',
    name: 'Google Cloud SQL',
    category: 'data_store',
    websiteUrl: 'https://cloud.google.com/sql',
    docsUrl: 'https://cloud.google.com/sql/docs',
    summary: 'Fully managed PostgreSQL, MySQL, and SQL Server on Google Cloud with automated backups.',
    highlights: ['Managed Postgres/MySQL', 'Automated Backups', 'Private VPC / IAM'],
    recommendedEnvVars: ['DATABASE_URL', 'CLOUD_SQL_CONNECTION_NAME'],
  },
  {
    id: 'mongodb-atlas',
    name: 'MongoDB Atlas',
    category: 'data_store',
    websiteUrl: 'https://www.mongodb.com/atlas',
    docsUrl: 'https://www.mongodb.com/docs/atlas/',
    summary: 'Multi-cloud managed MongoDB document store with full-text search and change streams.',
    highlights: ['Flexible Document Schema', 'Change Streams', 'Atlas Vector Search'],
    recommendedEnvVars: ['MONGODB_URI'],
  },
  {
    id: 'aws-dynamodb-s3',
    name: 'Amazon DynamoDB & S3',
    category: 'data_store',
    websiteUrl: 'https://aws.amazon.com/dynamodb/',
    docsUrl: 'https://docs.aws.amazon.com/dynamodb/',
    summary: 'Single-digit-millisecond serverless NoSQL tables paired with durable S3 media storage.',
    highlights: ['Serverless Scaling', 'S3 Encrypted Media', 'Global Tables'],
    recommendedEnvVars: ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_S3_BUCKET', 'DYNAMODB_TABLE'],
  },
  {
    id: 'cloudflare-r2-d1',
    name: 'Cloudflare R2 & D1',
    category: 'data_store',
    websiteUrl: 'https://www.cloudflare.com',
    docsUrl: 'https://developers.cloudflare.com/r2/',
    summary: 'Zero-egress-fee S3-compatible object storage (R2) and serverless edge SQLite (D1).',
    highlights: ['Zero Egress Fees', 'S3-Compatible API', 'Edge SQLite (D1)'],
    recommendedEnvVars: ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET'],
  },
  {
    id: 'neon-postgres',
    name: 'Neon Serverless Postgres',
    category: 'data_store',
    websiteUrl: 'https://neon.tech',
    docsUrl: 'https://neon.tech/docs',
    summary: 'Serverless PostgreSQL with instant database branching, autoscaling, and connection pooling.',
    highlights: ['Serverless Postgres', 'Database Branching', 'Scale-to-Zero'],
    recommendedEnvVars: ['DATABASE_URL'],
  },
  {
    id: 'upstash-redis',
    name: 'Upstash Redis',
    category: 'data_store',
    websiteUrl: 'https://upstash.com',
    docsUrl: 'https://upstash.com/docs/redis',
    summary: 'Serverless HTTP/REST Redis for rate limiting, online presence, ephemeral OTPs, and caching.',
    highlights: ['HTTP/REST Edge Redis', 'Presence & Rate Limit', 'Pay-Per-Request'],
    recommendedEnvVars: ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
  },
  {
    id: 'appwrite',
    name: 'Appwrite',
    category: 'data_store',
    websiteUrl: 'https://appwrite.io',
    docsUrl: 'https://appwrite.io/docs',
    summary: 'Open-source backend-as-a-service providing databases, encrypted file buckets, and auth.',
    highlights: ['Cloud or Self-Host', 'Encrypted Storage', 'Realtime Subscriptions'],
    recommendedEnvVars: ['APPWRITE_ENDPOINT', 'APPWRITE_PROJECT_ID', 'APPWRITE_API_KEY'],
  },
  {
    id: 'planetscale',
    name: 'PlanetScale',
    category: 'data_store',
    websiteUrl: 'https://planetscale.com',
    docsUrl: 'https://planetscale.com/docs',
    summary: 'High-scale MySQL / Vitess platform with non-blocking schema migrations and read replicas.',
    highlights: ['Vitess Horizontal Scale', 'Safe Schema Deploys', 'Global Replicas'],
    recommendedEnvVars: ['DATABASE_URL'],
  },
  {
    id: 'turso',
    name: 'Turso (libSQL)',
    category: 'data_store',
    websiteUrl: 'https://turso.tech',
    docsUrl: 'https://docs.turso.tech/',
    summary: 'Edge-replicated SQLite (libSQL) built for ultra-low-latency reads and per-tenant DBs.',
    highlights: ['Edge Replicas', 'Per-Tenant DBs', 'SQLite Compatible'],
    recommendedEnvVars: ['TURSO_DATABASE_URL', 'TURSO_AUTH_TOKEN'],
  },
  {
    id: 'back4app',
    name: 'Back4App',
    category: 'data_store',
    websiteUrl: 'https://www.back4app.com',
    docsUrl: 'https://www.back4app.com/docs',
    summary: 'Managed Parse Server backend with GraphQL/REST APIs, live queries, and file storage.',
    highlights: ['Parse LiveQueries', 'REST & GraphQL', 'Managed File Storage'],
    recommendedEnvVars: ['PARSE_APP_ID', 'PARSE_REST_API_KEY', 'PARSE_SERVER_URL'],
  },
];

const STORAGE_KEY_PREFIX = 'clearline_admin_providers_v1_';

function getStorageKey(uid: string): string {
  const safeUid = (uid || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${STORAGE_KEY_PREFIX}${safeUid}`;
}

export function loadAdminProviderRegistry(uid: string): AdminProviderRegistryState {
  if (typeof window === 'undefined') {
    return { configs: {}, customProviders: [] };
  }
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return { configs: {}, customProviders: [] };
    const parsed = JSON.parse(raw) as Partial<AdminProviderRegistryState>;
    const configs: Record<string, SavedProviderConfig> = {};
    if (parsed.configs && typeof parsed.configs === 'object') {
      for (const [key, val] of Object.entries(parsed.configs)) {
        if (!val || typeof val !== 'object') continue;
        const safeWeb = sanitizeSafeExternalUrl(val.websiteUrl);
        if (!safeWeb) continue;
        const safeDocs = val.docsUrl ? sanitizeSafeExternalUrl(val.docsUrl) || undefined : undefined;
        const safeEndpoint = val.apiEndpoint
          ? sanitizeSafeExternalUrl(val.apiEndpoint) || undefined
          : undefined;
        configs[key] = {
          providerId: String(val.providerId || key).slice(0, 80),
          status:
            val.status === 'active' ||
            val.status === 'standby' ||
            val.status === 'planned' ||
            val.status === 'disabled'
              ? val.status
              : 'planned',
          isPrimary: Boolean(val.isPrimary),
          customName: val.customName ? String(val.customName).slice(0, 80) : undefined,
          category: PROVIDER_CATEGORIES.includes(val.category) ? val.category : 'data_store',
          websiteUrl: safeWeb,
          docsUrl: safeDocs,
          apiEndpoint: safeEndpoint,
          publicAppId: val.publicAppId ? String(val.publicAppId).slice(0, 160) : undefined,
          region: val.region ? String(val.region).slice(0, 60) : undefined,
          envVars: Array.isArray(val.envVars)
            ? val.envVars
                .map((v) => String(v).trim().toUpperCase().replace(/[^A-Z0-9_]/g, ''))
                .filter(Boolean)
                .slice(0, 12)
            : [],
          adminNotes: val.adminNotes ? String(val.adminNotes).slice(0, 500) : undefined,
          updatedAt: String(val.updatedAt || new Date().toISOString()),
          isCustom: Boolean(val.isCustom),
        };
      }
    }

    const customProviders: ProviderCatalogEntry[] = [];
    if (Array.isArray(parsed.customProviders)) {
      for (const item of parsed.customProviders) {
        if (!item || typeof item !== 'object') continue;
        const safeWeb = sanitizeSafeExternalUrl(item.websiteUrl);
        if (!safeWeb) continue;
        const safeDocs = sanitizeSafeExternalUrl(item.docsUrl) || safeWeb;
        customProviders.push({
          id: String(item.id || `custom-${customProviders.length + 1}`).slice(0, 80),
          name: String(item.name || 'Custom Provider').slice(0, 80),
          category: PROVIDER_CATEGORIES.includes(item.category) ? item.category : 'data_store',
          websiteUrl: safeWeb,
          docsUrl: safeDocs,
          summary: String(item.summary || 'Custom admin-added third-party provider.').slice(0, 220),
          highlights: Array.isArray(item.highlights)
            ? item.highlights.map((h) => String(h).slice(0, 40)).filter(Boolean).slice(0, 4)
            : ['Custom Integration'],
          recommendedEnvVars: Array.isArray(item.recommendedEnvVars)
            ? item.recommendedEnvVars
                .map((v) => String(v).trim().toUpperCase().replace(/[^A-Z0-9_]/g, ''))
                .filter(Boolean)
                .slice(0, 10)
            : [],
          isCustom: true,
        });
      }
    }
    return { configs, customProviders };
  } catch {
    return { configs: {}, customProviders: [] };
  }
}

export function saveAdminProviderRegistry(uid: string, state: AdminProviderRegistryState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function parseEnvVarList(raw: string): string[] {
  return raw
    .split(/[,\n\s]+/)
    .map((item) => item.trim().toUpperCase().replace(/[^A-Z0-9_]/g, ''))
    .filter(Boolean)
    .slice(0, 12);
}

export function buildEnvTemplateForRegistry(
  providers: ProviderCatalogEntry[],
  configs: Record<string, SavedProviderConfig>
): string {
  const configuredEntries = providers
    .map((provider) => ({
      provider,
      config: configs[provider.id],
    }))
    .filter((entry) => entry.config && entry.config.status !== 'disabled');

  if (configuredEntries.length === 0) {
    return '# No ClearLine third-party providers configured yet.\n# Add or configure providers in Admin Control Center -> Service Providers.';
  }

  const lines: string[] = [
    '# ClearLine Admin — Planned & Active Third-Party Provider Environment Keys',
    '# Add real secret values in your server .env or AI Studio Secrets panel.',
    '',
  ];

  for (const { provider, config } of configuredEntries) {
    if (!config) continue;
    const catLabel = PROVIDER_CATEGORY_META[provider.category].shortLabel.toUpperCase();
    lines.push(
      `# [${catLabel}] ${provider.name} (${provider.websiteUrl}) — Status: ${config.status.toUpperCase()}${config.isPrimary ? ' [PRIMARY]' : ''}`
    );
    if (config.apiEndpoint) {
      lines.push(`# Endpoint: ${config.apiEndpoint}`);
    }
    if (config.publicAppId) {
      lines.push(`# Public App/Project ID: ${config.publicAppId}`);
    }
    const vars = config.envVars.length > 0 ? config.envVars : provider.recommendedEnvVars;
    for (const envName of vars) {
      lines.push(`${envName}=""`);
    }
    lines.push('');
  }

  return lines.join('\n').trimEnd() + '\n';
}

export function getWebsiteHostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
