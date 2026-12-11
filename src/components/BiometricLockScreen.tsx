import React, { useEffect, useState } from 'react';
import { Fingerprint, Lock, LogOut, ShieldCheck } from 'lucide-react';
import { hashFallbackPin, verifyBiometricPasskey } from '../lib/biometrics';

interface BiometricLockScreenProps {
  uid: string;
  displayName: string;
  credentialId?: string;
  onUnlocked: () => void;
  onSignOut: () => void;
}

interface PinAttemptState {
  failures: number;
  lockedUntilMs: number;
}

function readPinAttemptState(key: string): PinAttemptState {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { failures: 0, lockedUntilMs: 0 };
    const parsed = JSON.parse(raw) as Partial<PinAttemptState>;
    return {
      failures: typeof parsed.failures === 'number' ? parsed.failures : 0,
      lockedUntilMs: typeof parsed.lockedUntilMs === 'number' ? parsed.lockedUntilMs : 0,
    };
  } catch {
    return { failures: 0, lockedUntilMs: 0 };
  }
}

export const BiometricLockScreen: React.FC<BiometricLockScreenProps> = ({
  uid,
  displayName,
  credentialId,
  onUnlocked,
  onSignOut,
}) => {
  const attemptStorageKey = `clearline_pin_attempts_${uid}`;
  const [verifying, setVerifying] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [attemptState, setAttemptState] = useState<PinAttemptState>(() =>
    readPinAttemptState(attemptStorageKey)
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const hasStoredPin = Boolean(localStorage.getItem(`clearline_pin_${uid}`));

  const remainingCooldownSec = Math.max(
    0,
    Math.ceil((attemptState.lockedUntilMs - nowMs) / 1000)
  );
  const pinLockedOut = remainingCooldownSec > 0;

  useEffect(() => {
    if (!pinLockedOut) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [pinLockedOut]);

  const clearAttempts = () => {
    localStorage.removeItem(attemptStorageKey);
    setAttemptState({ failures: 0, lockedUntilMs: 0 });
  };

  const handleBiometricUnlock = async () => {
    setError(null);
    setVerifying(true);
    try {
      const ok = await verifyBiometricPasskey(uid, credentialId);
      if (ok) {
        clearAttempts();
        onUnlocked();
      } else {
        setError('Biometric verification did not complete. Try again or use your recovery PIN.');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Biometric prompt failed. Use your recovery PIN if enrolled.'
      );
    } finally {
      setVerifying(false);
    }
  };

  const handlePinUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const currentNow = Date.now();
    setNowMs(currentNow);
    const latestState = readPinAttemptState(attemptStorageKey);
    if (latestState.lockedUntilMs > currentNow) {
      const secs = Math.ceil((latestState.lockedUntilMs - currentNow) / 1000);
      setAttemptState(latestState);
      setError(`Too many incorrect PIN attempts. Wait ${secs}s before trying again.`);
      return;
    }

    const savedHash = localStorage.getItem(`clearline_pin_${uid}`);
    if (!savedHash) {
      setError('No recovery PIN set on this device.');
      return;
    }
    const candidateHash = await hashFallbackPin(uid, pinInput.trim());
    if (candidateHash === savedHash) {
      setPinInput('');
      clearAttempts();
      onUnlocked();
    } else {
      const nextFailures = latestState.failures + 1;
      let lockedUntilMs = 0;
      if (nextFailures >= 5) {
        const multiplier = Math.pow(2, Math.min(4, nextFailures - 5));
        const cooldownMs = Math.min(300_000, 30_000 * multiplier);
        lockedUntilMs = currentNow + cooldownMs;
      }
      const nextState: PinAttemptState = { failures: nextFailures, lockedUntilMs };
      localStorage.setItem(attemptStorageKey, JSON.stringify(nextState));
      setAttemptState(nextState);
      setPinInput('');
      if (lockedUntilMs > currentNow) {
        const secs = Math.ceil((lockedUntilMs - currentNow) / 1000);
        setError(`Too many failed attempts. PIN entry paused for ${secs}s.`);
      } else {
        setError(
          `Incorrect PIN (${5 - nextFailures} attempt${5 - nextFailures === 1 ? '' : 's'} before temporary pause).`
        );
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F14] text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] p-8 shadow-sm">
        <div className="flex flex-col items-center text-center">
          <div className="h-14 w-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-bold tracking-tight">ClearLine Locked</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Verify fingerprint or facial recognition to unlock messages for {displayName}.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleBiometricUnlock()}
          disabled={verifying}
          className="mt-6 min-h-[48px] w-full inline-flex items-center justify-center gap-2.5 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 transition-colors cursor-pointer"
        >
          <Fingerprint className="h-5 w-5" />
          {verifying ? 'Waiting for biometric sensor...' : 'Unlock with Biometrics'}
        </button>

        {hasStoredPin && (
          <form onSubmit={(e) => void handlePinUnlock(e)} autoComplete="off" className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-2">
              {pinLockedOut
                ? `PIN paused for ${remainingCooldownSec}s`
                : 'Or enter 6-digit device PIN'}
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                disabled={pinLockedOut}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="••••••"
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F14] px-3.5 text-sm font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={pinLockedOut}
                className="min-h-[44px] rounded-xl bg-slate-900 dark:bg-slate-800 px-4 text-sm font-medium text-white hover:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
              </button>
            </div>
          </form>
        )}

        {error && (
          <p role="alert" className="mt-4 text-xs text-rose-600 dark:text-rose-400 text-center">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={onSignOut}
          className="mt-6 min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-xl text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Switch Account
        </button>
      </div>
    </div>
  );
};
