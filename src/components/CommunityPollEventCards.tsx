import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  BarChart3,
  Calendar,
  Check,
  MapPin,
  MessageSquare,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  createCommunityComment,
  deleteCommunityComment,
  rsvpCommunityEvent,
  voteCommunityPoll,
} from '../lib/chatService';
import type { CommunityComment } from '../types/chat';

export interface PollCardProps {
  kind: 'page' | 'group';
  parentId: string;
  itemId: string;
  uid: string;
  question: string;
  options: string[];
  votes?: Record<string, string[]>;
  multiple?: boolean;
  canVote: boolean;
}

export const PollCard: React.FC<PollCardProps> = ({
  kind,
  parentId,
  itemId,
  uid,
  question,
  options,
  votes = {},
  multiple = false,
  canVote,
}) => {
  const [submitting, setSubmitting] = useState(false);

  const totalVotes = options.reduce((acc, _opt, idx) => {
    const arr = votes[String(idx)];
    return acc + (Array.isArray(arr) ? arr.length : 0);
  }, 0);

  const handleVote = async (idx: number) => {
    if (!canVote || submitting) return;
    setSubmitting(true);
    try {
      await voteCommunityPoll(kind, parentId, itemId, uid, idx, multiple);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#131922] p-3 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
          <BarChart3 className="h-4 w-4 text-emerald-500 shrink-0" />
          <span dir="auto">{question}</span>
        </p>
        <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
          {totalVotes} {totalVotes === 1 ? 'vote' : 'votes'}
        </span>
      </div>

      <div className="space-y-1.5">
        {options.map((optionLabel, idx) => {
          const voters = Array.isArray(votes[String(idx)]) ? votes[String(idx)] : [];
          const picked = voters.includes(uid);
          const pct = totalVotes > 0 ? Math.round((voters.length / totalVotes) * 100) : 0;
          return (
            <button
              key={`${idx}-${optionLabel}`}
              type="button"
              disabled={!canVote || submitting}
              onClick={() => void handleVote(idx)}
              className={`relative w-full min-h-[38px] rounded-xl border px-3 py-2 text-left overflow-hidden cursor-pointer transition-colors disabled:opacity-75 ${
                picked
                  ? 'border-emerald-500/70 bg-emerald-500/10'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F14]/70 hover:border-emerald-500/40'
              }`}
            >
              <motion.div
                initial={false}
                animate={{ width: `${pct}%` }}
                transition={{ duration: 0.35, ease: 'easeOut' }}
                className={`absolute inset-y-0 left-0 pointer-events-none ${
                  picked ? 'bg-emerald-500/20' : 'bg-slate-400/15 dark:bg-slate-600/20'
                }`}
              />
              <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5 min-w-0">
                  {picked && <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
                  <span dir="auto" className="truncate">
                    {optionLabel}
                  </span>
                </span>
                <span className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                  {pct}% ({voters.length})
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        {multiple ? 'Multiple choices allowed' : 'Single choice'} · Tap an option to{' '}
        {canVote ? 'vote or change your vote' : 'view results'}
      </p>
    </div>
  );
};

export interface EventCardProps {
  kind: 'page' | 'group';
  parentId: string;
  itemId: string;
  uid: string;
  locale: string;
  title: string;
  dateMs: number;
  location?: string;
  rsvps?: Record<string, string[]>;
  canRsvp: boolean;
}

export const EventCard: React.FC<EventCardProps> = ({
  kind,
  parentId,
  itemId,
  uid,
  locale,
  title,
  dateMs,
  location,
  rsvps = {},
  canRsvp,
}) => {
  const [updating, setUpdating] = useState(false);

  const goingList = Array.isArray(rsvps.going) ? rsvps.going : [];
  const interestedList = Array.isArray(rsvps.interested) ? rsvps.interested : [];
  const cantList = Array.isArray(rsvps.cant) ? rsvps.cant : [];

  const formattedDate = (() => {
    try {
      return new Intl.DateTimeFormat(locale, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(dateMs));
    } catch {
      return new Date(dateMs).toLocaleString();
    }
  })();

  const handleRsvp = async (status: 'going' | 'interested' | 'cant') => {
    if (!canRsvp || updating) return;
    setUpdating(true);
    try {
      await rsvpCommunityEvent(kind, parentId, itemId, uid, status);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 dark:bg-sky-950/20 p-3 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-sky-500 shrink-0" />
            <span dir="auto" className="truncate">
              {title}
            </span>
          </p>
          <p className="text-xs font-mono tabular-nums text-sky-700 dark:text-sky-300">
            {formattedDate}
          </p>
          {location && (
            <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1">
              <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
              <span dir="auto">{location}</span>
            </p>
          )}
        </div>
        <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 inline-flex items-center gap-1 shrink-0">
          <Users className="h-3.5 w-3.5 text-emerald-500" />
          {goingList.length} going
        </span>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {(
          [
            { key: 'going', label: 'Going', count: goingList.length, active: goingList.includes(uid) },
            {
              key: 'interested',
              label: 'Interested',
              count: interestedList.length,
              active: interestedList.includes(uid),
            },
            {
              key: 'cant',
              label: "Can't Go",
              count: cantList.length,
              active: cantList.includes(uid),
            },
          ] as const
        ).map((btn) => (
          <button
            key={btn.key}
            type="button"
            disabled={!canRsvp || updating}
            onClick={() => void handleRsvp(btn.key)}
            className={`min-h-[34px] px-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-70 ${
              btn.active
                ? 'border-emerald-500 bg-emerald-600 text-white'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-slate-700 dark:text-slate-200 hover:border-emerald-500/50'
            }`}
          >
            {btn.label} ({btn.count})
          </button>
        ))}
      </div>
    </div>
  );
};

export interface CommunityCommentThreadProps {
  kind: 'page' | 'group';
  parentId: string;
  targetId: string;
  communityOwnerId: string;
  isPublic: boolean;
  communityMemberUids: string[];
  currentUid: string;
  currentDisplayName: string;
  canComment: boolean;
  isOwnerOrAdmin: boolean;
  locale: string;
}

export const CommunityCommentThread: React.FC<CommunityCommentThreadProps> = ({
  kind,
  parentId,
  targetId,
  communityOwnerId,
  isPublic,
  communityMemberUids,
  currentUid,
  currentDisplayName,
  canComment,
  isOwnerOrAdmin,
  locale,
}) => {
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [draft, setDraft] = useState('');
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    const colRef =
      kind === 'page'
        ? collection(db, 'pages', parentId, 'posts', targetId, 'comments')
        : collection(db, 'communityGroups', parentId, 'messages', targetId, 'comments');

    const q = isPublic
      ? query(colRef, where('isPublic', '==', true), limit(50))
      : communityOwnerId === currentUid
      ? query(colRef, where('communityOwnerId', '==', currentUid), limit(50))
      : query(colRef, where('communityMemberUids', 'array-contains', currentUid), limit(50));

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityComment, 'id'>) }))
          .sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
        setComments(list);
      },
      () => setComments([])
    );

    return () => unsub();
  }, [kind, parentId, targetId, isPublic, communityOwnerId, currentUid]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || posting || !canComment) return;
    setPosting(true);
    try {
      await createCommunityComment(kind, {
        parentId,
        targetId,
        communityOwnerId,
        isPublic,
        communityMemberUids,
        authorId: currentUid,
        authorName: currentDisplayName,
        text: draft.trim(),
      });
      setDraft('');
    } finally {
      setPosting(false);
    }
  };

  const formatTime = (ms?: number | null) => {
    if (!ms) return 'Just now';
    try {
      return new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ms));
    } catch {
      return '';
    }
  };

  return (
    <div className="mt-2 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        <MessageSquare className="h-3 w-3 text-emerald-500" />
        <span>Discussion Thread ({comments.length})</span>
      </div>

      {comments.length > 0 && (
        <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
          {comments.map((c) => {
            const canDel = c.authorId === currentUid || isOwnerOrAdmin;
            return (
              <div
                key={c.id}
                className="rounded-xl bg-white dark:bg-[#131922] border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-xs flex items-start justify-between gap-2"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {c.authorName}
                    </span>{' '}
                    · <span className="font-mono tabular-nums">{formatTime(c.createdAt?.toMillis?.())}</span>
                  </p>
                  <p dir="auto" className="text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
                    {c.text}
                  </p>
                </div>
                {canDel && (
                  <button
                    type="button"
                    aria-label="Delete reply"
                    onClick={() =>
                      void deleteCommunityComment(kind, parentId, targetId, c.id)
                    }
                    className="p-1 rounded-lg text-slate-400 hover:text-rose-500 cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {canComment && (
        <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-1.5">
          <input
            type="text"
            dir="auto"
            maxLength={1000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a reply in this thread..."
            className="flex-1 min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131922] px-3 text-xs text-slate-900 dark:text-white"
          />
          <button
            type="submit"
            disabled={posting || !draft.trim()}
            aria-label="Send thread reply"
            className="min-h-[36px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-500 disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
          >
            <Send className="h-3 w-3" />
            <span>Reply</span>
          </button>
        </form>
      )}
    </div>
  );
};
