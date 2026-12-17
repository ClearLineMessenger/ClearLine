import { readBlobAsDataUrl } from './crypto';

export const MAX_ENCRYPTED_VIDEO_RAW_BYTES = 3_500_000;
export const MAX_ENCRYPTED_VIDEO_DATA_URL_LEN = 4_750_000;
export const MAX_COMPRESSED_SOURCE_VIDEO_BYTES = 45 * 1024 * 1024;
export const MAX_VIDEO_CLIP_DURATION_SEC = 45;

export interface ExtractedVideoMeta {
  durationSec?: number;
  width?: number;
  height?: number;
  posterDataUrl?: string;
}

export function isVideoFileLike(file: Pick<File, 'type' | 'name'>): boolean {
  if (file.type && file.type.startsWith('video/')) return true;
  return /\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name || '');
}

export function detectVideoMimeType(file: Pick<File, 'type' | 'name'>): string {
  const rawType = (file.type || '').trim().toLowerCase();
  if (rawType.startsWith('video/')) {
    // Normalize video/quicktime or codec-suffixed strings cleanly within Firestore 100-char limit
    return rawType.slice(0, 100);
  }
  const lowerName = (file.name || '').toLowerCase();
  if (lowerName.endsWith('.webm')) return 'video/webm';
  if (lowerName.endsWith('.mov')) return 'video/quicktime';
  if (lowerName.endsWith('.ogv')) return 'video/ogg';
  return 'video/mp4';
}

export function fitsEncryptedVideoBudget(byteLength: number, dataUrlLength?: number): boolean {
  if (byteLength > MAX_ENCRYPTED_VIDEO_RAW_BYTES) return false;
  if (typeof dataUrlLength === 'number' && dataUrlLength > MAX_ENCRYPTED_VIDEO_DATA_URL_LEN) {
    return false;
  }
  return true;
}

export function clampVideoTrimRange(
  durationSec: number,
  startSec: number,
  endSec: number,
  maxClipSec = MAX_VIDEO_CLIP_DURATION_SEC
): { startSec: number; endSec: number; clipDurationSec: number } {
  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 1;
  const clampedStart = Math.max(0, Math.min(safeDuration - 0.5, Number.isFinite(startSec) ? startSec : 0));
  const rawEnd = Number.isFinite(endSec) ? endSec : safeDuration;
  const clampedEnd = Math.max(
    Math.min(safeDuration, clampedStart + 0.5),
    Math.min(safeDuration, clampedStart + maxClipSec, rawEnd)
  );
  return {
    startSec: Number(clampedStart.toFixed(1)),
    endSec: Number(clampedEnd.toFixed(1)),
    clipDurationSec: Math.max(0.5, Number((clampedEnd - clampedStart).toFixed(1))),
  };
}

export function calculateTargetVideoBitrate(clipDurationSec: number, hdEnabled: boolean): number {
  const safeSec = Math.max(1, Math.min(MAX_VIDEO_CLIP_DURATION_SEC, clipDurationSec));
  // Target ~2.95 MB total payload (audio + video) so base64 stays safely under 4.75 MB (16 chunks)
  const targetTotalBps = Math.floor((2_950_000 * 8) / safeSec);
  const audioReserveBps = 64_000;
  const maxVideoBps = hdEnabled ? 1_800_000 : 1_100_000;
  return Math.max(220_000, Math.min(maxVideoBps, targetTotalBps - audioReserveBps));
}

export function extractVideoMetadataAndPoster(src: string): Promise<ExtractedVideoMeta | null> {
  if (typeof document === 'undefined' || !src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const vid = document.createElement('video');
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'metadata';
    let settled = false;
    const finish = (val: ExtractedVideoMeta | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      vid.onloadedmetadata = null;
      vid.onseeked = null;
      vid.onerror = null;
      vid.removeAttribute('src');
      vid.load();
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(null), 3200);
    vid.onerror = () => finish(null);
    vid.onloadedmetadata = () => {
      const durationSec =
        Number.isFinite(vid.duration) && vid.duration > 0 ? Math.round(vid.duration) : undefined;
      const width = vid.videoWidth > 0 ? vid.videoWidth : undefined;
      const height = vid.videoHeight > 0 ? vid.videoHeight : undefined;
      try {
        vid.currentTime = Math.min(0.35, Math.max(0.05, (vid.duration || 1) * 0.1));
      } catch {
        finish({ durationSec, width, height });
      }
    };
    vid.onseeked = () => {
      const durationSec =
        Number.isFinite(vid.duration) && vid.duration > 0 ? Math.round(vid.duration) : undefined;
      const width = vid.videoWidth > 0 ? vid.videoWidth : undefined;
      const height = vid.videoHeight > 0 ? vid.videoHeight : undefined;
      let posterDataUrl: string | undefined;
      try {
        if (width && height) {
          const maxDim = 380;
          const scale = Math.min(1, maxDim / Math.max(width, height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(2, Math.round(width * scale));
          canvas.height = Math.max(2, Math.round(height * scale));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
            const candidate = canvas.toDataURL('image/jpeg', 0.72);
            if (candidate.length <= 75_000) {
              posterDataUrl = candidate;
            }
          }
        }
      } catch {
        // Ignore cross-codec poster failures
      }
      finish({ durationSec, width, height, posterDataUrl });
    };
    vid.src = src;
  });
}

function pickSupportedRecorderMime(muted: boolean): string {
  if (typeof MediaRecorder === 'undefined') return 'video/webm';
  const candidates = muted
    ? [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4;codecs=avc1',
        'video/mp4',
      ]
    : [
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9,opus',
        'video/webm',
        'video/mp4;codecs=avc1,mp4a',
        'video/mp4',
      ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}

export async function transcodeVideoToFit(
  source: string | Blob,
  options: {
    hdEnabled?: boolean;
    trimStartSec?: number;
    trimEndSec?: number;
    muteAudio?: boolean;
    onProgress?: (pct: number) => void;
  } = {}
): Promise<{
  dataUrl: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  width?: number;
  height?: number;
  posterDataUrl?: string;
}> {
  if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error('Video compression is not supported in this browser. Pick a video under 3.5 MB.');
  }

  const objectUrl = typeof source === 'string' ? source : URL.createObjectURL(source);
  const revokeNeeded = typeof source !== 'string';

  try {
    const vid = document.createElement('video');
    vid.playsInline = true;
    vid.preload = 'auto';
    vid.muted = Boolean(options.muteAudio);
    vid.volume = options.muteAudio ? 0 : 1;
    vid.src = objectUrl;

    await new Promise<void>((resolve, reject) => {
      const t = window.setTimeout(() => reject(new Error('Timed out loading video for compression.')), 8000);
      vid.onloadedmetadata = () => {
        window.clearTimeout(t);
        resolve();
      };
      vid.onerror = () => {
        window.clearTimeout(t);
        reject(new Error('Unable to decode selected video format. Try MP4 or WebM.'));
      };
    });

    const totalDur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : 10;
    const { startSec, endSec, clipDurationSec } = clampVideoTrimRange(
      totalDur,
      options.trimStartSec ?? 0,
      options.trimEndSec ?? totalDur
    );

    const srcW = vid.videoWidth || 640;
    const srcH = vid.videoHeight || 360;
    const maxDim = options.hdEnabled ? 720 : 480;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const outW = Math.max(2, Math.round((srcW * scale) / 2) * 2);
    const outH = Math.max(2, Math.round((srcH * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.captureStream !== 'function') {
      throw new Error('Video canvas compression unavailable in this browser. Pick a video under 3.5 MB.');
    }

    const canvasStream = canvas.captureStream(24);
    const captureTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Preserve audio track if not muted and browser exposes captureStream on HTMLVideoElement
    if (!options.muteAudio) {
      const vidWithCapture = vid as HTMLVideoElement & {
        captureStream?: () => MediaStream;
        mozCaptureStream?: () => MediaStream;
      };
      const rawVidStream =
        typeof vidWithCapture.captureStream === 'function'
          ? vidWithCapture.captureStream()
          : typeof vidWithCapture.mozCaptureStream === 'function'
          ? vidWithCapture.mozCaptureStream()
          : null;
      if (rawVidStream) {
        rawVidStream.getAudioTracks().forEach((t) => captureTracks.push(t));
      }
    }

    const combinedStream = new MediaStream(captureTracks);
    const mimeType = pickSupportedRecorderMime(Boolean(options.muteAudio));
    const videoBitsPerSecond = calculateTargetVideoBitrate(
      clipDurationSec,
      Boolean(options.hdEnabled)
    );

    const recorder = mimeType
      ? new MediaRecorder(combinedStream, {
          mimeType,
          videoBitsPerSecond,
          audioBitsPerSecond: options.muteAudio ? undefined : 64_000,
        })
      : new MediaRecorder(combinedStream, { videoBitsPerSecond });

    const recordedChunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) recordedChunks.push(ev.data);
    };

    if (startSec > 0) {
      vid.currentTime = startSec;
      await new Promise<void>((resolve) => {
        const t = window.setTimeout(resolve, 1500);
        vid.onseeked = () => {
          window.clearTimeout(t);
          resolve();
        };
      });
    }

    let posterDataUrl: string | undefined;
    ctx.drawImage(vid, 0, 0, outW, outH);
    try {
      const candidatePoster = canvas.toDataURL('image/jpeg', 0.72);
      if (candidatePoster.length <= 75_000) posterDataUrl = candidatePoster;
    } catch {
      // Ignore poster error
    }

    const stoppedPromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        const finalType = (recorder.mimeType || mimeType || 'video/webm').split(';')[0] || 'video/webm';
        resolve(new Blob(recordedChunks, { type: finalType }));
      };
      recorder.onerror = () => reject(new Error('Failed to encode compressed video.'));
    });

    let rafId = 0;
    let finishing = false;
    const stopRecordingLoop = () => {
      if (finishing) return;
      finishing = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      try {
        vid.pause();
      } catch {
        // Ignore pause error
      }
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    };

    const drawFrame = () => {
      if (finishing) return;
      ctx.drawImage(vid, 0, 0, outW, outH);
      const progressed = Math.max(0, vid.currentTime - startSec);
      const pct = Math.min(99, Math.round((progressed / clipDurationSec) * 100));
      options.onProgress?.(pct);
      if (vid.currentTime >= endSec || vid.ended) {
        stopRecordingLoop();
        return;
      }
      rafId = window.requestAnimationFrame(drawFrame);
    };

    recorder.start(250);
    await vid.play();
    rafId = window.requestAnimationFrame(drawFrame);

    // Failsafe timeout slightly above clip duration
    const failsafe = window.setTimeout(
      stopRecordingLoop,
      Math.round((clipDurationSec + 2.5) * 1000)
    );

    const outBlob = await stoppedPromise;
    window.clearTimeout(failsafe);
    combinedStream.getTracks().forEach((t) => t.stop());
    options.onProgress?.(100);

    const dataUrl = await readBlobAsDataUrl(outBlob);
    if (!fitsEncryptedVideoBudget(outBlob.size, dataUrl.length)) {
      throw new Error(
        `Video clip is still ${(outBlob.size / (1024 * 1024)).toFixed(1)} MB after compression. Trim a shorter clip (under 3.5 MB).`
      );
    }

    const cleanMime = (outBlob.type || 'video/webm').split(';')[0] || 'video/webm';
    return {
      dataUrl,
      mimeType: cleanMime.slice(0, 100),
      sizeBytes: outBlob.size,
      durationSec: Math.max(1, Math.round(clipDurationSec)),
      width: outW,
      height: outH,
      posterDataUrl,
    };
  } finally {
    if (revokeNeeded) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}

export async function prepareVideoAttachmentFromFile(
  file: File,
  options: {
    hdEnabled?: boolean;
    onProgress?: (pct: number) => void;
  } = {}
): Promise<{
  dataUrl: string;
  mimeType: string;
  sizeBytes: number;
  durationSec?: number;
  width?: number;
  height?: number;
  posterDataUrl?: string;
  wasCompressed: boolean;
}> {
  if (file.size > MAX_COMPRESSED_SOURCE_VIDEO_BYTES) {
    throw new Error(
      `"${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB. Choose a video under 45 MB.`
    );
  }

  const mimeType = detectVideoMimeType(file);
  if (file.size <= MAX_ENCRYPTED_VIDEO_RAW_BYTES) {
    const dataUrl = await readBlobAsDataUrl(file);
    if (fitsEncryptedVideoBudget(file.size, dataUrl.length)) {
      const meta = await extractVideoMetadataAndPoster(dataUrl);
      options.onProgress?.(100);
      return {
        dataUrl,
        mimeType,
        sizeBytes: file.size,
        durationSec: meta?.durationSec,
        width: meta?.width,
        height: meta?.height,
        posterDataUrl: meta?.posterDataUrl,
        wasCompressed: false,
      };
    }
  }

  // File exceeds 3.5 MB encrypted limit — auto-compress to WhatsApp mobile size
  const compressed = await transcodeVideoToFit(file, {
    hdEnabled: options.hdEnabled,
    onProgress: options.onProgress,
  });
  return {
    ...compressed,
    wasCompressed: true,
  };
}
