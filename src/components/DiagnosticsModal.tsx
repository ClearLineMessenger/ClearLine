import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  clearAllDiagnosticIssues,
  clearResolvedIssues,
  dismissAppIssue,
  setAutoDiagnosticsEnabled,
  type AppDiagnosticIssue,
  type DiagnosticFixActionId,
  type DiagnosticsSnapshot,
} from '../lib/autoDiagnostics';

interface DiagnosticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  snapshot: DiagnosticsSnapshot;
  onRunScan: () => Promise<void>;
  onExecuteFixAction: (actionId: DiagnosticFixActionId, issueId?: string) => Promise<void>;
}

export const DiagnosticsModal: React.FC<DiagnosticsModalProps> = ({
  isOpen,
  onClose,
  snapshot,
  onRunScan,
  onExecuteFixAction,
}) => {
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  if (!isOpen) return null;

  const activeIssues = snapshot.issues.filter((i) => !i.resolved);
  const resolvedIssues = snapshot.issues.filter((i) => i.resolved);

  const handleCopyReport = async () => {
    try {
      const report = {
        exportedAt: new Date().toISOString(),
        autoDetectEnabled: snapshot.enabled,
        lastScanAt: snapshot.lastScanAtMs
          ? new Date(snapshot.lastScanAtMs).toISOString()
          : null,
        checks: snapshot.checks,
        issues: snapshot.issues,
      };
      await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleRunFix = async (issue: AppDiagnosticIssue) => {
    if (!issue.fixActionId) return;
    setBusyActionId(issue.id);
    setActionNotice(null);
    try {
      await onExecuteFixAction(issue.fixActionId, issue.id);
      dismissAppIssue(issue.id);
      setActionNotice(`Applied fix for "${issue.title}".`);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : 'Unable to apply fix.');
    } finally {
      setBusyActionId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Automatic Error and Health Monitor"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-3xl bg-white dark:bg-[#111720] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] my-auto">
        <header className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-[#0E141C]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Activity className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate">
                Auto Error Detector &amp; App Health
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Automatically detects sync, media, storage, encryption &amp; runtime issues
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Health Monitor"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Controls Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B0F14] p-3">
            <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={snapshot.enabled}
                onChange={(e) => setAutoDiagnosticsEnabled(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600"
              />
              <span>Automatic background error &amp; issue detection</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyReport()}
                className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161E29] text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedReport ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedReport ? 'Copied' : 'Copy Report'}</span>
              </button>
              <button
                type="button"
                disabled={snapshot.scanning}
                onClick={() => void onRunScan()}
                className="min-h-[34px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${snapshot.scanning ? 'animate-spin' : ''}`}
                />
                <span>{snapshot.scanning ? 'Scanning...' : 'Scan App Health'}</span>
              </button>
            </div>
          </div>

          {actionNotice && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
              <span>{actionNotice}</span>
              <button
                type="button"
                onClick={() => setActionNotice(null)}
                className="font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* System Health Checks */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <h3 className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                <span>Core System Checks</span>
              </h3>
              {snapshot.lastScanAtMs && (
                <span className="text-[11px] font-mono tabular-nums text-slate-400">
                  Last scan: {new Date(snapshot.lastScanAtMs).toLocaleTimeString()}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {snapshot.checks.map((chk) => (
                <div
                  key={chk.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B0F14] flex items-start gap-2.5"
                >
                  {chk.status === 'ok' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                  ) : chk.status === 'warning' ? (
                    <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {chk.label}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {chk.summary}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Detected Active Issues */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Detected Issues ({activeIssues.length})
              </h3>
              <div className="flex items-center gap-2">
                {resolvedIssues.length > 0 && (
                  <button
                    type="button"
                    onClick={clearResolvedIssues}
                    className="text-[11px] text-slate-500 hover:underline cursor-pointer"
                  >
                    Clear Resolved ({resolvedIssues.length})
                  </button>
                )}
                {snapshot.issues.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllDiagnosticIssues}
                    className="text-[11px] text-rose-500 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    Reset Log
                  </button>
                )}
              </div>
            </div>

            {activeIssues.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center space-y-1.5">
                <CheckCircle2 className="h-7 w-7 text-emerald-500 mx-auto" />
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  No active errors or problems detected
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Your app sync, drafts store, encryption keys, and media pipelines look healthy.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {activeIssues.map((issue) => (
                  <div
                    key={issue.id}
                    className={`p-3.5 rounded-xl border space-y-2 ${
                      issue.severity === 'critical'
                        ? 'border-rose-500/35 bg-rose-500/8'
                        : issue.severity === 'warning'
                        ? 'border-amber-500/35 bg-amber-500/8'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          {issue.title}
                          {issue.count > 1 ? ` (×${issue.count})` : ''}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                          {issue.category} · {new Date(issue.occurredAtMs).toLocaleTimeString()} ·{' '}
                          {issue.detail}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => dismissAppIssue(issue.id)}
                        className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer shrink-0"
                      >
                        Dismiss
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        Fix: {issue.suggestedFix}
                      </p>
                      {issue.fixActionId && (
                        <button
                          type="button"
                          disabled={busyActionId === issue.id}
                          onClick={() => void handleRunFix(issue)}
                          className="min-h-[30px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Wrench className="h-3 w-3" />
                          <span>
                            {busyActionId === issue.id
                              ? 'Fixing...'
                              : issue.fixLabel || 'Auto-Fix'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
