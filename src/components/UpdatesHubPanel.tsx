import React, { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  FilePlus2,
  Globe,
  Image as ImageIcon,
  Lock,
  MessageSquare,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { ActionMenu, type ActionMenuItem } from './ActionMenu';
import { AnimatedPresenceBadge } from './PresenceIndicator';
import { ProfileAvatar } from './ProfileMediaVisuals';
import { VerifiedBadge } from './VerifiedBadge';
import {
  canViewerSeeOnlineStatus,
  formatPeerLastSeenLabel,
  resolveEffectivePresence,
} from '../lib/presence';
import type {
  CommunityPage,
  GlobalFeedPost,
  StatusPost,
  UserDirectoryEntry,
  UserPrivateProfile,
} from '../types/chat';

interface UpdatesHubPanelProps {
  profile: UserPrivateProfile;
  locale: string;
  nowMs: number;
  statusPosts: StatusPost[];
  peerDirectories: Record<string, UserDirectoryEntry>;
  savedContactUidSet: Set<string>;
  joinedPages: CommunityPage[];
  publicPages: CommunityPage[];
  feedPosts: GlobalFeedPost[];
  allowStatuses: boolean;
  onOpenStatusComposer: (initialKind?: 'text' | 'image') => void;
  onOpenStatusViewer: (authorId: string) => void;
  onOpenStatusPrivacy: () => void;
  onOpenGlobalFeed: (openComposer?: boolean) => void;
  onOpenPagesHub: (tab?: 'pages' | 'groups' | 'create', createKind?: 'page' | 'group') => void;
  onOpenPageById: (pageId: string) => void;
  onToggleFollowPage?: (page: CommunityPage) => Promise<void> | void;
  onOpenProfileViewer: (uid: string) => void;
  onOpenUniversalSearch?: (q?: string) => void;
}

interface GroupedStatusAuthor {
  authorId: string;
  authorName: string;
  authorPhotoURL?: string;
  avatarDataUrl?: string;
  latestMs: number;
  totalCount: number;
  unseenCount: number;
  posts: StatusPost[];
}

const STATUS_TILE_GRADIENTS: Record<string, string> = {
  emerald: 'bg-gradient-to-br from-emerald-600 to-teal-900',
  slate: 'bg-gradient-to-br from-slate-800 to-slate-950',
  ocean: 'bg-gradient-to-br from-sky-600 to-indigo-900',
  amber: 'bg-gradient-to-br from-amber-600 to-rose-800',
  plum: 'bg-gradient-to-br from-fuchsia-700 to-slate-900',
};

function formatUpdateTime(tsMs: number, locale: string): string {
  if (!tsMs) return 'Just now';
  const d = new Date(tsMs);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    try {
      return new Intl.DateTimeFormat(locale || 'en-US', {
        hour: 'numeric',
        minute: '2-digit',
      }).format(d);
    } catch {
      return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    }
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }
  try {
    return new Intl.DateTimeFormat(locale || 'en-US', {
      month: 'short',
      day: 'numeric',
    }).format(d);
  } catch {
    return d.toLocaleDateString();
  }
}

export const SegmentedStoryRing: React.FC<{
  totalSegments: number;
  unseenSegments: number;
  sizePx?: number;
  children: React.ReactNode;
}> = ({ totalSegments, unseenSegments, sizePx = 52, children }) => {
  const count = Math.max(1, Math.min(12, totalSegments));
  const strokeWidth = 2.6;
  const radius = (sizePx - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const gapPx = count > 1 ? 3.2 : 0;
  const dashLen = Math.max(2, circumference / count - gapPx);

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: sizePx, height: sizePx }}
    >
      <svg
        width={sizePx}
        height={sizePx}
        viewBox={`0 0 ${sizePx} ${sizePx}`}
        className="absolute inset-0 -rotate-90 pointer-events-none"
        aria-hidden="true"
      >
        {Array.from({ length: count }).map((_, idx) => {
          const isUnseen = idx < unseenSegments;
          const rotationDeg = (360 / count) * idx;
          return (
            <circle
              key={idx}
              cx={sizePx / 2}
              cy={sizePx / 2}
              r={radius}
              fill="none"
              stroke={isUnseen ? '#25D366' : '#8696A0'}
              strokeOpacity={isUnseen ? 1 : 0.55}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${dashLen} ${circumference}`}
              transform={`rotate(${rotationDeg} ${sizePx / 2} ${sizePx / 2})`}
            />
          );
        })}
      </svg>
      <div
        className="rounded-full overflow-hidden flex items-center justify-center bg-white dark:bg-[#111B21]"
        style={{ width: sizePx - 8, height: sizePx - 8 }}
      >
        {children}
      </div>
    </div>
  );
};

export const UpdatesHubPanel: React.FC<UpdatesHubPanelProps> = ({
  profile,
  locale,
  nowMs,
  statusPosts,
  peerDirectories,
  savedContactUidSet,
  joinedPages,
  publicPages,
  feedPosts,
  allowStatuses,
  onOpenStatusComposer,
  onOpenStatusViewer,
  onOpenStatusPrivacy,
  onOpenGlobalFeed,
  onOpenPagesHub,
  onOpenPageById,
  onToggleFollowPage,
  onOpenProfileViewer,
  onOpenUniversalSearch,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [sectionTab, setSectionTab] = useState<'all' | 'status' | 'channels'>('all');
  const [showStatusPeopleList, setShowStatusPeopleList] = useState(false);
  const [showAllUpdates, setShowAllUpdates] = useState(false);
  const [followLoadingId, setFollowLoadingId] = useState<string | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const { myStories, recentAuthors, viewedAuthors } = useMemo(() => {
    const grouped = new Map<string, GroupedStatusAuthor>();
    for (const post of statusPosts) {
      const createdMs = post.createdAt?.toMillis?.() ?? 0;
      const isViewed = post.authorId === profile.uid || (post.viewedBy || []).includes(profile.uid);
      const dir = peerDirectories[post.authorId];
      const existing = grouped.get(post.authorId);
      if (!existing) {
        grouped.set(post.authorId, {
          authorId: post.authorId,
          authorName: dir?.displayName || post.authorName,
          authorPhotoURL: dir?.photoURL || post.authorPhotoURL,
          avatarDataUrl: dir?.avatarDataUrl,
          latestMs: createdMs,
          totalCount: 1,
          unseenCount: isViewed ? 0 : 1,
          posts: [post],
        });
      } else {
        existing.posts.push(post);
        existing.totalCount += 1;
        if (!isViewed) existing.unseenCount += 1;
        if (createdMs > existing.latestMs) existing.latestMs = createdMs;
      }
    }

    const mine = grouped.get(profile.uid) || null;
    const others = Array.from(grouped.values()).filter((g) => {
      if (g.authorId === profile.uid) return false;
      if (!normalizedQuery) return true;
      return (
        g.authorName.toLowerCase().includes(normalizedQuery) ||
        g.posts.some((p) => (p.text || '').toLowerCase().includes(normalizedQuery))
      );
    });

    others.sort((a, b) => b.latestMs - a.latestMs);
    return {
      myStories: mine,
      recentAuthors: others.filter((a) => a.unseenCount > 0),
      viewedAuthors: others.filter((a) => a.unseenCount === 0),
    };
  }, [statusPosts, profile.uid, peerDirectories, normalizedQuery]);

  const combinedUpdates = useMemo(
    () => [...recentAuthors, ...viewedAuthors],
    [recentAuthors, viewedAuthors]
  );

  const visibleUpdates = useMemo(() => {
    if (showAllUpdates || normalizedQuery || sectionTab === 'status') return combinedUpdates;
    return combinedUpdates.slice(0, 6);
  }, [combinedUpdates, showAllUpdates, normalizedQuery, sectionTab]);

  const hiddenUpdatesCount = Math.max(0, combinedUpdates.length - visibleUpdates.length);

  const { joinedChannels, discoverChannels, totalChannelCount } = useMemo(() => {
    const map = new Map<string, CommunityPage & { isJoined: boolean }>();
    for (const p of joinedPages) {
      map.set(p.id, { ...p, isJoined: true });
    }
    for (const p of publicPages) {
      if (!map.has(p.id)) {
        map.set(p.id, { ...p, isJoined: p.memberUids.includes(profile.uid) });
      }
    }
    const items = Array.from(map.values()).filter((p) => {
      if (!normalizedQuery) return true;
      return (
        p.title.toLowerCase().includes(normalizedQuery) ||
        (p.description || '').toLowerCase().includes(normalizedQuery) ||
        (p.category || '').toLowerCase().includes(normalizedQuery)
      );
    });
    const joined = items
      .filter((p) => p.isJoined)
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
    const discover = items
      .filter((p) => !p.isJoined)
      .sort((a, b) => (b.followersCount || 0) - (a.followersCount || 0));
    return {
      joinedChannels: joined,
      discoverChannels: discover,
      totalChannelCount: items.length,
    };
  }, [joinedPages, publicPages, profile.uid, normalizedQuery]);

  const recentFeedHighlights = useMemo(() => {
    const items = feedPosts.filter((p) => {
      if (!normalizedQuery) return true;
      return (
        p.authorName.toLowerCase().includes(normalizedQuery) ||
        (p.text || '').toLowerCase().includes(normalizedQuery) ||
        (p.locationLabel || '').toLowerCase().includes(normalizedQuery)
      );
    });
    return items.slice(0, 6);
  }, [feedPosts, normalizedQuery]);

  const handleQuickFollow = async (page: CommunityPage) => {
    if (!onToggleFollowPage) {
      onOpenPageById(page.id);
      return;
    }
    setFollowLoadingId(page.id);
    try {
      await onToggleFollowPage(page);
    } finally {
      setFollowLoadingId((curr) => (curr === page.id ? null : curr));
    }
  };

  const menuItems: ActionMenuItem[] = [
    {
      id: 'status-privacy',
      label: 'Status privacy',
      sublabel: 'Choose who sees your 24h–7d stories',
      icon: <Lock className="h-4 w-4 text-emerald-500" />,
      onSelect: onOpenStatusPrivacy,
    },
    {
      id: 'create-channel',
      label: 'Create channel / page',
      sublabel: 'Broadcast updates, polls & events',
      icon: <FilePlus2 className="h-4 w-4 text-sky-500" />,
      onSelect: () => onOpenPagesHub('create', 'page'),
    },
    {
      id: 'global-feed',
      label: 'Open Global Feed',
      sublabel: 'Full worldwide & location stream',
      icon: <Globe className="h-4 w-4 text-emerald-500" />,
      onSelect: () => onOpenGlobalFeed(false),
    },
    ...(onOpenUniversalSearch
      ? [
          {
            id: 'explore-all',
            label: 'Search everything',
            icon: <Search className="h-4 w-4 text-slate-500" />,
            onSelect: () => onOpenUniversalSearch(query.trim() || undefined),
          } as ActionMenuItem,
        ]
      : []),
  ];

  const myLatestStory = myStories?.posts?.[0];
  const myLatestImage =
    myLatestStory?.imageDataUrl && !myLatestStory.imageDataUrl.startsWith('data:video/')
      ? myLatestStory.imageDataUrl
      : undefined;

  return (
    <div className="relative flex-1 flex flex-col h-full w-full bg-white dark:bg-[#111B21] overflow-hidden">
      {/* Top Header */}
      <header className="px-4 sm:px-6 py-3 border-b border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#111B21] shrink-0 space-y-2.5">
        <div className="flex items-center justify-between gap-2 max-w-4xl mx-auto w-full">
          <div className="min-w-0">
            <h2 className="text-xl font-bold tracking-tight text-[#111B21] dark:text-[#E9EDEF]">
              Updates
            </h2>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-label="Search updates and channels"
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33] cursor-pointer"
            >
              {searchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
            </button>
            {allowStatuses && (
              <button
                type="button"
                onClick={() => onOpenStatusComposer('image')}
                aria-label="Add photo or video status"
                title="Add photo or video status"
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33] cursor-pointer"
              >
                <Camera className="h-5 w-5" />
              </button>
            )}
            <ActionMenu
              ariaLabel="Updates options"
              title="Updates options"
              items={menuItems}
              trigger={<MoreVertical className="h-5 w-5" />}
              triggerClassName="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33] cursor-pointer"
            />
          </div>
        </div>

        {searchOpen && (
          <div className="max-w-4xl mx-auto w-full relative">
            <Search className="h-4 w-4 text-[#667781] dark:text-[#8696A0] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search status updates, channels, or feed posts..."
              className="w-full min-h-[40px] rounded-full bg-[#F0F2F5] dark:bg-[#202C33] pl-10 pr-9 text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] focus:outline-none focus:ring-2 focus:ring-[#008069]/50"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667781] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {/* Section Filter Tabs */}
        <div className="max-w-4xl mx-auto w-full flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {(
            [
              ['all', 'All Updates'],
              ['status', `Status (${combinedUpdates.length + (myStories ? 1 : 0)})`],
              ['channels', `Channels & Feed (${totalChannelCount})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSectionTab(id)}
              className={`min-h-[34px] px-3.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer shrink-0 ${
                sectionTab === id
                  ? 'bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884]'
                  : 'bg-[#F0F2F5] dark:bg-[#202C33] text-[#54656F] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-[#E9EDEF]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto pb-28">
        <div className="max-w-4xl mx-auto w-full">
          {/* WHATSAPP-STYLE STATUS SECTION */}
          {sectionTab !== 'channels' && (
            <section className="px-4 sm:px-6 pt-4 pb-4 border-b border-[#E9EDEF] dark:border-[#222E35] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[17px] font-bold text-[#111B21] dark:text-[#E9EDEF]">Status</h3>
                  <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                    {combinedUpdates.length > 0
                      ? `${recentAuthors.length} new · ${combinedUpdates.length} active`
                      : 'Disappears after 24h–7d'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {combinedUpdates.length > 0 && sectionTab === 'all' && (
                    <button
                      type="button"
                      onClick={() => setShowStatusPeopleList((v) => !v)}
                      className="min-h-[34px] px-3 rounded-full bg-[#F0F2F5] dark:bg-[#202C33] text-xs font-semibold text-[#54656F] dark:text-[#AEBAC1] hover:text-[#111B21] dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{showStatusPeopleList ? 'Hide list' : 'List'}</span>
                      {showStatusPeopleList ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenStatusPrivacy}
                    aria-label="Status privacy settings"
                    title="Status privacy settings"
                    className="min-h-[36px] min-w-[36px] rounded-full bg-[#F0F2F5] dark:bg-[#202C33] text-[#54656F] dark:text-[#AEBAC1] hover:text-[#008069] dark:hover:text-[#00A884] flex items-center justify-center cursor-pointer"
                  >
                    <Lock className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {!allowStatuses ? (
                <p className="text-xs text-[#667781] dark:text-[#8696A0] py-2">
                  Status stories are currently paused by workspace administrators.
                </p>
              ) : (
                <>
                  {/* Horizontal WhatsApp Status Tiles Strip */}
                  <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 -mx-1 px-1">
                    {/* My Status / Add Status Tile (sibling buttons, never nested) */}
                    <div className="relative shrink-0 w-[108px] h-[148px] rounded-2xl overflow-hidden border border-[#E9EDEF] dark:border-[#222E35] bg-[#F0F2F5] dark:bg-[#202C33] shadow-xs group">
                      <button
                        type="button"
                        onClick={() =>
                          myStories ? onOpenStatusViewer(profile.uid) : onOpenStatusComposer('image')
                        }
                        className="relative w-full h-full text-left flex flex-col justify-between p-2.5 cursor-pointer"
                      >
                        {myLatestImage ? (
                          <img
                            src={myLatestImage}
                            alt="My status preview"
                            referrerPolicy="no-referrer"
                            className="absolute inset-0 h-full w-full object-cover"
                          />
                        ) : myStories ? (
                          <div
                            className={`absolute inset-0 ${
                              STATUS_TILE_GRADIENTS[myLatestStory?.bgStyle || 'emerald'] ||
                              STATUS_TILE_GRADIENTS.emerald
                            }`}
                          />
                        ) : null}
                        {myStories && (
                          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-black/35" />
                        )}

                        <div className="relative z-10 flex items-start justify-between">
                          {myStories ? (
                            <SegmentedStoryRing
                              totalSegments={myStories.totalCount}
                              unseenSegments={myStories.totalCount}
                              sizePx={42}
                            >
                              <ProfileAvatar
                                avatarDataUrl={profile.avatarDataUrl}
                                photoURL={profile.photoURL}
                                displayName={profile.displayName}
                                photoFrameId={profile.photoFrameId}
                                photoFrameExpiresAtMs={profile.photoFrameExpiresAtMs}
                                showFrameEmblem={false}
                                className="h-full w-full rounded-full"
                                textClassName="text-xs font-bold"
                                iconClassName="h-4 w-4"
                                emojiClassName="text-base"
                              />
                            </SegmentedStoryRing>
                          ) : (
                            <div className="relative h-10 w-10">
                              <ProfileAvatar
                                avatarDataUrl={profile.avatarDataUrl}
                                photoURL={profile.photoURL}
                                displayName={profile.displayName}
                                photoFrameId={profile.photoFrameId}
                                photoFrameExpiresAtMs={profile.photoFrameExpiresAtMs}
                                className="h-10 w-10 rounded-full ring-2 ring-white dark:ring-[#111B21]"
                                textClassName="text-xs font-bold"
                                iconClassName="h-4 w-4"
                                emojiClassName="text-base"
                              />
                              <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full bg-[#25D366] text-[#111B21] ring-2 ring-white dark:ring-[#202C33] flex items-center justify-center">
                                <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
                              </span>
                            </div>
                          )}
                        </div>

                        {myStories && !myLatestImage && myLatestStory?.text && (
                          <p
                            dir="auto"
                            className="relative z-10 text-[10px] font-medium text-white/95 line-clamp-2 leading-snug"
                          >
                            {myLatestStory.text}
                          </p>
                        )}

                        <div className="relative z-10">
                          <p
                            className={`text-xs font-semibold truncate ${
                              myStories ? 'text-white' : 'text-[#111B21] dark:text-[#E9EDEF]'
                            }`}
                          >
                            {myStories ? `My status (${myStories.totalCount})` : 'Add status'}
                          </p>
                          <p
                            className={`text-[10px] truncate ${
                              myStories ? 'text-white/80' : 'text-[#667781] dark:text-[#8696A0]'
                            }`}
                          >
                            {myStories ? formatUpdateTime(myStories.latestMs, locale) : 'Tap to share'}
                          </p>
                        </div>
                      </button>

                      {myStories && (
                        <button
                          type="button"
                          onClick={() => onOpenStatusComposer('image')}
                          aria-label="Add another status"
                          title="Add another status"
                          className="absolute top-2 right-2 z-20 h-7 w-7 rounded-full bg-[#25D366] hover:bg-[#1FA855] text-[#111B21] shadow-md flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="h-4 w-4 stroke-[2.75]" />
                        </button>
                      )}
                    </div>

                    {/* Contact Status Tiles */}
                    {combinedUpdates.map((author) => {
                      const latestPost = author.posts[0];
                      const previewImg =
                        latestPost?.imageDataUrl && !latestPost.imageDataUrl.startsWith('data:video/')
                          ? latestPost.imageDataUrl
                          : undefined;
                      const peer = peerDirectories[author.authorId];
                      const isSaved = savedContactUidSet.has(author.authorId);
                      const canSee = canViewerSeeOnlineStatus(peer, profile.uid, {
                        isSavedContact: isSaved,
                      });
                      const effPresence = canSee ? resolveEffectivePresence(peer, nowMs) : undefined;
                      const tileGradient =
                        STATUS_TILE_GRADIENTS[latestPost?.bgStyle || 'slate'] ||
                        STATUS_TILE_GRADIENTS.slate;

                      return (
                        <button
                          key={author.authorId}
                          type="button"
                          onClick={() => onOpenStatusViewer(author.authorId)}
                          className={`relative shrink-0 w-[108px] h-[148px] rounded-2xl overflow-hidden border border-[#E9EDEF] dark:border-[#222E35] ${
                            previewImg ? 'bg-[#182229]' : tileGradient
                          } text-left flex flex-col justify-between p-2.5 cursor-pointer group hover:border-[#00A884]/60 transition-colors`}
                        >
                          {previewImg && (
                            <img
                              src={previewImg}
                              alt={`${author.authorName} status`}
                              referrerPolicy="no-referrer"
                              className="absolute inset-0 h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-black/40" />

                          <div className="relative z-10 flex items-start justify-between">
                            <div className="relative shrink-0">
                              <SegmentedStoryRing
                                totalSegments={author.totalCount}
                                unseenSegments={author.unseenCount}
                                sizePx={42}
                              >
                                <ProfileAvatar
                                  avatarDataUrl={peer?.avatarDataUrl || author.avatarDataUrl || author.authorPhotoURL}
                                  photoURL={peer?.photoURL || author.authorPhotoURL}
                                  displayName={author.authorName}
                                  photoFrameId={peer?.photoFrameId}
                                  photoFrameExpiresAtMs={peer?.photoFrameExpiresAtMs}
                                  showFrameEmblem={false}
                                  className="h-full w-full rounded-full"
                                  textClassName="text-xs font-bold"
                                  iconClassName="h-4 w-4"
                                  emojiClassName="text-base"
                                />
                              </SegmentedStoryRing>
                              {effPresence && (
                                <AnimatedPresenceBadge
                                  presence={effPresence}
                                  size="xs"
                                  showOffline={false}
                                  ringClassName="ring-[#182229]"
                                  className="absolute -bottom-0.5 -right-0.5"
                                />
                              )}
                            </div>
                          </div>

                          {!previewImg && latestPost?.text && (
                            <p
                              dir="auto"
                              className="relative z-10 text-[10px] font-medium text-white/95 line-clamp-2 leading-snug"
                            >
                              {latestPost.text}
                            </p>
                          )}

                          <div className="relative z-10 min-w-0">
                            <p className="text-xs font-semibold text-white truncate flex items-center gap-1">
                              <span className="truncate">{author.authorName}</span>
                              {peer?.verifiedBadge && <VerifiedBadge size="xs" />}
                            </p>
                            <p className="text-[10px] text-white/80 truncate">
                              {author.unseenCount > 0
                                ? `${author.unseenCount} new · ${formatUpdateTime(author.latestMs, locale)}`
                                : formatUpdateTime(author.latestMs, locale)}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* Detailed Status List + Profile Quick Open (always visible on Status tab, collapsible on All) */}
                  {combinedUpdates.length > 0 && (showStatusPeopleList || sectionTab === 'status') && (
                    <div className="pt-2 space-y-1">
                      <p className="text-xs font-semibold text-[#667781] dark:text-[#8696A0] pb-1">
                        Recent &amp; viewed updates
                      </p>
                      {visibleUpdates.map((author) => {
                        const peer = peerDirectories[author.authorId];
                        const isSaved = savedContactUidSet.has(author.authorId);
                        const canSee = canViewerSeeOnlineStatus(peer, profile.uid, {
                          isSavedContact: isSaved,
                        });
                        const effPresence = canSee
                          ? resolveEffectivePresence(peer, nowMs)
                          : undefined;
                        const peerStatusLbl =
                          canSee && peer
                            ? formatPeerLastSeenLabel(peer, profile.uid, locale, nowMs, {
                                isSavedContact: isSaved,
                              })
                            : '';

                        return (
                          <div
                            key={author.authorId}
                            className="flex items-center justify-between gap-3 py-1.5 px-1.5 -mx-1.5 rounded-2xl hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/70 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => onOpenStatusViewer(author.authorId)}
                              className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div className="relative shrink-0">
                                <SegmentedStoryRing
                                  totalSegments={author.totalCount}
                                  unseenSegments={author.unseenCount}
                                  sizePx={48}
                                >
                                  <ProfileAvatar
                                    avatarDataUrl={peer?.avatarDataUrl || author.avatarDataUrl || author.authorPhotoURL}
                                    photoURL={peer?.photoURL || author.authorPhotoURL}
                                    displayName={author.authorName}
                                    photoFrameId={peer?.photoFrameId}
                                    photoFrameExpiresAtMs={peer?.photoFrameExpiresAtMs}
                                    className="h-full w-full rounded-full"
                                    textClassName="text-sm font-bold"
                                    iconClassName="h-5 w-5"
                                    emojiClassName="text-lg"
                                  />
                                </SegmentedStoryRing>
                                {effPresence && (
                                  <AnimatedPresenceBadge
                                    presence={effPresence}
                                    size="xs"
                                    showOffline
                                    ringClassName="ring-white dark:ring-[#111B21]"
                                    className="absolute bottom-0.5 right-0.5"
                                  />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate inline-flex items-center gap-1 max-w-full">
                                  <span className="truncate">{author.authorName}</span>
                                  {peer?.verifiedBadge && <VerifiedBadge size="xs" />}
                                </p>
                                <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate">
                                  {formatUpdateTime(author.latestMs, locale)}
                                  {author.unseenCount > 0 ? ` · ${author.unseenCount} new` : ''}
                                  {peerStatusLbl ? ` · ${peerStatusLbl}` : ''}
                                </p>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenProfileViewer(author.authorId)}
                              className="min-h-[36px] px-3 rounded-full text-xs font-semibold text-[#008069] dark:text-[#00A884] hover:bg-[#008069]/10 shrink-0 cursor-pointer"
                            >
                              Profile
                            </button>
                          </div>
                        );
                      })}

                      {(hiddenUpdatesCount > 0 || showAllUpdates) &&
                        combinedUpdates.length > 6 &&
                        sectionTab !== 'status' && (
                          <button
                            type="button"
                            onClick={() => setShowAllUpdates((v) => !v)}
                            className="w-full min-h-[40px] flex items-center gap-3 px-2 text-xs font-semibold text-[#54656F] dark:text-[#AEBAC1] hover:text-[#111B21] dark:hover:text-white cursor-pointer"
                          >
                            {showAllUpdates ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                            <span>
                              {showAllUpdates
                                ? 'Show fewer updates'
                                : `View ${hiddenUpdatesCount} more`}
                            </span>
                          </button>
                        )}
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* WHATSAPP-STYLE CHANNELS & PAGES SECTION */}
          {sectionTab !== 'status' && (
            <section className="px-4 sm:px-6 pt-4 pb-5 space-y-4 border-b border-[#E9EDEF] dark:border-[#222E35]">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[17px] font-bold text-[#111B21] dark:text-[#E9EDEF]">
                    Channels &amp; Pages
                  </h3>
                  <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                    Stay updated on topics &amp; creators you follow
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenPagesHub('create', 'page')}
                    className="min-h-[34px] px-3 rounded-full bg-[#D8FDD2] dark:bg-[#0A332C] text-xs font-semibold text-[#008069] dark:text-[#00A884] cursor-pointer"
                  >
                    + Create
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenPagesHub('pages')}
                    className="min-h-[34px] px-3.5 rounded-full bg-[#F0F2F5] dark:bg-[#202C33] text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] hover:bg-[#E7FCE3] hover:text-[#008069] dark:hover:bg-[#0A332C] dark:hover:text-[#00A884] transition-colors cursor-pointer"
                  >
                    Explore
                  </button>
                </div>
              </div>

              {totalChannelCount === 0 ? (
                <div className="rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                      Follow creators, news &amp; local pages
                    </p>
                    <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                      Subscribe to broadcast channels or start your own page.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenPagesHub('create', 'page')}
                    className="min-h-[38px] px-4 rounded-full bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21] text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    Create
                  </button>
                </div>
              ) : (
                <>
                  {/* Followed / Joined Channels List */}
                  {joinedChannels.length > 0 && (
                    <div className="divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
                      {joinedChannels.slice(0, 10).map((page) => {
                        const updatedMs = page.updatedAt?.toMillis?.() ?? 0;
                        return (
                          <button
                            key={page.id}
                            type="button"
                            onClick={() => onOpenPageById(page.id)}
                            className="w-full py-2.5 flex items-center justify-between gap-3 hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/70 px-1.5 -mx-1.5 rounded-2xl text-left cursor-pointer transition-colors"
                          >
                            <div className="flex items-center gap-3.5 min-w-0 flex-1">
                              <ProfileAvatar
                                avatarDataUrl={page.avatarDataUrl}
                                displayName={page.title}
                                className="h-12 w-12 rounded-full shrink-0"
                                textClassName="text-sm font-bold"
                                iconClassName="h-5 w-5"
                                emojiClassName="text-lg"
                                fallbackBgClassName="bg-[#008069]/15 dark:bg-[#00A884]/20 text-[#008069] dark:text-[#00A884]"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                                    {page.title}
                                  </p>
                                  <span className="text-[11px] font-medium text-[#008069] dark:text-[#00A884] shrink-0">
                                    {formatUpdateTime(updatedMs, locale)}
                                  </span>
                                </div>
                                <div className="mt-0.5 flex items-center justify-between gap-2">
                                  <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate flex items-center gap-1">
                                    <ImageIcon className="h-3.5 w-3.5 shrink-0 opacity-75" />
                                    <span className="truncate">
                                      {page.description ||
                                        `${page.category} · ${page.followersCount} followers`}
                                    </span>
                                  </p>
                                  {page.postsCount > 0 && (
                                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#25D366] text-[#111B21] text-[11px] font-bold inline-flex items-center justify-center tabular-nums shrink-0">
                                      {page.postsCount > 99 ? '99+' : page.postsCount}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Find Channels Horizontal Carousel (WhatsApp signature pattern) */}
                  {discoverChannels.length > 0 && (
                    <div className="space-y-2.5 pt-1">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-semibold text-[#54656F] dark:text-[#AEBAC1]">
                          Find channels
                        </h4>
                        <button
                          type="button"
                          onClick={() => onOpenPagesHub('pages')}
                          className="text-xs font-semibold text-[#008069] dark:text-[#00A884] hover:underline cursor-pointer"
                        >
                          See all
                        </button>
                      </div>

                      <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 -mx-1 px-1">
                        {discoverChannels.slice(0, 12).map((page) => {
                          const isBusy = followLoadingId === page.id;
                          return (
                            <div
                              key={page.id}
                              className="shrink-0 w-[156px] rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-3 flex flex-col justify-between"
                            >
                              <button
                                type="button"
                                onClick={() => onOpenPageById(page.id)}
                                className="w-full flex flex-col items-center text-center gap-2 cursor-pointer"
                              >
                                <ProfileAvatar
                                  avatarDataUrl={page.avatarDataUrl}
                                  displayName={page.title}
                                  className="h-14 w-14 rounded-full"
                                  textClassName="text-base font-bold"
                                  iconClassName="h-6 w-6"
                                  emojiClassName="text-2xl"
                                  fallbackBgClassName="bg-[#008069]/15 dark:bg-[#00A884]/20 text-[#008069] dark:text-[#00A884]"
                                />
                                <div className="w-full min-w-0">
                                  <p className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                                    {page.title}
                                  </p>
                                  <p className="text-[11px] text-[#667781] dark:text-[#8696A0] truncate mt-0.5">
                                    {page.followersCount.toLocaleString()} followers
                                  </p>
                                </div>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleQuickFollow(page)}
                                className="mt-3 w-full min-h-[34px] rounded-full bg-[#D8FDD2] hover:bg-[#c5f9bc] dark:bg-[#0A332C] dark:hover:bg-[#10473d] text-[#008069] dark:text-[#00A884] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-60"
                              >
                                {isBusy ? (
                                  <span>Joining...</span>
                                ) : page.isJoined ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Following</span>
                                  </>
                                ) : (
                                  <span>Follow</span>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {/* GLOBAL FEED HIGHLIGHTS SECTION */}
          {sectionTab !== 'status' && (
            <section className="px-4 sm:px-6 pt-4 pb-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[17px] font-bold text-[#111B21] dark:text-[#E9EDEF] inline-flex items-center gap-2">
                  <Globe className="h-4 w-4 text-[#008069] dark:text-[#00A884]" />
                  <span>Global Feed</span>
                </h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenGlobalFeed(true)}
                    className="min-h-[34px] px-3.5 rounded-full bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884] text-xs font-semibold cursor-pointer"
                  >
                    + Post
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenGlobalFeed(false)}
                    className="min-h-[34px] px-3.5 rounded-full bg-[#F0F2F5] dark:bg-[#202C33] text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] cursor-pointer"
                  >
                    Open Feed
                  </button>
                </div>
              </div>

              {recentFeedHighlights.length === 0 ? (
                <button
                  type="button"
                  onClick={() => onOpenGlobalFeed(false)}
                  className="w-full rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] p-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:border-[#008069]/40"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Compass className="h-5 w-5 text-[#008069] dark:text-[#00A884] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                        Open Worldwide Stream
                      </p>
                      <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate">
                        Location-tagged posts, reactions, comments &amp; audience lists
                      </p>
                    </div>
                  </div>
                  <Sparkles className="h-4 w-4 text-[#008069] dark:text-[#00A884] shrink-0" />
                </button>
              ) : (
                <div className="space-y-2.5">
                  {recentFeedHighlights.map((post) => {
                    const postMs = post.createdAt?.toMillis?.() ?? 0;
                    const reactionCount = Object.values(post.reactions || {}).reduce(
                      (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
                      0
                    );
                    const hasPhotoThumb =
                      Boolean(post.imageDataUrl) && !post.imageDataUrl?.startsWith('data:video/');

                    return (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => onOpenGlobalFeed(false)}
                        className="w-full rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#182229] hover:border-[#008069]/45 p-3.5 text-left transition-colors cursor-pointer space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <ProfileAvatar
                              avatarDataUrl={peerDirectories[post.authorId]?.avatarDataUrl}
                              photoURL={peerDirectories[post.authorId]?.photoURL || post.authorPhotoURL}
                              displayName={post.authorName}
                              photoFrameId={peerDirectories[post.authorId]?.photoFrameId}
                              photoFrameExpiresAtMs={peerDirectories[post.authorId]?.photoFrameExpiresAtMs}
                              showFrameEmblem={false}
                              className="h-7 w-7 rounded-full shrink-0"
                              textClassName="text-[11px] font-bold"
                            />
                            <span className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate inline-flex items-center gap-1 max-w-full">
                              <span className="truncate">{post.authorName}</span>
                              {peerDirectories[post.authorId]?.verifiedBadge && (
                                <VerifiedBadge size="xs" />
                              )}
                            </span>
                            {post.category && (
                              <span className="text-[11px] font-medium text-[#008069] dark:text-[#00A884] shrink-0">
                                · {post.category}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-[#667781] dark:text-[#8696A0] shrink-0">
                            {formatUpdateTime(postMs, locale)}
                          </span>
                        </div>

                        <div className="flex items-start gap-3">
                          {post.text && (
                            <p
                              dir="auto"
                              className="flex-1 text-xs text-[#54656F] dark:text-[#AEBAC1] line-clamp-2 leading-relaxed"
                            >
                              {post.text}
                            </p>
                          )}
                          {hasPhotoThumb && (
                            <img
                              src={post.imageDataUrl}
                              alt="Post attachment"
                              referrerPolicy="no-referrer"
                              className="h-14 w-14 rounded-xl object-cover shrink-0 border border-[#E9EDEF] dark:border-[#222E35]"
                            />
                          )}
                        </div>

                        <div className="flex items-center justify-between text-[11px] text-[#667781] dark:text-[#8696A0]">
                          <span className="truncate">
                            {post.locationLabel || 'Public & Followers'}
                          </span>
                          <span className="inline-flex items-center gap-2 shrink-0">
                            {reactionCount > 0 && <span>{reactionCount} reactions</span>}
                            <span className="text-[#008069] dark:text-[#00A884] font-semibold inline-flex items-center gap-1">
                              <MessageSquare className="h-3 w-3" />
                              View
                            </span>
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Stacked Floating Action Buttons (Pencil Text Status + Emerald Camera Photo/Video Status) */}
      {allowStatuses && (
        <div className="absolute bottom-5 right-4 sm:right-6 z-20 flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => onOpenStatusComposer('text')}
            aria-label="Create text status"
            title="Create text status"
            className="h-11 w-11 rounded-2xl bg-[#F0F2F5] dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] border border-[#D1D7DB] dark:border-[#2A3942] shadow-md hover:scale-105 transition-transform flex items-center justify-center cursor-pointer"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onOpenStatusComposer('image')}
            aria-label="Add photo or video status"
            title="Add photo or video status"
            className="h-14 w-14 rounded-2xl bg-[#25D366] hover:bg-[#1FA855] text-[#111B21] shadow-lg hover:scale-105 transition-transform flex items-center justify-center cursor-pointer"
          >
            <Camera className="h-6 w-6" />
          </button>
        </div>
      )}
    </div>
  );
};
