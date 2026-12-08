import { APP_NAME, APP_TAGLINE } from '@shared/index';
import { ChevronLeft, ChevronRight, Keyboard } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { NAV_ITEMS } from './navigation';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

export function Sidebar({ collapsed, onToggleCollapse }: SidebarProps) {
  return (
    <aside
      aria-label="Primary Navigation"
      className={`shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col transition-all duration-200 ${
        collapsed ? 'w-[76px]' : 'w-[248px]'
      }`}
    >
      <div className="h-16 px-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-primary)] text-white shadow-sm">
            <Keyboard className="w-5 h-5" aria-hidden="true" />
          </div>
          {!collapsed ? (
            <div className="min-w-0">
              <p className="text-sm font-bold text-[var(--text-primary)] truncate leading-tight">
                {APP_NAME}
              </p>
              <p className="text-[11px] font-medium text-[var(--accent-primary)] truncate">
                {APP_TAGLINE}
              </p>
            </div>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-sm font-medium transition-colors ${
                  collapsed ? 'justify-center px-2' : ''
                } ${
                  isActive
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              {!collapsed ? <span className="truncate">{item.label}</span> : null}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-[var(--border-subtle)]">
        {!collapsed ? (
          <div className="rounded-[var(--radius-md)] bg-[var(--bg-elevated)] px-3 py-2.5 text-xs text-[var(--text-secondary)]">
            <p className="font-semibold text-[var(--text-primary)]">Desktop Edition</p>
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">Windows &amp; macOS only</p>
          </div>
        ) : (
          <div
            title="Desktop Edition"
            className="flex h-9 items-center justify-center rounded-[var(--radius-md)] bg-[var(--bg-elevated)] text-[11px] font-bold text-[var(--text-secondary)]"
          >
            PC
          </div>
        )}
      </div>
    </aside>
  );
}
