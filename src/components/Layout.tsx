import React from 'react';
import {
  Bell,
  BookOpen,
  CheckSquare,
  FileText,
  GraduationCap,
  Home,
  LogOut,
  Moon,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import type { AppPage, Locale, User } from '../types';
import { getT } from '../i18n';

interface LayoutProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  user: User | null;
  onLogout: () => void;
  dark: boolean;
  onToggleDark: () => void;
  locale: Locale;
  onToggleLocale: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  currentPage,
  onNavigate,
  user,
  onLogout,
  dark,
  onToggleDark,
  locale,
  onToggleLocale,
  children,
}) => {
  const t = getT(locale);

  const navItems: Array<{
    page: AppPage;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    adminOnly?: boolean;
  }> = [
    { page: 'dashboard', label: t.nav.dashboard, icon: Home },
    { page: 'curriculum', label: 'Уроки', icon: BookOpen },
    { page: 'tests', label: t.nav.tests, icon: CheckSquare },
    { page: 'exam', label: 'Экзамен', icon: GraduationCap },
    { page: 'search', label: 'Справочник', icon: Search },
    { page: 'assistant', label: 'AI-помощник', icon: Sparkles },
    { page: 'documents', label: t.nav.documents, icon: FileText },
    { page: 'admin', label: t.nav.admin, icon: ShieldCheck, adminOnly: true },
  ];

  const visibleNav = navItems.filter((item) => !item.adminOnly || user?.role === 'admin');
  const mobileNav = visibleNav.slice(0, 5);

  const initials = (user?.full_name || 'A')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 1)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-bg text-ink flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[240px] lg:flex-col lg:fixed lg:inset-y-0 border-r border-line bg-surface z-30">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="flex items-center gap-3 px-5 py-6 text-left"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-ink/80 bg-surface-2 text-ink">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2">
              <rect x="4" y="4" width="16" height="16" rx="2" />
              <path d="M5 19L19 5" />
            </svg>
          </div>
          <div>
            <div className="text-sm font-bold tracking-wide text-ink">{t.appName}</div>
            <div className="text-[11px] text-muted">{t.subtitle}</div>
          </div>
        </button>

        <nav className="flex-1 px-3 py-2 space-y-1.5 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active =
              currentPage === item.page || (item.page === 'curriculum' && currentPage === 'lesson');
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => onNavigate(item.page)}
                className={`relative w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? 'bg-gradient-to-r from-accent/20 via-accent/10 to-transparent text-ink'
                    : 'text-muted hover:bg-surface-2 hover:text-ink'
                }`}
              >
                {active && (
                  <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-accent" />
                )}
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-accent' : ''}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-4 space-y-4">
          {/* Theme toggle pill */}
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center rounded-full border border-line bg-surface-2 p-1">
              <button
                type="button"
                onClick={() => dark && onToggleDark()}
                className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                  !dark ? 'bg-surface text-amber-500 shadow-sm' : 'text-muted hover:text-ink'
                }`}
                aria-label="Светлая тема"
              >
                <Sun className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => !dark && onToggleDark()}
                className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                  dark ? 'bg-surface text-amber-300 shadow-sm' : 'text-muted hover:text-ink'
                }`}
                aria-label="Тёмная тема"
              >
                <Moon className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={onToggleLocale}
              className="rounded-full border border-line bg-surface-2 px-3 py-1.5 text-[11px] font-semibold uppercase text-muted hover:text-ink"
            >
              {locale}
            </button>
          </div>

          <div className="rounded-xl border border-line bg-gradient-to-br from-accent/15 via-surface-2 to-surface p-3.5 space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-accent">
              <Sparkles className="h-3.5 w-3.5" />
              ЕНТ 2026 • KZ
            </div>
            <p className="text-xs text-ink font-medium leading-snug">
              Готовься к ЕНТ системно и без воды!
            </p>
          </div>

          <div className="text-[11px] text-muted text-center">
            v1.0.0 • Made with <span className="text-danger">♥</span> in KZ
          </div>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 lg:pl-[240px] flex flex-col min-h-screen">
        {/* Desktop Top Header */}
        <header className="hidden lg:flex items-center justify-between gap-4 border-b border-line bg-surface/80 backdrop-blur px-8 py-3.5 sticky top-0 z-20">
          <button
            type="button"
            onClick={() => onNavigate('search')}
            className="flex w-full max-w-md items-center justify-between rounded-full border border-line bg-surface-2 px-4 py-2 text-xs text-muted hover:border-accent/50 transition-colors"
          >
            <span className="flex items-center gap-2">
              <Search className="h-4 w-4" />
              Поиск по темам, терминам, формулам...
            </span>
            <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] font-mono text-muted">
              Ctrl + K
            </kbd>
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="relative rounded-full border border-line bg-surface-2 p-2 text-muted hover:text-ink"
              title="Учебники и статус анализа"
            >
              <Bell className="h-4 w-4" />
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-danger" />
            </button>

            {user && user.role === 'admin' ? (
              <div className="flex items-center gap-2 rounded-full border border-line bg-surface-2 pl-1.5 pr-3 py-1">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-surface text-xs font-bold text-ink border border-line">
                  {initials}
                </div>
                <span className="text-xs font-medium text-ink max-w-[120px] truncate">
                  {user.full_name}
                </span>
                <button
                  type="button"
                  onClick={onLogout}
                  className="ml-1 text-muted hover:text-danger"
                  title={t.nav.logout}
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-full border border-line bg-surface-2 pl-1.5 pr-3.5 py-1">
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-accent/15 text-xs font-bold text-accent">
                  У
                </div>
                <span className="text-xs font-medium text-ink">
                  {user?.full_name || 'Ученик ЕНТ'}
                </span>
              </div>
            )}
          </div>
        </header>

        {/* Mobile Top Header */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between border-b border-line bg-surface/95 backdrop-blur px-4 py-3">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-2"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-ink/70 bg-surface-2 text-ink">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2">
                <rect x="4" y="4" width="16" height="16" rx="2" />
                <path d="M5 19L19 5" />
              </svg>
            </div>
            <span className="text-sm font-bold tracking-tight">{t.appName}</span>
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleDark}
              className="rounded-full border border-line bg-surface-2 p-1.5 text-muted"
              aria-label="Тема"
            >
              {dark ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 pb-24 lg:pb-10">
          <div className="mx-auto max-w-[1280px] px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
            {children}
          </div>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-line bg-surface/95 backdrop-blur safe-bottom">
          <div className="grid grid-cols-5">
            {mobileNav.map((item) => {
              const Icon = item.icon;
              const active =
                currentPage === item.page || (item.page === 'curriculum' && currentPage === 'lesson');
              return (
                <button
                  key={item.page}
                  type="button"
                  onClick={() => onNavigate(item.page)}
                  className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-medium transition-colors ${
                    active ? 'text-accent' : 'text-muted'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                  <span className="truncate max-w-full px-1">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
};
