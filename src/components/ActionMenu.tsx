import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface ActionMenuItem {
  id: string;
  label: string;
  sublabel?: string;
  icon?: React.ReactNode;
  badgeText?: string;
  toggleValue?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
  submenuItems?: ActionMenuItem[];
}

interface ActionMenuProps {
  trigger: React.ReactNode;
  ariaLabel: string;
  title?: string;
  items: ActionMenuItem[];
  align?: 'left' | 'right';
  direction?: 'down' | 'up';
  menuWidthClass?: string;
  triggerClassName?: string;
}

interface FloatingCoords {
  top: number;
  left: number;
  maxHeight: number;
  originUp: boolean;
}

export const ActionMenu: React.FC<ActionMenuProps> = ({
  trigger,
  ariaLabel,
  title,
  items,
  align = 'right',
  direction = 'down',
  menuWidthClass = 'w-64',
  triggerClassName = '',
}) => {
  const [open, setOpen] = useState(false);
  const [submenuId, setSubmenuId] = useState<string | null>(null);
  const [coords, setCoords] = useState<FloatingCoords>({
    top: 0,
    left: 0,
    maxHeight: 420,
    originUp: direction === 'up',
  });
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const activeSubmenuParent = submenuId
    ? items.find((item) => item.id === submenuId && item.submenuItems && item.submenuItems.length > 0) || null
    : null;
  const displayedItems = activeSubmenuParent?.submenuItems || items;

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuEl = menuRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 10;
    const gap = 6;

    const measuredWidth = menuEl?.offsetWidth || 256;
    const measuredHeight =
      menuEl?.scrollHeight || Math.min(displayedItems.length * 46 + (activeSubmenuParent ? 48 : 16), 400);

    let left = align === 'right' ? rect.right - measuredWidth : rect.left;
    if (left + measuredWidth > vw - margin) {
      left = vw - measuredWidth - margin;
    }
    if (left < margin) {
      left = margin;
    }

    const spaceBelow = vh - rect.bottom - margin - gap;
    const spaceAbove = rect.top - margin - gap;

    let originUp = direction === 'up';
    if (!originUp && spaceBelow < Math.min(measuredHeight, 220) && spaceAbove > spaceBelow) {
      originUp = true;
    } else if (originUp && spaceAbove < Math.min(measuredHeight, 220) && spaceBelow > spaceAbove) {
      originUp = false;
    }

    const availableHeight = Math.max(180, originUp ? spaceAbove : spaceBelow);
    const clampedHeight = Math.min(measuredHeight, availableHeight);
    let top = originUp ? rect.top - gap - clampedHeight : rect.bottom + gap;

    if (top < margin) top = margin;
    if (top + clampedHeight > vh - margin) {
      top = Math.max(margin, vh - margin - clampedHeight);
    }

    setCoords({
      top: Math.round(top),
      left: Math.round(left),
      maxHeight: Math.round(availableHeight),
      originUp,
    });
  }, [align, direction, displayedItems.length, activeSubmenuParent]);

  useLayoutEffect(() => {
    if (!open) {
      setSubmenuId(null);
      return;
    }
    updatePosition();
    const raf = window.requestAnimationFrame(() => updatePosition());
    return () => window.cancelAnimationFrame(raf);
  }, [open, updatePosition, displayedItems.length, submenuId]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (ev: MouseEvent | TouchEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      const inTrigger = buttonRef.current?.contains(target);
      const inMenu = menuRef.current?.contains(target);
      if (!inTrigger && !inMenu) {
        setOpen(false);
      }
    };

    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        if (submenuId) {
          setSubmenuId(null);
        } else {
          setOpen(false);
        }
      }
    };

    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handlePointerDown, true);
    document.addEventListener('touchstart', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown, true);
      document.removeEventListener('touchstart', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, submenuId, updatePosition]);

  const menuPortal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                ref={menuRef}
                role="menu"
                aria-label={ariaLabel}
                style={{
                  position: 'fixed',
                  top: `${coords.top}px`,
                  left: `${coords.left}px`,
                  maxHeight: `${coords.maxHeight}px`,
                  zIndex: 9999,
                }}
                initial={{ opacity: 0, y: coords.originUp ? 6 : -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: coords.originUp ? 6 : -6, scale: 0.96 }}
                transition={{ duration: 0.14 }}
                onClick={(e) => e.stopPropagation()}
                className={`${menuWidthClass} max-w-[calc(100vw-20px)] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700/90 bg-white dark:bg-[#171F2B] shadow-2xl py-1.5`}
              >
                {activeSubmenuParent && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSubmenuId(null);
                    }}
                    className="w-full min-h-[42px] px-3 py-1.5 mb-1 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2 text-left text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4 text-slate-500 shrink-0" />
                    <span className="truncate">{activeSubmenuParent.label}</span>
                  </button>
                )}

                {displayedItems.map((item) => {
                  const hasSubmenu = Boolean(item.submenuItems && item.submenuItems.length > 0);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      disabled={item.disabled}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (hasSubmenu) {
                          setSubmenuId(item.id);
                          return;
                        }
                        setOpen(false);
                        item.onSelect?.();
                      }}
                      className={`w-full min-h-[44px] px-3.5 py-2 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer disabled:opacity-40 disabled:pointer-events-none ${
                        item.danger
                          ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/10'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {item.icon && (
                          <span className="shrink-0 opacity-90 flex items-center justify-center">
                            {item.icon}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="text-[13px] font-medium truncate">{item.label}</p>
                          {item.sublabel && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {item.sublabel}
                            </p>
                          )}
                        </div>
                      </div>

                      {hasSubmenu ? (
                        <ChevronRight className="h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0" />
                      ) : item.toggleValue !== undefined ? (
                        <span
                          aria-hidden="true"
                          className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                            item.toggleValue ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                          }`}
                        >
                          <span
                            className={`h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                              item.toggleValue ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </span>
                      ) : item.badgeText ? (
                        <span className="font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                          {item.badgeText}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )
      : null;

  return (
    <div className="relative inline-flex shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-label={ariaLabel}
        title={title || ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {menuPortal}
    </div>
  );
};

