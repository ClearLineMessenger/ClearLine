import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, KeyRound, ShieldCheck } from 'lucide-react';
import { lookupUserByEmailOrUid, saveUserContact } from '../lib/chatService';
import { copySensitiveTextWithAutoClear } from '../lib/urlSafety';
import type { ChatRoom, UserDirectoryEntry } from '../types/chat';

interface SafetyNumberModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUserId: string;
  myFingerprint: string;
  activeChat: ChatRoom | null;
  hasKeyBackup?: boolean;
  onOpenKeyBackup?: () => void;
}

export const SafetyNumberModal: React.FC<SafetyNumberModalProps> = ({
  isOpen,
  onClose,
  currentUserId,
  myFingerprint,
  activeChat,
  hasKeyBackup = false,
  onOpenKeyBackup,
}) => {
  const [members, setMembers] = useState<UserDirectoryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [verifiedMap, setVerifiedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const loadMembers = async () => {
      if (!activeChat) {
        setMembers([]);
        return;
      }
      setLoading(true);
      try {
        const peerUids = activeChat.memberUids.filter((u) => u !== currentUserId);
        const results = await Promise.all(peerUids.map((uid) => lookupUserByEmailOrUid(uid)));
        if (active) {
          setMembers(results.filter((r): r is UserDirectoryEntry => r !== null));
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadMembers();
    return () => {
      active = false;
    };
  }, [isOpen, activeChat, currentUserId]);

  if (!isOpen) return null;

  const handleCopyId = async () => {
    await copySensitiveTextWithAutoClear(currentUserId, 45_000);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  const handleMarkVerified = async (entry: UserDirectoryEntry) => {
    await saveUserContact(currentUserId, entry, true);
    setVerifiedMap((prev) => ({ ...prev, [entry.uid]: true }));
  };

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        <header className="sticky top-0 z-30 px-3 sm:px-6 min-h-[56px] py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md shrink-0">
          <div className="max-w-3xl w-full mx-auto flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to chats"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              Encryption &amp; Safety Numbers
            </h2>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className="max-w-3xl w-full mx-auto">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111720] p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Your Device ECDH P-256 Safety Number
          </p>
          <p className="mt-2 font-mono text-sm tracking-wider text-slate-900 dark:text-emerald-300 leading-relaxed">
            {myFingerprint}
          </p>
          <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <span className="text-xs text-slate-500 dark:text-slate-400 truncate font-mono">
              ID: {currentUserId}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyId()}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied (auto-clears)' : 'Copy ID'}
            </button>
          </div>
        </div>

        {onOpenKeyBackup && (
          <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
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
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer shrink-0"
            >
              {hasKeyBackup ? 'Manage Backup' : 'Back Up Key'}
            </button>
          </div>
        )}

        {activeChat && members.length > 0 && (
          <div className="mt-5 space-y-3">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Participants in {activeChat.title}
            </p>
            {loading ? (
              <p className="text-xs text-slate-500">Loading participant keys...</p>
            ) : (
              members.map((m) => (
                <div
                  key={m.uid}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {m.displayName}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleMarkVerified(m)}
                      className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
                    >
                      {verifiedMap[m.uid] ? 'Verified' : 'Mark Verified'}
                    </button>
                  </div>
                  <p className="font-mono text-xs tracking-wide text-slate-600 dark:text-slate-300">
                    {m.safetyFingerprint}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
          </div>
        </div>
      </div>
    </div>
  );
};
