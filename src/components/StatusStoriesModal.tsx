import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Ban,
  Bookmark,
  Camera,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  Flag,
  Forward,
  Globe,
  Image as ImageIcon,
  Infinity as InfinityIcon,
  Loader2,
  LocateFixed,
  MapPin,
  MoreVertical,
  Palette,
  Pause,
  Play,
  Plus,
  Search,
  Send,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Type,
  Users,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ActionMenu, type ActionMenuItem } from './ActionMenu';
import {
  createStatusPost,
  deleteStatusPost,
  fetchStatusVideoDataUrl,
  markStatusViewed,
  resolveGlobalFeedAudienceUids,
} from '../lib/chatService';
import { compressImageToFit, dataUrlToBlob, readBlobAsDataUrl } from '../lib/crypto';
import {
  detectDeviceGpsLocation,
  searchWorldwidePlaces,
  type WorldwidePlaceSuggestion,
} from '../lib/geolocation';
import { resolveCompactAuthorPhotoRef } from '../lib/profileVisuals';
import {
  canViewerSeeOnlineStatus,
  formatPeerLastSeenLabel,
  resolveEffectivePresence,
} from '../lib/presence';
import { AnimatedPresenceBadge, AnimatedWatchingEye } from './PresenceIndicator';
import { ProfileAvatar } from './ProfileMediaVisuals';
import type {
  HideDurationMode,
  PhoneContact,
  ReportTargetInput,
  StatusAudienceType,
  StatusDurationHours,
  StatusFontStyle,
  StatusPost,
  StatusPostKind,
  UserContact,
  UserDirectoryEntry,
  UserPrivateProfile,
} from '../types/chat';

interface StatusStoriesModalProps {
  isOpen: boolean;
  initialMode: 'hub' | 'compose' | 'view';
  initialComposeKind?: StatusPostKind;
  initialAuthorId?: string | null;
  onClose: () => void;
  profile: UserPrivateProfile;
  peerDirectories?: Record<string, UserDirectoryEntry>;
  savedContacts?: UserContact[];
  phoneContacts?: PhoneContact[];
  isAdmin: boolean;
  locale: string;
  nowMs?: number;
  statusPosts: StatusPost[];
  defaultDurationHours?: StatusDurationHours;
  allowStatuses?: boolean;
  autoAdvanceStories?: boolean;
  onOpenUserProfile?: (uid: string) => void;
  onToggleReaction?: (statusId: string, emoji: string) => Promise<void>;
  onReplyToStatus?: (status: StatusPost, replyText: string) => Promise<void>;
  onForwardToChat?: (payload: {
    senderName: string;
    kind: 'text' | 'image';
    text: string;
    mediaDataUrl?: string;
    mediaName?: string;
  }) => void;
  onHideStatus?: (status: StatusPost, durationMode: HideDurationMode, customHours?: number) => void;
  onBlockUser?: (uid: string, name: string, username?: string) => void;
  onReportTarget?: (target: ReportTargetInput) => void;
  onOpenMediaEditor?: (
    media?: {
      kind: 'image' | 'video';
      dataUrl: string;
      mimeType: string;
      name?: string;
      durationSec?: number;
      caption?: string;
    } | null,
    onApply?: (res: {
      kind: 'image' | 'video';
      dataUrl: string;
      mimeType: string;
      durationSec?: number;
      caption?: string;
    }) => void
  ) => void;
}

const DURATION_OPTIONS: { hours: StatusDurationHours; label: string }[] = [
  { hours: 24, label: '24 Hours' },
  { hours: 48, label: '2 Days' },
  { hours: 72, label: '3 Days' },
  { hours: 96, label: '4 Days' },
  { hours: 120, label: '5 Days' },
  { hours: 144, label: '6 Days' },
  { hours: 168, label: '7 Days' },
];

const TEXT_BACKGROUNDS: { id: string; label: string; className: string }[] = [
  { id: 'emerald', label: 'Emerald', className: 'bg-gradient-to-br from-emerald-600 to-teal-900' },
  { id: 'slate', label: 'Midnight', className: 'bg-gradient-to-br from-slate-800 to-slate-950' },
  { id: 'ocean', label: 'Ocean', className: 'bg-gradient-to-br from-sky-600 to-indigo-900' },
  { id: 'amber', label: 'Sunset', className: 'bg-gradient-to-br from-amber-600 to-rose-800' },
  { id: 'plum', label: 'Plum', className: 'bg-gradient-to-br from-fuchsia-700 to-slate-900' },
];

const QUICK_EMOJIS = ['✨', '🔥', '🎉', '💚', '🙌', '🚀'];
const STATUS_REACTION_EMOJIS = ['❤️', '🔥', '😂', '😮', '👏', '💚', '🎉', '🙌'];

function formatRemainingTime(expiresAtMs: number | undefined): string {
  if (!expiresAtMs) return '';
  const diffMs = Math.max(0, expiresAtMs - Date.now());
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}d ${hours}h left`;
  if (totalHours > 0) return `${totalHours}h left`;
  const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
  return `${mins}m left`;
}

export const StatusStoriesModal: React.FC<StatusStoriesModalProps> = ({
  isOpen,
  initialMode,
  initialComposeKind = 'text',
  initialAuthorId,
  onClose,
  profile,
  peerDirectories = {},
  savedContacts = [],
  phoneContacts = [],
  isAdmin,
  locale,
  nowMs,
  statusPosts,
  defaultDurationHours = 24,
  allowStatuses = true,
  autoAdvanceStories = true,
  onOpenUserProfile,
  onToggleReaction,
  onReplyToStatus,
  onForwardToChat,
  onHideStatus,
  onBlockUser,
  onReportTarget,
  onOpenMediaEditor,
}) => {
  const effectiveNowMs = nowMs ?? Date.now();
  const [mode, setMode] = useState<'hub' | 'compose' | 'view'>(
    initialMode === 'compose' && allowStatuses ? 'compose' : initialAuthorId ? 'view' : 'hub'
  );

  // Composer state
  const [kind, setKind] = useState<StatusPostKind>(initialComposeKind);
  const [textContent, setTextContent] = useState('');
  const [bgStyle, setBgStyle] = useState('emerald');
  const [fontStyle, setFontStyle] = useState<StatusFontStyle>('sans');
  const [textSizePx, setTextSizePx] = useState(20);
  const [locationLabel, setLocationLabel] = useState('');
  const [placeSuggestions, setPlaceSuggestions] = useState<WorldwidePlaceSuggestion[]>([]);
  const [coarsenGpsPrivacy, setCoarsenGpsPrivacy] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [savedStatusIds, setSavedStatusIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`clearline_saved_statuses_${profile.uid}`);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [audienceType, setAudienceType] = useState<StatusAudienceType>('everyone');
  const [specificUids, setSpecificUids] = useState<string[]>([]);
  const [durationHours, setDurationHours] = useState<StatusDurationHours>(defaultDurationHours);
  const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
  const [imageQualityPct, setImageQualityPct] = useState(82);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [videoDataUrl, setVideoDataUrl] = useState<string | null>(null);
  const [videoMimeType, setVideoMimeType] = useState<string>('video/webm');
  const [videoMaxSec, setVideoMaxSec] = useState<30 | 60>(30);
  const [videoDurationSec, setVideoDurationSec] = useState<number>(0);

  const [recordingVideo, setRecordingVideo] = useState(false);
  const [capturingPhoto, setCapturingPhoto] = useState(false);
  const [photoFacingMode, setPhotoFacingMode] = useState<'user' | 'environment'>('environment');
  const [showMyStatuses, setShowMyStatuses] = useState(false);
  const [deletingStatusId, setDeletingStatusId] = useState<string | null>(null);
  const [recordedSec, setRecordedSec] = useState(0);
  const [processingMedia, setProcessingMedia] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Viewer & hub state
  const [statusSearchQuery, setStatusSearchQuery] = useState('');
  const [selectedAuthorId, setSelectedAuthorId] = useState<string | null>(initialAuthorId || null);
  const [storyIndex, setStoryIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [holdPaused, setHoldPaused] = useState(false);
  const [showViewersDrawer, setShowViewersDrawer] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [storyProgress, setStoryProgress] = useState(0);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replyNotice, setReplyNotice] = useState<string | null>(null);
  const [loadedVideoUrl, setLoadedVideoUrl] = useState<string | null>(null);
  const [loadingVideo, setLoadingVideo] = useState(false);
  const [videoPlaybackError, setVideoPlaybackError] = useState<string | null>(null);
  const [imagePlaybackError, setImagePlaybackError] = useState(false);
  const [videoRetryNonce, setVideoRetryNonce] = useState(0);
  const [floatingBursts, setFloatingBursts] = useState<
    { id: string; emoji: string; xOffset: number }[]
  >([]);
  const [burstingEmoji, setBurstingEmoji] = useState<string | null>(null);

  const burstSeqRef = useRef(0);
  const holdTimerRef = useRef<number | null>(null);
  const storyVideoRef = useRef<HTMLVideoElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const livePreviewRef = useRef<HTMLVideoElement | null>(null);
  const photoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const photoStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const videoChunksRef = useRef<Blob[]>([]);
  const recordIntervalRef = useRef<number | null>(null);
  const cancelRecordingRef = useRef<boolean>(false);

  const stopPhotoCapture = () => {
    photoStreamRef.current?.getTracks().forEach((t) => t.stop());
    photoStreamRef.current = null;
    if (photoPreviewRef.current) {
      photoPreviewRef.current.srcObject = null;
    }
    setCapturingPhoto(false);
  };

  const stopCameraStream = (cancel = true) => {
    cancelRecordingRef.current = cancel;
    if (recordIntervalRef.current !== null) {
      window.clearInterval(recordIntervalRef.current);
      recordIntervalRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore recorder already inactive
      }
    }
    if (cancel) {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
      stopPhotoCapture();
    }
    setRecordingVideo(false);
  };

  useEffect(() => {
    if (!isOpen) {
      stopCameraStream(true);
      setShowViewersDrawer(false);
      setHoldPaused(false);
      return;
    }
    const targetMode: 'hub' | 'compose' | 'view' =
      initialMode === 'compose' && allowStatuses
        ? 'compose'
        : initialAuthorId
          ? 'view'
          : 'hub';
    setMode(targetMode);
    setDurationHours(defaultDurationHours);
    setSelectedAuthorId(initialAuthorId || null);
    if (initialAuthorId) {
      const targetPosts = statusPosts
        .filter((p) => p.authorId === initialAuthorId)
        .sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
      const firstUnseenIdx = targetPosts.findIndex(
        (p) => p.authorId !== profile.uid && !(p.viewedBy || []).includes(profile.uid)
      );
      setStoryIndex(firstUnseenIdx >= 0 ? firstUnseenIdx : 0);
    } else {
      setStoryIndex(0);
    }
    setIsPaused(false);
    setHoldPaused(false);
    setShowViewersDrawer(false);
    setShowMyStatuses(false);
    setStatusSearchQuery('');
    setStoryProgress(0);
    setReplyText('');
    setReplyNotice(null);
    setError(null);
    setVideoPlaybackError(null);
    setImagePlaybackError(false);
    setUploadProgress(null);
  }, [isOpen, initialMode, initialAuthorId, defaultDurationHours, allowStatuses]);

  // Attach active camera stream once livePreviewRef mounts into the DOM
  useEffect(() => {
    if (!recordingVideo || !livePreviewRef.current || !mediaStreamRef.current) return;
    livePreviewRef.current.srcObject = mediaStreamRef.current;
    void livePreviewRef.current.play().catch(() => {});
  }, [recordingVideo]);

  // Attach active photo camera stream once photoPreviewRef mounts into the DOM
  useEffect(() => {
    if (!capturingPhoto || !photoPreviewRef.current || !photoStreamRef.current) return;
    photoPreviewRef.current.srcObject = photoStreamRef.current;
    void photoPreviewRef.current.play().catch(() => {});
  }, [capturingPhoto]);

  useEffect(() => {
    return () => {
      stopCameraStream(true);
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
    };
  }, []);

  // Group statuses by author with seen/unseen tracking
  const groupedAuthors = useMemo(() => {
    const map = new Map<
      string,
      {
        authorId: string;
        authorName: string;
        authorUsername?: string;
        authorPhotoURL?: string;
        posts: StatusPost[];
        hasUnseen: boolean;
        latestCreatedMs: number;
      }
    >();
    const sorted = [...statusPosts].sort(
      (a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0)
    );
    for (const post of sorted) {
      const peer = peerDirectories[post.authorId];
      const postMs = post.createdAt?.toMillis?.() ?? 0;
      const postUnseen =
        post.authorId !== profile.uid && !(post.viewedBy || []).includes(profile.uid);
      const existing = map.get(post.authorId);
      if (existing) {
        existing.posts.push(post);
        existing.hasUnseen = existing.hasUnseen || postUnseen;
        existing.latestCreatedMs = Math.max(existing.latestCreatedMs, postMs);
      } else {
        map.set(post.authorId, {
          authorId: post.authorId,
          authorName: peer?.displayName || post.authorName,
          authorUsername: post.authorUsername || peer?.username,
          authorPhotoURL: post.authorPhotoURL,
          posts: [post],
          hasUnseen: postUnseen,
          latestCreatedMs: postMs,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.authorId === profile.uid) return -1;
      if (b.authorId === profile.uid) return 1;
      if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
      return b.latestCreatedMs - a.latestCreatedMs;
    });
  }, [statusPosts, peerDirectories, profile.uid]);

  const activeGroup = useMemo(() => {
    if (groupedAuthors.length === 0) return null;
    if (selectedAuthorId) {
      return groupedAuthors.find((g) => g.authorId === selectedAuthorId) || groupedAuthors[0];
    }
    return groupedAuthors[0];
  }, [groupedAuthors, selectedAuthorId]);

  const currentStory = activeGroup?.posts[storyIndex] || activeGroup?.posts[0] || null;

  // Lazy-fetch chunked video payload when viewing a video status
  useEffect(() => {
    setImagePlaybackError(false);
    setVideoPlaybackError(null);
    if (!isOpen || mode !== 'view' || !currentStory) {
      setLoadedVideoUrl(null);
      return;
    }
    if (currentStory.kind !== 'video') {
      setLoadedVideoUrl(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    setLoadingVideo(true);
    setLoadedVideoUrl(null);
    void fetchStatusVideoDataUrl(
      currentStory.id,
      currentStory.authorId,
      currentStory.videoChunkCount
    )
      .then((dataUrl) => {
        if (cancelled) return;
        try {
          const blob = dataUrlToBlob(dataUrl, currentStory.videoMimeType || 'video/webm');
          if (blob.size > 0) {
            objectUrl = URL.createObjectURL(blob);
            setLoadedVideoUrl(objectUrl);
            return;
          }
        } catch {
          // Fall back to direct data URL if blob conversion fails
        }
        setLoadedVideoUrl(dataUrl);
      })
      .catch((err) => {
        if (!cancelled) {
          setVideoPlaybackError(
            err instanceof Error ? err.message : 'Unable to load video status.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingVideo(false);
      });
    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [isOpen, mode, currentStory?.id, currentStory?.videoChunkCount, videoRetryNonce]);

  // Track status view when opening another person's status
  useEffect(() => {
    if (!isOpen || mode !== 'view' || !currentStory) return;
    setStoryProgress(0);
    setReplyText('');
    setReplyNotice(null);
    if (
      currentStory.authorId !== profile.uid &&
      !(currentStory.viewedBy || []).includes(profile.uid)
    ) {
      void markStatusViewed(currentStory.id, profile.uid);
    }
  }, [isOpen, mode, currentStory?.id, profile.uid]);

  const effectivePaused = isPaused || holdPaused || showViewersDrawer;

  const handleNextStoryRef = useRef<() => void>(() => {});
  const handlePrevStoryRef = useRef<() => void>(() => {});

  // Sync video element play/pause with effectivePaused & mute toggle
  useEffect(() => {
    const vid = storyVideoRef.current;
    if (!vid) return;
    vid.muted = isVideoMuted;
    if (effectivePaused) {
      vid.pause();
    } else if (vid.paused && !vid.ended) {
      void vid.play().catch(() => {});
    }
  }, [effectivePaused, isVideoMuted, loadedVideoUrl]);

  // Smooth auto-advance timer across stories
  useEffect(() => {
    if (
      !isOpen ||
      mode !== 'view' ||
      !autoAdvanceStories ||
      !currentStory ||
      effectivePaused ||
      loadingVideo ||
      sendingReply
    ) {
      return;
    }
    if (replyText.trim().length > 0) return;

    const totalMs =
      currentStory.kind === 'video'
        ? Math.max(4000, Math.min(60000, (currentStory.videoDurationSec || 15) * 1000))
        : 5500;
    const stepMs = 60;
    const increment = (stepMs / totalMs) * 100;

    const timer = window.setInterval(() => {
      setStoryProgress((prev) => {
        const next = prev + increment;
        if (next >= 100) {
          window.clearInterval(timer);
          window.setTimeout(() => handleNextStoryRef.current(), 0);
          return 100;
        }
        return next;
      });
    }, stepMs);

    return () => window.clearInterval(timer);
  }, [
    isOpen,
    mode,
    autoAdvanceStories,
    currentStory?.id,
    currentStory?.kind,
    currentStory?.videoDurationSec,
    effectivePaused,
    loadingVideo,
    sendingReply,
    replyText,
  ]);

  // Keyboard navigation for story viewer (Arrows, Space, Escape)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        if (showViewersDrawer) {
          setShowViewersDrawer(false);
          return;
        }
        stopCameraStream(true);
        onClose();
        return;
      }
      if (mode !== 'view') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextStoryRef.current();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevStoryRef.current();
      } else if (e.key === ' ') {
        e.preventDefault();
        setIsPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, mode, showViewersDrawer, onClose]);

  if (!isOpen) return null;

  const formatCreated = (ms?: number | null) => {
    if (!ms) return 'Just now';
    try {
      return new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ms));
    } catch {
      return new Date(ms).toLocaleString();
    }
  };

  const recompressStatusImage = async (file: File, qualityPct: number) => {
    setError(null);
    setProcessingMedia(true);
    try {
      const compressed = await compressImageToFit(file, {
        maxDataUrlLength: 470000,
        maxDim: 1200,
        minDim: 380,
        initialQuality: Math.max(0.42, Math.min(0.95, qualityPct / 100)),
        minQuality: 0.4,
      });
      setImageDataUrl(compressed);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not process selected image. Try JPG, PNG, or WebP.'
      );
    } finally {
      setProcessingMedia(false);
    }
  };

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSelectedImageFile(file);
    await recompressStatusImage(file, imageQualityPct);
  };

  const startPhotoCapture = async (facing: 'user' | 'environment' = photoFacingMode) => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access is unavailable in this browser. Pick an image file instead.');
      return;
    }
    stopPhotoCapture();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      photoStreamRef.current = stream;
      setPhotoFacingMode(facing);
      setCapturingPhoto(true);
    } catch {
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
        photoStreamRef.current = fallbackStream;
        setCapturingPhoto(true);
      } catch {
        setError('Camera permission denied or no camera available.');
      }
    }
  };

  const capturePhotoSnapshot = async () => {
    const videoEl = photoPreviewRef.current;
    if (!videoEl || videoEl.videoWidth <= 0 || videoEl.videoHeight <= 0) return;
    setProcessingMedia(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = videoEl.videoWidth;
      canvas.height = videoEl.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Unable to read camera frame.');
      if (photoFacingMode === 'user') {
        ctx.translate(canvas.width, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.92)
      );
      if (!blob) throw new Error('Could not encode captured photo.');
      const file = new File([blob], `status-camera-${Date.now()}.jpg`, { type: 'image/jpeg' });
      stopPhotoCapture();
      setSelectedImageFile(file);
      await recompressStatusImage(file, imageQualityPct);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to capture photo.');
    } finally {
      setProcessingMedia(false);
    }
  };

  const inferVideoMime = (file: File): string => {
    if (file.type && file.type.startsWith('video/')) return file.type;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.webm')) return 'video/webm';
    if (lower.endsWith('.mov')) return 'video/mp4';
    if (lower.endsWith('.ogg') || lower.endsWith('.ogv')) return 'video/ogg';
    return 'video/mp4';
  };

  const probeVideoDurationSec = (objectUrl: string): Promise<number> =>
    new Promise((resolve, reject) => {
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      probe.muted = true;
      let settled = false;
      const finish = (val: number) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        probe.removeAttribute('src');
        probe.load();
        resolve(val);
      };
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error('Timed out reading video metadata. Try a standard MP4 or WebM clip.'));
        }
      }, 8000);

      probe.onloadedmetadata = () => {
        if (Number.isFinite(probe.duration) && probe.duration > 0) {
          finish(probe.duration);
          return;
        }
        // WebM clips recorded via MediaRecorder can report Infinity until seeked
        probe.ontimeupdate = () => {
          probe.ontimeupdate = null;
          const resolved = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 15;
          finish(resolved);
        };
        try {
          probe.currentTime = 1e10;
        } catch {
          finish(15);
        }
      };
      probe.onerror = () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
          reject(new Error('Unsupported video format. Please choose an MP4 or WebM video clip.'));
        }
      };
      probe.src = objectUrl;
    });

  const handleVideoFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);

    if (file.size > 4.6 * 1024 * 1024) {
      setError('Video file exceeds 4.6 MB limit. Try recording directly or choose a shorter clip.');
      return;
    }

    setProcessingMedia(true);
    const safeMime = inferVideoMime(file);
    const normalizedBlob = file.type === safeMime ? file : new Blob([file], { type: safeMime });
    const objectUrl = URL.createObjectURL(normalizedBlob);
    try {
      const duration = await probeVideoDurationSec(objectUrl);
      if (Number.isFinite(duration) && duration > videoMaxSec + 1) {
        setError(
          `Selected video is ${Math.round(duration)}s. Switch duration limit to ${
            duration <= 60 ? '1 Minute (60s)' : 'a 30s–60s clip'
          }.`
        );
        return;
      }
      const dataUrl = await readBlobAsDataUrl(normalizedBlob);
      if (dataUrl.length > 16 * 420000) {
        setError('Encoded video exceeds 6.4 MB upload limit. Please pick a shorter clip.');
        return;
      }
      setVideoDataUrl(dataUrl);
      setVideoMimeType(safeMime);
      setVideoDurationSec(
        Number.isFinite(duration) && duration > 0 ? Math.max(1, Math.min(60, Math.round(duration))) : 15
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read video file.');
    } finally {
      URL.revokeObjectURL(objectUrl);
      setProcessingMedia(false);
    }
  };

  const startVideoRecording = async () => {
    setError(null);
    setVideoDataUrl(null);
    cancelRecordingRef.current = false;

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('In-browser video recording is unavailable here. Use "Upload Video File" instead.');
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: true,
        });
      } catch {
        // Fallback to video-only if microphone permission/hardware is unavailable
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
      }

      mediaStreamRef.current = stream;

      const mimeCandidates = [
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9,opus',
        'video/webm',
        'video/mp4;codecs=avc1,mp4a',
        'video/mp4',
      ];
      const supportedMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m))
          : undefined;

      let recorder: MediaRecorder;
      try {
        recorder = supportedMime
          ? new MediaRecorder(stream, {
              mimeType: supportedMime,
              videoBitsPerSecond: 160000,
              audioBitsPerSecond: 32000,
            })
          : new MediaRecorder(stream, { videoBitsPerSecond: 160000 });
      } catch {
        recorder = new MediaRecorder(stream);
      }

      videoChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      let secondsElapsed = 0;
      setRecordedSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) videoChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        if (recordIntervalRef.current !== null) {
          window.clearInterval(recordIntervalRef.current);
          recordIntervalRef.current = null;
        }
        setRecordingVideo(false);

        if (cancelRecordingRef.current) {
          videoChunksRef.current = [];
          return;
        }

        const resolvedMime =
          recorder.mimeType || supportedMime || 'video/webm';
        const blob = new Blob(videoChunksRef.current, { type: resolvedMime });
        if (blob.size < 400) {
          setError('Recorded video was too short. Hold recording for at least 1–2 seconds.');
          return;
        }
        setProcessingMedia(true);
        try {
          const dataUrl = await readBlobAsDataUrl(blob);
          if (dataUrl.length > 16 * 420000) {
            setError('Recorded clip exceeded max upload limit. Try a 30s clip.');
            return;
          }
          setVideoDataUrl(dataUrl);
          setVideoMimeType(blob.type || resolvedMime);
          setVideoDurationSec(Math.max(1, Math.min(60, secondsElapsed || 1)));
        } catch {
          setError('Failed to process recorded video clip.');
        } finally {
          setProcessingMedia(false);
        }
      };

      recorder.start(500);
      setRecordingVideo(true);

      recordIntervalRef.current = window.setInterval(() => {
        secondsElapsed += 1;
        setRecordedSec(secondsElapsed);
        if (secondsElapsed >= videoMaxSec) {
          if (mediaRecorderRef.current?.state !== 'inactive') {
            cancelRecordingRef.current = false;
            mediaRecorderRef.current?.stop();
          }
        }
      }, 1000);
    } catch {
      setError('Camera access was denied or unavailable. Check browser permissions or upload a video file.');
    }
  };

  const handlePublishStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (kind === 'text' && !textContent.trim()) {
      setError('Write a status message to publish.');
      return;
    }
    if (kind === 'image' && !imageDataUrl) {
      setError('Select an image for your picture status.');
      return;
    }
    if (kind === 'video' && !videoDataUrl) {
      setError('Record or upload a 30s or 1 min video first.');
      return;
    }

    setSubmitting(true);
    setUploadProgress(0);
    try {
      let allowedUids: string[] | undefined;
      if (audienceType === 'contacts') {
        const contactIds = new Set<string>(savedContacts.map((c) => c.contactUid));
        phoneContacts.forEach((pc) => {
          if (pc.matchedUid) contactIds.add(pc.matchedUid);
        });
        allowedUids = Array.from(contactIds).filter((uid) => uid !== profile.uid);
      } else if (audienceType === 'friends' || audienceType === 'family') {
        allowedUids = await resolveGlobalFeedAudienceUids({
          authorId: profile.uid,
          audienceType,
          savedContacts,
          phoneContacts,
        });
      } else if (audienceType === 'specific') {
        allowedUids = specificUids.filter((uid) => uid !== profile.uid);
        if (allowedUids.length === 0) {
          setError('Select at least one contact for "Selected Contacts" audience.');
          setSubmitting(false);
          setUploadProgress(null);
          return;
        }
      }

      await createStatusPost(
        {
          authorId: profile.uid,
          authorName: profile.displayName,
          authorUsername: profile.username,
          authorPhotoURL: resolveCompactAuthorPhotoRef(profile),
          kind,
          text: textContent,
          bgStyle: kind === 'text' ? bgStyle : undefined,
          fontStyle: kind === 'text' ? fontStyle : undefined,
          locationLabel: locationLabel.trim() || undefined,
          audienceType,
          allowedUids,
          imageDataUrl: imageDataUrl || undefined,
          videoDataUrl: videoDataUrl || undefined,
          videoMimeType,
          videoDurationSec: kind === 'video' ? videoDurationSec : undefined,
          durationHours,
        },
        (pct) => setUploadProgress(pct)
      );
      setTextContent('');
      setLocationLabel('');
      setSelectedImageFile(null);
      setImageDataUrl(null);
      setVideoDataUrl(null);
      setSelectedAuthorId(profile.uid);
      setStoryIndex(0);
      setMode('view');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish status update.');
    } finally {
      setSubmitting(false);
      setUploadProgress(null);
    }
  };

  const openAuthorStories = (authorId: string) => {
    const grp = groupedAuthors.find((g) => g.authorId === authorId);
    const firstUnseen =
      grp?.posts.findIndex(
        (p) => p.authorId !== profile.uid && !(p.viewedBy || []).includes(profile.uid)
      ) ?? -1;
    setSelectedAuthorId(authorId);
    setStoryIndex(firstUnseen >= 0 ? firstUnseen : 0);
    setIsPaused(false);
    setShowViewersDrawer(false);
    setMode('view');
  };

  const handleNextStory = () => {
    if (!activeGroup) return;
    setShowViewersDrawer(false);
    if (storyIndex < activeGroup.posts.length - 1) {
      setStoryIndex((i) => i + 1);
      return;
    }
    const currentGroupIdx = groupedAuthors.findIndex((g) => g.authorId === activeGroup.authorId);
    if (currentGroupIdx >= 0 && currentGroupIdx < groupedAuthors.length - 1) {
      const nextGroup = groupedAuthors[currentGroupIdx + 1];
      const nextFirstUnseen = nextGroup.posts.findIndex(
        (p) => p.authorId !== profile.uid && !(p.viewedBy || []).includes(profile.uid)
      );
      setSelectedAuthorId(nextGroup.authorId);
      setStoryIndex(nextFirstUnseen >= 0 ? nextFirstUnseen : 0);
    } else {
      setSelectedAuthorId(null);
      setMode('hub');
    }
  };
  handleNextStoryRef.current = handleNextStory;

  const handlePrevStory = () => {
    if (!activeGroup) return;
    setShowViewersDrawer(false);
    if (storyIndex > 0) {
      setStoryIndex((i) => i - 1);
      return;
    }
    const currentGroupIdx = groupedAuthors.findIndex((g) => g.authorId === activeGroup.authorId);
    if (currentGroupIdx > 0) {
      const prevGroup = groupedAuthors[currentGroupIdx - 1];
      setSelectedAuthorId(prevGroup.authorId);
      setStoryIndex(Math.max(0, prevGroup.posts.length - 1));
    }
  };
  handlePrevStoryRef.current = handlePrevStory;

  const handleDeleteCurrent = async () => {
    if (!currentStory) return;
    await deleteStatusPost(currentStory.id, currentStory.videoChunkCount || 0);
    if (activeGroup && activeGroup.posts.length <= 1) {
      if (groupedAuthors.length <= 1) {
        setMode('compose');
      } else {
        setSelectedAuthorId(null);
        setStoryIndex(0);
      }
    } else {
      setStoryIndex(0);
    }
  };

  const triggerReaction = async (emoji: string) => {
    if (!currentStory || !onToggleReaction) return;
    setBurstingEmoji(emoji);
    const batchSeq = ++burstSeqRef.current;
    const now = Date.now();
    const particles = [-36, 0, 34].map((xOffset, idx) => ({
      id: `burst_${batchSeq}_${idx}_${now}`,
      emoji,
      xOffset,
    }));
    setFloatingBursts((prev) => [...prev.slice(-9), ...particles]);
    window.setTimeout(() => {
      setFloatingBursts((prev) => prev.filter((b) => !particles.some((p) => p.id === b.id)));
      setBurstingEmoji((curr) => (curr === emoji ? null : curr));
    }, 950);

    try {
      await onToggleReaction(currentStory.id, emoji);
    } catch {
      setError('Could not save emoji reaction.');
    }
  };

  const handleDetectLocation = async () => {
    setError(null);
    setDetectingLocation(true);
    try {
      const geo = await detectDeviceGpsLocation({
        highAccuracy: !coarsenGpsPrivacy,
        coarsenForPrivacy: coarsenGpsPrivacy,
        resolveAddress: true,
      });
      setLocationLabel(geo.label);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to read GPS location. Enter your city or area manually.'
      );
    } finally {
      setDetectingLocation(false);
    }
  };

  const handleSendStatusReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentStory || !onReplyToStatus || !replyText.trim()) return;
    setSendingReply(true);
    setError(null);
    try {
      await onReplyToStatus(currentStory, replyText.trim());
      setReplyText('');
      setReplyNotice(`Encrypted reply sent to ${activeGroup?.authorName || 'user'}`);
      window.setTimeout(() => setReplyNotice(null), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reply.');
    } finally {
      setSendingReply(false);
    }
  };

  const activeBgClass =
    TEXT_BACKGROUNDS.find((b) => b.id === (currentStory?.bgStyle || bgStyle))?.className ||
    TEXT_BACKGROUNDS[0].className;

  const fontClassFor = (style?: StatusFontStyle) =>
    style === 'serif' ? 'font-serif' : style === 'mono' ? 'font-mono' : 'font-sans';

  const currentReactionEntries = currentStory?.reactions
    ? Object.entries(currentStory.reactions).filter(([, uids]) => uids && uids.length > 0)
    : [];

  const handleToggleSaveStatus = (story: StatusPost) => {
    setSavedStatusIds((prev) => {
      const exists = prev.includes(story.id);
      const next = exists ? prev.filter((id) => id !== story.id) : [...prev, story.id];
      try {
        localStorage.setItem(`clearline_saved_statuses_${profile.uid}`, JSON.stringify(next));
      } catch {
        // Ignore storage error
      }
      setReplyNotice(exists ? 'Removed from saved statuses' : 'Status saved');
      window.setTimeout(() => setReplyNotice(null), 2000);
      return next;
    });
  };

  const handleShareStatus = async (story: StatusPost) => {
    const shareText = `${activeGroup?.authorName || 'ClearLine'}: ${
      story.text || `${story.kind.toUpperCase()} status update`
    }${story.locationLabel ? `\n📍 ${story.locationLabel}` : ''}`;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `Status by ${activeGroup?.authorName || 'ClearLine'}`,
          text: shareText,
        });
      } else {
        await navigator.clipboard.writeText(shareText);
      }
      setReplyNotice('Status shared');
      window.setTimeout(() => setReplyNotice(null), 2000);
    } catch {
      try {
        await navigator.clipboard.writeText(shareText);
        setReplyNotice('Status text copied');
        window.setTimeout(() => setReplyNotice(null), 2000);
      } catch {
        // Ignore cancelled share
      }
    }
  };

  const handleForwardStatus = (story: StatusPost) => {
    if (!onForwardToChat) return;
    onForwardToChat({
      senderName: activeGroup?.authorName || story.authorName,
      kind: story.kind === 'image' && story.imageDataUrl ? 'image' : 'text',
      text: `[Status Update${story.locationLabel ? ` · 📍 ${story.locationLabel}` : ''}]\n${
        story.text || (story.kind === 'video' ? 'Video status clip' : 'Photo status')
      }`,
      mediaDataUrl: story.kind === 'image' ? story.imageDataUrl : undefined,
      mediaName: story.kind === 'image' ? `status-${story.id.slice(0, 8)}.jpg` : undefined,
    });
  };

  const handleDownloadStatusMedia = (story: StatusPost) => {
    const mediaHref =
      story.kind === 'image' ? story.imageDataUrl : story.kind === 'video' ? loadedVideoUrl : null;
    if (!mediaHref) return;
    const a = document.createElement('a');
    a.href = mediaHref;
    a.download =
      story.kind === 'image'
        ? `clearline-status-${story.id.slice(0, 6)}.jpg`
        : `clearline-status-${story.id.slice(0, 6)}.webm`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setReplyNotice('Media downloaded to device');
    window.setTimeout(() => setReplyNotice(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-3 sm:px-6 min-h-[56px] py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (mode === 'view') {
                  setShowViewersDrawer(false);
                  setMode('hub');
                  return;
                }
                stopCameraStream(true);
                onClose();
              }}
              aria-label={mode === 'view' ? 'Back to status updates' : 'Back to chats'}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0 md:hidden"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => {
                stopCameraStream(true);
                onClose();
              }}
              aria-label="Back to chats"
              className="hidden md:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                Status Updates
              </h2>
              <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Full-page status updates &amp; private encrypted replies
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14] shrink-0">
            <button
              type="button"
              onClick={() => {
                stopCameraStream(true);
                setShowViewersDrawer(false);
                setMode('hub');
              }}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'hub'
                  ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Updates ({statusPosts.length})
            </button>
            {groupedAuthors.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  stopCameraStream(true);
                  setMode('view');
                }}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'view'
                    ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Stories
              </button>
            )}
            {allowStatuses && (
              <button
                type="button"
                onClick={() => {
                  setShowViewersDrawer(false);
                  setMode('compose');
                }}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'compose'
                    ? 'bg-[#008069] dark:bg-[#00A884] text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                New
              </button>
            )}
          </div>
        </header>

        {/* Body */}
        {mode === 'compose' ? (
          !allowStatuses ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Status creation paused by workspace administrator
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                Publishing new status updates is currently disabled in Workspace Controls. You can
                still view active contact updates.
              </p>
              <button
                type="button"
                onClick={() => setMode('hub')}
                className="mt-4 min-h-[44px] px-5 rounded-xl bg-[#008069] dark:bg-[#00A884] text-xs font-semibold text-white cursor-pointer"
              >
                Back to Updates
              </button>
            </div>
          ) : (
          <form
            onSubmit={(e) => void handlePublishStatus(e)}
            className="flex-1 overflow-y-auto px-4 sm:px-6 py-5"
          >
            <div className="max-w-3xl w-full mx-auto space-y-5">
            {/* Kind Tabs */}
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14]">
              {(
                [
                  { id: 'text', label: 'Text Post', icon: Type },
                  { id: 'image', label: 'Picture', icon: ImageIcon },
                  { id: 'video', label: 'Video 30s/1m', icon: Video },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      stopCameraStream(true);
                      setKind(tab.id);
                      setError(null);
                    }}
                    className={`min-h-[40px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                      kind === tab.id
                        ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Text Status Editor */}
            {kind === 'text' && (
              <div className="space-y-3">
                <div
                  className={`rounded-2xl p-6 min-h-[200px] flex flex-col items-center justify-center text-center text-white shadow-inner ${
                    TEXT_BACKGROUNDS.find((b) => b.id === bgStyle)?.className || ''
                  }`}
                >
                  <textarea
                    rows={4}
                    dir="auto"
                    maxLength={500}
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    style={{ fontSize: `${textSizePx}px` }}
                    placeholder="Share a quick text status with your ClearLine contacts..."
                    className={`w-full bg-transparent text-center font-semibold placeholder:text-white/60 focus:outline-none resize-none ${fontClassFor(
                      fontStyle
                    )}`}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {TEXT_BACKGROUNDS.map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        onClick={() => setBgStyle(bg.id)}
                        aria-label={`Select ${bg.label} background`}
                        className={`h-8 w-8 rounded-full ${bg.className} transition-transform cursor-pointer ${
                          bgStyle === bg.id ? 'ring-2 ring-emerald-500 ring-offset-2 scale-110' : ''
                        }`}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const idx = TEXT_BACKGROUNDS.findIndex((b) => b.id === bgStyle);
                        const next = TEXT_BACKGROUNDS[(idx + 1) % TEXT_BACKGROUNDS.length];
                        setBgStyle(next.id);
                      }}
                      title="Cycle background color"
                      className="min-h-[32px] px-2.5 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#1A222E] text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Palette className="h-3.5 w-3.5 text-emerald-500" />
                      <span>Color</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14] p-1">
                    {(
                      [
                        { id: 'sans', label: 'Sans' },
                        { id: 'serif', label: 'Serif' },
                        { id: 'mono', label: 'Mono' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFontStyle(f.id)}
                        className={`min-h-[28px] px-2 rounded-lg text-[11px] font-semibold cursor-pointer ${
                          fontStyle === f.id
                            ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setTextContent((prev) => `${prev}${em}`)}
                        className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-base cursor-pointer"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 py-2 text-xs">
                  <span className="font-medium text-slate-600 dark:text-slate-300 shrink-0">
                    Preview Text Size: <span className="font-mono">{textSizePx}px</span>
                  </span>
                  <input
                    type="range"
                    min={16}
                    max={28}
                    step={1}
                    value={textSizePx}
                    onChange={(e) => setTextSizePx(Number(e.target.value))}
                    className="flex-1 accent-emerald-600 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* Picture Status Editor */}
            {kind === 'image' && (
              <div className="space-y-3">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleImagePick(e)}
                  className="hidden"
                />
                {capturingPhoto ? (
                  <div className="relative rounded-2xl overflow-hidden bg-black border border-emerald-500/50">
                    <video
                      ref={photoPreviewRef}
                      muted
                      playsInline
                      className={`w-full max-h-64 object-cover ${
                        photoFacingMode === 'user' ? '-scale-x-100' : ''
                      }`}
                    />
                    <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/80 to-transparent flex items-center justify-between gap-2 text-xs text-white">
                      <button
                        type="button"
                        onClick={() =>
                          void startPhotoCapture(
                            photoFacingMode === 'user' ? 'environment' : 'user'
                          )
                        }
                        className="min-h-[38px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold cursor-pointer"
                      >
                        Flip Camera
                      </button>
                      <button
                        type="button"
                        disabled={processingMedia}
                        onClick={() => void capturePhotoSnapshot()}
                        className="min-h-[40px] px-4 rounded-xl bg-[#25D366] text-[#111B21] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Camera className="h-4 w-4" />
                        <span>{processingMedia ? 'Saving...' : 'Capture Photo'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={stopPhotoCapture}
                        className="min-h-[38px] px-3 rounded-xl bg-rose-600/90 hover:bg-rose-600 text-white font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : imageDataUrl ? (
                  <div className="space-y-2">
                    <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-black">
                      <img
                        src={imageDataUrl}
                        alt="Status picture preview"
                        referrerPolicy="no-referrer"
                        className="max-h-64 w-full object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setImageDataUrl(null);
                          setSelectedImageFile(null);
                        }}
                        aria-label="Remove selected picture"
                        className="absolute top-3 right-3 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full bg-black/70 text-white hover:bg-black cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    {selectedImageFile && (
                      <div className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 py-2 text-xs">
                        <span className="font-medium text-slate-600 dark:text-slate-300 shrink-0">
                          Image Quality: <span className="font-mono">{imageQualityPct}%</span>
                        </span>
                        <input
                          type="range"
                          min={45}
                          max={92}
                          step={5}
                          value={imageQualityPct}
                          onChange={(e) => {
                            const q = Number(e.target.value);
                            setImageQualityPct(q);
                            void recompressStatusImage(selectedImageFile, q);
                          }}
                          className="flex-1 accent-emerald-600 cursor-pointer"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={processingMedia}
                      onClick={() => void startPhotoCapture(photoFacingMode)}
                      className="min-h-[128px] rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] flex flex-col items-center justify-center gap-2 p-4 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Camera className="h-6 w-6 text-emerald-500" />
                      <span>Take Photo with Camera</span>
                    </button>
                    <button
                      type="button"
                      disabled={processingMedia}
                      onClick={() => imageInputRef.current?.click()}
                      className="min-h-[128px] rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] flex flex-col items-center justify-center gap-2 p-4 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {processingMedia ? (
                        <>
                          <Loader2 className="h-6 w-6 text-sky-500 animate-spin" />
                          <span>Optimizing picture...</span>
                        </>
                      ) : (
                        <>
                          <ImageIcon className="h-6 w-6 text-sky-500" />
                          <span>Upload Picture from Device</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {onOpenMediaEditor && !capturingPhoto && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenMediaEditor(
                        imageDataUrl
                          ? {
                              kind: 'image',
                              dataUrl: imageDataUrl,
                              mimeType: 'image/jpeg',
                              name: 'status-photo.jpg',
                              caption: textContent,
                            }
                          : null,
                        (res) => {
                          if (res.kind === 'image') {
                            setImageDataUrl(res.dataUrl);
                            if (res.caption) setTextContent(res.caption);
                          }
                        }
                      )
                    }
                    className="w-full min-h-[38px] px-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {imageDataUrl
                        ? 'Edit Picture in Studio (Filters, Crop, Text)'
                        : 'Open Photo Studio & Saved Drafts'}
                    </span>
                  </button>
                )}

                <div className="space-y-1.5">
                  <input
                    type="text"
                    dir="auto"
                    maxLength={500}
                    value={textContent}
                    onChange={(e) => setTextContent(e.target.value)}
                    placeholder="Optional caption..."
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                  />
                  <div className="flex items-center gap-1 overflow-x-auto">
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() =>
                          setTextContent((prev) =>
                            `${prev}${em}`.slice(0, 500)
                          )
                        }
                        className="min-h-[34px] min-w-[34px] rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-base cursor-pointer shrink-0"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Video Status Editor (30s or 1m) */}
            {kind === 'video' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Maximum Video Clip Length
                  </span>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0F14]">
                    {([30, 60] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={recordingVideo}
                        onClick={() => setVideoMaxSec(sec)}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          videoMaxSec === sec
                            ? 'bg-white dark:bg-[#1A222E] text-slate-900 dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {sec === 30 ? '30 Seconds' : '1 Minute (60s)'}
                      </button>
                    ))}
                  </div>
                </div>

                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/*"
                  onChange={(e) => void handleVideoFilePick(e)}
                  className="hidden"
                />

                {recordingVideo ? (
                  <div className="relative rounded-2xl overflow-hidden bg-black border border-rose-500/50">
                    <video
                      ref={livePreviewRef}
                      muted
                      playsInline
                      className="w-full max-h-60 object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/80 to-transparent flex items-center justify-between text-xs text-white">
                      <span className="font-mono tabular-nums font-semibold">
                        REC {String(recordedSec).padStart(2, '0')}s / {videoMaxSec}s
                      </span>
                      <button
                        type="button"
                        onClick={() => stopCameraStream(false)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-rose-600 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Square className="h-3.5 w-3.5" />
                        Stop Recording
                      </button>
                    </div>
                  </div>
                ) : videoDataUrl ? (
                  <div className="relative rounded-2xl overflow-hidden bg-black border border-slate-200 dark:border-slate-800">
                    <video
                      controls
                      playsInline
                      src={videoDataUrl}
                      className="w-full max-h-60 object-contain"
                    />
                    <div className="px-3 py-2 bg-slate-900 text-xs text-slate-300 flex items-center justify-between">
                      <span className="font-mono tabular-nums">
                        Video ready · {videoDurationSec}s
                      </span>
                      <button
                        type="button"
                        onClick={() => setVideoDataUrl(null)}
                        className="text-rose-400 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={processingMedia}
                      onClick={() => void startVideoRecording()}
                      className="min-h-[120px] rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] flex flex-col items-center justify-center gap-2 p-4 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Camera className="h-6 w-6 text-emerald-500" />
                      <span>Record {videoMaxSec === 30 ? '30s' : '1 min'} Camera Clip</span>
                    </button>
                    <button
                      type="button"
                      disabled={processingMedia}
                      onClick={() => videoInputRef.current?.click()}
                      className="min-h-[120px] rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] flex flex-col items-center justify-center gap-2 p-4 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {processingMedia ? (
                        <Loader2 className="h-6 w-6 text-sky-500 animate-spin" />
                      ) : (
                        <Video className="h-6 w-6 text-sky-500" />
                      )}
                      <span>
                        {processingMedia ? 'Checking video...' : `Upload Video File (≤ ${videoMaxSec}s)`}
                      </span>
                    </button>
                  </div>
                )}

                {onOpenMediaEditor && !recordingVideo && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenMediaEditor(
                        videoDataUrl
                          ? {
                              kind: 'video',
                              dataUrl: videoDataUrl,
                              mimeType: videoMimeType || 'video/webm',
                              name: 'status-video.webm',
                              durationSec: videoDurationSec || 15,
                              caption: textContent,
                            }
                          : null,
                        (res) => {
                          if (res.kind === 'video') {
                            setVideoDataUrl(res.dataUrl);
                            setVideoMimeType(res.mimeType || 'video/webm');
                            if (res.durationSec) setVideoDurationSec(res.durationSec);
                            if (res.caption) setTextContent(res.caption);
                          }
                        }
                      )
                    }
                    className="w-full min-h-[38px] px-3 rounded-xl border border-sky-500/40 bg-sky-500/10 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/20 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>
                      {videoDataUrl
                        ? 'Edit Video in Studio (Trim, Speed, Filters, Text)'
                        : 'Open Video Studio & Saved Drafts'}
                    </span>
                  </button>
                )}

                <input
                  type="text"
                  dir="auto"
                  maxLength={500}
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  placeholder="Optional video caption..."
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                />
              </div>
            )}

            {/* Location Tag & Audience Picker */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-emerald-500" />
                    <span>Location Tag (Optional)</span>
                  </label>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={coarsenGpsPrivacy}
                    onClick={() => setCoarsenGpsPrivacy((v) => !v)}
                    className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      coarsenGpsPrivacy
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-[#171F2B] text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {coarsenGpsPrivacy ? 'GPS: City Privacy' : 'GPS: Exact Place'}
                  </button>
                </div>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      maxLength={96}
                      value={locationLabel}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLocationLabel(val);
                        if (val.trim().length >= 2) {
                          void searchWorldwidePlaces(val, 5).then(setPlaceSuggestions);
                        } else {
                          setPlaceSuggestions([]);
                        }
                      }}
                      placeholder="Country, island, state, province, village, or city..."
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] pl-3 pr-7 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                    />
                    {locationLabel && (
                      <button
                        type="button"
                        onClick={() => {
                          setLocationLabel('');
                          setPlaceSuggestions([]);
                        }}
                        aria-label="Clear status location"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDetectLocation()}
                    disabled={detectingLocation}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#171F2B] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <LocateFixed
                      className={`h-3.5 w-3.5 text-emerald-500 ${
                        detectingLocation ? 'animate-spin' : ''
                      }`}
                    />
                    <span>{detectingLocation ? 'Locating...' : 'GPS'}</span>
                  </button>
                </div>
                {placeSuggestions.length > 0 && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] divide-y divide-slate-200 dark:divide-slate-800 max-h-32 overflow-y-auto">
                    {placeSuggestions.map((place) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => {
                          setLocationLabel(place.label);
                          setPlaceSuggestions([]);
                        }}
                        className="w-full px-3 py-1.5 text-left hover:bg-emerald-500/10 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                          {place.label}
                        </span>
                        <MapPin className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="status-audience-select"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                  >
                    <Users className="h-3.5 w-3.5 text-sky-500" />
                    <span>Who Sees This Status</span>
                  </label>
                  <select
                    id="status-audience-select"
                    value={audienceType}
                    onChange={(e) => setAudienceType(e.target.value as StatusAudienceType)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                  >
                    <option value="everyone">Everyone</option>
                    <option value="contacts">Saved Contacts</option>
                    <option value="friends">Friends List</option>
                    <option value="family">Family List</option>
                    <option value="specific">Selected Contacts</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="status-duration-select"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                  >
                    <Clock className="h-3.5 w-3.5 text-emerald-500" />
                    <span>Status Visibility Duration</span>
                  </label>
                  <select
                    id="status-duration-select"
                    value={durationHours}
                    onChange={(e) =>
                      setDurationHours(Number(e.target.value) as StatusDurationHours)
                    }
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] px-3 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                  >
                    {DURATION_OPTIONS.map((opt) => (
                      <option key={opt.hours} value={opt.hours}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {audienceType === 'specific' && (
                <div className="max-h-28 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] divide-y divide-slate-200/70 dark:divide-slate-800">
                  {savedContacts.length === 0 ? (
                    <p className="p-2.5 text-[11px] text-slate-500">
                      Save contacts first to pick specific status viewers.
                    </p>
                  ) : (
                    savedContacts.map((c) => {
                      const checked = specificUids.includes(c.contactUid);
                      return (
                        <label
                          key={c.id}
                          className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs cursor-pointer"
                        >
                          <span className="truncate text-slate-800 dark:text-slate-200">
                            {c.displayName}
                          </span>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSpecificUids((prev) =>
                                checked
                                  ? prev.filter((id) => id !== c.contactUid)
                                  : [...prev, c.contactUid]
                              )
                            }
                            className="h-4 w-4 accent-emerald-600"
                          />
                        </label>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {uploadProgress !== null && submitting && (
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-slate-500 font-mono tabular-nums">
                  <span>Publishing status...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {error && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || recordingVideo}
                className="min-h-[44px] px-5 rounded-xl bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Publishing...' : 'Publish Status'}
              </button>
            </div>
            </div>
          </form>
          )
        ) : (
          /* Full-Page Split Status Updates Hub + Story Viewer */
          <div className="flex-1 flex flex-col md:grid md:grid-cols-[340px_1fr] lg:grid-cols-[390px_1fr] min-h-0 overflow-hidden bg-[#F0F2F5] dark:bg-[#0B141A]">
            {/* Left Pane: My Status + Recent & Viewed Contact Updates */}
            <aside
              className={`${
                mode === 'hub' ? 'flex' : 'hidden md:flex'
              } flex-1 md:flex-initial flex-col min-h-0 border-r border-[#E9EDEF] dark:border-[#222E35] bg-[#F0F2F5] dark:bg-[#111B21] overflow-y-auto px-3.5 sm:px-4 py-4 space-y-4`}
            >
              {/* Quick Search */}
              <div className="relative">
                <Search className="h-4 w-4 text-[#667781] dark:text-[#8696A0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={statusSearchQuery}
                  onChange={(e) => setStatusSearchQuery(e.target.value)}
                  placeholder="Search status updates..."
                  aria-label="Search status updates"
                  className="w-full min-h-[40px] rounded-xl border border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#202C33] pl-9 pr-3 text-xs text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] focus:outline-none focus:ring-2 focus:ring-[#008069]/50"
                />
              </div>

              {/* My Status Card */}
              {(() => {
                const myGroup = groupedAuthors.find((g) => g.authorId === profile.uid) || null;
                const totalMyViews = myGroup
                  ? myGroup.posts.reduce(
                      (sum, p) =>
                        sum +
                        (p.viewedBy || []).filter((uid) => uid !== profile.uid).length,
                      0
                    )
                  : 0;
                const isViewingMine =
                  mode === 'view' && activeGroup?.authorId === profile.uid;
                return (
                  <section
                    className={`rounded-2xl border overflow-hidden transition-colors ${
                      isViewingMine
                        ? 'border-[#008069] dark:border-[#00A884] bg-[#E7FCEB]/60 dark:bg-[#00A884]/10'
                        : 'border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#202C33]/60'
                    }`}
                  >
                    <div className="p-3.5 flex items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          myGroup
                            ? openAuthorStories(profile.uid)
                            : allowStatuses && setMode('compose')
                        }
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="relative shrink-0">
                          <div
                            className={`p-[2.5px] rounded-full ${
                              myGroup
                                ? 'bg-gradient-to-tr from-[#25D366] to-[#00A884]'
                                : 'border-2 border-dashed border-[#00A884]/60'
                            }`}
                          >
                            <div className="h-12 w-12 rounded-full bg-white dark:bg-[#111B21] p-[2px]">
                              <ProfileAvatar
                                avatarDataUrl={profile.avatarDataUrl}
                                photoURL={profile.photoURL}
                                displayName={profile.displayName}
                                photoFrameId={profile.photoFrameId}
                                photoFrameExpiresAtMs={profile.photoFrameExpiresAtMs}
                                frameNowMs={effectiveNowMs}
                                className="h-full w-full rounded-full"
                                textClassName="text-sm font-bold"
                                iconClassName="h-5 w-5"
                                emojiClassName="text-xl leading-none"
                                fallbackBgClassName="bg-[#008069] text-white"
                              />
                            </div>
                          </div>
                          {!myGroup && allowStatuses && (
                            <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full bg-[#25D366] text-[#111B21] border-2 border-white dark:border-[#111B21] flex items-center justify-center">
                              <Plus className="h-3 w-3 stroke-[2.75]" />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                            My status
                          </p>
                          <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate tabular-nums">
                            {myGroup
                              ? `${myGroup.posts.length} active update${
                                  myGroup.posts.length === 1 ? '' : 's'
                                } · ${totalMyViews} view${totalMyViews === 1 ? '' : 's'}`
                              : allowStatuses
                                ? 'Tap to add a status update'
                                : 'Status posting paused'}
                          </p>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {myGroup && (
                          <button
                            type="button"
                            onClick={() => setShowMyStatuses((v) => !v)}
                            className="min-h-[36px] px-2.5 rounded-full border border-[#E9EDEF] dark:border-[#2A3942] text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] hover:bg-[#F5F6F6] dark:hover:bg-[#182229] cursor-pointer"
                          >
                            {showMyStatuses ? 'Hide' : 'Manage'}
                          </button>
                        )}
                        {allowStatuses && (
                          <button
                            type="button"
                            onClick={() => setMode('compose')}
                            className="min-h-[36px] px-3 rounded-full bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21] text-xs font-semibold inline-flex items-center gap-1 hover:opacity-95 cursor-pointer"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            <span>{myGroup ? 'Add' : 'Create'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {myGroup && showMyStatuses && (
                      <div className="border-t border-[#E9EDEF] dark:border-[#222E35] divide-y divide-[#E9EDEF] dark:divide-[#222E35] bg-[#F8FAFB] dark:bg-[#0E161C]">
                        {myGroup.posts.map((post, idx) => {
                          const postViews = (post.viewedBy || []).filter(
                            (uid) => uid !== profile.uid
                          ).length;
                          const isDeleting = deletingStatusId === post.id;
                          return (
                            <div
                              key={post.id}
                              className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedAuthorId(profile.uid);
                                  setStoryIndex(idx);
                                  setMode('view');
                                }}
                                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                              >
                                {post.kind === 'image' && post.imageDataUrl ? (
                                  <img
                                    src={post.imageDataUrl}
                                    alt="Status thumbnail"
                                    className="h-10 w-10 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                                  />
                                ) : (
                                  <span
                                    className={`h-10 w-10 rounded-lg flex items-center justify-center text-white shrink-0 ${
                                      post.kind === 'video'
                                        ? 'bg-sky-600'
                                        : TEXT_BACKGROUNDS.find((b) => b.id === post.bgStyle)
                                            ?.className || 'bg-[#008069]'
                                    }`}
                                  >
                                    {post.kind === 'video' ? (
                                      <Video className="h-4 w-4" />
                                    ) : (
                                      <Type className="h-4 w-4" />
                                    )}
                                  </span>
                                )}
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                                    {post.text?.trim() ||
                                      (post.kind === 'video'
                                        ? 'Video status update'
                                        : 'Photo status update')}
                                  </p>
                                  <p className="text-[11px] font-mono tabular-nums text-[#667781] dark:text-[#8696A0] truncate">
                                    {postViews} view{postViews === 1 ? '' : 's'} ·{' '}
                                    {formatRemainingTime(post.expiresAt?.toMillis?.())}
                                  </p>
                                </div>
                              </button>

                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={async () => {
                                  setDeletingStatusId(post.id);
                                  try {
                                    await deleteStatusPost(post.id, post.videoChunkCount || 0);
                                  } finally {
                                    setDeletingStatusId(null);
                                  }
                                }}
                                aria-label="Delete status update"
                                title="Delete status update"
                                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-rose-500 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50 shrink-0"
                              >
                                {isDeleting ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Trash2 className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* Contact Updates Lists */}
              {(() => {
                const q = statusSearchQuery.trim().toLowerCase();
                const others = groupedAuthors
                  .filter((g) => g.authorId !== profile.uid)
                  .filter((g) => {
                    if (!q) return true;
                    return (
                      g.authorName.toLowerCase().includes(q) ||
                      (g.authorUsername || '').toLowerCase().includes(q) ||
                      g.posts.some((p) => (p.text || '').toLowerCase().includes(q))
                    );
                  });
                const recent = others.filter((g) => g.hasUnseen);
                const viewed = others.filter((g) => !g.hasUnseen);

                const renderAuthorRow = (grp: (typeof others)[number]) => {
                  const peer = peerDirectories[grp.authorId];
                  const isSaved = savedContacts.some((c) => c.contactUid === grp.authorId);
                  const canSee =
                    peer &&
                    canViewerSeeOnlineStatus(peer, profile.uid, { isSavedContact: isSaved });
                  const authorPresence = canSee
                    ? resolveEffectivePresence(peer, effectiveNowMs)
                    : undefined;
                  const presenceText =
                    canSee && peer
                      ? formatPeerLastSeenLabel(peer, profile.uid, locale, effectiveNowMs, {
                          isSavedContact: isSaved,
                        })
                      : '';
                  const unseenCount = grp.posts.filter(
                    (p) => !(p.viewedBy || []).includes(profile.uid)
                  ).length;
                  const isSelected = mode === 'view' && activeGroup?.authorId === grp.authorId;
                  return (
                    <button
                      key={grp.authorId}
                      type="button"
                      onClick={() => openAuthorStories(grp.authorId)}
                      className={`w-full px-3.5 py-3 flex items-center gap-3 transition-colors text-left cursor-pointer ${
                        isSelected
                          ? 'bg-[#E7FCEB] dark:bg-[#00A884]/15'
                          : 'hover:bg-[#F5F6F6] dark:hover:bg-[#2A3942]/60'
                      }`}
                    >
                      <div className="relative shrink-0">
                        <div
                          className={`p-[2.5px] rounded-full ${
                            grp.hasUnseen
                              ? 'bg-gradient-to-tr from-[#25D366] to-[#00A884]'
                              : 'bg-[#8696A0]/50 dark:bg-[#8696A0]/35'
                          }`}
                        >
                          <div className="h-11 w-11 rounded-full bg-white dark:bg-[#111B21] p-[2px]">
                            <ProfileAvatar
                              avatarDataUrl={peer?.avatarDataUrl || grp.authorPhotoURL}
                              photoURL={peer?.photoURL || grp.authorPhotoURL}
                              displayName={grp.authorName}
                              photoFrameId={peer?.photoFrameId}
                              photoFrameExpiresAtMs={peer?.photoFrameExpiresAtMs}
                              frameNowMs={effectiveNowMs}
                              className="h-full w-full rounded-full"
                              textClassName="text-xs font-bold"
                              iconClassName="h-4 w-4"
                              emojiClassName="text-lg leading-none"
                              fallbackBgClassName="bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-white"
                            />
                          </div>
                        </div>
                        {authorPresence && (
                          <AnimatedPresenceBadge
                            presence={authorPresence}
                            size="xs"
                            showOffline
                            ringClassName="ring-white dark:ring-[#111B21]"
                            className="absolute bottom-0 right-0"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                            {grp.authorName}
                          </p>
                          <span className="text-[11px] font-mono tabular-nums text-[#667781] dark:text-[#8696A0] shrink-0">
                            {formatCreated(grp.latestCreatedMs)}
                          </span>
                        </div>
                        <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate">
                          {unseenCount > 0
                            ? `${unseenCount} new update${unseenCount === 1 ? '' : 's'}`
                            : `${grp.posts.length} viewed update${
                                grp.posts.length === 1 ? '' : 's'
                              }`}
                          {presenceText ? ` · ${presenceText}` : ''}
                        </p>
                      </div>
                    </button>
                  );
                };

                if (others.length === 0) {
                  return (
                    <div className="rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#202C33]/50 p-6 text-center space-y-2">
                      <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                        {q ? 'No matching updates' : 'No recent contact updates'}
                      </p>
                      <p className="text-xs text-[#667781] dark:text-[#8696A0] max-w-xs mx-auto">
                        {q
                          ? `No status updates match "${statusSearchQuery.trim()}".`
                          : 'When your contacts share text, photo, or video statuses, they appear here with green rings until you view them.'}
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-4">
                    {recent.length > 0 && (
                      <section className="space-y-1.5">
                        <h3 className="px-1 text-[11px] font-bold uppercase tracking-wider text-[#008069] dark:text-[#00A884]">
                          Recent updates ({recent.length})
                        </h3>
                        <div className="rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#202C33]/50 divide-y divide-[#E9EDEF] dark:divide-[#222E35] overflow-hidden">
                          {recent.map(renderAuthorRow)}
                        </div>
                      </section>
                    )}

                    {viewed.length > 0 && (
                      <section className="space-y-1.5">
                        <h3 className="px-1 text-[11px] font-bold uppercase tracking-wider text-[#667781] dark:text-[#8696A0]">
                          Viewed updates ({viewed.length})
                        </h3>
                        <div className="rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#202C33]/50 divide-y divide-[#E9EDEF] dark:divide-[#222E35] overflow-hidden">
                          {viewed.map(renderAuthorRow)}
                        </div>
                      </section>
                    )}
                  </div>
                );
              })()}
            </aside>

            {/* Right Pane: Full-Page Story Stage */}
            <div
              className={`${
                mode === 'view' ? 'flex' : 'hidden md:flex'
              } flex-1 flex-col min-h-0 overflow-hidden bg-[#0B0F14]`}
            >
              {groupedAuthors.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-white">
                  <div className="h-16 w-16 rounded-full bg-white/10 border border-white/15 flex items-center justify-center mb-4">
                    <Sparkles className="h-7 w-7 text-[#25D366]" />
                  </div>
                  <p className="text-base font-bold">No active status updates yet</p>
                  <p className="mt-1.5 text-xs text-white/70 max-w-sm">
                    Share a text note, picture, or 30s–60s video status lasting from 24 hours up to 7
                    days.
                  </p>
                  {allowStatuses && (
                    <button
                      type="button"
                      onClick={() => setMode('compose')}
                      className="mt-5 min-h-[44px] px-5 rounded-xl bg-[#008069] dark:bg-[#00A884] text-xs font-semibold text-white dark:text-[#111B21] inline-flex items-center gap-2 hover:opacity-95 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      Create Status Update
                    </button>
                  )}
                </div>
              ) : mode === 'hub' || !activeGroup || !currentStory ? (
                <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-white bg-gradient-to-b from-[#0E161C] to-[#0B0F14]">
                  <div className="h-20 w-20 rounded-full bg-[#00A884]/15 border border-[#00A884]/35 flex items-center justify-center mb-4">
                    <Eye className="h-9 w-9 text-[#25D366]" />
                  </div>
                  <h3 className="text-lg font-bold">Click on a contact to view their status updates</h3>
                  <p className="mt-1.5 text-xs text-white/65 max-w-sm">
                    Select any contact or your own status from the list on the left to play stories
                    full-screen, react with emojis, or send encrypted private replies.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => openAuthorStories(groupedAuthors[0].authorId)}
                      className="min-h-[44px] px-5 rounded-xl bg-[#008069] dark:bg-[#00A884] text-xs font-semibold text-white dark:text-[#111B21] inline-flex items-center gap-2 hover:opacity-95 cursor-pointer"
                    >
                      <Play className="h-4 w-4" />
                      Watch Updates ({groupedAuthors.length})
                    </button>
                    {allowStatuses && (
                      <button
                        type="button"
                        onClick={() => setMode('compose')}
                        className="min-h-[44px] px-4 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-xs font-semibold text-white inline-flex items-center gap-2 cursor-pointer"
                      >
                        <Camera className="h-4 w-4" />
                        Post Update
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  {/* Compact Author Switcher Strip on Mobile / Quick Jump */}
                  <div className="flex items-center gap-2 px-4 py-2 border-b border-white/10 bg-[#111B21] overflow-x-auto shrink-0">
                    {groupedAuthors.map((grp) => {
                      const isMine = grp.authorId === profile.uid;
                      const hasUnseen = grp.hasUnseen;
                      return (
                        <button
                          key={grp.authorId}
                          type="button"
                          onClick={() => openAuthorStories(grp.authorId)}
                          className={`min-h-[36px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-2 shrink-0 whitespace-nowrap transition-colors cursor-pointer ${
                            grp.authorId === activeGroup.authorId
                              ? 'bg-[#00A884] text-[#111B21]'
                              : 'bg-white/10 text-white/85 hover:bg-white/15'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${
                              isMine || hasUnseen ? 'bg-[#25D366]' : 'bg-[#8696A0]/60'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{isMine ? 'My status' : grp.authorName}</span>
                          <span className="font-mono text-[11px] opacity-80">
                            ({grp.posts.length})
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Story Canvas */}
                  <div
                  onPointerDown={() => {
                    if (holdTimerRef.current !== null) {
                      window.clearTimeout(holdTimerRef.current);
                    }
                    holdTimerRef.current = window.setTimeout(() => {
                      setHoldPaused(true);
                    }, 150);
                  }}
                  onPointerUp={() => {
                    if (holdTimerRef.current !== null) {
                      window.clearTimeout(holdTimerRef.current);
                      holdTimerRef.current = null;
                    }
                    setHoldPaused(false);
                  }}
                  onPointerCancel={() => {
                    if (holdTimerRef.current !== null) {
                      window.clearTimeout(holdTimerRef.current);
                      holdTimerRef.current = null;
                    }
                    setHoldPaused(false);
                  }}
                  onPointerLeave={() => {
                    if (holdTimerRef.current !== null) {
                      window.clearTimeout(holdTimerRef.current);
                      holdTimerRef.current = null;
                    }
                    setHoldPaused(false);
                  }}
                  className="flex-1 relative flex flex-col bg-[#0B0F14] text-white overflow-hidden select-none"
                >
                  {/* Segmented Animated Progress Bars */}
                  <div className="flex items-center gap-1 px-4 pt-3 z-10">
                    {activeGroup.posts.map((p, idx) => {
                      const pct =
                        idx < storyIndex ? 100 : idx === storyIndex ? storyProgress : 0;
                      return (
                        <div
                          key={p.id}
                          className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden"
                        >
                          <div
                            className="h-full bg-[#25D366] transition-[width] duration-75"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Story Meta Bar */}
                  <div className="flex items-center justify-between gap-2 px-4 py-2.5 z-10">
                    {(() => {
                      const authorPeer =
                        activeGroup.authorId === profile.uid
                          ? undefined
                          : peerDirectories[activeGroup.authorId];
                      const isSavedAuthor = savedContacts.some(
                        (c) => c.contactUid === activeGroup.authorId
                      );
                      const canSeeAuthorPresence =
                        activeGroup.authorId !== profile.uid &&
                        authorPeer &&
                        canViewerSeeOnlineStatus(authorPeer, profile.uid, {
                          isSavedContact: isSavedAuthor,
                        });
                      const authorPresence = canSeeAuthorPresence
                        ? resolveEffectivePresence(authorPeer, effectiveNowMs)
                        : undefined;
                      const authorPresenceLabel =
                        canSeeAuthorPresence && authorPeer
                          ? formatPeerLastSeenLabel(
                              authorPeer,
                              profile.uid,
                              locale,
                              effectiveNowMs,
                              { isSavedContact: isSavedAuthor }
                            )
                          : '';
                      return (
                        <button
                          type="button"
                          onClick={() => onOpenUserProfile?.(activeGroup.authorId)}
                          disabled={!onOpenUserProfile}
                          title={`View ${activeGroup.authorName}'s profile`}
                          className="flex items-center gap-2.5 min-w-0 rounded-xl px-1.5 py-1 -ml-1.5 hover:bg-white/10 transition-colors text-left cursor-pointer disabled:cursor-default"
                        >
                          <div className="relative h-9 w-9 shrink-0">
                            <ProfileAvatar
                              avatarDataUrl={
                                activeGroup.authorId === profile.uid
                                  ? profile.avatarDataUrl
                                  : authorPeer?.avatarDataUrl || activeGroup.authorPhotoURL
                              }
                              photoURL={
                                activeGroup.authorId === profile.uid
                                  ? profile.photoURL
                                  : authorPeer?.photoURL || activeGroup.authorPhotoURL
                              }
                              displayName={activeGroup.authorName}
                              photoFrameId={
                                activeGroup.authorId === profile.uid
                                  ? profile.photoFrameId
                                  : authorPeer?.photoFrameId
                              }
                              photoFrameExpiresAtMs={
                                activeGroup.authorId === profile.uid
                                  ? profile.photoFrameExpiresAtMs
                                  : authorPeer?.photoFrameExpiresAtMs
                              }
                              frameNowMs={effectiveNowMs}
                              className="h-9 w-9 rounded-full border border-white/25"
                              textClassName="text-xs font-bold"
                              iconClassName="h-4 w-4"
                              emojiClassName="text-base leading-none"
                              fallbackBgClassName="bg-emerald-600/25 text-white"
                            />
                            {authorPresence && (
                              <AnimatedPresenceBadge
                                presence={authorPresence}
                                size="xs"
                                showOffline
                                ringClassName="ring-[#0B141A]"
                                className="absolute -bottom-0.5 -right-0.5"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <p className="text-sm font-semibold truncate">
                                {activeGroup.authorId === profile.uid
                                  ? 'My status'
                                  : activeGroup.authorName}
                              </p>
                              {activeGroup.authorUsername && (
                                <span className="text-xs font-mono text-emerald-300 truncate">
                                  @{activeGroup.authorUsername}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-white/75 font-mono tabular-nums truncate flex items-center gap-1.5">
                              <span>{formatCreated(currentStory.createdAt?.toMillis?.())}</span>
                              {authorPresenceLabel && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-emerald-300 font-sans truncate">
                                    {authorPresenceLabel}
                                  </span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span>{formatRemainingTime(currentStory.expiresAt?.toMillis?.())}</span>
                              {currentStory.locationLabel && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-0.5 text-emerald-300 truncate">
                                    <MapPin className="h-3 w-3 shrink-0" />
                                    {currentStory.locationLabel}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                        </button>
                      );
                    })()}

                    <div className="flex items-center gap-1.5 shrink-0">
                      {currentStory.authorId === profile.uid && (() => {
                        const viewerCount = (currentStory.viewedBy || []).filter(
                          (uid) => uid !== profile.uid
                        ).length;
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              setShowViewersDrawer(true);
                              setIsPaused(true);
                            }}
                            aria-label={`See ${viewerCount} viewers`}
                            title="See who watched this status"
                            className="min-h-[36px] px-2.5 rounded-full bg-white/10 hover:bg-white/20 inline-flex items-center gap-1.5 text-xs font-mono text-white cursor-pointer"
                          >
                            <AnimatedWatchingEye className="h-3.5 w-3.5 text-[#25D366]" />
                            <span className="tabular-nums">{viewerCount}</span>
                          </button>
                        );
                      })()}

                      {currentStory.kind === 'video' && (
                        <button
                          type="button"
                          onClick={() => setIsVideoMuted((m) => !m)}
                          aria-label={isVideoMuted ? 'Unmute story video' : 'Mute story video'}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
                        >
                          {isVideoMuted ? (
                            <VolumeX className="h-4 w-4 text-amber-300" />
                          ) : (
                            <Volume2 className="h-4 w-4" />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setIsPaused((p) => !p)}
                        aria-label={isPaused ? 'Resume story playback' : 'Pause story playback'}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
                      >
                        {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                      </button>

                      <ActionMenu
                        ariaLabel="Status story options"
                        title="Save, share, forward & playback actions"
                        items={[
                          {
                            id: 'save-status',
                            label: savedStatusIds.includes(currentStory.id)
                              ? 'Saved (Remove)'
                              : 'Save Status',
                            icon: <Bookmark className="h-4 w-4 text-amber-500" />,
                            onSelect: () => handleToggleSaveStatus(currentStory),
                          },
                          ...((currentStory.kind === 'image' && currentStory.imageDataUrl) ||
                          (currentStory.kind === 'video' && loadedVideoUrl)
                            ? [
                                {
                                  id: 'download-status-media',
                                  label:
                                    currentStory.kind === 'image'
                                      ? 'Download Picture'
                                      : 'Download Video',
                                  icon: <Download className="h-4 w-4 text-emerald-500" />,
                                  onSelect: () => handleDownloadStatusMedia(currentStory),
                                } as ActionMenuItem,
                              ]
                            : []),
                          {
                            id: 'share-status',
                            label: 'Share Status',
                            icon: <Share2 className="h-4 w-4 text-sky-500" />,
                            onSelect: () => void handleShareStatus(currentStory),
                          },
                          ...(onForwardToChat
                            ? [
                                {
                                  id: 'forward-status',
                                  label: 'Forward to Encrypted Chat',
                                  icon: <Forward className="h-4 w-4 text-emerald-500" />,
                                  onSelect: () => handleForwardStatus(currentStory),
                                } as ActionMenuItem,
                              ]
                            : []),
                          {
                            id: 'pause-story',
                            label: isPaused ? 'Resume Playback' : 'Pause Playback',
                            icon: isPaused ? (
                              <Play className="h-4 w-4 text-emerald-500" />
                            ) : (
                              <Pause className="h-4 w-4 text-amber-500" />
                            ),
                            toggleValue: isPaused,
                            onSelect: () => setIsPaused((p) => !p),
                          },
                          ...(currentStory.text
                            ? [
                                {
                                  id: 'copy-status-text',
                                  label: 'Copy Status Caption',
                                  icon: <Copy className="h-4 w-4 text-slate-500" />,
                                  onSelect: () => {
                                    void navigator.clipboard.writeText(currentStory.text || '');
                                    setReplyNotice('Status text copied');
                                    window.setTimeout(() => setReplyNotice(null), 2000);
                                  },
                                } as ActionMenuItem,
                              ]
                            : []),
                          ...(currentStory.locationLabel
                            ? [
                                {
                                  id: 'copy-status-loc',
                                  label: `Copy "${currentStory.locationLabel}"`,
                                  icon: <MapPin className="h-4 w-4 text-emerald-500" />,
                                  onSelect: () => {
                                    void navigator.clipboard.writeText(
                                      currentStory.locationLabel || ''
                                    );
                                    setReplyNotice('Location copied');
                                    window.setTimeout(() => setReplyNotice(null), 2000);
                                  },
                                } as ActionMenuItem,
                              ]
                            : []),
                          ...(onOpenUserProfile
                            ? [
                                {
                                  id: 'open-author',
                                  label: `View ${activeGroup.authorName}'s Profile`,
                                  icon: <Users className="h-4 w-4 text-sky-500" />,
                                  onSelect: () => onOpenUserProfile(activeGroup.authorId),
                                } as ActionMenuItem,
                              ]
                            : []),
                          ...(currentStory.authorId !== profile.uid && onHideStatus
                            ? [
                                {
                                  id: 'hide-status-24h',
                                  label: 'Hide Status (24 Hours)',
                                  icon: <EyeOff className="h-4 w-4 text-amber-500" />,
                                  onSelect: () => {
                                    onHideStatus(currentStory, '24h');
                                    setReplyNotice('Status hidden for 24h');
                                  },
                                } as ActionMenuItem,
                                {
                                  id: 'hide-status-forever',
                                  label: 'Hide Status Forever',
                                  icon: <InfinityIcon className="h-4 w-4 text-rose-500" />,
                                  onSelect: () => {
                                    onHideStatus(currentStory, 'forever');
                                    setReplyNotice('Status hidden permanently');
                                  },
                                } as ActionMenuItem,
                              ]
                            : []),
                          ...(currentStory.authorId !== profile.uid && onReportTarget
                            ? [
                                {
                                  id: 'report-status',
                                  label: 'Report Status',
                                  icon: <Flag className="h-4 w-4 text-rose-500" />,
                                  danger: true,
                                  onSelect: () => {
                                    setIsPaused(true);
                                    onReportTarget({
                                      targetType: 'status',
                                      targetId: currentStory.id,
                                      targetTitle:
                                        currentStory.text || `${currentStory.kind} status by ${activeGroup.authorName}`,
                                      targetOwnerId: currentStory.authorId,
                                      targetOwnerName: activeGroup.authorName,
                                      hideTargetType: 'status',
                                    });
                                  },
                                } as ActionMenuItem,
                              ]
                            : []),
                          ...(currentStory.authorId !== profile.uid && onBlockUser
                            ? [
                                {
                                  id: 'block-status-author',
                                  label: `Block ${activeGroup.authorName}`,
                                  icon: <Ban className="h-4 w-4 text-rose-500" />,
                                  danger: true,
                                  onSelect: () => {
                                    onBlockUser(
                                      currentStory.authorId,
                                      activeGroup.authorName,
                                      activeGroup.authorUsername
                                    );
                                    setReplyNotice(`Blocked ${activeGroup.authorName}`);
                                  },
                                } as ActionMenuItem,
                              ]
                            : []),
                          ...((currentStory.authorId === profile.uid || isAdmin)
                            ? [
                                {
                                  id: 'delete-status',
                                  label: 'Delete Status',
                                  icon: <Trash2 className="h-4 w-4 text-rose-500" />,
                                  danger: true,
                                  onSelect: () => void handleDeleteCurrent(),
                                } as ActionMenuItem,
                              ]
                            : []),
                        ]}
                        trigger={<MoreVertical className="h-4 w-4" />}
                        triggerClassName="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Story Content */}
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={currentStory.id}
                      initial={{ opacity: 0, x: 16 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -16 }}
                      transition={{ duration: 0.18 }}
                      className="flex-1 relative flex items-center justify-center p-4 overflow-hidden"
                    >
                      {/* Tap Left / Right Navigation Zones */}
                      <button
                        type="button"
                        onClick={handlePrevStory}
                        aria-label="Tap left for previous status"
                        className={`absolute top-0 left-0 w-1/4 z-10 cursor-pointer focus:outline-none ${
                          currentStory.kind === 'video' ? 'bottom-16' : 'bottom-0'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={handleNextStory}
                        aria-label="Tap right for next status"
                        className={`absolute top-0 right-0 w-1/4 z-10 cursor-pointer focus:outline-none ${
                          currentStory.kind === 'video' ? 'bottom-16' : 'bottom-0'
                        }`}
                      />

                      {currentStory.kind === 'text' && (
                        <div
                          className={`w-full h-full rounded-2xl flex items-center justify-center p-6 text-center ${activeBgClass}`}
                        >
                          <p
                            dir="auto"
                            className={`text-xl font-bold leading-relaxed break-words ${fontClassFor(
                              currentStory.fontStyle
                            )}`}
                          >
                            {currentStory.text}
                          </p>
                        </div>
                      )}

                      {currentStory.kind === 'image' && currentStory.imageDataUrl && (
                        <div className="relative w-full h-full flex items-center justify-center">
                          {imagePlaybackError ? (
                            <div className="text-center text-xs text-white/75 space-y-2 p-4">
                              <ImageIcon className="h-8 w-8 mx-auto text-white/50" />
                              <p>Unable to display this status picture.</p>
                            </div>
                          ) : (
                            <img
                              src={currentStory.imageDataUrl}
                              alt={currentStory.text || 'Status picture'}
                              referrerPolicy="no-referrer"
                              onError={() => setImagePlaybackError(true)}
                              className="max-h-full max-w-full rounded-xl object-contain"
                            />
                          )}
                          {currentStory.text && (
                            <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/85 via-black/45 to-transparent text-center">
                              <p dir="auto" className="text-sm font-medium text-white">
                                {currentStory.text}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {currentStory.kind === 'video' && (
                        <div className="relative w-full h-full flex flex-col items-center justify-center">
                          {loadingVideo ? (
                            <div className="flex flex-col items-center gap-2 text-xs text-white/80">
                              <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
                              <span>Loading video clip...</span>
                            </div>
                          ) : loadedVideoUrl && !videoPlaybackError ? (
                            <video
                              ref={storyVideoRef}
                              controls
                              autoPlay
                              playsInline
                              muted={isVideoMuted}
                              src={loadedVideoUrl}
                              onPlay={() => setIsPaused(false)}
                              onPause={() => setIsPaused(true)}
                              onEnded={handleNextStory}
                              onError={() =>
                                setVideoPlaybackError('This browser could not decode the video codec.')
                              }
                              className="max-h-full max-w-full rounded-xl object-contain z-20"
                            />
                          ) : (
                            <div className="flex flex-col items-center gap-2.5 text-center px-4">
                              <p className="text-xs text-white/80">
                                {videoPlaybackError || 'Video unavailable.'}
                              </p>
                              <button
                                type="button"
                                onClick={() => setVideoRetryNonce((n) => n + 1)}
                                className="min-h-[36px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold text-white cursor-pointer z-20"
                              >
                                Retry Loading Video
                              </button>
                            </div>
                          )}
                          {currentStory.text && (
                            <p dir="auto" className="mt-2 text-xs text-white/90 text-center">
                              {currentStory.text}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Floating Emoji Reaction Burst Overlay */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center overflow-visible z-20">
                        <AnimatePresence>
                          {floatingBursts.map((burst) => (
                            <motion.span
                              key={burst.id}
                              initial={{ opacity: 0.95, y: 0, x: burst.xOffset, scale: 0.7 }}
                              animate={{
                                opacity: [1, 1, 0],
                                y: -160,
                                x: burst.xOffset * 1.4,
                                scale: [0.8, 1.6, 1.2],
                                rotate: [0, -14, 14, 0],
                              }}
                              exit={{ opacity: 0 }}
                              transition={{ duration: 0.9, ease: 'easeOut' }}
                              className="absolute text-3xl select-none drop-shadow-lg"
                            >
                              {burst.emoji}
                            </motion.span>
                          ))}
                        </AnimatePresence>
                      </div>

                      {/* Prev / Next Navigation Buttons */}
                      <button
                        type="button"
                        onClick={handlePrevStory}
                        aria-label="Previous status"
                        className="absolute left-2 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/70 cursor-pointer z-20"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNextStory}
                        aria-label="Next status"
                        className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/70 cursor-pointer z-20"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>

                      {/* Viewed By Drawer for Own Stories */}
                      {showViewersDrawer && currentStory.authorId === profile.uid && (() => {
                        const viewerUids = (currentStory.viewedBy || []).filter(
                          (uid) => uid !== profile.uid
                        );
                        return (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute inset-x-0 bottom-0 z-30 max-h-[65%] flex flex-col rounded-t-2xl border-t border-white/15 bg-[#111B21]/95 backdrop-blur-md shadow-2xl"
                          >
                            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                                <AnimatedWatchingEye
                                  className="h-4 w-4 text-[#25D366]"
                                  label={`Watched by ${viewerUids.length}`}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setShowViewersDrawer(false);
                                  setIsPaused(false);
                                }}
                                aria-label="Close viewers list"
                                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full text-white/75 hover:bg-white/10 hover:text-white cursor-pointer"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                            <div className="flex-1 overflow-y-auto divide-y divide-white/10">
                              {viewerUids.length === 0 ? (
                                <p className="p-5 text-center text-xs text-white/60">
                                  No views yet. Contacts who open your update appear here.
                                </p>
                              ) : (
                                viewerUids.map((uid) => {
                                  const peer = peerDirectories[uid];
                                  const contact = savedContacts.find((c) => c.contactUid === uid);
                                  const viewerName =
                                    peer?.displayName || contact?.displayName || 'ClearLine User';
                                  const canSeeViewer =
                                    peer &&
                                    canViewerSeeOnlineStatus(peer, profile.uid, {
                                      isSavedContact: Boolean(contact),
                                    });
                                  const viewerPresence = canSeeViewer
                                    ? resolveEffectivePresence(peer, effectiveNowMs)
                                    : undefined;
                                  const viewerSeenLabel =
                                    canSeeViewer && peer
                                      ? formatPeerLastSeenLabel(
                                          peer,
                                          profile.uid,
                                          locale,
                                          effectiveNowMs,
                                          { isSavedContact: Boolean(contact) }
                                        )
                                      : '';
                                  return (
                                    <button
                                      key={uid}
                                      type="button"
                                      onClick={() => onOpenUserProfile?.(uid)}
                                      className="w-full px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-white/5 text-left cursor-pointer"
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="relative h-9 w-9 shrink-0">
                                          <ProfileAvatar
                                            avatarDataUrl={peer?.avatarDataUrl}
                                            photoURL={peer?.photoURL}
                                            displayName={viewerName}
                                            photoFrameId={peer?.photoFrameId}
                                            photoFrameExpiresAtMs={peer?.photoFrameExpiresAtMs}
                                            frameNowMs={effectiveNowMs}
                                            className="h-9 w-9 rounded-full"
                                            textClassName="text-xs font-bold"
                                            iconClassName="h-4 w-4"
                                            emojiClassName="text-base leading-none"
                                            fallbackBgClassName="bg-[#008069] text-white"
                                          />
                                          {viewerPresence && (
                                            <AnimatedPresenceBadge
                                              presence={viewerPresence}
                                              size="xs"
                                              showOffline
                                              ringClassName="ring-[#111B21]"
                                              className="absolute -bottom-0.5 -right-0.5"
                                            />
                                          )}
                                        </div>
                                        <div className="min-w-0">
                                          <p className="text-xs font-semibold text-white truncate">
                                            {viewerName}
                                          </p>
                                          <p className="text-[11px] font-mono text-emerald-300 truncate">
                                            {viewerSeenLabel || (peer?.username ? `@${peer.username}` : 'Viewed')}
                                          </p>
                                        </div>
                                      </div>
                                      <AnimatedWatchingEye className="h-3.5 w-3.5 text-[#25D366] shrink-0" />
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </motion.div>
                  </AnimatePresence>

                  {/* Bottom Bar: Viewed By (own) OR Reactions + Private E2EE Reply (others) */}
                  <div className="px-4 py-3 border-t border-white/10 bg-[#0E141D] space-y-2.5 z-10 shrink-0">
                    {currentStory.authorId === profile.uid && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowViewersDrawer((v) => !v);
                          setIsPaused(true);
                        }}
                        className="w-full min-h-[38px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-between text-xs text-white cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2 font-medium">
                          <AnimatedWatchingEye
                            className="h-4 w-4 text-[#25D366]"
                            label={`Watched by ${
                              (currentStory.viewedBy || []).filter((uid) => uid !== profile.uid).length
                            }`}
                          />
                        </span>
                        <ChevronUp
                          className={`h-4 w-4 text-white/70 transition-transform ${
                            showViewersDrawer ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    )}

                    {onToggleReaction && (
                      <>
                        {currentReactionEntries.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <AnimatePresence>
                              {currentReactionEntries.map(([emoji, uids]) => {
                                const reacted = uids.includes(profile.uid);
                                const isBursting = burstingEmoji === emoji;
                                return (
                                  <motion.button
                                    key={emoji}
                                    layout
                                    type="button"
                                    initial={{ scale: 0.6, opacity: 0 }}
                                    animate={{ scale: 1, opacity: 1 }}
                                    exit={{ scale: 0.5, opacity: 0 }}
                                    whileHover={{ scale: 1.08 }}
                                    whileTap={{ scale: 0.88 }}
                                    onClick={() => void triggerReaction(emoji)}
                                    aria-pressed={reacted}
                                    className={`min-h-[30px] inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs transition-colors cursor-pointer ${
                                      reacted
                                        ? 'border-emerald-400/70 bg-emerald-500/25 text-emerald-200'
                                        : 'border-white/15 bg-white/10 text-white/90 hover:bg-white/15'
                                    }`}
                                  >
                                    <motion.span
                                      animate={
                                        isBursting
                                          ? { scale: [1, 1.5, 1], rotate: [0, -15, 15, 0] }
                                          : { scale: 1 }
                                      }
                                      transition={{ duration: 0.4 }}
                                      className="text-sm leading-none"
                                    >
                                      {emoji}
                                    </motion.span>
                                    <span className="font-mono text-[11px] tabular-nums">
                                      {uids.length}
                                    </span>
                                  </motion.button>
                                );
                              })}
                            </AnimatePresence>
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-1 overflow-x-auto">
                          {STATUS_REACTION_EMOJIS.map((emoji) => {
                            const reacted = Boolean(
                              currentStory.reactions?.[emoji]?.includes(profile.uid)
                            );
                            return (
                              <motion.button
                                key={emoji}
                                type="button"
                                whileHover={{ scale: 1.25, y: -3 }}
                                whileTap={{ scale: 0.85 }}
                                onClick={() => void triggerReaction(emoji)}
                                aria-label={`React to status with ${emoji}`}
                                aria-pressed={reacted}
                                className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-lg transition-colors cursor-pointer shrink-0 ${
                                  reacted
                                    ? 'bg-emerald-500/25 ring-1 ring-emerald-400/60'
                                    : 'bg-white/5 hover:bg-white/15'
                                }`}
                              >
                                {emoji}
                              </motion.button>
                            );
                          })}
                        </div>
                      </>
                    )}

                    {/* Quick Save / Share / Forward strip */}
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleToggleSaveStatus(currentStory)}
                        className={`min-h-[34px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                          savedStatusIds.includes(currentStory.id)
                            ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                            : 'border-white/15 bg-white/5 text-white/85 hover:bg-white/15'
                        }`}
                      >
                        <Bookmark className="h-3.5 w-3.5" />
                        <span>{savedStatusIds.includes(currentStory.id) ? 'Saved' : 'Save'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleShareStatus(currentStory)}
                        className="min-h-[34px] px-3 rounded-xl border border-white/15 bg-white/5 text-white/85 hover:bg-white/15 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        <span>Share</span>
                      </button>
                      {onForwardToChat && (
                        <button
                          type="button"
                          onClick={() => handleForwardStatus(currentStory)}
                          className="min-h-[34px] px-3 rounded-xl border border-white/15 bg-white/5 text-white/85 hover:bg-white/15 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Forward className="h-3.5 w-3.5" />
                          <span>Forward</span>
                        </button>
                      )}
                    </div>

                    {currentStory.authorId !== profile.uid && onReplyToStatus && (
                      <form
                        onSubmit={(e) => void handleSendStatusReply(e)}
                        className="flex items-center gap-2 pt-1"
                      >
                        <input
                          type="text"
                          dir="auto"
                          maxLength={500}
                          value={replyText}
                          onFocus={() => setIsPaused(true)}
                          onBlur={() => setIsPaused(false)}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder={`Reply privately to ${activeGroup.authorName}...`}
                          className="flex-1 min-h-[40px] rounded-xl border border-white/15 bg-white/10 px-3 text-xs text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
                        />
                        <button
                          type="submit"
                          disabled={sendingReply || !replyText.trim()}
                          aria-label="Send private status reply"
                          className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white inline-flex items-center gap-1.5 hover:bg-emerald-500 disabled:opacity-45 cursor-pointer"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>{sendingReply ? 'Sending...' : 'Reply'}</span>
                        </button>
                      </form>
                    )}

                    {replyNotice && (
                      <p className="text-[11px] font-medium text-emerald-300">{replyNotice}</p>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
          </div>
        )}
      </div>
    </div>
  );
};
