export type DiagnosticSeverity = 'critical' | 'warning' | 'info';
export type DiagnosticCategory =
  | 'runtime'
  | 'network'
  | 'firebase'
  | 'storage'
  | 'media'
  | 'crypto';

export type DiagnosticFixActionId =
  | 'flush_outbox'
  | 'clear_broken_drafts'
  | 'reset_ui_prefs'
  | 'retry_firestore'
  | 'reload_app';

export interface AppDiagnosticIssue {
  id: string;
  category: DiagnosticCategory;
  severity: DiagnosticSeverity;
  title: string;
  detail: string;
  suggestedFix: string;
  fixActionId?: DiagnosticFixActionId;
  fixLabel?: string;
  occurredAtMs: number;
  count: number;
  resolved: boolean;
  autoFixed?: boolean;
}

export interface HealthCheckSummary {
  id: string;
  label: string;
  category: DiagnosticCategory;
  status: 'ok' | 'warning' | 'error';
  summary: string;
  checkedAtMs: number;
}

export interface DiagnosticsSnapshot {
  enabled: boolean;
  scanning: boolean;
  lastScanAtMs: number | null;
  issues: AppDiagnosticIssue[];
  checks: HealthCheckSummary[];
}

const AUTO_DIAGNOSTICS_ENABLED_KEY = 'clearline_auto_diagnostics_enabled';

let seqCounter = 0;
let initializedGlobalListeners = false;
let subscribers: Set<() => void> = new Set();

let state: DiagnosticsSnapshot = {
  enabled:
    typeof window !== 'undefined'
      ? localStorage.getItem(AUTO_DIAGNOSTICS_ENABLED_KEY) !== 'false'
      : true,
  scanning: false,
  lastScanAtMs: null,
  issues: [],
  checks: [],
};

function notifySubscribers() {
  subscribers.forEach((cb) => {
    try {
      cb();
    } catch {
      // Ignore subscriber failure
    }
  });
}

export function getDiagnosticsSnapshot(): DiagnosticsSnapshot {
  return state;
}

export function subscribeDiagnostics(cb: () => void): () => void {
  subscribers.add(cb);
  return () => {
    subscribers.delete(cb);
  };
}

export function setAutoDiagnosticsEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AUTO_DIAGNOSTICS_ENABLED_KEY, String(enabled));
  } catch {
    // Ignore storage quota error
  }
  state = { ...state, enabled };
  notifySubscribers();
}

function classifyRuntimeError(rawMsg: string): {
  category: DiagnosticCategory;
  severity: DiagnosticSeverity;
  title: string;
  suggestedFix: string;
  fixActionId?: DiagnosticFixActionId;
  fixLabel?: string;
} {
  const lower = rawMsg.toLowerCase();
  if (lower.includes('websocket') || lower.includes('hmr') || lower.includes('@vite/client')) {
    return {
      category: 'network',
      severity: 'info',
      title: 'Dev preview connection refreshed',
      suggestedFix: 'Preview transport reconnected cleanly; safe to dismiss.',
    };
  }
  if (
    lower.includes('pending promise was never set') ||
    lower.includes('internal assertion failed') ||
    lower.includes('cancelled-popup-request') ||
    lower.includes('web-storage-unsupported')
  ) {
    return {
      category: 'firebase',
      severity: 'warning',
      title: 'Google sign-in popup was interrupted',
      suggestedFix:
        'Click Sign in with Google once to retry, or open the app in a standalone browser tab if popups or storage are restricted.',
    };
  }
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return {
      category: 'firebase',
      severity: 'warning',
      title: 'Cloud sync permission restricted',
      suggestedFix: 'Sign in again or refresh workspace access for this item.',
      fixActionId: 'retry_firestore',
      fixLabel: 'Re-check Sync',
    };
  }
  if (
    lower.includes('unavailable') ||
    lower.includes('client is offline') ||
    lower.includes('network') ||
    lower.includes('failed to fetch')
  ) {
    return {
      category: 'network',
      severity: 'warning',
      title: 'Temporary network interruption detected',
      suggestedFix: 'Offline queue is active. Flush pending messages once back online.',
      fixActionId: 'flush_outbox',
      fixLabel: 'Retry Sync',
    };
  }
  if (lower.includes('quotaexceeded') || lower.includes('quota exceeded') || lower.includes('storage')) {
    return {
      category: 'storage',
      severity: 'critical',
      title: 'Device storage or database quota limit reached',
      suggestedFix: 'Clear old local media drafts or reduce attachment size.',
      fixActionId: 'clear_broken_drafts',
      fixLabel: 'Free Local Draft Space',
    };
  }
  if (
    lower.includes('notallowederror') ||
    lower.includes('notfounderror') ||
    lower.includes('mediadevices') ||
    lower.includes('mediarecorder') ||
    lower.includes('camera') ||
    lower.includes('microphone')
  ) {
    return {
      category: 'media',
      severity: 'warning',
      title: 'Camera, microphone, or media codec issue',
      suggestedFix: 'Check browser camera/mic permissions or upload an image/video file directly.',
    };
  }
  if (lower.includes('crypto') || lower.includes('decrypt')) {
    return {
      category: 'crypto',
      severity: 'warning',
      title: 'Encryption key mismatch or unreadable frame',
      suggestedFix: 'Reload keys or verify safety numbers with your contact.',
      fixActionId: 'reload_app',
      fixLabel: 'Reload App',
    };
  }
  return {
    category: 'runtime',
    severity: 'warning',
    title: 'Application runtime issue detected',
    suggestedFix: 'Retry the action or run Auto-Fix / Reload if layout feels stuck.',
    fixActionId: 'reload_app',
    fixLabel: 'Reload Safely',
  };
}

export function recordAppIssue(input: {
  category?: DiagnosticCategory;
  severity?: DiagnosticSeverity;
  title: string;
  detail: string;
  suggestedFix?: string;
  fixActionId?: DiagnosticFixActionId;
  fixLabel?: string;
  autoFixed?: boolean;
}): void {
  if (!state.enabled && !input.autoFixed) return;
  const cleanTitle = input.title.trim().slice(0, 120) || 'App issue detected';
  const cleanDetail = input.detail.trim().slice(0, 400) || cleanTitle;
  const now = Date.now();

  const existingIdx = state.issues.findIndex(
    (item) => !item.resolved && item.title === cleanTitle && item.detail === cleanDetail
  );

  if (existingIdx >= 0) {
    const next = [...state.issues];
    next[existingIdx] = {
      ...next[existingIdx],
      occurredAtMs: now,
      count: next[existingIdx].count + 1,
    };
    state = { ...state, issues: next };
    notifySubscribers();
    return;
  }

  const issue: AppDiagnosticIssue = {
    id: `diag_${++seqCounter}_${now}`,
    category: input.category || 'runtime',
    severity: input.severity || 'warning',
    title: cleanTitle,
    detail: cleanDetail,
    suggestedFix: input.suggestedFix || 'Run system scan or reload if issue persists.',
    fixActionId: input.fixActionId,
    fixLabel: input.fixLabel,
    occurredAtMs: now,
    count: 1,
    resolved: Boolean(input.autoFixed),
    autoFixed: input.autoFixed,
  };

  state = {
    ...state,
    issues: [issue, ...state.issues].slice(0, 40),
  };
  notifySubscribers();
}

export function dismissAppIssue(issueId: string): void {
  state = {
    ...state,
    issues: state.issues.map((i) => (i.id === issueId ? { ...i, resolved: true } : i)),
  };
  notifySubscribers();
}

export function clearResolvedIssues(): void {
  state = {
    ...state,
    issues: state.issues.filter((i) => !i.resolved),
  };
  notifySubscribers();
}

export function clearAllDiagnosticIssues(): void {
  state = { ...state, issues: [] };
  notifySubscribers();
}

async function checkIndexedDbStore(dbName: string): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  return new Promise<boolean>((resolve) => {
    try {
      const req = indexedDB.open(dbName);
      req.onsuccess = () => {
        try {
          req.result.close();
        } catch {
          // Ignore close error
        }
        resolve(true);
      };
      req.onerror = () => resolve(false);
      req.onblocked = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function runAutoHealthScan(options?: {
  isOnline?: boolean;
  firestoreOffline?: boolean;
  pendingOutboxCount?: number;
}): Promise<HealthCheckSummary[]> {
  const startedAt = Date.now();
  state = { ...state, scanning: true };
  notifySubscribers();

  const checks: HealthCheckSummary[] = [];

  // 1. Network & Cloud Sync
  const browserOnline =
    typeof options?.isOnline === 'boolean'
      ? options.isOnline
      : typeof navigator !== 'undefined'
      ? navigator.onLine
      : true;
  const fsOffline = Boolean(options?.firestoreOffline);
  checks.push({
    id: 'check_network',
    label: 'Network & Cloud Sync',
    category: 'network',
    status: !browserOnline || fsOffline ? 'warning' : 'ok',
    summary: !browserOnline
      ? 'Browser offline — queued messages will sync automatically on reconnect.'
      : fsOffline
      ? 'Firestore temporarily unreachable — local cache active.'
      : 'Connected and syncing smoothly.',
    checkedAtMs: Date.now(),
  });

  // 2. Web Crypto & Keystore
  const hasSubtle =
    typeof crypto !== 'undefined' && typeof crypto.subtle !== 'undefined';
  const keystoreOk = await checkIndexedDbStore('clearline_keystore_v1');
  checks.push({
    id: 'check_crypto',
    label: 'E2E Encryption & Keystore',
    category: 'crypto',
    status: hasSubtle && keystoreOk ? 'ok' : 'error',
    summary:
      hasSubtle && keystoreOk
        ? 'AES-GCM / ECDH hardware WebCrypto and IndexedDB keystore ready.'
        : 'WebCrypto or IndexedDB keystore is blocked in this browser context.',
    checkedAtMs: Date.now(),
  });
  if (!hasSubtle || !keystoreOk) {
    recordAppIssue({
      category: 'crypto',
      severity: 'critical',
      title: 'Encrypted keystore storage check failed',
      detail: 'Browser storage or WebCrypto API appears restricted.',
      suggestedFix: 'Ensure cookies/site storage are allowed and not in restricted sandbox.',
    });
  }

  // 3. Offline Outbox & Local Drafts Storage
  const draftsDbOk = await checkIndexedDbStore('clearline_media_drafts_v1');
  let localStorageOk = true;
  try {
    const probeKey = '__clearline_diag_probe__';
    localStorage.setItem(probeKey, '1');
    localStorage.removeItem(probeKey);
  } catch {
    localStorageOk = false;
  }
  const outboxCount = options?.pendingOutboxCount || 0;
  checks.push({
    id: 'check_storage',
    label: 'Auto-Drafts & Offline Outbox',
    category: 'storage',
    status: !draftsDbOk || !localStorageOk ? 'error' : outboxCount > 0 ? 'warning' : 'ok',
    summary:
      !draftsDbOk || !localStorageOk
        ? 'Local draft or preference storage is full or blocked.'
        : outboxCount > 0
        ? `${outboxCount} message(s) waiting in offline outbox.`
        : 'IndexedDB Media Drafts & Outbox healthy.',
    checkedAtMs: Date.now(),
  });
  if (outboxCount > 0 && browserOnline && !fsOffline) {
    recordAppIssue({
      category: 'storage',
      severity: 'warning',
      title: `${outboxCount} queued offline message(s) pending`,
      detail: 'Device is back online with unsent queued messages.',
      suggestedFix: 'Click Retry Sync to deliver queued messages immediately.',
      fixActionId: 'flush_outbox',
      fixLabel: 'Flush Outbox',
    });
  }

  // 4. Media & Recording Capabilities
  const hasMediaDevices =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
  const hasMediaRecorder = typeof MediaRecorder !== 'undefined';
  const hasCanvas =
    typeof document !== 'undefined' && Boolean(document.createElement('canvas').getContext('2d'));
  checks.push({
    id: 'check_media',
    label: 'Photo/Video Editor & Voice Engine',
    category: 'media',
    status: hasCanvas && hasMediaRecorder ? 'ok' : hasCanvas ? 'warning' : 'error',
    summary:
      hasCanvas && hasMediaRecorder && hasMediaDevices
        ? 'Canvas editor, MediaRecorder, and Camera/Mic APIs available.'
        : hasCanvas
        ? 'Photo editor ready; live camera/video recorder restricted by browser.'
        : 'HTML5 Canvas unavailable in this environment.',
    checkedAtMs: Date.now(),
  });

  state = {
    ...state,
    scanning: false,
    lastScanAtMs: startedAt,
    checks,
  };
  notifySubscribers();
  return checks;
}

export function installGlobalErrorMonitor(): () => void {
  if (typeof window === 'undefined' || initializedGlobalListeners) {
    return () => {};
  }
  initializedGlobalListeners = true;

  const onWindowError = (event: ErrorEvent) => {
    if (!state.enabled) return;
    const raw =
      event.error instanceof Error
        ? `${event.error.name}: ${event.error.message}`
        : event.message || 'Unknown script error';
    // Ignore benign ResizeObserver browser noise or Vite dev HMR messages
    if (
      raw.includes('ResizeObserver loop') ||
      raw.includes('@vite/client') ||
      raw.includes('SendBeforeConnectError')
    ) {
      return;
    }
    const info = classifyRuntimeError(raw);
    recordAppIssue({
      ...info,
      detail: event.filename
        ? `${raw} (${event.filename.split('/').pop()}:${event.lineno || 0})`
        : raw,
    });
  };

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    if (!state.enabled) return;
    const reason = event.reason;
    const raw =
      reason instanceof Error
        ? `${reason.name}: ${reason.message}`
        : typeof reason === 'string'
        ? reason
        : 'Unhandled async operation error';
    if (
      raw.includes('SendBeforeConnectError') ||
      raw.includes('@vite/client') ||
      raw.includes('WebSocket closed without opened')
    ) {
      return;
    }
    if (raw.includes('Pending promise was never set')) {
      event.preventDefault();
    }
    const info = classifyRuntimeError(raw);
    recordAppIssue({
      ...info,
      detail: raw,
    });
  };

  window.addEventListener('error', onWindowError);
  window.addEventListener('unhandledrejection', onUnhandledRejection);

  return () => {
    window.removeEventListener('error', onWindowError);
    window.removeEventListener('unhandledrejection', onUnhandledRejection);
    initializedGlobalListeners = false;
  };
}
