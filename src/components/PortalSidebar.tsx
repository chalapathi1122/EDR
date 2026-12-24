import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Phone,
  Search,
  X,
} from 'lucide-react';
import { EdrLogo } from './EdrLogo';

export interface SidebarNavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  group: string;
  badge?: number;
  hint?: string;
}

interface PortalSidebarProps {
  roleLabel: string;
  roleSubLabel?: string;
  roleIcon: React.ReactNode;
  roleTone: 'gold' | 'emerald' | 'sky';
  items: SidebarNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  userName: string;
  userMeta: string;
  onSignOut: () => Promise<void> | void;
  onBackToHome: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  storageKey?: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ED';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function PortalSidebar({
  roleLabel,
  roleSubLabel,
  roleIcon,
  roleTone,
  items,
  activeId,
  onSelect,
  userName,
  userMeta,
  onSignOut,
  onBackToHome,
  mobileOpen,
  onCloseMobile,
  storageKey = 'edr_sidebar_collapsed',
}: PortalSidebarProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(storageKey) === '1';
    } catch {
      return false;
    }
  });
  const [searchQuery, setSearchQuery] = useState('');

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(storageKey, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const groupedItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            item.group.toLowerCase().includes(q) ||
            (item.hint || '').toLowerCase().includes(q)
        )
      : items;

    const map = new Map<string, SidebarNavItem[]>();
    for (const item of filtered) {
      const list = map.get(item.group) || [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [items, searchQuery]);

  const roleAccentText =
    roleTone === 'gold'
      ? 'text-[#E8C675]'
      : roleTone === 'sky'
      ? 'text-[#89D5E8]'
      : 'text-[#72D6BE]';

  const roleChipBg =
    roleTone === 'gold'
      ? 'bg-[#C49A3F]/15 text-[#F0D284] border-[#C49A3F]/30'
      : roleTone === 'sky'
      ? 'bg-[#38BDF8]/12 text-[#9EE2F5] border-[#38BDF8]/25'
      : 'bg-[#0D6B57]/25 text-[#8EE2CE] border-[#2C967E]/35';

  const avatarRing =
    roleTone === 'gold'
      ? 'from-[#DFB457] to-[#9E7524] text-[#0B1726]'
      : 'from-[#169177] to-[#0B5242] text-white';

  const renderPanelContent = (isCompact: boolean, isMobileDrawer: boolean) => (
    <div className="h-full flex flex-col bg-gradient-to-b from-[#0C1D2E] via-[#0B1826] to-[#0A2221] text-white relative border-r border-[#CBD5E1]/10">
      {/* Subtle ambient top sheen */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-44 bg-gradient-to-b from-[#163653]/55 to-transparent pointer-events-none"
      />

      {/* Brand header */}
      <div className={`relative z-10 px-4 pt-5 pb-4 border-b border-white/10 ${isCompact ? 'flex flex-col items-center gap-3' : ''}`}>
        <div className={`flex items-center ${isCompact ? 'justify-center' : 'justify-between gap-2'}`}>
          <button
            type="button"
            onClick={onBackToHome}
            className="cursor-pointer flex items-center min-w-0"
            aria-label="EDR GROUPS PVT LTD Home"
            title="Return to public website"
          >
            {isCompact ? (
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0F2438] to-[#0D6B57] border border-[#E8C675]/55 flex items-center justify-center font-display font-bold text-sm text-[#F6DE9F] shadow-inner">
                E
              </div>
            ) : (
              <EdrLogo variant="dark" compact />
            )}
          </button>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
              title={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-[#CBD5E1] hover:text-white transition-colors cursor-pointer shrink-0 ${
                isCompact ? 'absolute -right-3.5 top-7 bg-[#13293F] border-[#CBD5E1]/25 shadow-lg' : ''
              }`}
            >
              {isCompact ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        {/* Role status chip */}
        {!isCompact ? (
          <div className="mt-3.5 flex items-center justify-between gap-2">
            <div className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${roleChipBg}`}>
              {roleIcon}
              <span className="truncate">{roleLabel}</span>
            </div>
            {roleSubLabel && (
              <span className={`text-[10px] font-mono-num font-medium truncate ${roleAccentText}`}>
                {roleSubLabel}
              </span>
            )}
          </div>
        ) : (
          <div
            title={`${roleLabel}${roleSubLabel ? ` · ${roleSubLabel}` : ''}`}
            className={`w-9 h-9 rounded-lg border flex items-center justify-center ${roleChipBg}`}
          >
            {roleIcon}
          </div>
        )}

        {/* Quick Search / Jump (when expanded) */}
        {!isCompact && (
          <div className="mt-3 relative">
            <Search className="w-3.5 h-3.5 text-[#7F9A94] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Quick jump menu..."
              className="w-full pl-8 pr-7 py-2 text-xs rounded-lg bg-white/[0.06] border border-white/10 text-white placeholder:text-[#7F9A94] focus:bg-white/[0.1] focus:border-[#C49A3F]/60 focus:outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9DB4AE] hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Grouped Navigation */}
      <nav className="relative z-10 flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groupedItems.length === 0 ? (
          <p className="text-xs text-[#8BA39E] text-center py-6 px-2">No menu item matches "{searchQuery}".</p>
        ) : (
          groupedItems.map(([groupName, groupItems]) => (
            <div key={groupName} className="space-y-1">
              {!isCompact && (
                <p className="px-3 mb-2 text-[10px] font-semibold tracking-[0.14em] uppercase text-[#7B9790]">
                  {groupName}
                </p>
              )}
              {groupItems.map((item) => {
                const isActive = activeId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      if (isMobileDrawer) onCloseMobile();
                    }}
                    aria-label={item.label}
                    className={`group relative w-full flex items-center ${
                      isCompact ? 'justify-center px-2 py-2.5' : 'justify-between gap-2.5 px-3 py-2.5'
                    } rounded-xl text-sm font-medium border transition-all duration-200 ease-out cursor-pointer text-left will-change-transform ${
                      isActive
                        ? 'bg-gradient-to-r from-[#0F2438] via-[#0D5B4B] to-[#0D6B57] text-white border-[#C9A24B]/45 shadow-[0_10px_24px_-8px_rgba(13,107,87,0.85)]'
                        : `text-[#CBD5E1] border-transparent hover:bg-white/[0.09] hover:text-white hover:border-[#E8C675]/30 hover:shadow-[0_8px_18px_-10px_rgba(232,198,117,0.45)] ${
                            isCompact ? 'hover:scale-105' : 'hover:translate-x-1 hover:scale-[1.015]'
                          }`
                    }`}
                  >
                    <span className={`inline-flex items-center min-w-0 ${isCompact ? '' : 'gap-3'}`}>
                      <span
                        className={`shrink-0 transition-transform duration-200 ease-out group-hover:scale-115 ${
                          isActive ? 'text-[#F6DC97]' : 'text-[#89A8A1] group-hover:text-[#F0D284]'
                        }`}
                      >
                        {item.icon}
                      </span>
                      {!isCompact && (
                        <span className="truncate">{item.label}</span>
                      )}
                    </span>

                    {!isCompact && item.badge ? (
                      <span className="font-mono-num text-[11px] font-semibold bg-[#DFB457] text-[#0B1726] px-2 py-0.5 rounded-full shrink-0 transition-transform duration-200 group-hover:scale-105">
                        {item.badge}
                      </span>
                    ) : null}

                    {isCompact && item.badge ? (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#DFB457] ring-2 ring-[#0C1D2E]" />
                    ) : null}

                    {isCompact && (
                      <span className="pointer-events-none opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 absolute left-full ml-3 z-50 px-3 py-1.5 rounded-lg bg-[#0C1D2E] border border-[#E8C675]/45 text-xs font-semibold text-white whitespace-nowrap shadow-xl flex items-center gap-2">
                        <span>{item.label}</span>
                        {item.badge ? (
                          <span className="font-mono-num text-[10px] font-bold bg-[#DFB457] text-[#0B1726] px-1.5 py-0.5 rounded-full">
                            {item.badge}
                          </span>
                        ) : null}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))
        )}
      </nav>

      {/* Bottom Utility + Profile Card */}
      <div className="relative z-10 p-3 border-t border-white/10 space-y-2.5">
        {!isCompact && (
          <div className="flex items-center justify-between gap-2 px-2">
            <button
              type="button"
              onClick={onBackToHome}
              className="inline-flex items-center gap-1.5 text-[11px] text-[#A8BFBA] hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Public Site
            </button>
            <a
              href="tel:+919160232405"
              className="inline-flex items-center gap-1 text-[11px] font-mono-num text-[#E8C675] hover:underline"
              title="Tirupathi Advisory Desk"
            >
              <Phone className="w-3 h-3" />
              9160232405
            </a>
          </div>
        )}

        <div
          className={`rounded-xl bg-white/[0.05] border border-white/10 ${
            isCompact ? 'p-2 flex flex-col items-center gap-2' : 'p-3'
          }`}
        >
          <div className={`flex items-center ${isCompact ? 'justify-center' : 'gap-2.5'}`}>
            <div
              className={`w-9 h-9 rounded-xl bg-gradient-to-br ${avatarRing} flex items-center justify-center text-xs font-bold shrink-0 shadow-sm`}
            >
              {getInitials(userName)}
            </div>
            {!isCompact && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate">{userName}</p>
                <p className="text-[11px] text-[#9EB5AF] font-mono-num truncate">{userMeta}</p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onSignOut}
            title="Sign Out"
            className={`mt-2.5 w-full inline-flex items-center justify-center gap-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              isCompact
                ? 'p-1.5 text-[#B6CBC6] hover:text-white hover:bg-white/10'
                : 'py-2 bg-white/[0.06] hover:bg-white/[0.14] text-[#D7E4E1] hover:text-white'
            }`}
          >
            <LogOut className="w-3.5 h-3.5" />
            {!isCompact && <span>Sign Out</span>}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Rail */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-[width] duration-200 ease-out z-30 ${
          collapsed ? 'w-[78px]' : 'w-[272px]'
        }`}
      >
        {renderPanelContent(collapsed, false)}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#071321]/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[280px] max-w-[85vw] h-full shadow-2xl">
            {renderPanelContent(false, true)}
          </aside>
        </div>
      )}
    </>
  );
}
