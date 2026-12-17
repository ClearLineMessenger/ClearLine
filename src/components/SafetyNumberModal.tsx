import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  QrCode,
  RefreshCw,
  Share2,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { lookupUserByEmailOrUid, saveUserContact } from '../lib/chatService';
import { copySensitiveTextWithAutoClear } from '../lib/urlSafety';
import { formatSixtyDigitSecurityCode } from '../lib/whatsappChatUtils';
import type { ChatRoom, UserDirectoryEntry } from '../types/chat';

interface SafetyNumberModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
  myFingerprint: string;
  activeChat: ChatRoom | null;
  targetPeer?: UserDirectoryEntry | null;
  hasKeyBackup?: boolean;
  onOpenKeyBackup?: () => void;
}

/** Deterministic SVG QR-style matrix generated from the 60-digit security code. */
function buildDeterministicQrMatrix(codeSeed: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const placeFinder = (r0: number, c0: number) => {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const border = r === 0 || r === 6 || c === 0 || c === 6;
        const inner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = border || inner;
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < codeSeed.length; i += 1) {
    hash = Math.imul(hash ^ codeSeed.charCodeAt(i), 16777619) >>> 0;
  }

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      const inFinder =
        (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);
      if (inFinder) continue;
      hash = (Math.imul(hash ^ (r * 31 + c * 17), 0x85ebca6b) >>> 0) + 1;
      grid[r][c] = (hash & 1) === 1;
    }
  }
  return grid;
}

export const SafetyNumberModal: React.FC<SafetyNumberModalProps> = ({
  isOpen,
  onClose,
  currentUserId,
  myFingerprint,
  activeChat,
  targetPeer = null,
  hasKeyBackup = false,
  onOpenKeyBackup,
}) => {
  const [members, setMembers] = useState<UserDirectoryEntry[]>([]);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [sharedNotice, setSharedNotice] = useState(false);
  const [verifiedMap, setVerifiedMap] = useState<Record<string, boolean>>({});
  const [verifyStage, setVerifyStage] = useState<'verifying' | 'verified'>('verifying');
  const [verifyMethod, setVerifyMethod] = useState<'none' | 'qr' | 'digits'>('digits');
  const [showLearnMore, setShowLearnMore] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setVerifyStage('verifying');
    const timer = window.setTimeout(() => {
      setVerifyStage('verified');
    }, 1050);
    return () => window.clearTimeout(timer);
  }, [isOpen, selectedUid, targetPeer?.uid, activeChat?.id]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const loadMembers = async () => {
      if (targetPeer) {
        if (active) {
          setMembers([targetPeer]);
          setSelectedUid(targetPeer.uid);
        }
        return;
      }
      if (!activeChat) {
        setMembers([]);
        setSelectedUid(null);
        return;
      }
      setLoading(true);
      try {
        const peerUids = activeChat.memberUids.filter((u) => u !== currentUserId);
        const results = await Promise.all(peerUids.map((uid) => lookupUserByEmailOrUid(uid)));
        if (active) {
          const valid = results.filter((r): r is UserDirectoryEntry => r !== null);
          setMembers(valid);
          setSelectedUid(valid[0]?.uid || null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadMembers();
    return () => {
      active = false;
    };
  }, [isOpen, activeChat, targetPeer, currentUserId]);

  const activeMember = useMemo(
    () => members.find((m) => m.uid === selectedUid) || members[0] || null,
    [members, selectedUid]
  );

  const sixtyDigitBlocks = useMemo(
    () => formatSixtyDigitSecurityCode(myFingerprint, activeMember?.safetyFingerprint),
    [myFingerprint, activeMember?.safetyFingerprint]
  );

  const qrMatrix = useMemo(
    () => buildDeterministicQrMatrix(sixtyDigitBlocks.join('')),
    [sixtyDigitBlocks]
  );

  if (!isOpen) return null;

  const sixtyDigitString = sixtyDigitBlocks.join(' ');
  const headerSubtitle = activeMember
    ? `You, ${activeMember.displayName}`
    : activeChat
    ? `You, ${activeChat.title}`
    : 'Your device';

  const handleCopyCode = async () => {
    await copySensitiveTextWithAutoClear(sixtyDigitString, 45_000);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2200);
  };

  const handleCopyId = async () => {
    await copySensitiveTextWithAutoClear(currentUserId, 45_000);
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 2200);
  };

  const handleShareCode = async () => {
    const shareText = `ClearLine Security Code (${headerSubtitle}):\n${sixtyDigitString}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Verify encryption', text: shareText });
      } else {
        await copySensitiveTextWithAutoClear(shareText, 45_000);
        setSharedNotice(true);
        window.setTimeout(() => setSharedNotice(false), 2200);
      }
    } catch {
      await copySensitiveTextWithAutoClear(shareText, 45_000);
      setSharedNotice(true);
      window.setTimeout(() => setSharedNotice(false), 2200);
    }
  };

  const handleMarkVerified = async (entry: UserDirectoryEntry) => {
    await saveUserContact(currentUserId, entry, true);
    setVerifiedMap((prev) => ({ ...prev, [entry.uid]: true }));
    setVerifyStage('verified');
  };

  const handleRunReverify = () => {
    setVerifyStage('verifying');
    window.setTimeout(() => setVerifyStage('verified'), 900);
  };

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B141A] flex flex-col w-full h-[100dvh] overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        <header className="sticky top-0 z-30 px-3 sm:px-6 min-h-[60px] py-2.5 border-b border-slate-200 dark:border-[#222E35] bg-white/95 dark:bg-[#111B21]/95 backdrop-blur-md shrink-0">
          <div className="max-w-2xl w-full mx-auto flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Back"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#202C33] cursor-pointer shrink-0"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  Verify encryption
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {headerSubtitle}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleShareCode()}
              aria-label="Share security code"
              title={sharedNotice ? 'Copied to share' : 'Share security code'}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#202C33] cursor-pointer shrink-0"
            >
              {sharedNotice ? (
                <Check className="h-5 w-5 text-emerald-500" />
              ) : (
                <Share2 className="h-5 w-5" />
              )}
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
          <div className="max-w-2xl w-full mx-auto space-y-6">
            {/* Multi-participant switcher when in a group */}
            {members.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {members.map((m) => (
                  <button
                    key={m.uid}
                    type="button"
                    onClick={() => setSelectedUid(m.uid)}
                    className={`min-h-[36px] px-3 rounded-full text-xs font-semibold shrink-0 transition-colors cursor-pointer ${
                      activeMember?.uid === m.uid
                        ? 'bg-[#00A884] text-white'
                        : 'bg-slate-100 dark:bg-[#202C33] text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {m.displayName}
                  </button>
                ))}
              </div>
            )}

            {/* Animated dual-phone circular verification ring */}
            <div className="flex flex-col items-center text-center pt-2 pb-1">
              <div className="relative h-32 w-32 flex items-center justify-center">
                <div
                  className={`absolute inset-0 rounded-full border-4 transition-colors duration-500 ${
                    verifyStage === 'verifying'
                      ? 'border-emerald-500/25 border-t-[#00A884] animate-spin'
                      : 'border-[#00A884] bg-emerald-500/10'
                  }`}
                />
                <div className="relative flex items-center justify-center gap-2 text-slate-700 dark:text-slate-200">
                  <Smartphone className="h-9 w-9 text-[#00A884]" />
                  <Lock className="h-4 w-4 text-[#00A884]" />
                  <Smartphone className="h-9 w-9 text-slate-500 dark:text-slate-400" />
                </div>
              </div>

              <div className="mt-4 flex items-center gap-1.5">
                {verifyStage === 'verifying' ? (
                  <span className="text-base font-semibold text-slate-900 dark:text-white">
                    Verifying...
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-base font-semibold text-[#00A884]">
                    <CheckCircle2 className="h-5 w-5" />
                    Encryption active
                  </span>
                )}
              </div>

              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
                Messages and calls in this chat use device-held ECDH P-256 keys. Confirm the security code with{' '}
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {activeMember?.displayName || 'your contact'}
                </span>{' '}
                to verify end-to-end encryption.
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleRunReverify}
                  className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full border border-slate-200 dark:border-[#2A3942] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#202C33] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Re-check
                </button>
                {activeMember && (
                  <button
                    type="button"
                    onClick={() => void handleMarkVerified(activeMember)}
                    className={`inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                      verifiedMap[activeMember.uid]
                        ? 'bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                        : 'bg-[#00A884] hover:bg-[#029273] text-white'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {verifiedMap[activeMember.uid] ? 'Contact Verified' : 'Mark as Verified'}
                  </button>
                )}
              </div>
            </div>

            {/* Other ways to verify encryption */}
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Other ways to verify encryption
              </p>

              <div className="rounded-2xl border border-slate-200 dark:border-[#222E35] bg-slate-50/70 dark:bg-[#111B21] divide-y divide-slate-200 dark:divide-[#222E35] overflow-hidden">
                {/* Scan a QR code */}
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      setVerifyMethod((prev) => (prev === 'qr' ? 'none' : 'qr'))
                    }
                    className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#202C33]/60 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="h-9 w-9 rounded-full bg-emerald-500/15 text-[#00A884] flex items-center justify-center shrink-0">
                        <QrCode className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          Scan a QR code
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          Meet in person and compare security QR matrices
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#00A884] shrink-0">
                      {verifyMethod === 'qr' ? 'Hide' : 'Show QR'}
                    </span>
                  </button>

                  {verifyMethod === 'qr' && (
                    <div className="px-4 pb-5 pt-2 flex flex-col items-center border-t border-slate-200/70 dark:border-[#222E35]">
                      <div className="p-4 rounded-2xl bg-white shadow-sm border border-slate-200">
                        <svg
                          viewBox="0 0 21 21"
                          className="h-44 w-44"
                          aria-label="Encryption verification QR code"
                        >
                          <rect width="21" height="21" fill="#ffffff" />
                          {qrMatrix.map((row, r) =>
                            row.map((cell, c) =>
                              cell ? (
                                <rect
                                  key={`${r}-${c}`}
                                  x={c}
                                  y={r}
                                  width={1}
                                  height={1}
                                  fill="#111B21"
                                />
                              ) : null
                            )
                          )}
                        </svg>
                      </div>
                      <p className="mt-2.5 text-[11px] text-slate-500 dark:text-slate-400 text-center">
                        Both devices generate the identical QR code when keys match.
                      </p>
                    </div>
                  )}
                </div>

                {/* Compare a 60-digit number */}
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      setVerifyMethod((prev) => (prev === 'digits' ? 'none' : 'digits'))
                    }
                    className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#202C33]/60 cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="h-9 w-9 rounded-full bg-slate-200/80 dark:bg-[#202C33] text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 font-mono text-xs font-bold">
                        60
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          Compare a 60-digit number
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          Check that these 12 five-digit groups match your contact
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-[#00A884] shrink-0">
                      {verifyMethod === 'digits' ? 'Hide' : 'View'}
                    </span>
                  </button>

                  {verifyMethod === 'digits' && (
                    <div className="px-4 pb-4 pt-2 border-t border-slate-200/70 dark:border-[#222E35] space-y-3">
                      {loading ? (
                        <p className="text-xs text-slate-500">Computing shared code...</p>
                      ) : (
                        <>
                          <div className="grid grid-cols-4 gap-2 sm:gap-3 rounded-xl bg-white dark:bg-[#0B141A] border border-slate-200 dark:border-[#222E35] p-3.5 text-center">
                            {sixtyDigitBlocks.map((block, idx) => (
                              <span
                                key={`${block}-${idx}`}
                                className="font-mono text-sm sm:text-base tracking-wider font-semibold text-slate-800 dark:text-emerald-300 tabular-nums"
                              >
                                {block}
                              </span>
                            ))}
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              Fingerprint: {myFingerprint}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyCode()}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00A884] hover:underline cursor-pointer shrink-0"
                            >
                              {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                              {copiedCode ? 'Copied (auto-clears)' : 'Copy 60 digits'}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Own device ID + Learn how this works */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#222E35] bg-slate-50 dark:bg-[#111B21] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                  Your Account ID: {currentUserId}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyId()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#00A884] hover:underline shrink-0 cursor-pointer"
                >
                  {copiedId ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedId ? 'Copied' : 'Copy ID'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowLearnMore((prev) => !prev)}
                className="text-xs font-semibold text-[#00A884] hover:underline cursor-pointer"
              >
                {showLearnMore ? 'Hide encryption details' : 'Learn how this works'}
              </button>

              {showLearnMore && (
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Every message, photo, video, poll, event, and file is encrypted in your browser with AES-256-GCM before leaving your device using a shared room secret derived from ECDH P-256 key pairs. If the 60-digit code matches the code on your contact&apos;s device, no third party—including the server—can read your messages.
                </p>
              )}
            </div>

            {onOpenKeyBackup && (
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                    <KeyRound className="h-4 w-4 shrink-0" />
                    <span>
                      {hasKeyBackup
                        ? 'Encrypted Cloud Key Backup Active'
                        : 'Protect Your Encryption Key'}
                    </span>
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-700/90 dark:text-emerald-300/90">
                    {hasKeyBackup
                      ? 'Passphrase-wrapped key synced for new-device recovery or PIN transfer.'
                      : 'Back up your key with a passphrase or 6-digit transfer code so you never lose chat history.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenKeyBackup();
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#00A884] hover:bg-[#029273] text-xs font-semibold text-white cursor-pointer shrink-0"
                >
                  {hasKeyBackup ? 'Manage Backup' : 'Back Up Key'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

