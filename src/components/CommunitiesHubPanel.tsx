import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Compass,
  FilePlus2,
  Lock,
  Megaphone,
  MoreVertical,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { ActionMenu, type ActionMenuItem } from './ActionMenu';
import { ProfileAvatar } from './ProfileMediaVisuals';
import type { CommunityGroup, CommunityPage, UserPrivateProfile } from '../types/chat';

interface CommunitiesHubPanelProps {
  profile: UserPrivateProfile;
  locale: string;
  joinedGroups: CommunityGroup[];
  publicGroups: CommunityGroup[];
  joinedPages: CommunityPage[];
  publicPages: CommunityPage[];
  onOpenPagesGroups: (tab?: 'pages' | 'groups' | 'create', createKind?: 'page' | 'group') => void;
  onOpenGroupById: (groupId: string) => void;
  onOpenPageById: (pageId: string) => void;
  onOpenChatRoom?: (chatId: string) => void;
}

function formatShortDate(tsMs: number, locale: string): string {
  if (!tsMs) return '';
  try {
    return new Intl.DateTimeFormat(locale || 'en-US', {
      month: 'numeric',
      day: 'numeric',
      year: '2-digit',
    }).format(new Date(tsMs));
  } catch {
    return new Date(tsMs).toLocaleDateString();
  }
}

export const CommunitiesHubPanel: React.FC<CommunitiesHubPanelProps> = ({
  profile,
  locale,
  joinedGroups,
  publicGroups,
  joinedPages,
  publicPages,
  onOpenPagesGroups,
  onOpenGroupById,
  onOpenPageById,
  onOpenChatRoom,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();

  const myGroups = useMemo(() => {
    return joinedGroups
      .filter((g) => {
        if (!q) return true;
        return (
          g.title.toLowerCase().includes(q) ||
          (g.description || '').toLowerCase().includes(q) ||
          (g.category || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
  }, [joinedGroups, q]);

  const discoverSpaces = useMemo(() => {
    const joinedGroupIds = new Set(joinedGroups.map((g) => g.id));
    const joinedPageIds = new Set(joinedPages.map((p) => p.id));
    const groups = publicGroups
      .filter((g) => !joinedGroupIds.has(g.id) && (!q || g.title.toLowerCase().includes(q)))
      .slice(0, 6);
    const pages = publicPages
      .filter((p) => !joinedPageIds.has(p.id) && (!q || p.title.toLowerCase().includes(q)))
      .slice(0, 6);
    return { groups, pages };
  }, [joinedGroups, joinedPages, publicGroups, publicPages, q]);

  const menuItems: ActionMenuItem[] = [
    {
      id: 'new-group',
      label: 'New community / group',
      sublabel: 'Discussions, polls, events & linked chat',
      icon: <Users className="h-4 w-4 text-emerald-500" />,
      onSelect: () => onOpenPagesGroups('create', 'group'),
    },
    {
      id: 'new-page',
      label: 'New channel / page',
      sublabel: 'Broadcast space for followers',
      icon: <FilePlus2 className="h-4 w-4 text-sky-500" />,
      onSelect: () => onOpenPagesGroups('create', 'page'),
    },
    {
      id: 'browse-public',
      label: 'Browse all public spaces',
      icon: <Compass className="h-4 w-4 text-emerald-500" />,
      onSelect: () => onOpenPagesGroups('groups'),
    },
  ];

  return (
    <div className="flex-1 flex flex-col h-full w-full bg-[#F0F2F5] dark:bg-[#0B141A] overflow-hidden">
      {/* Header */}
      <header className="px-4 sm:px-6 py-3 border-b border-[#E9EDEF] dark:border-[#222E35] bg-white dark:bg-[#111B21] shrink-0 space-y-2.5">
        <div className="flex items-center justify-between gap-2 max-w-4xl mx-auto w-full">
          <h2 className="text-xl font-bold tracking-tight text-[#111B21] dark:text-[#E9EDEF]">
            Communities
          </h2>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search communities"
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full text-[#54656F] dark:text-[#AEBAC1] hover:bg-[#F0F2F5] dark:hover:bg-[#202C33] cursor-pointer"
            >
              {searchOpen ? <X className="h-5 w-5" /> : <Search className="h-5 w-5" />}
            </button>
            <ActionMenu
              ariaLabel="Community options"
              title="Community options"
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
              placeholder="Search your groups, communities & pages..."
              className="w-full min-h-[40px] rounded-full bg-[#F0F2F5] dark:bg-[#202C33] pl-10 pr-9 text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] focus:outline-none focus:ring-2 focus:ring-[#008069]/50"
            />
          </div>
        )}
      </header>

      {/* Scrollable Stacked Community Cards */}
      <div className="flex-1 overflow-y-auto space-y-2 pb-16">
        {/* New Community / New Page Actions */}
        <section className="bg-white dark:bg-[#111B21] border-b border-[#E9EDEF] dark:border-[#222E35]">
          <div className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-2.5 divide-y divide-[#E9EDEF] dark:divide-[#222E35]">
            <button
              type="button"
              onClick={() => onOpenPagesGroups('create', 'group')}
              className="w-full py-2.5 flex items-center gap-3.5 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/70 px-2 -mx-2 rounded-xl transition-colors cursor-pointer"
            >
              <div className="relative h-12 w-12 rounded-2xl bg-[#E9EDEF] dark:bg-[#202C33] text-[#54656F] dark:text-[#AEBAC1] flex items-center justify-center shrink-0">
                <Users className="h-6 w-6" />
                <span className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-[#25D366] text-white ring-2 ring-white dark:ring-[#111B21] flex items-center justify-center">
                  <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                  New community
                </p>
                <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                  Bring groups, announcements, polls &amp; events together
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenPagesGroups('create', 'page')}
              className="w-full py-2.5 flex items-center gap-3.5 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/70 px-2 -mx-2 rounded-xl transition-colors cursor-pointer"
            >
              <div className="relative h-12 w-12 rounded-2xl bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884] flex items-center justify-center shrink-0">
                <Megaphone className="h-5 w-5" />
                <span className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-[#25D366] text-white ring-2 ring-white dark:ring-[#111B21] flex items-center justify-center">
                  <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
                </span>
              </div>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                  New channel / page
                </p>
                <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                  Share announcements and updates with followers
                </p>
              </div>
            </button>
          </div>
        </section>

        {/* Joined Communities / Groups */}
        {myGroups.length === 0 ? (
          <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] px-4 sm:px-6 py-8 text-center">
            <div className="max-w-md mx-auto space-y-2.5">
              <div className="h-14 w-14 rounded-2xl bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884] flex items-center justify-center mx-auto">
                <Users className="h-7 w-7" />
              </div>
              <p className="text-base font-bold text-[#111B21] dark:text-[#E9EDEF]">
                Stay connected with a community
              </p>
              <p className="text-xs text-[#667781] dark:text-[#8696A0]">
                Organize neighborhood, school, family, or business groups with dedicated announcement channels, polls, and events.
              </p>
              <button
                type="button"
                onClick={() => onOpenPagesGroups('groups')}
                className="min-h-[40px] px-5 rounded-full bg-[#008069] dark:bg-[#00A884] text-white dark:text-[#111B21] text-xs font-semibold cursor-pointer"
              >
                Explore Communities
              </button>
            </div>
          </section>
        ) : (
          myGroups.map((group) => {
            const updatedMs = group.updatedAt?.toMillis?.() ?? 0;
            const createdMs = group.createdAt?.toMillis?.() ?? 0;
            return (
              <section
                key={group.id}
                className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35]"
              >
                <div className="max-w-4xl mx-auto w-full px-4 sm:px-6">
                  {/* Community Header */}
                  <button
                    type="button"
                    onClick={() => onOpenGroupById(group.id)}
                    className="w-full py-3.5 flex items-center justify-between gap-3 border-b border-[#E9EDEF] dark:border-[#222E35] text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <ProfileAvatar
                        avatarDataUrl={group.avatarDataUrl}
                        displayName={group.title}
                        className="h-11 w-11 rounded-xl shrink-0"
                        textClassName="text-sm font-bold"
                        fallbackBgClassName="bg-[#DFE5E7] dark:bg-[#2A3942] text-[#111B21] dark:text-[#E9EDEF]"
                      />
                      <div className="min-w-0">
                        <p className="text-[16px] font-bold text-[#111B21] dark:text-[#E9EDEF] truncate">
                          {group.title}
                        </p>
                        <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate">
                          {group.category} · {group.membersCount} member
                          {group.membersCount === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>
                  </button>

                  {/* Announcements / Latest Activity Row */}
                  <button
                    type="button"
                    onClick={() => onOpenGroupById(group.id)}
                    className="w-full py-3 flex items-center gap-3.5 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60 px-2 -mx-2 rounded-xl cursor-pointer transition-colors"
                  >
                    <div className="h-10 w-10 rounded-xl bg-[#D8FDD2] dark:bg-[#0A332C] text-[#008069] dark:text-[#00A884] flex items-center justify-center shrink-0">
                      <Megaphone className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                          Announcements
                        </p>
                        <span className="text-[11px] text-[#667781] dark:text-[#8696A0] shrink-0">
                          {formatShortDate(updatedMs, locale)}
                        </span>
                      </div>
                      <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate">
                        {group.welcomeNote ||
                          group.description ||
                          `${group.messagesCount} post${group.messagesCount === 1 ? '' : 's'} & polls`}
                      </p>
                    </div>
                  </button>

                  {/* Sub-group / Encrypted Chat Row */}
                  <button
                    type="button"
                    onClick={() =>
                      group.linkedChatId && onOpenChatRoom
                        ? onOpenChatRoom(group.linkedChatId)
                        : onOpenGroupById(group.id)
                    }
                    className="w-full py-3 flex items-center gap-3.5 text-left hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]/60 px-2 -mx-2 rounded-xl cursor-pointer transition-colors"
                  >
                    <div className="h-10 w-10 rounded-full bg-[#F0F2F5] dark:bg-[#202C33] text-[#008069] dark:text-[#00A884] flex items-center justify-center shrink-0">
                      {group.linkedChatId ? (
                        <Lock className="h-4 w-4" />
                      ) : (
                        <Users className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                          {group.linkedChatId ? `${group.title} E2EE Chat` : group.title}
                        </p>
                        <span className="text-[11px] text-[#667781] dark:text-[#8696A0] shrink-0">
                          {formatShortDate(createdMs, locale)}
                        </span>
                      </div>
                      <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate">
                        {group.ownerId === profile.uid
                          ? 'You created this community'
                          : `Hosted by ${group.ownerName}`}
                      </p>
                    </div>
                  </button>

                  {/* View all */}
                  <button
                    type="button"
                    onClick={() => onOpenGroupById(group.id)}
                    className="w-full py-2.5 flex items-center gap-3 text-sm font-medium text-[#54656F] dark:text-[#AEBAC1] hover:text-[#111B21] dark:hover:text-white cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4 shrink-0" />
                    <span>View all</span>
                  </button>
                </div>
              </section>
            );
          })
        )}

        {/* Joined & Public Pages / Discover Section */}
        {(joinedPages.length > 0 ||
          discoverSpaces.groups.length > 0 ||
          discoverSpaces.pages.length > 0) && (
          <section className="bg-white dark:bg-[#111B21] border-y border-[#E9EDEF] dark:border-[#222E35] px-4 sm:px-6 py-3.5">
            <div className="max-w-4xl mx-auto w-full space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#111B21] dark:text-[#E9EDEF]">
                  Discover Spaces &amp; Pages
                </h3>
                <button
                  type="button"
                  onClick={() => onOpenPagesGroups('pages')}
                  className="text-xs font-semibold text-[#008069] dark:text-[#00A884] hover:underline cursor-pointer"
                >
                  Browse all
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {[...joinedPages.slice(0, 4), ...discoverSpaces.pages.slice(0, 2)].map((page) => (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => onOpenPageById(page.id)}
                    className="flex items-center gap-3 rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] hover:border-[#008069]/45 p-2.5 text-left cursor-pointer transition-colors"
                  >
                    <ProfileAvatar
                      avatarDataUrl={page.avatarDataUrl}
                      displayName={page.title}
                      className="h-10 w-10 rounded-xl shrink-0"
                      textClassName="text-xs font-bold"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                        {page.title}
                      </p>
                      <p className="text-[11px] text-[#667781] dark:text-[#8696A0] truncate">
                        {page.category} · {page.followersCount} followers
                      </p>
                    </div>
                  </button>
                ))}
                {discoverSpaces.groups.slice(0, 2).map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => onOpenGroupById(grp.id)}
                    className="flex items-center gap-3 rounded-2xl border border-[#E9EDEF] dark:border-[#222E35] bg-[#F7F8FA] dark:bg-[#182229] hover:border-[#008069]/45 p-2.5 text-left cursor-pointer transition-colors"
                  >
                    <ProfileAvatar
                      avatarDataUrl={grp.avatarDataUrl}
                      displayName={grp.title}
                      className="h-10 w-10 rounded-xl shrink-0"
                      textClassName="text-xs font-bold"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                        {grp.title}
                      </p>
                      <p className="text-[11px] text-[#667781] dark:text-[#8696A0] truncate">
                        Public Group · {grp.membersCount} members
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
