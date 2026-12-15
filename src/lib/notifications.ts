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

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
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
      const configData = configRes && configRes.ok
        ? ((await configRes.json().catch(() => ({}))) as { vapidPublicKey?: string | null })
        : {};
      const vapidKey = configData.vapidPublicKey;

      const reg = await navigator.serviceWorker.ready;
      if (reg?.pushManager) {
        let sub = await reg.pushManager.getSubscription();
        if (!sub && vapidKey) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
          });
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
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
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
