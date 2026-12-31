'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';
import { UpcomingBillsCard } from '@/components/UpcomingBillsCard';
import { formatMoney, usePrivacyMode, useSession } from '@/lib/session';
import type {
  Account,
  AuthResponse,
  BudgetItem,
  Category,
  Currency,
  DashboardSummary,
  TransactionItem,
  TransactionType,
} from '@/lib/types';

function suggestCategoryId(description: string, categories: Category[], type: TransactionType) {
  const q = description.toLowerCase();
  if (!q.trim()) return '';
  const matchers: [RegExp, string[]][] = [
    [/kombi|zupco|bus|fuel|taxi|indrive|transport/, ['transport', 'commute', 'fuel']],
    [/airtime|data|econet|netone|telecel|wifi|bundle/, ['airtime', 'data', 'internet', 'utilities']],
    [/zesa|power|electric|water|rent|rates/, ['utilities', 'rent', 'housing', 'bills']],
    [/food|lunch|sadza|chicken|grocer|ok|tm|spar|pick/, ['food', 'groceries', 'dining']],
    [/tuition|fees|books|exam|campus|school/, ['education', 'fees', 'tuition']],
  ];
  const pool = categories.filter((c) => c.type === type);
  for (const [regex, keywords] of matchers) {
    if (regex.test(q)) {
      const hit = pool.find((c) => keywords.some((k) => c.name.toLowerCase().includes(k)));
      if (hit) return hit.id;
    }
  }
  return '';
}

const CARD_GRADS = [
  'linear-gradient(125deg, #1d4ed8, #4f46e5)',
  'linear-gradient(125deg, #6d28d9, #be185d)',
  'linear-gradient(125deg, #0e7490, #1e40af)',
];

export default function HomePage() {
  const { token, user, hydrated, saveSession, clearSession } = useSession();
  const { hidden: hideBalances, toggle: togglePrivacy } = usePrivacyMode();

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('tinashe@example.com');
  const [password, setPassword] = useState('Password123!');

  const [period, setPeriod] = useState('2026-12');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [range, setRange] = useState<1 | 6>(6);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [deckOrder, setDeckOrder] = useState<number[]>([0, 1, 2]);

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);

  // Quick-add dialog state
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [txType, setTxType] = useState<TransactionType>('EXPENSE');
  const [txAccountId, setTxAccountId] = useState('');
  const [txCategoryId, setTxCategoryId] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txDescription, setTxDescription] = useState('');
  const [savingTx, setSavingTx] = useState(false);

  const loadDashboard = useCallback(
    async (activeToken: string, activePeriod: string) => {
      const onUnauthorized = () => {
        setSummary(null);
        setTransactions([]);
        clearSession();
      };
      const [sumData, txData, accData, budData, catData] = await Promise.all([
        apiFetch<DashboardSummary>(`/dashboard/summary?period=${encodeURIComponent(activePeriod)}`, {
          token: activeToken,
          onUnauthorized,
        }),
        apiFetch<TransactionItem[]>('/transactions', { token: activeToken, onUnauthorized }),
        apiFetch<Account[]>('/accounts', { token: activeToken, onUnauthorized }),
        apiFetch<BudgetItem[]>(`/budgets?period=${encodeURIComponent(activePeriod)}`, {
          token: activeToken,
          onUnauthorized,
        }),
        apiFetch<Category[]>('/categories', { token: activeToken, onUnauthorized }),
      ]);
      setSummary(sumData);
      setTransactions(txData);
      setAccounts(accData);
      setBudgets(budData);
      setCategories(catData);
      setTxAccountId((prev) => prev || accData[0]?.id || '');
    },
    [clearSession],
  );

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    loadDashboard(token, period)
      .catch((err: Error) => setBanner({ kind: 'error', text: err.message }))
      .finally(() => setLoading(false));
  }, [token, period, loadDashboard]);

  async function handleAuth(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setBanner(null);
    try {
      const endpoint = authMode === 'login' ? '/auth/login' : '/auth/register';
      const payload = authMode === 'login' ? { email, password } : { fullName, email, password };
      const res = await apiFetch<AuthResponse>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      saveSession(res.accessToken, res.user);
    } catch (err) {
      setBanner({ kind: 'error', text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickAdd(e: FormEvent) {
    e.preventDefault();
    if (!token || !txAccountId) return;
    const acc = accounts.find((a) => a.id === txAccountId);
    if (!acc) return;
    setSavingTx(true);
    setBanner(null);
    try {
      await apiFetch('/transactions', {
        method: 'POST',
        token,
        onUnauthorized: clearSession,
        body: JSON.stringify({
          accountId: txAccountId,
          categoryId: txCategoryId || undefined,
          type: txType,
          amount: Number(txAmount),
          currency: acc.currency,
          description: txDescription.trim() || undefined,
          date: new Date().toISOString(),
          clientId: crypto.randomUUID(),
        }),
      });
      setTxAmount('');
      setTxDescription('');
      setTxCategoryId('');
      setShowQuickAdd(false);
      setBanner({ kind: 'success', text: 'Transaction saved and balances updated.' });
      await loadDashboard(token, period);
    } catch (err) {
      setBanner({ kind: 'error', text: (err as Error).message });
    } finally {
      setSavingTx(false);
    }
  }

  const flow = summary?.cashFlow[currency] ?? { income: 0, expense: 0, net: 0 };
  const savingsRate =
    flow.income > 0 ? Math.max(0, Math.round(((flow.income - flow.expense) / flow.income) * 100)) : 0;

  const series = useMemo(() => {
    const curTx = transactions
      .filter((t) => t.currency === currency)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));

    if (range === 1) {
      const periodTx = curTx.filter((t) => t.date.slice(0, 7) === period);
      if (!periodTx.length) {
        return [{ label: period, v: summary?.balances[currency] ?? 0 }];
      }
      let running = 0;
      return periodTx.map((t) => {
        running += t.type === 'INCOME' ? Number(t.amount) : -Number(t.amount);
        return { label: t.date.slice(5, 10), v: running };
      });
    }

    const byMonth = new Map<string, number>();
    for (const t of curTx) {
      const m = t.date.slice(0, 7);
      const delta = t.type === 'INCOME' ? Number(t.amount) : -Number(t.amount);
      byMonth.set(m, (byMonth.get(m) ?? 0) + delta);
    }
    const entries = [...byMonth.entries()].slice(-6);
    if (!entries.length) {
      return [{ label: period, v: summary?.balances[currency] ?? 0 }];
    }
    let running = 0;
    return entries.map(([label, delta]) => {
      running += delta;
      return { label, v: running };
    });
  }, [transactions, currency, range, period, summary]);

  const chartGeometry = useMemo(() => {
    const vals = series.map((p) => p.v);
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const pad = (hi - lo) * 0.15 || 10;
    const pts = series.map((p, i) => {
      const x = series.length === 1 ? 300 : (i / (series.length - 1)) * 600;
      const y = 230 - ((p.v - lo + pad) / (hi - lo + 2 * pad)) * 220;
      return { x, y, label: p.label, v: p.v };
    });
    let lineD = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const mx = (a.x + b.x) / 2;
      lineD += ` C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`;
    }
    const areaD = `${lineD} L 600 250 L 0 250 Z`;
    return { pts, lineD, areaD };
  }, [series]);

  const currencyAccounts = useMemo(
    () => accounts.filter((a) => a.currency === currency),
    [accounts, currency],
  );

  const visibleDeck = useMemo(() => {
    const slice = currencyAccounts.slice(0, 3);
    if (!slice.length) return [];
    const order = deckOrder.filter((i) => i < slice.length);
    for (let i = 0; i < slice.length; i++) {
      if (!order.includes(i)) order.push(i);
    }
    return order.map((idx, pos) => ({ acc: slice[idx], idx, pos }));
  }, [currencyAccounts, deckOrder]);

  const currencyBudgets = useMemo(
    () => budgets.filter((b) => b.currency === currency).slice(0, 4),
    [budgets, currency],
  );

  const budgetsRemaining = useMemo(
    () => currencyBudgets.reduce((sum, b) => sum + b.remaining, 0),
    [currencyBudgets],
  );

  const recentFiltered = useMemo(
    () => transactions.filter((t) => t.currency === currency).slice(0, 5),
    [transactions, currency],
  );

  if (!hydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-[var(--mute)]">
        Loading workspace...
      </div>
    );
  }

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <form
          onSubmit={handleAuth}
          className="ft-panel w-full max-w-md p-8 space-y-5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-[var(--cyan)]">
              FinTrack
            </span>
            <div className="inline-flex rounded-2xl bg-black/30 p-1 text-xs">
              {(['login', 'register'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setAuthMode(m);
                    setBanner(null);
                  }}
                  className={`h-9 rounded-xl px-3.5 font-medium transition ${
                    authMode === m ? 'ft-btn' : 'text-[var(--mute)]'
                  }`}
                >
                  {m === 'login' ? 'Sign in' : 'Register'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h1 className="text-2xl font-bold">
              {authMode === 'login' ? 'Welcome back' : 'Create your account'}
            </h1>
            <p className="text-sm text-[var(--mute)] mt-1">
              USD and ZWG wallets, EcoCash, OneMoney, InnBucks, budgets &amp; goals.
            </p>
          </div>

          {banner ? (
            <div className="rounded-2xl border border-rose-400/40 bg-rose-500/15 px-3 py-2 text-sm text-rose-200">
              {banner.text}
            </div>
          ) : null}

          {authMode === 'register' ? (
            <label className="flex flex-col gap-1.5 text-xs text-[var(--mute)]">
              Full name
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="h-12 rounded-[14px] border border-[#5a63a8] bg-[#080b22] px-3.5 text-sm text-[var(--ink)]"
              />
            </label>
          ) : null}

          <label className="flex flex-col gap-1.5 text-xs text-[var(--mute)]">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-12 rounded-[14px] border border-[#5a63a8] bg-[#080b22] px-3.5 text-sm text-[var(--ink)]"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs text-[var(--mute)]">
            Password
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 rounded-[14px] border border-[#5a63a8] bg-[#080b22] px-3.5 text-sm text-[var(--ink)]"
            />
          </label>

          <button type="submit" disabled={loading} className="ft-btn h-12 w-full text-sm">
            {loading ? 'Please wait...' : authMode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>
      </div>
    );
  }

  const activePoint = hoverIdx !== null ? chartGeometry.pts[hoverIdx] : null;
  const primaryGoal = summary?.savingsGoals[0];

  return (
    <AppShell
      title="Welcome back"
      user={user}
      period={period}
      onPeriodChange={setPeriod}
      hideBalances={hideBalances}
      onTogglePrivacy={togglePrivacy}
      onQuickAdd={() => setShowQuickAdd(true)}
      onLogout={() => {
        setSummary(null);
        setTransactions([]);
        clearSession();
      }}
      banner={banner}
    >
      <div className="grid gap-[22px] lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] items-start">
        {/* Left column */}
        <div className="space-y-[22px] min-w-0">
          <section className="ft-panel p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm text-[var(--mute)]">Total balance</span>
              <div className="flex items-center gap-2">
                <div className="flex gap-1 rounded-2xl bg-black/30 p-1" role="group" aria-label="Currency">
                  {(['USD', 'ZWG'] as const).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setCurrency(cur)}
                      className={`h-9 min-w-[52px] rounded-xl text-xs font-medium transition ${
                        currency === cur ? 'ft-btn shadow-none' : 'text-[var(--mute)]'
                      }`}
                    >
                      {cur}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1 rounded-2xl bg-black/30 p-1" role="group" aria-label="Chart range">
                  {([1, 6] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={range === r}
                      onClick={() => setRange(r)}
                      className={`h-9 min-w-[48px] rounded-xl text-xs font-medium transition ${
                        range === r ? 'ft-btn shadow-none' : 'text-[var(--mute)]'
                      }`}
                    >
                      {r}M
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="ft-balance-grad mt-2 text-[clamp(40px,7vw,78px)] font-bold tracking-[-0.04em] leading-[1.08] tabular-nums">
              {summary ? formatMoney(summary.balances[currency], currency, hideBalances) : '—'}
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2.5">
              <span className="inline-block rounded-[20px] bg-emerald-400/15 px-3 py-1 text-xs font-medium text-emerald-300 tabular-nums">
                {flow.net >= 0 ? 'Net +' : 'Net '}
                {formatMoney(flow.net, currency, hideBalances)} in {period}
              </span>
              <span className="text-xs text-[var(--mute)] tabular-nums">
                Savings rate: {savingsRate}%
              </span>
            </div>

            {/* Smooth SVG Area Chart */}
            <div className="relative mt-4">
              <svg
                viewBox="0 0 600 250"
                preserveAspectRatio="none"
                className="h-[230px] w-full overflow-visible"
                role="img"
                aria-label="Balance trend over time"
                onMouseLeave={() => setHoverIdx(null)}
              >
                <defs>
                  <linearGradient id="ftLineGrad" x1="0" x2="1">
                    <stop offset="0%" stopColor="#22D3EE" />
                    <stop offset="50%" stopColor="#3B82F6" />
                    <stop offset="100%" stopColor="#A855F7" />
                  </linearGradient>
                  <linearGradient id="ftAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#6366F1" stopOpacity="0.55" />
                    <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={chartGeometry.areaD} fill="url(#ftAreaGrad)" />
                <path
                  d={chartGeometry.lineD}
                  fill="none"
                  stroke="url(#ftLineGrad)"
                  strokeWidth="4"
                  vectorEffect="non-scaling-stroke"
                  style={{ filter: 'drop-shadow(0 0 10px #6366F1)' }}
                />
                {chartGeometry.pts.map((p, idx) => (
                  <circle
                    key={`${p.label}-${idx}`}
                    cx={p.x}
                    cy={p.y}
                    r={hoverIdx === idx ? 7 : 5}
                    fill={hoverIdx === idx ? '#fff' : '#22D3EE'}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoverIdx(idx)}
                  />
                ))}
              </svg>

              {activePoint ? (
                <div
                  className="pointer-events-none absolute top-2 right-2 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-[#0b1030] shadow-lg tabular-nums"
                >
                  {activePoint.label}: {formatMoney(activePoint.v, currency, hideBalances)}
                </div>
              ) : null}

              <div className="mt-2 flex justify-between text-xs text-[var(--mute)] tabular-nums">
                {series.map((p, i) => (
                  <span key={`${p.label}-${i}`}>{p.label}</span>
                ))}
              </div>
            </div>
          </section>

          {/* Flow Row */}
          <div className="grid grid-cols-2 gap-3.5">
            <section className="ft-panel p-5">
              <span className="text-sm text-[var(--mute)]">Money in, {period}</span>
              <b className="mt-1.5 block text-[clamp(20px,4vw,26px)] font-bold text-emerald-300 tabular-nums">
                {formatMoney(flow.income, currency, hideBalances)}
              </b>
            </section>
            <section className="ft-panel p-5">
              <span className="text-sm text-[var(--mute)]">Money out, {period}</span>
              <b className="mt-1.5 block text-[clamp(20px,4vw,26px)] font-bold text-pink-300 tabular-nums">
                {formatMoney(flow.expense, currency, hideBalances)}
              </b>
            </section>
          </div>

          {/* Latest Activity */}
          <section className="ft-panel p-6">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-[17px] font-medium">Latest activity</h2>
              <Link href="/transactions" className="text-xs font-medium text-[var(--cyan)] hover:underline">
                See all
              </Link>
            </div>
            {loading && !summary ? (
              <div className="h-28 rounded-2xl bg-black/20 animate-pulse" />
            ) : recentFiltered.length === 0 ? (
              <p className="py-6 text-sm text-[var(--mute)]">
                No {currency} transactions recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-[var(--line)]">
                {recentFiltered.map((tx) => (
                  <div key={tx.id} className="flex items-center gap-3.5 py-3">
                    <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[14px] bg-violet-500/20 font-bold text-violet-300">
                      {(tx.category?.name || tx.type)[0]}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {tx.description || tx.category?.name || tx.type}
                      </p>
                      <small className="block text-xs text-[var(--mute)]">
                        {tx.account?.name ?? 'Wallet'} · {new Date(tx.date).toLocaleDateString()}
                      </small>
                    </div>
                    <strong
                      className={`whitespace-nowrap text-sm tabular-nums ${
                        tx.type === 'INCOME' ? 'text-emerald-300' : 'text-[var(--ink)]'
                      }`}
                    >
                      {tx.type === 'INCOME' ? '+' : '-'}
                      {formatMoney(tx.amount, tx.currency, hideBalances)}
                    </strong>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right column */}
        <div className="space-y-[22px] min-w-0">
          {/* Stacked Wallet Deck */}
          <section aria-label="Wallets" className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[17px] font-medium">Wallets ({currency})</h2>
              <Link href="/wallets" className="text-xs font-medium text-[var(--cyan)] hover:underline">
                Manage
              </Link>
            </div>
            {visibleDeck.length === 0 ? (
              <Link
                href="/wallets"
                className="ft-panel block p-6 text-center text-sm text-[var(--mute)]"
              >
                + Add a {currency} wallet
              </Link>
            ) : (
              <div className="relative h-[268px]">
                {visibleDeck.map(({ acc, idx, pos }) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() =>
                      setDeckOrder((prev) => {
                        const next = prev.filter((x) => x !== idx);
                        next.push(idx);
                        return next;
                      })
                    }
                    className="absolute inset-x-0 h-[180px] rounded-[24px] border border-white/20 p-5 text-left flex flex-col justify-between text-white shadow-[0_-8px_30px_rgba(3,5,20,.55)] transition-all duration-300"
                    style={{
                      background: CARD_GRADS[idx % CARD_GRADS.length],
                      top: `${pos * 44}px`,
                      zIndex: pos + 1,
                      transform: `scale(${0.92 + pos * 0.04})`,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <strong className="text-sm font-semibold">{acc.name}</strong>
                      <span className="h-[26px] w-[36px] rounded-[7px] bg-gradient-to-br from-amber-200 to-amber-500" />
                    </div>
                    <b className="text-[30px] font-bold tabular-nums">
                      {formatMoney(acc.balance, acc.currency, hideBalances)}
                    </b>
                    <span className="text-xs text-white/80">{acc.type}</span>
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Budgets */}
          <section className="ft-panel p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-medium">Budgets</h2>
              <span className="text-xs text-[var(--mute)] tabular-nums">
                {formatMoney(budgetsRemaining, currency, hideBalances)} left
              </span>
            </div>
            {currencyBudgets.length === 0 ? (
              <p className="text-sm text-[var(--mute)]">
                No {currency} budgets set for {period}.
              </p>
            ) : (
              <div className="space-y-4">
                {currencyBudgets.map((b) => (
                  <div key={b.id} className="space-y-1.5">
                    <div className="flex justify-between text-xs tabular-nums">
                      <span>{b.category?.name ?? 'Category'}</span>
                      <span className="text-[var(--mute)]">
                        {formatMoney(b.spent, b.currency, hideBalances)} of{' '}
                        {formatMoney(b.limitAmount, b.currency, hideBalances)}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-[5px] bg-white/10">
                      <div
                        className="h-full rounded-[5px] transition-all"
                        style={{
                          width: `${Math.min(100, b.utilizationPct)}%`,
                          background: b.isOverBudget
                            ? 'linear-gradient(90deg, #FBBF24, #F472B6)'
                            : 'linear-gradient(90deg, #22D3EE, #8B5CF6)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Primary Savings Goal */}
          <section className="ft-panel p-6 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-medium">
                {primaryGoal ? `${primaryGoal.name} goal` : 'Savings goal'}
              </h2>
              <strong className="text-sm tabular-nums">
                {primaryGoal ? `${primaryGoal.progressPct}%` : '0%'}
              </strong>
            </div>
            <div className="h-2 overflow-hidden rounded-[5px] bg-white/10">
              <div
                className="h-full rounded-[5px]"
                style={{
                  width: `${Math.min(100, primaryGoal?.progressPct ?? 0)}%`,
                  background: 'linear-gradient(90deg, #22D3EE, #8B5CF6)',
                }}
              />
            </div>
            <p className="text-xs text-[var(--mute)] tabular-nums">
              {primaryGoal
                ? `${formatMoney(primaryGoal.currentAmount, primaryGoal.currency, hideBalances)} of ${formatMoney(primaryGoal.targetAmount, primaryGoal.currency, hideBalances)}`
                : 'Create a goal on the Budgets page.'}
            </p>
          </section>
         {/* Upcoming Bills */}
          <UpcomingBillsCard
            bills={summary?.upcomingBills ?? []}
            accounts={accounts}
            categories={categories}
            hideBalances={hideBalances}
            onPaid={async () => {
              if (token) {
                await loadDashboard(token, period);
              }
            }}
            formatMoney={(amount, cur) => formatMoney(amount, cur, hideBalances)}
          />
        </div>
      </div>

      {/* Quick-Add Dialog */}
      {showQuickAdd ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ft-quick-title"
        >
          <form
            onSubmit={handleQuickAdd}
            className="w-full max-w-[440px] rounded-[28px] border border-[var(--line)] bg-[#10153a] p-6 text-[var(--ink)] space-y-4 shadow-[0_30px_90px_rgba(99,102,241,.45)]"
          >
            <div className="flex items-center justify-between">
              <h2 id="ft-quick-title" className="text-lg font-semibold">
                New transaction
              </h2>
              <button
                type="button"
                onClick={() => setShowQuickAdd(false)}
                className="ft-ghost h-10 px-3 text-xs"
              >
                Close
              </button>
            </div>

            <div className="flex gap-1 rounded-2xl bg-black/30 p-1">
              {(['EXPENSE', 'INCOME'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTxType(t);
                    setTxCategoryId('');
                  }}
                  className={`h-10 flex-1 rounded-xl text-xs font-semibold ${
                    txType === t ? 'ft-btn shadow-none' : 'text-[var(--mute)]'
                  }`}
                >
                  {t === 'EXPENSE' ? 'Expense' : 'Income'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5 text-xs text-[var(--mute)]">
                Amount
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={txAmount}
                  onChange={(e) => setTxAmount(e.target.value)}
                  className="h-12 rounded-[14px] border border-[#5a63a8] bg-[#080b22] px-3.5 text-sm text-[var(--ink)] tabular-nums"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs text-[var(--mute)]">
                Wallet
                <select
                  required
                  value={txAccountId}
                  onChange={(e) => setTxAccountId(e.target.value)}
                  className="h-12 rounded-[14px] border border-[#5a63a8] bg-[#080b22] px-3 text-sm text-[var(--ink)]"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.currency})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="flex flex-col gap-1.5 text-xs text-[var(--mute)]">
              Description
              <input
                type="text"
                placeholder="e.g. Kombi, Airtime, ZESA"
                value={txDescription}
                onChange={(e) => {
                  const val = e.target.value;
                  setTxDescription(val);
                  if (!txCategoryId) {
                    const suggested = suggestCategoryId(val, categories, txType);
                    if (suggested) setTxCategoryId(suggested);
                  }
                }}
                className="h-12 rounded-[14px] border border-[#5a63a8] bg-[#080b22] px-3.5 text-sm text-[var(--ink)]"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-xs text-[var(--mute)]">
              Category
              <select
                value={txCategoryId}
                onChange={(e) => setTxCategoryId(e.target.value)}
                className="h-12 rounded-[14px] border border-[#5a63a8] bg-[#080b22] px-3 text-sm text-[var(--ink)]"
              >
                <option value="">Auto-suggest from description</option>
                {categories
                  .filter((c) => c.type === txType)
                  .map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
              </select>
            </label>

            <button
              type="submit"
              disabled={savingTx || accounts.length === 0}
              className="ft-btn h-12 w-full text-sm"
            >
              {savingTx ? 'Saving...' : 'Save transaction'}
            </button>
          </form>
        </div>
      ) : null}
    </AppShell>
  );
}