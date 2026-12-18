export interface PushRegistrationPayload {
  deviceId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  permission: NotificationPermission;
  platform: string;
}

export function getOrCreatePushDeviceId(): string {
  if (typeof window === 'undefined') return 'web_device';
  const key = 'clearline_push_device_id';
  const existing = localStorage.getItem(key);
  if (existing && /^[A-Za-z0-9_-]{8,80}$/.test(existing)) {
    return existing;
  }
  const generated =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `dev_${crypto.randomUUID().replace(/-/g, '')}`
      : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  localStorage.setItem(key, generated);
  return generated;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const clean = base64String.trim();
  const padding = '='.repeat((4 - (clean.length % 4)) % 4);
  const base64 = (clean + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function validateAndDecodeVapidKey(vapidPublicKey?: string | null): Uint8Array | null {
  if (!vapidPublicKey || typeof vapidPublicKey !== 'string') return null;
  const trimmed = vapidPublicKey.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  try {
    const bytes = urlBase64ToUint8Array(trimmed);
    // Web Push VAPID keys are uncompressed P-256 points (65 bytes, 0x04 prefix)
    if (bytes.length !== 65 || bytes[0] !== 0x04) {
      return null;
    }
    return bytes;
  } catch {
    return null;
  }
}

export function applicationServerKeysEqual(
  existingKey: ArrayBufferLike | Uint8Array | null | undefined,
  expectedBytes: Uint8Array | null | undefined
): boolean {
  if (!existingKey || !expectedBytes) return false;
  const actual = existingKey instanceof Uint8Array ? existingKey : new Uint8Array(existingKey);
  if (actual.length !== expectedBytes.length) return false;
  for (let i = 0; i < actual.length; i += 1) {
    if (actual[i] !== expectedBytes[i]) return false;
  }
  return true;
}

async function getPushServiceWorkerRegistration(
  timeoutMs = 2500
): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;

  let existing: ServiceWorkerRegistration | undefined;
  try {
    existing = await navigator.serviceWorker.getRegistration();
    if (!existing) {
      existing = await navigator.serviceWorker.register('/push-sw.js').catch(() => undefined);
    }
  } catch {
    return null;
  }

  if (!existing) return null;
  if (existing.active) return existing;

  return Promise.race([
    navigator.serviceWorker.ready.catch(() => existing || null),
    new Promise<ServiceWorkerRegistration | null>((resolve) => {
      window.setTimeout(() => resolve(existing || null), timeoutMs);
    }),
  ]);
}

export async function registerPushSubscription(): Promise<PushRegistrationPayload | null> {
  if (typeof window === 'undefined' || !('Notification' in window)) return null;
  if (Notification.permission !== 'granted') return null;

  const deviceId = getOrCreatePushDeviceId();
  const platform =
    typeof navigator !== 'undefined'
      ? `${navigator.platform || 'web'}`.slice(0, 64)
      : 'web';

  let endpoint = `local://browser/${deviceId}`;
  let p256dh = '';
  let auth = '';

  try {
    if ('serviceWorker' in navigator && 'PushManager' in window) {
      const configRes = await fetch('/api/push/config').catch(() => null);
      const configData =
        configRes && configRes.ok
          ? ((await configRes.json().catch(() => ({}))) as { vapidPublicKey?: string | null })
          : {};
      const vapidBytes = validateAndDecodeVapidKey(configData.vapidPublicKey);

      const reg = await getPushServiceWorkerRegistration(2500);
      if (reg?.pushManager) {
        let sub = await reg.pushManager.getSubscription();
        if (
          sub &&
          vapidBytes &&
          sub.options?.applicationServerKey &&
          !applicationServerKeysEqual(sub.options.applicationServerKey, vapidBytes)
        ) {
          await sub.unsubscribe().catch(() => false);
          sub = null;
        }
        if (!sub && vapidBytes) {
          try {
            sub = await reg.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: vapidBytes as BufferSource,
            });
          } catch {
            // Retry once after clearing any stale mismatched subscription
            const stale = await reg.pushManager.getSubscription().catch(() => null);
            if (stale) {
              await stale.unsubscribe().catch(() => false);
              sub = await reg.pushManager
                .subscribe({
                  userVisibleOnly: true,
                  applicationServerKey: vapidBytes as BufferSource,
                })
                .catch(() => null);
            }
          }
        }
        if (sub) {
          const json = sub.toJSON();
          endpoint = sub.endpoint || endpoint;
          p256dh = json.keys?.p256dh || '';
          auth = json.keys?.auth || '';
        }
      }
    }
  } catch {
    // Fall back to local notification capability registration
  }

  return {
    deviceId,
    endpoint,
    p256dh,
    auth,
    permission: Notification.permission,
    platform,
  };
}

export async function requestPushPermission(): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  return Notification.requestPermission();
}

export async function showPushNotification(
  title: string,
  body: string,
  tag?: string,
  data?: { chatId?: string; profileUid?: string; kind?: string }
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: tag || 'clearline-message',
    data: data
      ? {
          chatId: data.chatId || '',
          profileUid: data.profileUid || '',
          kind: data.kind || 'message',
        }
      : undefined,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await getPushServiceWorkerRegistration(1200);
      if (reg && reg.active && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    }
  } catch {
    // Fall back to direct Notification constructor
  }

  try {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      try {
        window.focus();
        notification.close();
        if (data?.chatId) {
          window.dispatchEvent(
            new CustomEvent('clearline:open-chat', { detail: { chatId: data.chatId } })
          );
        } else if (data?.profileUid) {
          window.dispatchEvent(
            new CustomEvent('clearline:open-profile', { detail: { profileUid: data.profileUid } })
          );
        }
      } catch {
        // Ignore focus/dispatch errors
      }
    };
  } catch {
    // Ignore in restricted contexts
  }
}

let audioCtx: AudioContext | null = null;
let audioUnlockInstalled = false;

function getAudioCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  return audioCtx;
}

export function installAudioAutoUnlock(): void {
  if (typeof window === 'undefined' || audioUnlockInstalled) return;
  audioUnlockInstalled = true;
  const unlock = () => {
    const ctx = getAudioCtx();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    if (ctx && ctx.state === 'running') {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
}

installAudioAutoUnlock();

export function playMessageChime(): void {
  if (typeof window !== 'undefined' && localStorage.getItem('clearline_sound_enabled') === 'false') {
    return;
  }
  const ctx = getAudioCtx();
  if (!ctx) return;

  const scheduleTone = () => {
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.07, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    } catch {
      // Ignore WebAudio scheduling errors in restricted contexts
    }
  };

  if (ctx.state === 'suspended') {
    void ctx.resume().then(scheduleTone).catch(() => undefined);
  } else {
    scheduleTone();
  }
}

export function playPresenceChime(mode: 'online' | 'offline' | 'follow' | 'view' = 'online'): void {
  if (typeof window !== 'undefined' && localStorage.getItem('clearline_sound_enabled') === 'false') {
    return;
  }
  const ctx = getAudioCtx();
  if (!ctx) return;

  const scheduleTone = () => {
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      if (mode === 'offline') {
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(390, now + 0.11);
      } else if (mode === 'follow') {
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.exponentialRampToValueAtTime(932.33, now + 0.12);
      } else {
        osc.frequency.setValueAtTime(540, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.09);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.035, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch {
      // Ignore WebAudio scheduling errors in restricted contexts
    }
  };

  if (ctx.state === 'suspended') {
    void ctx.resume().then(scheduleTone).catch(() => undefined);
  } else {
    scheduleTone();
  }
}

export function startRingtoneLoop(): () => void {
  let stopped = false;
  const playBurst = () => {
    if (stopped) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    [523.25, 659.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.16 + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.16);
    });
  };

  playBurst();
  const timer = window.setInterval(playBurst, 1800);
  return () => {
    stopped = true;
    window.clearInterval(timer);
  };
}

export function startRingbackToneLoop(): () => void {
  if (typeof window !== 'undefined' && localStorage.getItem('clearline_sound_enabled') === 'false') {
    return () => {};
  }
  let stopped = false;
  const playPulse = () => {
    if (stopped) return;
    const ctx = getAudioCtx();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    [440, 480].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.03, now + 0.04);
      gain.gain.setValueAtTime(0.03, now + 0.7);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.88);
    });
  };

  playPulse();
  const timer = window.setInterval(playPulse, 2900);
  return () => {
    stopped = true;
    window.clearInterval(timer);
  };
}

export function playCallConnectedTone(): void {
  if (typeof window !== 'undefined' && localStorage.getItem('clearline_sound_enabled') === 'false') {
    return;
  }
  const ctx = getAudioCtx();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume();
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(587.33, now);
  osc.frequency.exponentialRampToValueAtTime(880, now + 0.11);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.05, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.18);
}

export function playCallEndedTone(): void {
  if (typeof window !== 'undefined' && localStorage.getItem('clearline_sound_enabled') === 'false') {
    return;
  }
  const ctx = getAudioCtx();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume();
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(480, now);
  osc.frequency.exponentialRampToValueAtTime(320, now + 0.16);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(0.045, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.22);
}

function isChatMicroSoundEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  if (localStorage.getItem('clearline_sound_enabled') === 'false') return false;
  return true;
}

export function playMessageSentPop(): void {
  if (!isChatMicroSoundEnabled()) return;
  const ctx = getAudioCtx();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.045);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.042, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  } catch {
    // Ignore restricted Web Audio contexts
  }
}

export function playReactionPop(): void {
  if (!isChatMicroSoundEnabled()) return;
  const ctx = getAudioCtx();
  if (!ctx || ctx.state !== 'running') return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(560, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.04);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.036, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.06);
  } catch {
    // Ignore restricted Web Audio contexts
  }
}

export function playVoiceRecordTone(mode: 'start' | 'lock' | 'cancel'): void {
  if (!isChatMicroSoundEnabled()) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const schedule = () => {
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      if (mode === 'cancel') {
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(260, now + 0.07);
      } else if (mode === 'lock') {
        osc.frequency.setValueAtTime(640, now);
        osc.frequency.exponentialRampToValueAtTime(920, now + 0.06);
      } else {
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(710, now + 0.05);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.04, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    } catch {
      // Ignore restricted Web Audio contexts
    }
  };
  if (ctx.state === 'suspended') {
    void ctx.resume().then(schedule).catch(() => undefined);
  } else {
    schedule();
  }
}

