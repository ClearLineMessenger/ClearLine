import React, { useEffect, useMemo, useState } from 'react';
import {
  Car,
  Check,
  Clock,
  Compass,
  Copy,
  ExternalLink,
  Footprints,
  Loader2,
  MapPin,
  Navigation,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Shield,
  SlidersHorizontal,
  Square,
  TrainFront,
  X,
} from 'lucide-react';
import { buildOsmMapUrl, computeHaversineKm } from '../lib/geolocation';
import type {
  ChatRoom,
  LiveLocationPrecisionMode,
  LiveLocationShare,
  LiveLocationTransportMode,
} from '../types/chat';

interface LiveLocationModalProps {
  isOpen: boolean;
  onClose: () => void;
  chat: ChatRoom;
  displayTitle?: string;
  currentUserId: string;
  liveShares: LiveLocationShare[];
  myLiveShare: LiveLocationShare | null;
  isWatchingGps: boolean;
  gpsError: string | null;
  defaultDurationMins: number;
  pingIntervalSec: number;
  distanceUnit: 'km' | 'mi';
  onStartLiveSharing: (opts: {
    durationMinutes: number;
    precisionMode: LiveLocationPrecisionMode;
    transportMode: LiveLocationTransportMode;
    label?: string;
    pingIntervalSec: number;
    notifyChat: boolean;
  }) => Promise<void>;
  onPingNow: () => Promise<void>;
  onExtendDuration: (addMinutes: number) => Promise<void>;
  onTogglePause: () => Promise<void>;
  onStopSharing: () => Promise<void>;
  onChangePingIntervalSec: (sec: number) => void;
  onChangeDistanceUnit: (unit: 'km' | 'mi') => void;
  onSendLocationRequestToChat: () => Promise<void>;
}

const DURATION_PRESETS: { minutes: number; label: string }[] = [
  { minutes: 1, label: '1 min' },
  { minutes: 15, label: '15 min' },
  { minutes: 30, label: '30 min' },
  { minutes: 60, label: '1 hour' },
  { minutes: 180, label: '3 hours' },
  { minutes: 480, label: '8 hours' },
  { minutes: 1440, label: '24 hours' },
];

function formatCountdown(remainingMs: number): string {
  if (remainingMs <= 0) return 'Expired';
  const totalSec = Math.floor(remainingMs / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDistanceValue(km: number, unit: 'km' | 'mi'): string {
  if (!Number.isFinite(km) || km < 0) return '--';
  if (unit === 'mi') {
    const miles = km * 0.621371;
    if (miles < 0.25) {
      return `${Math.round(miles * 5280)} ft`;
    }
    return `${miles.toFixed(miles < 10 ? 2 : 1)} mi`;
  }
  if (km < 1) {
    return `${Math.max(1, Math.round(km * 1000))} m`;
  }
  return `${km.toFixed(km < 10 ? 2 : 1)} km`;
}

function computeBearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const dLon = toRad(lng2 - lng1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function buildOsmEmbedUrl(lat: number, lng: number): string {
  const delta = 0.012;
  const left = (lng - delta).toFixed(5);
  const bottom = (lat - delta).toFixed(5);
  const right = (lng + delta).toFixed(5);
  const top = (lat + delta).toFixed(5);
  return `https://www.openstreetmap.org/export/embed.html?bbox=${left}%2C${bottom}%2C${right}%2C${top}&layer=mapnik&marker=${lat.toFixed(
    5
  )}%2C${lng.toFixed(5)}`;
}

export const LiveLocationModal: React.FC<LiveLocationModalProps> = ({
  isOpen,
  onClose,
  chat,
  displayTitle,
  currentUserId,
  liveShares,
  myLiveShare,
  isWatchingGps,
  gpsError,
  defaultDurationMins,
  pingIntervalSec,
  distanceUnit,
  onStartLiveSharing,
  onPingNow,
  onExtendDuration,
  onTogglePause,
  onStopSharing,
  onChangePingIntervalSec,
  onChangeDistanceUnit,
  onSendLocationRequestToChat,
}) => {
  const [durationMinutes, setDurationMinutes] = useState<number>(
    Math.max(1, Math.min(1440, defaultDurationMins || 30))
  );
  const [customHours, setCustomHours] = useState<number>(0);
  const [customMins, setCustomMins] = useState<number>(Math.max(1, defaultDurationMins || 30));
  const [useCustomDuration, setUseCustomDuration] = useState(false);
  const [precisionMode, setPrecisionMode] = useState<LiveLocationPrecisionMode>('exact');
  const [transportMode, setTransportMode] = useState<LiveLocationTransportMode>('walking');
  const [noteLabel, setNoteLabel] = useState('');
  const [notifyChat, setNotifyChat] = useState(true);
  const [focusedUid, setFocusedUid] = useState<string>(currentUserId);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [copiedCoordsUid, setCopiedCoordsUid] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  const activeShares = useMemo(
    () =>
      liveShares.filter(
        (s) => s.status !== 'stopped' && s.expiresAtMs > nowMs
      ),
    [liveShares, nowMs]
  );

  useEffect(() => {
    if (!isOpen || activeShares.length === 0) return;
    if (!activeShares.some((s) => s.uid === focusedUid)) {
      const peer = activeShares.find((s) => s.uid !== currentUserId);
      setFocusedUid((peer || activeShares[0]).uid);
    }
  }, [isOpen, activeShares, focusedUid, currentUserId]);

  if (!isOpen) return null;

  const isCurrentlySharing = Boolean(
    myLiveShare && myLiveShare.status !== 'stopped' && myLiveShare.expiresAtMs > nowMs
  );
  const peerShare = activeShares.find((s) => s.uid !== currentUserId) || null;
  const focusedShare =
    activeShares.find((s) => s.uid === focusedUid) || peerShare || myLiveShare || null;

  const resolvedDurationMinutes = useCustomDuration
    ? Math.max(1, Math.min(1440, customHours * 60 + customMins))
    : Math.max(1, Math.min(1440, durationMinutes));

  const handleSelectCustom = (hrs: number, mins: number) => {
    const clampedHrs = Math.max(0, Math.min(24, Math.floor(hrs)));
    const clampedMins =
      clampedHrs === 24 ? 0 : Math.max(clampedHrs === 0 ? 1 : 0, Math.min(59, Math.floor(mins)));
    setCustomHours(clampedHrs);
    setCustomMins(clampedMins);
    setUseCustomDuration(true);
    setDurationMinutes(Math.max(1, Math.min(1440, clampedHrs * 60 + clampedMins)));
  };

  const handleStart = async () => {
    setLocalError(null);
    setBusyAction('start');
    try {
      await onStartLiveSharing({
        durationMinutes: resolvedDurationMinutes,
        precisionMode,
        transportMode,
        label: noteLabel.trim() || undefined,
        pingIntervalSec,
        notifyChat,
      });
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to start live location tracking.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyCoords = async (share: LiveLocationShare) => {
    try {
      await navigator.clipboard.writeText(`${share.lat.toFixed(5)}, ${share.lng.toFixed(5)}`);
      setCopiedCoordsUid(share.uid);
      window.setTimeout(() => setCopiedCoordsUid(null), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const mutualDistanceKm =
    myLiveShare &&
    peerShare &&
    myLiveShare.status !== 'stopped' &&
    myLiveShare.expiresAtMs > nowMs
      ? computeHaversineKm(myLiveShare.lat, myLiveShare.lng, peerShare.lat, peerShare.lng)
      : null;

  const bearingToPeerDeg =
    myLiveShare && peerShare && mutualDistanceKm !== null
      ? computeBearingDeg(myLiveShare.lat, myLiveShare.lng, peerShare.lat, peerShare.lng)
      : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mutual Live Location Tracker"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-3xl bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] my-auto">
        {/* Header */}
        <header className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-[#0E141C]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Navigation className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                Live Mutual Location · {displayTitle || chat.title}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Track each other live (1 min to 24 hrs max) with real-time distance &amp; ping count
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-[#0B0F14]">
              {(['km', 'mi'] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  onClick={() => onChangeDistanceUnit(unit)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold uppercase cursor-pointer ${
                    distanceUnit === unit
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {unit}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Live Location Tracker"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {(gpsError || localError) && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              {localError || gpsError}
            </div>
          )}

          {/* Active Live Sharers & Mutual Radar */}
          {activeShares.length > 0 && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Active Live Trackers ({activeShares.length})
                  </h3>
                </div>
                {mutualDistanceKm !== null && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <Compass className="h-3.5 w-3.5" />
                    Distance apart: {formatDistanceValue(mutualDistanceKm, distanceUnit)}
                    {bearingToPeerDeg !== null ? ` · ${Math.round(bearingToPeerDeg)}°` : ''}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {activeShares.map((share) => {
                  const isMe = share.uid === currentUserId;
                  const remainingMs = share.expiresAtMs - nowMs;
                  const distFromMeKm =
                    !isMe && myLiveShare && myLiveShare.expiresAtMs > nowMs
                      ? computeHaversineKm(myLiveShare.lat, myLiveShare.lng, share.lat, share.lng)
                      : null;
                  const isFocused = focusedShare?.uid === share.uid;
                  return (
                    <div
                      key={share.uid}
                      onClick={() => setFocusedUid(share.uid)}
                      className={`p-3 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                        isFocused
                          ? 'border-emerald-500 bg-emerald-500/5'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {isMe ? `You (${share.displayName})` : share.displayName}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${
                                share.status === 'paused'
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {share.status}
                            </span>
                          </div>
                          {share.label && (
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-0.5">
                              {share.label}
                            </p>
                          )}
                        </div>
                        <span className="font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                          {formatCountdown(remainingMs)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white dark:bg-[#161E29] border border-slate-200 dark:border-slate-700 font-semibold text-slate-700 dark:text-slate-200">
                          <Radio className="h-3 w-3 text-emerald-500" />
                          Sent {share.updatesCount}× location{share.updatesCount === 1 ? '' : 's'}
                        </span>
                        <span className="capitalize">{share.transportMode}</span>
                        <span>· {share.precisionMode === 'city' ? 'City area' : 'Exact GPS'}</span>
                        {typeof share.speedKmh === 'number' && share.speedKmh > 0 && (
                          <span>· {share.speedKmh} km/h</span>
                        )}
                        {distFromMeKm !== null && (
                          <span className="font-semibold text-sky-600 dark:text-sky-400">
                            · {formatDistanceValue(distFromMeKm, distanceUnit)} away
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                        <span className="font-mono text-slate-500">
                          {share.lat.toFixed(4)}, {share.lng.toFixed(4)}
                          {share.accuracyMeters ? ` (±${share.accuracyMeters}m)` : ''}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleCopyCoords(share);
                            }}
                            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedCoordsUid === share.uid ? (
                              <Check className="h-3 w-3 text-emerald-500" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            Copy
                          </button>
                          <a
                            href={buildOsmMapUrl(share.lat, share.lng)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Map
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Embedded Interactive Map + Mutual Distance Compass */}
              {focusedShare && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#0B0F14] h-56 relative">
                    <iframe
                      title={`Live map for ${focusedShare.displayName}`}
                      src={buildOsmEmbedUrl(focusedShare.lat, focusedShare.lng)}
                      className="w-full h-full border-0"
                      loading="lazy"
                    />
                    <div className="absolute top-2 left-2 px-2.5 py-1 rounded-lg bg-slate-900/80 text-white text-[11px] font-medium flex items-center gap-1.5 backdrop-blur-xs">
                      <MapPin className="h-3 w-3 text-emerald-400" />
                      <span>{focusedShare.displayName}</span>
                    </div>
                  </div>

                  {/* Dual-Pin Relative Mutual Radar */}
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-white p-3 flex flex-col items-center justify-between">
                    <div className="w-full flex items-center justify-between text-[11px] text-slate-400">
                      <span>Mutual Radar</span>
                      <span className="font-mono text-emerald-400">
                        {mutualDistanceKm !== null
                          ? formatDistanceValue(mutualDistanceKm, distanceUnit)
                          : 'Single pin'}
                      </span>
                    </div>
                    <svg viewBox="0 0 120 120" className="w-28 h-28 my-1">
                      <circle
                        cx="60"
                        cy="60"
                        r="50"
                        fill="none"
                        stroke="rgba(16,185,129,0.2)"
                        strokeWidth="1"
                      />
                      <circle
                        cx="60"
                        cy="60"
                        r="30"
                        fill="none"
                        stroke="rgba(16,185,129,0.25)"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />
                      <circle cx="60" cy="60" r="5" fill="#10b981" />
                      {bearingToPeerDeg !== null && (
                        <g>
                          <line
                            x1="60"
                            y1="60"
                            x2={60 + 36 * Math.sin((bearingToPeerDeg * Math.PI) / 180)}
                            y2={60 - 36 * Math.cos((bearingToPeerDeg * Math.PI) / 180)}
                            stroke="#38bdf8"
                            strokeWidth="2"
                            strokeDasharray="3 2"
                          />
                          <circle
                            cx={60 + 36 * Math.sin((bearingToPeerDeg * Math.PI) / 180)}
                            cy={60 - 36 * Math.cos((bearingToPeerDeg * Math.PI) / 180)}
                            r="6"
                            fill="#38bdf8"
                          />
                        </g>
                      )}
                    </svg>
                    <div className="w-full flex items-center justify-between text-[10px] text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        You
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="h-2 w-2 rounded-full bg-sky-400" />
                        Peer
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* My Active Live Sharing Controls */}
          {isCurrentlySharing && myLiveShare ? (
            <section className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                    <Radio className="h-4 w-4 text-emerald-500" />
                    Your Live Location is {myLiveShare.status === 'paused' ? 'Paused' : 'Live'}
                    {isWatchingGps && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  </p>
                  <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                    Sent {myLiveShare.updatesCount} update{myLiveShare.updatesCount === 1 ? '' : 's'} ·
                    Expires in {formatCountdown(myLiveShare.expiresAtMs - nowMs)} (24h max cap)
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={async () => {
                      setBusyAction('ping');
                      try {
                        await onPingNow();
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-[#111720] border border-emerald-500/40 text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${busyAction === 'ping' ? 'animate-spin' : ''}`} />
                    Ping Now
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={async () => {
                      setBusyAction('pause');
                      try {
                        await onTogglePause();
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {myLiveShare.status === 'paused' ? (
                      <>
                        <Play className="h-3.5 w-3.5 text-emerald-500" />
                        Resume
                      </>
                    ) : (
                      <>
                        <Pause className="h-3.5 w-3.5 text-amber-500" />
                        Pause
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={async () => {
                      setBusyAction('stop');
                      try {
                        await onStopSharing();
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    className="min-h-[34px] px-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    Stop
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-emerald-500/20">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-emerald-900 dark:text-emerald-200">
                    Extend time:
                  </span>
                  {[
                    { m: 15, label: '+15 min' },
                    { m: 60, label: '+1 hour' },
                    { m: 240, label: '+4 hours' },
                  ].map((ext) => (
                    <button
                      key={ext.m}
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void onExtendDuration(ext.m)}
                      className="min-h-[28px] px-2 rounded-lg bg-white/80 dark:bg-[#111720] border border-emerald-500/30 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      {ext.label}
                    </button>
                  ))}
                </div>

                {chat.type !== 'self' && (
                  <button
                    type="button"
                    onClick={() => void onSendLocationRequestToChat()}
                    className="min-h-[30px] px-2.5 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="h-3 w-3" />
                    Ask Peer to Share Back
                  </button>
                )}
              </div>
            </section>
          ) : (
            /* Configure & Start Live Location Session */
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14] p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-emerald-500" />
                  Select Live Location Duration (Max 24 Hours)
                </h3>
                <span className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  {resolvedDurationMinutes} min (
                  {resolvedDurationMinutes >= 60
                    ? `${(resolvedDurationMinutes / 60).toFixed(1).replace(/\.0$/, '')}h`
                    : `${resolvedDurationMinutes}m`}
                  )
                </span>
              </div>

              {/* Preset Buttons */}
              <div className="flex flex-wrap gap-1.5">
                {DURATION_PRESETS.map((preset) => {
                  const selected = !useCustomDuration && durationMinutes === preset.minutes;
                  return (
                    <button
                      key={preset.minutes}
                      type="button"
                      onClick={() => {
                        setUseCustomDuration(false);
                        setDurationMinutes(preset.minutes);
                      }}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-white dark:bg-[#161E29] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500/50'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setUseCustomDuration(true)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    useCustomDuration
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-white dark:bg-[#161E29] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500/50'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Custom Time
                </button>
              </div>

              {/* Custom Duration Slider + Hours/Mins Input (1 min to 24 hrs max) */}
              {useCustomDuration && (
                <div className="rounded-xl border border-emerald-500/30 bg-white dark:bg-[#111720] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                      Custom Duration (1 min – 24 hrs max)
                    </span>
                    <div className="flex items-center gap-2 text-xs">
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={24}
                          value={customHours}
                          onChange={(e) => handleSelectCustom(Number(e.target.value), customMins)}
                          className="w-14 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-2 text-center font-mono"
                        />
                        <span>hrs</span>
                      </label>
                      <label className="inline-flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={59}
                          disabled={customHours >= 24}
                          value={customMins}
                          onChange={(e) => handleSelectCustom(customHours, Number(e.target.value))}
                          className="w-14 min-h-[32px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-2 text-center font-mono disabled:opacity-40"
                        />
                        <span>min</span>
                      </label>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={1440}
                    value={resolvedDurationMinutes}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      handleSelectCustom(Math.floor(val / 60), val % 60);
                    }}
                    className="w-full accent-emerald-600"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                    <span>1 min</span>
                    <span>6 hrs</span>
                    <span>12 hrs</span>
                    <span>24 hrs (Max)</span>
                  </div>
                </div>
              )}

              {/* Settings Grid: Precision, Transport, Auto-Refresh Interval, Meetup Note */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-500 uppercase flex items-center gap-1">
                    <Shield className="h-3 w-3 text-emerald-500" />
                    GPS Precision
                  </label>
                  <div className="grid grid-cols-2 gap-1">
                    {([
                      { id: 'exact', label: 'Exact' },
                      { id: 'city', label: 'City (~1km)' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPrecisionMode(opt.id)}
                        className={`min-h-[34px] px-2 rounded-lg text-[11px] font-medium border cursor-pointer ${
                          precisionMode === opt.id
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161E29] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-500 uppercase">
                    Mode
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    {([
                      { id: 'walking', Icon: Footprints, title: 'Walking' },
                      { id: 'driving', Icon: Car, title: 'Driving' },
                      { id: 'transit', Icon: TrainFront, title: 'Transit' },
                      { id: 'stationary', Icon: MapPin, title: 'Stay' },
                    ] as const).map(({ id, Icon, title }) => (
                      <button
                        key={id}
                        type="button"
                        title={title}
                        onClick={() => setTransportMode(id)}
                        className={`min-h-[34px] rounded-lg border flex items-center justify-center cursor-pointer ${
                          transportMode === id
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161E29] text-slate-500'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-slate-500 uppercase">
                    Update Speed
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {[5, 10, 30].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => onChangePingIntervalSec(sec)}
                        className={`min-h-[34px] rounded-lg text-[11px] font-mono border cursor-pointer ${
                          pingIntervalSec === sec
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161E29] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
                <input
                  type="text"
                  maxLength={100}
                  value={noteLabel}
                  onChange={(e) => setNoteLabel(e.target.value)}
                  placeholder="Optional meetup note (e.g., On my way to Gate 3)..."
                  className="flex-1 min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111720] px-3 text-xs text-slate-900 dark:text-white"
                />
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={notifyChat}
                    onChange={(e) => setNotifyChat(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Notify in chat
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {chat.type !== 'self' ? (
                  <button
                    type="button"
                    onClick={() => void onSendLocationRequestToChat()}
                    className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161E29] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5 text-sky-500" />
                    Request Peer&apos;s Live Location
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleStart()}
                  className="min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {busyAction === 'start' ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Navigation className="h-4 w-4" />
                  )}
                  Start Live Location ({resolvedDurationMinutes} min)
                </button>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
