import * as React from 'react';
import {
  BookOpen,
  ClipboardList,
  FileQuestion,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  Layers,
  UserCheck,
  Users,
  Video,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/utils';

interface SidebarItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
  ready?: boolean;
}

const SIDEBAR_ITEMS: SidebarItem[] = [
  { label: 'Ringkasan', to: '/', icon: LayoutDashboard, ready: true },
  { label: 'Program & Mapel', to: '/catalog/programs', icon: Layers, adminOnly: true },
  { label: 'Bab / Topik', to: '/catalog/topics', icon: FolderKanban },
  { label: 'Video & PDF', to: '/catalog/materials', icon: BookOpen },
  { label: 'Bank Soal', to: '/questions', icon: FileQuestion },
  { label: 'Paket Latihan', to: '/quiz-packages', icon: ClipboardList },
  { label: 'Jadwal Live Class', to: '/live-classes', icon: Video },
  { label: 'Manajemen Murid', to: '/users/students', icon: Users, adminOnly: true },
  { label: 'Manajemen Tentor', to: '/users/tentors', icon: UserCheck, adminOnly: true },
];

export interface BackofficeLayoutProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function BackofficeLayout({ title, subtitle, actions, children }: BackofficeLayoutProps) {
  return (
    <div className="flex min-h-screen w-full bg-canvas text-text-primary">
      {/* Sidebar tetap 256px (design.md: 240px–260px) */}
      <aside className="fixed inset-y-0 left-0 z-20 flex w-64 flex-col border-r border-border bg-surface">
        <div className="flex h-16 items-center gap-3 border-b border-border px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-control bg-primary text-white shadow-soft">
            <GraduationCap className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-text-primary">Edunexa Home</p>
            <p className="truncate text-xs text-text-muted">Panel Pengelola</p>
          </div>
        </div>

        <nav aria-label="Navigasi utama" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {SIDEBAR_ITEMS.map((item) => {
            const Icon = item.icon;
            if (!item.ready) {
              return (
                <div
                  key={item.to}
                  title="Akan diaktifkan pada Milestone berikutnya"
                  className="flex cursor-not-allowed items-center justify-between rounded-control px-3 py-2.5 text-sm font-medium text-text-muted opacity-70"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.adminOnly ? (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                      Admin
                    </span>
                  ) : null}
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
                    'flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-semibold transition-colors',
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

        <div className="border-t border-border p-4">
          <div className="rounded-control bg-canvas px-3 py-2.5 text-xs text-text-secondary">
            <p className="font-semibold text-text-primary">Zona Waktu: WITA</p>
            <p className="mt-0.5 text-text-muted">Acuan jadwal & kuota (UTC+8)</p>
          </div>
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
