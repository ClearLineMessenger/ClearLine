import React, { useState } from 'react';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Clock,
  EyeOff,
  Flag,
  Infinity as InfinityIcon,
  ShieldAlert,
} from 'lucide-react';
import {
  blockUserAccount,
  hideContentItem,
  submitContentReport,
} from '../lib/chatService';
import type {
  HideDurationMode,
  ReportReason,
  ReportTargetInput,
} from '../types/chat';

interface ReportModalProps {
  target: ReportTargetInput | null;
  onClose: () => void;
  currentUid: string;
  currentName: string;
  isOwnerAlreadyBlocked?: boolean;
  onOpenSupport?: () => void;
  onToast?: (message: string) => void;
}

const REPORT_REASONS: Array<{ id: ReportReason; label: string; desc: string }> = [
  { id: 'spam', label: 'Spam or Unwanted Ads', desc: 'Repetitive links, promotions, or bot flooding' },
  { id: 'harassment', label: 'Harassment or Bullying', desc: 'Targeted intimidation, threats, or unwanted contact' },
  { id: 'hate_or_abuse', label: 'Hate Speech or Abuse', desc: 'Abusive language or attacks against people/groups' },
  { id: 'scam', label: 'Scam or Fraud', desc: 'Phishing, financial scams, or deceptive schemes' },
  { id: 'impersonation', label: 'Impersonation', desc: 'Pretending to be someone else or a fake page/group' },
  { id: 'misinformation', label: 'Misleading / False Info', desc: 'Harmful misinformation or fabricated safety alerts' },
  { id: 'inappropriate', label: 'Inappropriate Content', desc: 'Graphic, explicit, or unsafe material' },
  { id: 'privacy_violation', label: 'Privacy Violation', desc: 'Sharing private details or non-consensual media' },
  { id: 'other', label: 'Other Issue', desc: 'Another policy or safety concern' },
];

export const ReportModal: React.FC<ReportModalProps> = ({
  target,
  onClose,
  currentUid,
  currentName,
  isOwnerAlreadyBlocked = false,
  onOpenSupport,
  onToast,
}) => {
  const [reason, setReason] = useState<ReportReason>('spam');
  const [details, setDetails] = useState('');
  const [alsoHide, setAlsoHide] = useState(Boolean(target?.hideTargetType));
  const [hideMode, setHideMode] = useState<HideDurationMode>('forever');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (target) {
      setReason('spam');
      setDetails('');
      setAlsoHide(Boolean(target.hideTargetType));
      setHideMode('forever');
      setAlsoBlock(false);
      setSubmitted(false);
      setError(null);
    }
  }, [target]);

  if (!target) return null;

  const canBlockOwner =
    Boolean(target.targetOwnerId) &&
    target.targetOwnerId !== currentUid &&
    !isOwnerAlreadyBlocked;

  const targetTypeLabel = target.targetType.replace('_', ' ');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await submitContentReport({
        reporterId: currentUid,
        reporterName: currentName,
        targetType: target.targetType,
        targetId: target.targetId,
        parentId: target.parentId,
        targetTitle: target.targetTitle,
        targetOwnerId: target.targetOwnerId,
        targetOwnerName: target.targetOwnerName,
        reason,
        details,
      });

      if (alsoHide && target.hideTargetType) {
        await hideContentItem({
          ownerId: currentUid,
          targetType: target.hideTargetType,
          targetId: target.targetId,
          parentId: target.parentId,
          authorId: target.targetOwnerId,
          authorName: target.targetOwnerName,
          previewText: target.targetTitle,
          durationMode: hideMode,
        });
      }

      if (alsoBlock && canBlockOwner && target.targetOwnerId) {
        await blockUserAccount({
          ownerId: currentUid,
          blockedUid: target.targetOwnerId,
          blockedName: target.targetOwnerName || 'ClearLine User',
          reason: `Reported (${reason})`,
        });
      }

      setSubmitted(true);
      onToast?.('Report submitted. Thank you for keeping ClearLine safe.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-white dark:bg-[#0B0F14] flex flex-col w-full h-[100dvh] overflow-hidden text-slate-900 dark:text-slate-100">
      <header className="shrink-0 border-b border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#0B0F14]/95 backdrop-blur-md px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-bold tracking-tight flex items-center gap-2 truncate">
              <Flag className="w-5 h-5 text-rose-500 shrink-0" />
              <span className="truncate capitalize">Report {targetTypeLabel}</span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Reports are confidential and reviewed by workspace administrators
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-3 sm:px-6 py-5">
        <div className="max-w-3xl mx-auto">
          {submitted ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 sm:p-8 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold">Report Received</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  We recorded your report for <span className="font-semibold">"{target.targetTitle}"</span>.
                  {alsoHide && target.hideTargetType ? ' The content has also been hidden from your view.' : ''}
                  {alsoBlock && canBlockOwner ? ` ${target.targetOwnerName || 'This user'} has also been blocked.` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                {onOpenSupport && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSupport();
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111722] text-sm font-semibold"
                  >
                    View My Reports & Blocks
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-6 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Target Summary */}
              <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                    Reporting {targetTypeLabel}
                  </div>
                  <div className="text-sm font-bold mt-0.5 break-words">{target.targetTitle}</div>
                  {target.targetOwnerName && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Account / Owner: {target.targetOwnerName}
                    </div>
                  )}
                </div>
              </div>

              {/* Reason Grid */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Why are you reporting this?
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {REPORT_REASONS.map((item) => {
                    const selected = reason === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setReason(item.id)}
                        className={`text-left p-3.5 rounded-xl border transition-all min-h-[64px] ${
                          selected
                            ? 'border-rose-500 bg-rose-500/10 ring-1 ring-rose-500'
                            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#111722] hover:border-rose-400/50'
                        }`}
                      >
                        <div className="text-sm font-semibold">{item.label}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {item.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Additional Context */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Additional Notes (Optional)
                  </label>
                  <span className="text-[11px] text-slate-400">{details.length}/1500</span>
                </div>
                <textarea
                  rows={4}
                  maxLength={1500}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Share helpful context for moderators (e.g., what happened or which part violates safety guidelines)..."
                  className="w-full rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111722] p-3.5 text-sm outline-none focus:border-rose-500 resize-y"
                />
              </div>

              {/* Immediate Protection Options */}
              {(target.hideTargetType || canBlockOwner) && (
                <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] p-4 space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Immediate Personal Controls
                  </div>

                  {target.hideTargetType && (
                    <div className="space-y-2.5 p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111722]">
                      <label className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={alsoHide}
                          onChange={(e) => setAlsoHide(e.target.checked)}
                          className="w-4 h-4 accent-amber-600"
                        />
                        <EyeOff className="w-4 h-4 text-amber-500 shrink-0" />
                        <span className="text-sm font-semibold">
                          Also hide this {targetTypeLabel} from me
                        </span>
                      </label>

                      {alsoHide && (
                        <div className="flex flex-wrap items-center gap-1.5 pl-7">
                          {(['1h', '24h', '7d', '30d', 'forever'] as HideDurationMode[]).map(
                            (mode) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => setHideMode(mode)}
                                className={`min-h-[34px] px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 ${
                                  hideMode === mode
                                    ? 'border-amber-500 bg-amber-500 text-white'
                                    : 'border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10'
                                }`}
                              >
                                {mode === 'forever' ? (
                                  <>
                                    <InfinityIcon className="w-3.5 h-3.5" /> Forever
                                  </>
                                ) : (
                                  <>
                                    <Clock className="w-3 h-3" /> {mode.toUpperCase()}
                                  </>
                                )}
                              </button>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {canBlockOwner && (
                    <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#111722] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={alsoBlock}
                        onChange={(e) => setAlsoBlock(e.target.checked)}
                        className="w-4 h-4 accent-rose-600"
                      />
                      <Ban className="w-4 h-4 text-rose-500 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold">
                          Block {target.targetOwnerName || 'this user'}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Hide all posts & statuses from this account and pause direct messages/calls.
                        </p>
                      </div>
                    </label>
                  )}
                </div>
              )}

              {error && (
                <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-medium">
                  {error}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-white/10 text-sm font-medium hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] px-6 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  <Flag className="w-4 h-4" />
                  {submitting ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          )}
        </div>
      </main>
    </div>
  );
};
