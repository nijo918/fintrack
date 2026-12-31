'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useTheme } from '@/lib/session';
import type { UserProfile } from '@/lib/types';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z' },
  { href: '/analysis', label: 'Analysis', icon: 'M4 19V5M10 19v-8M16 19V8M22 19v-4' },
  { href: '/transactions', label: 'Activity', icon: 'M7 7h13l-4-4M17 17H4l4 4' },
  { href: '/budgets', label: 'Budgets', icon: 'M12 3a9 9 0 1 0 9 9h-9z' },
  { href: '/wallets', label: 'Wallets', icon: 'M3 7h18v12H3zM3 7l13-3v3M16 13h2' },
];

function formatTodayLabel(): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

interface AppShellProps {
  title: string;
  subtitle?: string;
  user?: UserProfile | null;
  period?: string;
  onPeriodChange?: (next: string) => void;
  hideBalances?: boolean;
  onTogglePrivacy?: () => void;
  onQuickAdd?: () => void;
  onLogout?: () => void;
  actions?: ReactNode;
  banner?: { kind: 'error' | 'success'; text: string } | null;
  children: ReactNode;
}

function RailIcon({ path }: { path: string }) {
  return (
    <svg
      className="h-5 w-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

export function AppShell({
  title,
  subtitle,
  user,
  period,
  onPeriodChange,
  hideBalances,
  onTogglePrivacy,
  onQuickAdd,
  onLogout,
  actions,
  banner,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [todayLabel, setTodayLabel] = useState<string>('');

  useEffect(() => {
    setTodayLabel(formatTodayLabel());
  }, []);

  return (
    <div className="min-h-screen md:grid md:grid-cols-[92px_minmax(0,1fr)]">
      {/* Desktop vertical rail */}
      <aside
        aria-label="Main navigation"
        className="hidden md:flex sticky top-0 h-screen flex-col items-center gap-2 border-r border-[var(--line)] bg-[var(--panel-solid)]/80 px-3 py-5 backdrop-blur-xl"
      >
        <Link
          href="/"
          aria-label="FinTrack Home"
          className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl text-xl font-bold text-white shadow-[0_0_28px_rgba(99,102,241,.7)]"
          style={{ background: 'var(--logo-grad)' }}
        >
          F
        </Link>

        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`flex h-[62px] w-[70px] flex-col items-center justify-center gap-1 rounded-[18px] text-[11px] transition ${
                active
                  ? 'text-white font-medium shadow-[inset_0_0_0_1px_var(--line)]'
                  : 'text-[var(--mute)] hover:bg-[rgba(139,92,246,.14)] hover:text-[var(--ink)]'
              }`}
              style={
                active
                  ? {
                      background:
                        'linear-gradient(135deg, rgba(59,130,246,.45), rgba(139,92,246,.45))',
                    }
                  : undefined
              }
            >
              <RailIcon path={item.icon} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </aside>

      {/* Main Column */}
      <div className="mx-auto w-full max-w-[1240px] px-4 py-6 pb-24 md:px-7 md:py-7 md:pb-10 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-[26px] font-bold tracking-tight leading-tight">{title}</h1>
            <p className="text-sm text-[var(--mute)]">
              {subtitle ??
                (user?.fullName
                  ? todayLabel
                    ? `${user.fullName} · ${todayLabel}`
                    : user.fullName
                  : todayLabel)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {period !== undefined && onPeriodChange ? (
              <input
                type="month"
                aria-label="Billing period"
                value={period}
                onChange={(e) => onPeriodChange(e.target.value)}
                className="ft-ghost h-[46px] px-3 text-xs font-medium"
              />
            ) : null}

            {onTogglePrivacy ? (
              <button
                type="button"
                aria-pressed={Boolean(hideBalances)}
                aria-label={hideBalances ? 'Show balances' : 'Hide balances'}
                onClick={onTogglePrivacy}
                className="ft-ghost flex h-[46px] w-[46px] items-center justify-center"
                title={hideBalances ? 'Show balances' : 'Hide balances'}
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
                  <circle cx="12" cy="12" r="3" />
                  {hideBalances ? <path d="M4 4l16 16" /> : null}
                </svg>
              </button>
            ) : null}

            <button
              type="button"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              onClick={toggleTheme}
              className="ft-ghost flex h-[46px] w-[46px] items-center justify-center text-sm font-semibold"
            >
              {theme === 'dark' ? '☀' : '☾'}
            </button>

            {actions}

            {onQuickAdd ? (
              <button
                type="button"
                aria-label="Add transaction"
                onClick={onQuickAdd}
                className="ft-btn flex h-[46px] w-[46px] items-center justify-center"
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
            ) : null}

            {onLogout ? (
              <button
                type="button"
                onClick={onLogout}
                className="ft-ghost h-[46px] px-4 text-xs font-semibold"
              >
                Sign out
              </button>
            ) : null}
          </div>
        </header>

        {banner ? (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-2xl border px-4 py-3 text-sm ${
              banner.kind === 'error'
                ? 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                : 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
            }`}
          >
            {banner.text}
          </div>
        ) : null}

        <div className="space-y-5">{children}</div>
      </div>

      {/* Mobile bottom bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-40 flex md:hidden items-center justify-around border-t border-[var(--line)] bg-[var(--panel-solid)]/90 px-1.5 py-1.5 backdrop-blur-xl"
      >
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`flex h-[54px] flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl text-[10px] ${
                active
                  ? 'text-white font-medium shadow-[inset_0_0_0_1px_var(--line)]'
                  : 'text-[var(--mute)]'
              }`}
              style={
                active
                  ? {
                      background:
                        'linear-gradient(135deg, rgba(59,130,246,.45), rgba(139,92,246,.45))',
                    }
                  : undefined
              }
            >
              <RailIcon path={item.icon} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}