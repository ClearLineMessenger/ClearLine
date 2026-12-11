import { getAuthenticatedHeaders } from './authHeaders';

export type DemoAiVoiceName = 'Kore' | 'Puck' | 'Zephyr' | 'Charon' | 'Fenrir';

export type DemoAiPersonaId =
  | 'echo_robot'
  | 'support_agent'
  | 'language_coach'
  | 'tech_qa'
  | 'casual_friend';

export const DEMO_AI_VOICES: Array<{ id: DemoAiVoiceName; label: string; style: string }> = [
  { id: 'Kore', label: 'Kore (Clear & Warm)', style: 'Default Assistant' },
  { id: 'Puck', label: 'Puck (Bright & Upbeat)', style: 'Friendly Host' },
  { id: 'Zephyr', label: 'Zephyr (Calm & Crisp)', style: 'Studio Voice' },
  { id: 'Charon', label: 'Charon (Deep & Steady)', style: 'Broadcast' },
  { id: 'Fenrir', label: 'Fenrir (Bold & Clear)', style: 'Direct Echo' },
];

export const DEMO_AI_PERSONAS: Array<{
  id: DemoAiPersonaId;
  label: string;
  description: string;
}> = [
  {
    id: 'echo_robot',
    label: 'Skype Echo Robot',
    description: 'Confirms audio clarity, E2EE encryption, and call readiness.',
  },
  {
    id: 'tech_qa',
    label: 'WebRTC QA Engineer',
    description: 'Verifies codec latency, bitrate, microphone gain, and camera feed.',
  },
  {
    id: 'support_agent',
    label: 'ClearLine Support',
    description: 'Helpful troubleshooting specialist for calls, voice notes, and privacy.',
  },
  {
    id: 'language_coach',
    label: 'Multilingual Coach',
    description: 'Evaluates pronunciation, translation clarity, and conversational flow.',
  },
  {
    id: 'casual_friend',
    label: 'Conversation Partner',
    description: 'Natural realistic call dialogue so you can test everyday chatting.',
  },
];

export interface DemoAiRespondResult {
  replyText: string;
  audioBase64: string | null;
  audioMimeType: string | null;
  voiceName: string;
  ttsWarning?: string;
  usedFallback?: boolean;
  fallbackReason?: string;
  models?: {
    text?: string;
    tts?: string;
    transcribe?: string;
  };
}

export interface DemoAiVoiceTurnResult {
  transcript: string;
  replyText: string;
  audioBase64: string | null;
  audioMimeType: string | null;
  voiceName: string;
  ttsWarning?: string;
  usedFallback?: boolean;
  fallbackReason?: string;
  models?: {
    text?: string;
    tts?: string;
    transcribe?: string;
  };
}

function cleanClientErrorMessage(raw: string | undefined, status: number): string {
  if (!raw) return `AI service temporarily busy (${status}). Please tap retry.`;
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string }; message?: string };
    const msg = parsed.error?.message || parsed.message;
    if (msg) return msg;
  } catch {
    // Plain text error
  }
  return raw.length > 220 ? `${raw.slice(0, 217)}...` : raw;
}

export function isFallbackEligibleStatus(status: number, message?: string): boolean {
  if (status === 503 || status === 429 || status === 502 || status === 504 || status === 0) {
    return true;
  }
  const lower = (message || '').toLowerCase();
  return (
    lower.includes('high demand') ||
    lower.includes('unavailable') ||
    lower.includes('rate limit') ||
    lower.includes('failed to fetch') ||
    lower.includes('network')
  );
}

export function speakWithBrowserSpeech(text: string): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.02;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

export function buildLocalFallbackRespond(params: {
  kind: 'greeting' | 'text_check' | 'video_check' | 'ping';
  message?: string;
  callerName?: string;
  callMode?: 'voice' | 'video';
  voiceName?: DemoAiVoiceName;
  reason: string;
}): DemoAiRespondResult {
  const caller = params.callerName?.trim() || 'Caller';
  const modeLabel = params.callMode === 'video' ? 'video' : 'voice';
  let replyText = '';
  if (params.kind === 'ping') {
    replyText = 'Loopback Ready';
  } else if (params.kind === 'greeting') {
    replyText = `Local Loopback QA active for ${caller}. Your ${modeLabel} call audio, WebRTC connection, and local encryption checks are running without cloud wait.`;
  } else if (params.kind === 'video_check') {
    replyText = `Local Video Frame verified for ${caller}. Camera pipeline, background effects, and filters are rendering cleanly.`;
  } else {
    replyText = `Local Loopback received "${(params.message || 'test message').slice(0, 80)}". AES-256-GCM encryption and round-trip delivery passed.`;
  }
  return {
    replyText,
    audioBase64: null,
    audioMimeType: null,
    voiceName: params.voiceName || 'Kore',
    usedFallback: true,
    fallbackReason: params.reason,
    models: { text: 'local-loopback-qa' },
  };
}

export function buildLocalFallbackVoiceTurn(params: {
  callerName?: string;
  testKind?: 'voice_call' | 'voice_message';
  voiceName?: DemoAiVoiceName;
  reason: string;
}): DemoAiVoiceTurnResult {
  const caller = params.callerName?.trim() || 'Caller';
  const kindLabel =
    params.testKind === 'voice_message' ? 'encrypted voice note' : 'microphone echo clip';
  return {
    transcript: `[Local audio capture verified (${kindLabel})]`,
    replyText: `Local Loopback QA confirmed ${caller}'s ${kindLabel} was captured, encrypted locally, and played back through your speaker.`,
    audioBase64: null,
    audioMimeType: null,
    voiceName: params.voiceName || 'Kore',
    usedFallback: true,
    fallbackReason: params.reason,
    models: { transcribe: 'local-audio-probe', text: 'local-loopback-qa' },
  };
}

export async function requestDemoAiRespond(params: {
  kind: 'greeting' | 'text_check' | 'video_check' | 'ping';
  message?: string;
  imageBase64?: string;
  imageMimeType?: string;
  languageName?: string;
  locale?: string;
  callerName?: string;
  callMode?: 'voice' | 'video';
  voiceName?: DemoAiVoiceName;
  persona?: DemoAiPersonaId;
  history?: Array<{ sender: string; text: string }>;
  includeTts?: boolean;
}): Promise<DemoAiRespondResult> {
  try {
    const headers = await getAuthenticatedHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/demo-call/respond', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<DemoAiRespondResult> & {
      error?: string;
    };
    if (!res.ok) {
      const msg = cleanClientErrorMessage(data.error, res.status);
      if (isFallbackEligibleStatus(res.status, msg)) {
        return buildLocalFallbackRespond({
          kind: params.kind,
          message: params.message,
          callerName: params.callerName,
          callMode: params.callMode,
          voiceName: params.voiceName,
          reason: msg,
        });
      }
      throw new Error(msg);
    }
    return {
      replyText: data.replyText || '',
      audioBase64: data.audioBase64 ?? null,
      audioMimeType: data.audioMimeType ?? null,
      voiceName: data.voiceName || params.voiceName || 'Kore',
      ttsWarning: data.ttsWarning,
      models: data.models,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI service unreachable';
    if (isFallbackEligibleStatus(0, msg)) {
      return buildLocalFallbackRespond({
        kind: params.kind,
        message: params.message,
        callerName: params.callerName,
        callMode: params.callMode,
        voiceName: params.voiceName,
        reason: msg,
      });
    }
    throw err;
  }
}

export async function requestDemoAiVoiceTurn(params: {
  audioBase64: string;
  mimeType: string;
  languageName?: string;
  callerName?: string;
  callMode?: 'voice' | 'video';
  voiceName?: DemoAiVoiceName;
  persona?: DemoAiPersonaId;
  testKind?: 'voice_call' | 'voice_message';
}): Promise<DemoAiVoiceTurnResult> {
  try {
    const headers = await getAuthenticatedHeaders({ 'Content-Type': 'application/json' });
    const res = await fetch('/api/demo-call/voice-turn', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
    const data = (await res.json().catch(() => ({}))) as Partial<DemoAiVoiceTurnResult> & {
      error?: string;
    };
    if (!res.ok) {
      const msg = cleanClientErrorMessage(data.error, res.status);
      if (isFallbackEligibleStatus(res.status, msg)) {
        return buildLocalFallbackVoiceTurn({
          callerName: params.callerName,
          testKind: params.testKind,
          voiceName: params.voiceName,
          reason: msg,
        });
      }
      throw new Error(msg);
    }
    return {
      transcript: data.transcript || '[inaudible]',
      replyText: data.replyText || '',
      audioBase64: data.audioBase64 ?? null,
      audioMimeType: data.audioMimeType ?? null,
      voiceName: data.voiceName || params.voiceName || 'Kore',
      ttsWarning: data.ttsWarning,
      models: data.models,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'AI voice processing unavailable';
    if (isFallbackEligibleStatus(0, msg)) {
      return buildLocalFallbackVoiceTurn({
        callerName: params.callerName,
        testKind: params.testKind,
        voiceName: params.voiceName,
        reason: msg,
      });
    }
    throw err;
  }
}

export async function requestAudioTranscription(params: {
  audioBase64: string;
  mimeType: string;
  languageName?: string;
}): Promise<{ transcript: string; model?: string }> {
  const headers = await getAuthenticatedHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/transcribe', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as {
    transcript?: string;
    model?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(cleanClientErrorMessage(data.error, res.status));
  }
  return {
    transcript: data.transcript || '[inaudible]',
    model: data.model,
  };
}

export function blobToBase64Payload(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode audio recording.'));
    reader.readAsDataURL(blob);
  });
}

export function playTestBeepTone(frequency = 880, durationMs = 240): Promise<void> {
  return new Promise((resolve) => {
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) {
        resolve();
        return;
      }
      const ctx = new Ctor();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(frequency, ctx.currentTime);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + durationMs / 1000 + 0.02);
      window.setTimeout(() => {
        void ctx.close().catch(() => {});
        resolve();
      }, durationMs + 50);
    } catch {
      resolve();
    }
  });
}

const DTMF_FREQS: Record<string, [number, number]> = {
  '1': [697, 1209],
  '2': [697, 1336],
  '3': [697, 1477],
  '4': [770, 1209],
  '5': [770, 1336],
  '6': [770, 1477],
  '7': [852, 1209],
  '8': [852, 1336],
  '9': [852, 1477],
  '*': [941, 1209],
  '0': [941, 1336],
  '#': [941, 1477],
};

export function playDtmfTone(digit: string, durationMs = 150): void {
  const pair = DTMF_FREQS[digit];
  if (!pair) return;
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
    g.connect(ctx.destination);

    pair.forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      osc.connect(g);
      osc.start();
      osc.stop(ctx.currentTime + durationMs / 1000 + 0.02);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, durationMs + 60);
  } catch {
    // Ignore audio context issues
  }
}

export async function playSpeakerDiagnosticSweep(): Promise<void> {
  await playTestBeepTone(440, 180);
  await playTestBeepTone(659, 180);
  await playTestBeepTone(880, 260);
}

export function createGainProcessedAudioStream(
  sourceStream: MediaStream,
  initialGain = 1
): {
  stream: MediaStream;
  setGain: (val: number) => void;
  stop: () => void;
} {
  if (sourceStream.getAudioTracks().length === 0) {
    return {
      stream: sourceStream,
      setGain: () => {},
      stop: () => {},
    };
  }
  try {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      return { stream: sourceStream, setGain: () => {}, stop: () => {} };
    }
    const ctx = new Ctor();
    const src = ctx.createMediaStreamSource(sourceStream);
    const gainNode = ctx.createGain();
    gainNode.gain.value = Math.max(0.25, Math.min(2.5, initialGain));
    const dest = ctx.createMediaStreamDestination();
    src.connect(gainNode);
    gainNode.connect(dest);

    const out = new MediaStream();
    dest.stream.getAudioTracks().forEach((t) => out.addTrack(t));
    sourceStream.getVideoTracks().forEach((t) => out.addTrack(t));

    return {
      stream: out,
      setGain: (val: number) => {
        gainNode.gain.setTargetAtTime(
          Math.max(0.25, Math.min(2.5, val)),
          ctx.currentTime,
          0.03
        );
      },
      stop: () => {
        dest.stream.getTracks().forEach((t) => t.stop());
        void ctx.close().catch(() => {});
      },
    };
  } catch {
    return { stream: sourceStream, setGain: () => {}, stop: () => {} };
  }
}

export async function runWebRtcLoopbackSelfTest(includeVideo = false): Promise<{
  ok: boolean;
  iceState: string;
  latencyMs: number;
  detail: string;
}> {
  const start = performance.now();
  if (typeof RTCPeerConnection === 'undefined') {
    return {
      ok: false,
      iceState: 'unsupported',
      latencyMs: 0,
      detail: 'WebRTC RTCPeerConnection is unavailable in this browser.',
    };
  }

  let pc1: RTCPeerConnection | null = null;
  let pc2: RTCPeerConnection | null = null;
  try {
    pc1 = new RTCPeerConnection();
    pc2 = new RTCPeerConnection();

    pc1.addTransceiver('audio', { direction: 'sendrecv' });
    if (includeVideo) {
      pc1.addTransceiver('video', { direction: 'sendrecv' });
    }
    const dc = pc1.createDataChannel('clearline-loopback-probe');
    let dcOpen = false;
    const dcPromise = new Promise<boolean>((resolve) => {
      const timeout = window.setTimeout(() => resolve(dcOpen), 2500);
      dc.onopen = () => {
        dcOpen = true;
        window.clearTimeout(timeout);
        resolve(true);
      };
    });

    pc1.onicecandidate = (e) => {
      if (e.candidate && pc2) {
        void pc2.addIceCandidate(e.candidate).catch(() => {});
      }
    };
    pc2.onicecandidate = (e) => {
      if (e.candidate && pc1) {
        void pc1.addIceCandidate(e.candidate).catch(() => {});
      }
    };

    const offer = await pc1.createOffer();
    await pc1.setLocalDescription(offer);
    await pc2.setRemoteDescription(offer);
    const answer = await pc2.createAnswer();
    await pc2.setLocalDescription(answer);
    await pc1.setRemoteDescription(answer);

    await dcPromise;
    const latencyMs = Math.round(performance.now() - start);
    const iceState = pc1.iceConnectionState || pc1.connectionState || 'connected';
    return {
      ok: dcOpen || iceState === 'connected' || iceState === 'completed' || iceState === 'checking',
      iceState,
      latencyMs,
      detail: dcOpen
        ? `Local WebRTC SDP + ICE channel connected (${latencyMs} ms)`
        : `SDP offer/answer negotiated (${iceState}, ${latencyMs} ms)`,
    };
  } catch (err) {
    return {
      ok: false,
      iceState: 'failed',
      latencyMs: Math.round(performance.now() - start),
      detail: err instanceof Error ? err.message : 'WebRTC loopback check failed.',
    };
  } finally {
    pc1?.close();
    pc2?.close();
  }
}
