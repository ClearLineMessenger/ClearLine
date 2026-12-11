import React, { useMemo } from 'react';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Heart,
  MessageSquare,
  Pin,
  Settings2,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  CommunityGroup,
  CommunityGroupMember,
  CommunityGroupMessage,
  CommunityPage,
  PageFollower,
  PagePost,
} from '../types/chat';

export interface CommunityInsightsPanelProps {
  kind: 'page' | 'group';
  page: CommunityPage | null;
  group: CommunityGroup | null;
  posts: PagePost[];
  messages: CommunityGroupMessage[];
  followers: PageFollower[];
  members: CommunityGroupMember[];
  onOpenSettings: () => void;
  onOpenMembers: () => void;
}

export const CommunityInsightsPanel: React.FC<CommunityInsightsPanelProps> = ({
  kind,
  page,
  group,
  posts,
  messages,
  followers,
  members,
  onOpenSettings,
  onOpenMembers,
}) => {
  const isPage = kind === 'page';
  const items = isPage ? posts : messages;
  const totalAudience = isPage ? page?.followersCount || 0 : group?.membersCount || 0;
  const pendingCount = isPage
    ? followers.filter((f) => f.status === 'pending').length
    : members.filter((m) => m.status === 'pending').length;

  const stats = useMemo(() => {
    let reactionsTotal = 0;
    let pollVotesTotal = 0;
    let eventRsvpTotal = 0;
    let commentsTotal = 0;
    let pollsCount = 0;
    let eventsCount = 0;
    let pinnedCount = 0;

    const scoredItems = items.map((item) => {
      const rx = item.reactions
        ? Object.values(item.reactions).reduce((sum, arr) => sum + (arr?.length || 0), 0)
        : 0;
      const pv = item.pollVotes
        ? Object.values(item.pollVotes).reduce((sum, arr) => sum + (arr?.length || 0), 0)
        : 0;
      const ev = item.eventRsvps
        ? Object.values(item.eventRsvps).reduce((sum, arr) => sum + (arr?.length || 0), 0)
        : 0;
      const cm = item.commentsCount || 0;

      reactionsTotal += rx;
      pollVotesTotal += pv;
      eventRsvpTotal += ev;
      commentsTotal += cm;
      if (item.kind === 'poll') pollsCount++;
      if (item.kind === 'event') eventsCount++;
      if (item.pinned) pinnedCount++;

      return {
        id: item.id,
        title:
          item.pollQuestion ||
          item.eventTitle ||
          item.text ||
          'Photo update',
        author: isPage
          ? (item as PagePost).authorName
          : (item as CommunityGroupMessage).senderName,
        kind: item.kind,
        score: rx + pv + ev + cm,
      };
    });

    const topItems = [...scoredItems]
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    return {
      reactionsTotal,
      pollVotesTotal,
      eventRsvpTotal,
      commentsTotal,
      pollsCount,
      eventsCount,
      pinnedCount,
      topItems,
    };
  }, [items, isPage]);

  const entity = isPage ? page : group;
  if (!entity) return null;

  const setupChecks = [
    { label: 'Cover banner & visual theme', done: Boolean(entity.coverDataUrl) },
    { label: 'Custom avatar icon', done: Boolean(entity.avatarDataUrl) },
    { label: 'Description / Bio filled out', done: Boolean(entity.description?.trim()) },
    { label: 'Welcome greeting & rules configured', done: Boolean(entity.rules?.trim() || entity.welcomeNote?.trim()) },
    {
      label: isPage ? 'Custom @handle reserved' : 'Group invite code active',
      done: isPage ? Boolean(page?.handle) : Boolean(group?.inviteCode),
    },
  ];
  const completedChecks = setupChecks.filter((c) => c.done).length;

  return (
    <div className="space-y-4">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Users className="h-3.5 w-3.5 text-emerald-500" />
            <span>{isPage ? 'Followers' : 'Members'}</span>
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {totalAudience}
            {!isPage && group && (
              <span className="text-xs font-normal text-slate-400">/{group.maxMembers}</span>
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <TrendingUp className="h-3.5 w-3.5 text-sky-500" />
            <span>{isPage ? 'Posts' : 'Messages'}</span>
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {items.length}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <Heart className="h-3.5 w-3.5 text-rose-500" />
            <span>Reactions &amp; Votes</span>
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {stats.reactionsTotal + stats.pollVotesTotal + stats.eventRsvpTotal}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <MessageSquare className="h-3.5 w-3.5 text-amber-500" />
            <span>Thread Replies</span>
          </p>
          <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {stats.commentsTotal}
          </p>
        </div>
      </div>

      {/* Pending Queue Alert if any */}
      {pendingCount > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
              {pendingCount} pending join {pendingCount === 1 ? 'request' : 'requests'} awaiting review
            </p>
            <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80">
              Approve or decline newcomers from the Members tab.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenMembers}
            className="min-h-[34px] px-3 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-500 cursor-pointer shrink-0"
          >
            Review Queue
          </button>
        </div>
      )}

      {/* Content Breakdown & Health Checklist */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-4 space-y-3">
          <p className="text-xs font-bold text-slate-900 dark:text-white">
            Activity Mix &amp; Content Types
          </p>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <BarChart3 className="h-3.5 w-3.5 text-emerald-500" />
                Active Polls
              </span>
              <span className="font-mono font-semibold tabular-nums">{stats.pollsCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-sky-500" />
                Scheduled Events
              </span>
              <span className="font-mono font-semibold tabular-nums">{stats.eventsCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                <Pin className="h-3.5 w-3.5 text-amber-500" />
                Pinned Highlights
              </span>
              <span className="font-mono font-semibold tabular-nums">{stats.pinnedCount}</span>
            </div>
          </div>

          {stats.topItems.length > 0 && (
            <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                Top Engaging Updates
              </p>
              {stats.topItems.map((top) => (
                <div
                  key={top.id}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <span className="truncate text-slate-700 dark:text-slate-200">
                    {top.title}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-emerald-600 dark:text-emerald-400 shrink-0">
                    {top.score} pts
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F14] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              <span>Setup Completeness</span>
            </p>
            <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {completedChecks}/{setupChecks.length}
            </span>
          </div>

          <div className="space-y-1.5">
            {setupChecks.map((chk) => (
              <div key={chk.label} className="flex items-center gap-2 text-xs">
                <CheckCircle2
                  className={`h-3.5 w-3.5 shrink-0 ${
                    chk.done ? 'text-emerald-500' : 'text-slate-300 dark:text-slate-700'
                  }`}
                />
                <span
                  className={
                    chk.done
                      ? 'text-slate-800 dark:text-slate-200'
                      : 'text-slate-400 dark:text-slate-500'
                  }
                >
                  {chk.label}
                </span>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            className="min-h-[36px] w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131922] text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-emerald-500/50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Settings2 className="h-3.5 w-3.5 text-emerald-500" />
            <span>Customize Branding &amp; Rules</span>
          </button>
        </div>
      </div>
    </div>
  );
};
