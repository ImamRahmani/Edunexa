import * as React from 'react';
import {
  BookOpen,
  ClipboardList,
  FileQuestion,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  Layers,
  LogOut,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/auth-context';
import type { UserRole } from '@/lib/auth-api';
import { cn } from '@/lib/utils';

export interface SidebarItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
  ready?: boolean;
}

export const SIDEBAR_ITEMS: SidebarItem[] = [
  { label: 'Ringkasan', to: '/', icon: LayoutDashboard, ready: true },
  { label: 'Program & Mapel', to: '/catalog/programs', icon: Layers, adminOnly: true, ready: true },
  { label: 'Bab / Topik', to: '/catalog/topics', icon: FolderKanban, ready: true },
  { label: 'Video & PDF', to: '/catalog/materials', icon: BookOpen, ready: true },
  { label: 'Bank Soal', to: '/questions', icon: FileQuestion, ready: true },
  { label: 'Paket Latihan', to: '/quiz-packages', icon: ClipboardList, ready: true },
  { label: 'Jadwal Live Class', to: '/live-classes', icon: Video, ready: true },
  { label: 'Manajemen Murid', to: '/users/students', icon: Users, adminOnly: true, ready: true },
  { label: 'Manajemen Tentor', to: '/users/tentors', icon: UserCheck, adminOnly: true, ready: true },
];

/**
 * BR-003 & AC-020: Memfilter menu sidebar secara ketat sesuai peran.
 * Tentor tidak melihat Program & Mapel, Manajemen Murid, maupun Manajemen Tentor.
 */
export function getVisibleSidebarItems(role: UserRole | undefined): SidebarItem[] {
  if (role === 'ADMIN') {
    return SIDEBAR_ITEMS;
  }
  return SIDEBAR_ITEMS.filter((item) => !item.adminOnly);
}

export interface BackofficeLayoutProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function BackofficeLayout({ title, subtitle, actions, children }: BackofficeLayoutProps) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = React.useState(false);

  const visibleItems = React.useMemo(() => getVisibleSidebarItems(user?.role), [user?.role]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden bg-canvas text-text-primary">
      {/* Sidebar tetap 256px (design.md: 240px–260px) */}
      <aside className="fixed inset-y-0 left-0 z-20 flex w-64 flex-col border-r border-border bg-surface">
        <div className="flex h-16 items-center gap-3 border-b border-border px-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary text-white shadow-soft">
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-text-primary">Edunexa Home</p>
            <p className="truncate text-xs text-text-muted">
              {user?.role === 'ADMIN' ? 'Panel Admin' : 'Panel Tentor'}
            </p>
          </div>
        </div>

        <nav aria-label="Navigasi utama" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            if (!item.ready) {
              return (
                <div
                  key={item.to}
                  title="Tersedia pada Milestone berikutnya"
                  className="flex cursor-not-allowed items-center justify-between rounded-control px-3 py-2.5 text-sm font-medium text-text-muted opacity-65"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                    Segera
                  </span>
                </div>
              );
            }

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
                    isActive
                      ? 'bg-brand-50 text-brand-500'
                      : 'text-text-secondary hover:bg-slate-100 hover:text-text-primary',
                  )
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-border p-4">
          {user ? (
            <div className="rounded-control bg-canvas px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-semibold text-text-primary">{user.fullName}</p>
                <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-semibold text-brand-500">
                  {user.role === 'ADMIN' ? 'Admin' : 'Tentor'}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-text-muted">{user.email}</p>
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-2 text-[11px] text-text-muted">
            <span>Zona Waktu: WITA (UTC+8)</span>
          </div>

          <Button
            variant="outline"
            size="sm"
            className="w-full justify-center text-red-700 hover:bg-red-50 hover:text-red-800"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            {loggingOut ? 'Keluar...' : 'Keluar'}
          </Button>
        </div>
      </aside>

      {/* Area konten utama fleksibel */}
      <div className="ml-64 flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-border bg-surface/95 px-8 backdrop-blur-sm">
          <div className="min-w-0">
            <h1 className="truncate text-[22px] font-bold leading-[1.3] text-text-primary">
              {title}
            </h1>
            {subtitle ? <p className="truncate text-xs text-text-secondary">{subtitle}</p> : null}
          </div>
          {actions ? <div className="flex shrink-0 items-center gap-3">{actions}</div> : null}
        </header>

        <main className="min-w-0 flex-1 p-6 xl:p-8">{children}</main>
      </div>
    </div>
  );
}
