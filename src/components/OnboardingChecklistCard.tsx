import React, { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  KeyRound,
  Layers,
  MessageSquarePlus,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import type { CallMode } from '../types/chat';

interface OnboardingChecklistCardProps {
  uid: string;
  hasProfileDetails?: boolean;
  hasKeyBackup: boolean;
  hasPeerChat: boolean;
  onOpenProfileSetup?: () => void;
  onOpenKeyBackup?: () => void;
  onOpenNewChat: () => void;
  onOpenDemoAiCall?: (mode: CallMode) => void;
  onOpenPagesGroups: (tab?: 'pages' | 'groups' | 'create', createKind?: 'page' | 'group') => void;
  onOpenMediaEditor?: () => void;
}

export const OnboardingChecklistCard: React.FC<OnboardingChecklistCardProps> = ({
  uid,
  hasProfileDetails = false,
  hasKeyBackup,
  hasPeerChat,
  onOpenProfileSetup,
  onOpenKeyBackup,
  onOpenNewChat,
  onOpenDemoAiCall,
  onOpenPagesGroups,
  onOpenMediaEditor,
}) => {
  const dismissKey = `clearline_onboarding_dismissed_${uid}`;
  const collapseKey = `clearline_onboarding_collapsed_${uid}`;

  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(dismissKey) === 'true';
    } catch {
      return false;
    }
  });
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(collapseKey) === 'true';
    } catch {
      return false;
    }
  });
  const [demoChecked, setDemoChecked] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`clearline_demo_tested_${uid}`) === 'true';
    } catch {
      return false;
    }
  });
  const [communityChecked, setCommunityChecked] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`clearline_community_checked_${uid}`) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(dismissKey) === 'true');
      setCollapsed(localStorage.getItem(collapseKey) === 'true');
      setDemoChecked(localStorage.getItem(`clearline_demo_tested_${uid}`) === 'true');
      setCommunityChecked(localStorage.getItem(`clearline_community_checked_${uid}`) === 'true');
    } catch {
      // Ignore storage errors
    }
  }, [uid, dismissKey, collapseKey]);

  if (dismissed) return null;

  const steps = [
    ...(onOpenProfileSetup
      ? [
          {
            id: 'profile-setup',
            title: 'Add profile photo, cover & bio',
            done: hasProfileDetails,
            icon: <UserPlus className="h-3.5 w-3.5 text-emerald-500 shrink-0" />,
            onClick: onOpenProfileSetup,
            disabled: false,
          },
        ]
      : []),
    {
      id: 'backup',
      title: 'Back up E2EE identity key',
      done: hasKeyBackup,
      icon: <KeyRound className="h-3.5 w-3.5 text-emerald-500 shrink-0" />,
      onClick: () => onOpenKeyBackup?.(),
      disabled: !onOpenKeyBackup,
    },
    {
      id: 'chat',
      title: 'Start an encrypted chat',
      done: hasPeerChat,
      icon: <MessageSquarePlus className="h-3.5 w-3.5 text-sky-500 shrink-0" />,
      onClick: onOpenNewChat,
      disabled: false,
    },
    {
      id: 'demo',
      title: 'Run Demo AI Call mic/video check',
      done: demoChecked,
      icon: <Bot className="h-3.5 w-3.5 text-emerald-500 shrink-0" />,
      onClick: () => {
        try {
          localStorage.setItem(`clearline_demo_tested_${uid}`, 'true');
        } catch {
          // Ignore storage error
        }
        setDemoChecked(true);
        onOpenDemoAiCall?.('voice');
      },
      disabled: !onOpenDemoAiCall,
    },
    {
      id: 'community',
      title: onOpenMediaEditor ? 'Try Photo/Video Studio or Pages' : 'Explore Pages & Groups',
      done: communityChecked,
      icon: onOpenMediaEditor ? (
        <Sparkles className="h-3.5 w-3.5 text-amber-500 shrink-0" />
      ) : (
        <Layers className="h-3.5 w-3.5 text-amber-500 shrink-0" />
      ),
      onClick: () => {
        try {
          localStorage.setItem(`clearline_community_checked_${uid}`, 'true');
        } catch {
          // Ignore storage error
        }
        setCommunityChecked(true);
        if (onOpenMediaEditor) {
          onOpenMediaEditor();
        } else {
          onOpenPagesGroups('pages');
        }
      },
      disabled: false,
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;

  return (
    <div className="p-2.5 bg-emerald-50/70 dark:bg-[#0D171B] border-b border-emerald-500/20">
      <div className="rounded-xl border border-emerald-500/25 bg-white/90 dark:bg-[#131B24] p-2.5 space-y-2 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              const next = !collapsed;
              setCollapsed(next);
              try {
                localStorage.setItem(collapseKey, String(next));
              } catch {
                // Ignore
              }
            }}
            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
          >
            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              Quick Setup
            </span>
            <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
              {completedCount}/{steps.length}
            </span>
            {collapsed ? (
              <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            )}
          </button>

          <button
            type="button"
            aria-label="Dismiss quick setup checklist"
            onClick={() => {
              setDismissed(true);
              try {
                localStorage.setItem(dismissKey, 'true');
              } catch {
                // Ignore
              }
            }}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {!collapsed && (
          <div className="space-y-1">
            {steps.map((step) => (
              <button
                key={step.id}
                type="button"
                disabled={step.disabled}
                onClick={step.onClick}
                className="w-full min-h-[32px] px-2 py-1 rounded-lg flex items-center justify-between gap-2 text-left text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800/70 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  {step.done ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                  ) : (
                    <Circle className="h-3.5 w-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                  )}
                  <span
                    className={`truncate ${
                      step.done
                        ? 'line-through text-slate-400 dark:text-slate-500'
                        : 'font-medium text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {step.title}
                  </span>
                </span>
                {step.icon}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
