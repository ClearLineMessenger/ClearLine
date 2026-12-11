import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CloudUpload,
  Copy,
  Download,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  deleteEncryptedKeyBackup,
  fetchEncryptedKeyBackup,
  saveEncryptedKeyBackup,
  syncDirectoryKeyAfterRestore,
} from '../lib/chatService';
import {
  createDeviceTransferCode,
  decryptIdentityKeyWithPassphrase,
  encryptIdentityKeyWithPassphrase,
  exportIdentityPrivateKeyJwk,
  importIdentityKeyPair,
  isIdentityKeyExtractable,
  redeemDeviceTransferCode,
  rotateToExtractableIdentityKeyPair,
} from '../lib/crypto';
import { copySensitiveTextWithAutoClear } from '../lib/urlSafety';
import type { UserKeyBackup } from '../types/chat';

type BackupTab = 'backup' | 'restore' | 'transfer';

interface KeyBackupModalProps {
  isOpen: boolean;
  initialTab?: BackupTab;
  onClose: () => void;
  currentUserId: string;
  myFingerprint: string;
  onIdentityRestored: (next: {
    privateKey: CryptoKey;
    publicKeyJwk: JsonWebKey;
    safetyFingerprint: string;
  }) => void;
  onBackupStatusChange?: (hasBackup: boolean) => void;
}

function getPassphraseStrength(pass: string): {
  label: string;
  pct: number;
  barClass: string;
} {
  if (!pass) return { label: 'Enter passphrase', pct: 0, barClass: 'bg-slate-400' };
  let score = 0;
  if (pass.length >= 6) score += 1;
  if (pass.length >= 10) score += 1;
  if (/[A-Z]/.test(pass) && /[a-z]/.test(pass)) score += 1;
  if (/\d/.test(pass)) score += 1;
  if (/[^A-Za-z0-9]/.test(pass)) score += 1;
  if (score <= 1) return { label: 'Weak', pct: 25, barClass: 'bg-rose-500' };
  if (score === 2) return { label: 'Fair', pct: 50, barClass: 'bg-amber-500' };
  if (score === 3 || score === 4) return { label: 'Strong', pct: 80, barClass: 'bg-emerald-500' };
  return { label: 'Excellent', pct: 100, barClass: 'bg-emerald-400' };
}

export const KeyBackupModal: React.FC<KeyBackupModalProps> = ({
  isOpen,
  initialTab = 'backup',
  onClose,
  currentUserId,
  myFingerprint,
  onIdentityRestored,
  onBackupStatusChange,
}) => {
  const [activeTab, setActiveTab] = useState<BackupTab>(initialTab);
  const [extractable, setExtractable] = useState<boolean>(true);
  const [cloudBackup, setCloudBackup] = useState<UserKeyBackup | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Cloud Backup form
  const [passphrase, setPassphrase] = useState('');
  const [confirmPassphrase, setConfirmPassphrase] = useState('');
  const [hint, setHint] = useState('');

  // Restore form
  const [restorePassphrase, setRestorePassphrase] = useState('');

  // Transfer PIN form
  const [transferPin, setTransferPin] = useState('');
  const [generatedCode, setGeneratedCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [redeemCodeInput, setRedeemCodeInput] = useState('');
  const [redeemPinInput, setRedeemPinInput] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setStatusMsg(null);
    setErrorMsg(null);
    setPassphrase('');
    setConfirmPassphrase('');
    setRestorePassphrase('');
    setGeneratedCode('');
    setRedeemCodeInput('');
    setRedeemPinInput('');

    let active = true;
    setLoading(true);
    void Promise.all([
      isIdentityKeyExtractable(currentUserId),
      fetchEncryptedKeyBackup(currentUserId),
    ])
      .then(([isExt, backup]) => {
        if (!active) return;
        setExtractable(isExt);
        setCloudBackup(backup);
        onBackupStatusChange?.(Boolean(backup));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, initialTab, currentUserId, onBackupStatusChange]);

  const strength = useMemo(() => getPassphraseStrength(passphrase), [passphrase]);

  if (!isOpen) return null;

  const handleUpgradeLegacyKey = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const rec = await rotateToExtractableIdentityKeyPair(currentUserId);
      await syncDirectoryKeyAfterRestore(
        currentUserId,
        rec.publicKeyJwk,
        rec.safetyFingerprint
      );
      setExtractable(true);
      onIdentityRestored({
        privateKey: rec.privateKey,
        publicKeyJwk: rec.publicKeyJwk,
        safetyFingerprint: rec.safetyFingerprint,
      });
      setStatusMsg('Upgraded to an exportable ECDH P-256 identity key. You can now back it up.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upgrade device key.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCloudBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    if (passphrase.trim().length < 6) {
      setErrorMsg('Use at least 6 characters for your backup passphrase.');
      return;
    }
    if (passphrase !== confirmPassphrase) {
      setErrorMsg('Passphrases do not match.');
      return;
    }

    setBusy(true);
    try {
      const exported = await exportIdentityPrivateKeyJwk(currentUserId);
      const wrapped = await encryptIdentityKeyWithPassphrase(
        exported.privateKeyJwk,
        exported.publicKeyJwk,
        exported.safetyFingerprint,
        passphrase,
        hint
      );
      const saved = await saveEncryptedKeyBackup(currentUserId, {
        kdf: wrapped.kdf,
        iterations: wrapped.iterations,
        salt: wrapped.salt,
        iv: wrapped.iv,
        wrappedKeyCiphertext: wrapped.wrappedKeyCiphertext,
        publicKeyJwk: wrapped.publicKeyJwk,
        safetyFingerprint: wrapped.safetyFingerprint,
        hint: wrapped.hint,
      });
      setCloudBackup(saved);
      onBackupStatusChange?.(true);
      setPassphrase('');
      setConfirmPassphrase('');
      setStatusMsg('Encrypted key backup saved cleanly with PBKDF2-SHA256 + AES-256-GCM.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save encrypted key backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBackup = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await deleteEncryptedKeyBackup(currentUserId);
      setCloudBackup(null);
      onBackupStatusChange?.(false);
      setStatusMsg('Removed encrypted key backup from cloud storage.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete cloud backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreFromCloud = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudBackup) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const privateKeyJwk = await decryptIdentityKeyWithPassphrase(cloudBackup, restorePassphrase);
      const restored = await importIdentityKeyPair(currentUserId, privateKeyJwk);
      await syncDirectoryKeyAfterRestore(
        currentUserId,
        restored.publicKeyJwk,
        restored.safetyFingerprint
      );
      setExtractable(true);
      onIdentityRestored({
        privateKey: restored.privateKey,
        publicKeyJwk: restored.publicKeyJwk,
        safetyFingerprint: restored.safetyFingerprint,
      });
      setRestorePassphrase('');
      setStatusMsg('Identity key restored! Previous encrypted rooms and messages are now unlocked.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to restore key backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateTransferCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const exported = await exportIdentityPrivateKeyJwk(currentUserId);
      const code = await createDeviceTransferCode(
        exported.privateKeyJwk,
        exported.publicKeyJwk,
        exported.safetyFingerprint,
        transferPin
      );
      setGeneratedCode(code);
      setStatusMsg('Transfer code created. Copy both the code and your 6-digit PIN to your new device.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create transfer code.');
    } finally {
      setBusy(false);
    }
  };

  const handleRedeemTransferCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const redeemed = await redeemDeviceTransferCode(redeemCodeInput, redeemPinInput);
      const restored = await importIdentityKeyPair(currentUserId, redeemed.privateKeyJwk);
      await syncDirectoryKeyAfterRestore(
        currentUserId,
        restored.publicKeyJwk,
        restored.safetyFingerprint
      );
      setExtractable(true);
      onIdentityRestored({
        privateKey: restored.privateKey,
        publicKeyJwk: restored.publicKeyJwk,
        safetyFingerprint: restored.safetyFingerprint,
      });
      setRedeemCodeInput('');
      setRedeemPinInput('');
      setStatusMsg('Device key imported cleanly via transfer code.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to redeem transfer code.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyTransferCode = async () => {
    if (!generatedCode) return;
    await copySensitiveTextWithAutoClear(generatedCode, 45_000);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2200);
  };

  return (
    <div className="fixed inset-0 z-50 bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden">
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111720]/95 backdrop-blur-md px-3 sm:px-6 min-h-[56px] py-2.5 shrink-0">
        <div className="max-w-3xl w-full mx-auto flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close key backup"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <KeyRound className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
              E2EE Key Backup &amp; Recovery
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Zero-knowledge client-side PBKDF2-SHA256 &amp; AES-GCM recovery
            </p>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
        <div className="max-w-3xl w-full mx-auto space-y-5">
          {/* Active Fingerprint Summary */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111720] p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                Active Device Fingerprint
              </span>
              <span
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                  cloudBackup
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                {loading ? 'Checking...' : cloudBackup ? 'Cloud Backup Saved' : 'No Cloud Backup Yet'}
              </span>
            </div>
            <p className="font-mono text-xs sm:text-sm tracking-wider text-slate-900 dark:text-emerald-300">
              {myFingerprint}
            </p>
            {cloudBackup && cloudBackup.safetyFingerprint !== myFingerprint && (
              <p className="text-[11px] text-amber-600 dark:text-amber-300">
                Note: Your cloud backup matches fingerprint{' '}
                <span className="font-mono">{cloudBackup.safetyFingerprint}</span>. Switch to
                &ldquo;Restore from Cloud&rdquo; to unlock older chats on this device.
              </p>
            )}
          </div>

          {/* Tabs */}
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#131922] p-1">
            {(
              [
                { id: 'backup', label: 'Cloud Backup', icon: <CloudUpload className="h-3.5 w-3.5" /> },
                { id: 'restore', label: 'Restore Key', icon: <Download className="h-3.5 w-3.5" /> },
                { id: 'transfer', label: 'PIN Transfer', icon: <Smartphone className="h-3.5 w-3.5" /> },
              ] as Array<{ id: BackupTab; label: string; icon: React.ReactNode }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setErrorMsg(null);
                  setStatusMsg(null);
                }}
                className={`min-h-[38px] rounded-lg px-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white dark:bg-[#1C2533] text-emerald-600 dark:text-emerald-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {tab.icon}
                <span className="truncate">{tab.label}</span>
              </button>
            ))}
          </div>

          {!extractable && activeTab !== 'restore' && (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 space-y-2.5">
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-200">
                Legacy Non-Exportable Key Detected
              </p>
              <p className="text-xs text-amber-700/90 dark:text-amber-300/90 leading-relaxed">
                This browser key was created before exportable cloud backup support. Upgrade your
                local identity key to enable encrypted cloud backups and cross-device PIN transfers
                for all chats going forward.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleUpgradeLegacyKey()}
                className="min-h-[40px] px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Upgrade to Exportable Key</span>
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              {errorMsg}
            </div>
          )}

          {statusMsg && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              {statusMsg}
            </div>
          )}

          {/* TAB 1: CLOUD BACKUP */}
          {activeTab === 'backup' && (
            <form
              onSubmit={(e) => void handleSaveCloudBackup(e)}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111720] p-4 sm:p-5 space-y-4"
            >
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Encrypt &amp; Save Key Backup
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Your private key is wrapped locally using 250,000 PBKDF2-SHA256 iterations before
                  leaving your device. Your passphrase is never sent or stored.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-200 block">
                  Recovery Passphrase (12+ characters recommended, min 6)
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Enter strong recovery passphrase"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F14] px-3 text-xs text-slate-900 dark:text-white"
                />
                <div className="flex items-center gap-2 pt-0.5">
                  <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      style={{ width: `${strength.pct}%` }}
                      className={`h-full transition-all ${strength.barClass}`}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {strength.label}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-200 block">
                  Confirm Passphrase
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassphrase}
                  onChange={(e) => setConfirmPassphrase(e.target.value)}
                  placeholder="Re-enter recovery passphrase"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F14] px-3 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-200 block">
                  Optional Hint (stored unencrypted for your reminder)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={hint}
                  onChange={(e) => setHint(e.target.value)}
                  placeholder="e.g., Favorite book + birth city"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F14] px-3 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={busy || !extractable}
                  className="flex-1 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Lock className="h-4 w-4" />
                  <span>
                    {busy
                      ? 'Encrypting...'
                      : cloudBackup
                      ? 'Update Cloud Key Backup'
                      : 'Save Encrypted Backup'}
                  </span>
                </button>

                {cloudBackup && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeleteBackup()}
                    className="min-h-[44px] px-3.5 rounded-xl border border-rose-500/35 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </form>
          )}

          {/* TAB 2: RESTORE KEY */}
          {activeTab === 'restore' && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111720] p-4 sm:p-5 space-y-4">
              {!cloudBackup ? (
                <div className="text-center py-6 space-y-2">
                  <KeyRound className="h-8 w-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    No Cloud Key Backup Found
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    Create a passphrase backup on your primary device first, or use a 6-digit PIN
                    transfer code in the PIN Transfer tab.
                  </p>
                </div>
              ) : (
                <form onSubmit={(e) => void handleRestoreFromCloud(e)} className="space-y-4">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Restore Identity Key from Cloud Backup
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Fingerprint:{' '}
                      <span className="font-mono text-emerald-600 dark:text-emerald-400">
                        {cloudBackup.safetyFingerprint}
                      </span>
                    </p>
                    {cloudBackup.hint && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                        Saved Hint: <span className="font-medium">{cloudBackup.hint}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700 dark:text-slate-200 block">
                      Enter Recovery Passphrase
                    </label>
                    <input
                      type="password"
                      autoComplete="off"
                      value={restorePassphrase}
                      onChange={(e) => setRestorePassphrase(e.target.value)}
                      placeholder="Passphrase used when creating backup"
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F14] px-3 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy || !restorePassphrase}
                    className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    <span>{busy ? 'Decrypting...' : 'Decrypt & Restore Key on This Device'}</span>
                  </button>
                </form>
              )}
            </div>
          )}

          {/* TAB 3: DEVICE TRANSFER PIN */}
          {activeTab === 'transfer' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <form
                onSubmit={(e) => void handleGenerateTransferCode(e)}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111720] p-4 space-y-3"
              >
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Export to Another Device
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Wrap your key with a temporary 6-digit PIN so you can move it to your phone or
                  desktop.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={6}
                    value={transferPin}
                    onChange={(e) => setTransferPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit PIN"
                    className="flex-1 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F14] px-3 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setTransferPin(String(Math.floor(100000 + Math.random() * 900000)))
                    }
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Random
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={busy || !extractable || transferPin.length !== 6}
                  className="w-full min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                >
                  Generate Transfer Code
                </button>

                {generatedCode && (
                  <div className="space-y-2 pt-1">
                    <textarea
                      readOnly
                      rows={3}
                      value={generatedCode}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F14] p-2.5 text-[11px] font-mono text-slate-700 dark:text-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCopyTransferCode()}
                      className="w-full min-h-[36px] rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedCode ? 'Copied (auto-clears in 45s)' : 'Copy Transfer Code'}</span>
                    </button>
                  </div>
                )}
              </form>

              <form
                onSubmit={(e) => void handleRedeemTransferCode(e)}
                autoComplete="off"
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111720] p-4 space-y-3"
              >
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Import from Another Device
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Paste a <span className="font-mono">CLKEY1:...</span> transfer code and enter the
                  6-digit PIN from your primary device.
                </p>
                <textarea
                  rows={3}
                  autoComplete="off"
                  value={redeemCodeInput}
                  onChange={(e) => setRedeemCodeInput(e.target.value)}
                  placeholder="Paste CLKEY1:... transfer code"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F14] p-2.5 text-[11px] font-mono text-slate-900 dark:text-white"
                />
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={6}
                  value={redeemPinInput}
                  onChange={(e) => setRedeemPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit PIN"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F14] px-3 text-xs font-mono"
                />
                <button
                  type="submit"
                  disabled={busy || !redeemCodeInput.trim() || redeemPinInput.length !== 6}
                  className="w-full min-h-[40px] rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-xs font-semibold text-white cursor-pointer"
                >
                  Import &amp; Activate Key
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
