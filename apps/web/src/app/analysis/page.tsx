'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';
import { formatMoney, usePrivacyMode, useSession } from '@/lib/session';
import type {
  Account,
  BudgetItem,
  Currency,
  DashboardSummary,
  TransactionItem,
} from '@/lib/types';

const PALETTE = [
  '#22D3EE',
  '#8B5CF6',
  '#3B82F6',
  '#F472B6',
  '#34D399',
  '#FBBF24',
  '#60A5FA',
  '#C084FC',
];

interface SliceItem {
  name: string;
  amount: number;
  pct: number;
  color: string;
  displayValue?: string;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describePieSlice(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  const start = polarToCartesian(cx, cy, r, endDeg);
  const end = polarToCartesian(cx, cy, r, startDeg);
  const largeArcFlag = endDeg - startDeg <= 180 ? '0' : '1';
  return [
    'M',
    cx,
    cy,
    'L',
    start.x.toFixed(2),
    start.y.toFixed(2),
    'A',
    r,
    r,
    0,
    largeArcFlag,
    0,
    end.x.toFixed(2),
    end.y.toFixed(2),
    'Z',
  ].join(' ');
}

function PieChartCard({
  title,
  subtitle,
  totalLabel,
  slices,
  currency,
  hideBalances,
  emptyText,
}: {
  title: string;
  subtitle: string;
  totalLabel: string;
  slices: SliceItem[];
  currency: Currency;
  hideBalances: boolean;
  emptyText: string;
}) {
  const [hovered, setHovered] = useState<SliceItem | null>(null);
  const total = slices.reduce((sum, s) => sum + s.amount, 0);

  const segments = useMemo(() => {
    let cursor = 0;
    return slices.map((s) => {
      const sweep = total > 0 ? (s.amount / total) * 360 : 0;
      const start = cursor;
      const end = cursor + sweep;
      cursor = end;
      return { ...s, start, end };
    });
  }, [slices, total]);

  return (
    <div className="ft-panel p-6 space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          <p className="text-xs text-[var(--mute)]">{subtitle}</p>
        </div>
        <span className="text-xs font-medium text-[var(--mute)] tabular-nums">{totalLabel}</span>
      </div>

      {slices.length === 0 || total <= 0 ? (
        <p className="py-12 text-center text-sm text-[var(--mute)]">{emptyText}</p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-[190px_minmax(0,1fr)] items-center">
          <div className="relative mx-auto flex h-[190px] w-[190px] items-center justify-center">
            <svg viewBox="0 0 200 200" className="h-full w-full" role="img" aria-label={title}>
              {segments.length === 1 ? (
                <circle cx="100" cy="100" r="84" fill={segments[0].color} />
              ) : (
                segments.map((seg) => (
                  <path
                    key={seg.name}
                    d={describePieSlice(100, 100, 84, seg.start, seg.end)}
                    fill={seg.color}
                    stroke="var(--panel-solid)"
                    strokeWidth="2"
                    className="cursor-pointer transition-opacity hover:opacity-85"
                    onMouseEnter={() => setHovered(seg)}
                    onMouseLeave={() => setHovered(null)}
                  />
                ))
              )}
              <circle cx="100" cy="100" r="46" fill="var(--panel-solid)" />
            </svg>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
              <span className="text-[10px] uppercase tracking-wider text-[var(--mute)]">
                {hovered ? hovered.name : 'Total'}
              </span>
              <span className="text-xs font-bold tabular-nums">
                {hovered
                  ? hovered.displayValue ?? formatMoney(hovered.amount, currency, hideBalances)
                  : totalLabel}
              </span>
            </div>
          </div>

          <ul className="space-y-2.5 text-sm">
            {slices.map((s) => (
              <li
                key={s.name}
                onMouseEnter={() => setHovered(s)}
                onMouseLeave={() => setHovered(null)}
                className="flex items-center justify-between gap-3 rounded-xl px-2 py-1 transition hover:bg-white/5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  <span className="truncate font-medium">{s.name}</span>
                </div>
                <span className="shrink-0 text-xs text-[var(--mute)] tabular-nums">
                  {s.displayValue ?? formatMoney(s.amount, currency, hideBalances)} ({s.pct}%)
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function AnalysisPage() {
  const { token, user, hydrated, clearSession } = useSession();
  const { hidden: hideBalances, toggle: togglePrivacy } = usePrivacyMode();

  const [period, setPeriod] = useState('2026-12');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);

  const loadAnalysis = useCallback(
    async (activeToken: string, activePeriod: string) => {
      const onUnauthorized = () => {
        setSummary(null);
        setTransactions([]);
        clearSession();
      };
      const [sumData, txData, accData, budData] = await Promise.all([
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
      ]);
      setSummary(sumData);
      setTransactions(txData);
      setAccounts(accData);
      setBudgets(budData);
    },
    [clearSession],
  );

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    loadAnalysis(token, period)
      .catch((err: Error) => setBanner({ kind: 'error', text: err.message }))
      .finally(() => setLoading(false));
  }, [token, period, loadAnalysis]);

  const flow = summary?.cashFlow[currency] ?? { income: 0, expense: 0, net: 0 };
  const savingsRate =
    flow.income > 0 ? Math.round(((flow.income - flow.expense) / flow.income) * 100) : null;

  const balanceSlices = useMemo<SliceItem[]>(() => {
    const usd = Math.max(0, Number(summary?.balances.USD ?? 0));
    const zwg = Math.max(0, Number(summary?.balances.ZWG ?? 0));
    const total = usd + zwg;
    if (total <= 0) return [];
    return [
      {
        name: 'USD Balance',
        amount: usd,
        pct: Math.round((usd / total) * 100),
        color: '#22D3EE',
        displayValue: formatMoney(usd, 'USD', hideBalances),
      },
      {
        name: 'ZWG Balance',
        amount: zwg,
        pct: Math.round((zwg / total) * 100),
        color: '#8B5CF6',
        displayValue: formatMoney(zwg, 'ZWG', hideBalances),
      },
    ].filter((s) => s.amount > 0);
  }, [summary, hideBalances]);

  const monthlyFlow = useMemo(() => {
    const map = new Map<string, { period: string; income: number; expense: number }>();
    for (const tx of transactions) {
      if (tx.currency !== currency) continue;
      const p = tx.date.slice(0, 7);
      const entry = map.get(p) ?? { period: p, income: 0, expense: 0 };
      if (tx.type === 'INCOME') entry.income += Number(tx.amount);
      else entry.expense += Number(tx.amount);
      map.set(p, entry);
    }
    return [...map.values()].sort((a, b) => a.period.localeCompare(b.period)).slice(-6);
  }, [transactions, currency]);

  const categorySlices = useMemo<SliceItem[]>(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type !== 'EXPENSE' || tx.currency !== currency) continue;
      if (tx.date.slice(0, 7) !== period) continue;
      const label = tx.category?.name || 'Uncategorized';
      map.set(label, (map.get(label) ?? 0) + Number(tx.amount));
    }
    const entries = [...map.entries()].sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((sum, [, v]) => sum + v, 0);
    return entries.map(([name, amount], idx) => ({
      name,
      amount,
      pct: total > 0 ? Math.round((amount / total) * 100) : 0,
      color: PALETTE[idx % PALETTE.length],
    }));
  }, [transactions, currency, period]);

  const walletSlices = useMemo<SliceItem[]>(() => {
    const curAccounts = accounts.filter((a) => a.currency === currency);
    const total = curAccounts.reduce((sum, a) => sum + Number(a.balance), 0);
    return curAccounts
      .map((a, idx) => ({
        name: `${a.name} (${a.type})`,
        amount: Number(a.balance),
        pct: total > 0 ? Math.round((Number(a.balance) / total) * 100) : 0,
        color: PALETTE[(idx + 2) % PALETTE.length],
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [accounts, currency]);

  const currencyBudgets = useMemo(
    () => budgets.filter((b) => b.currency === currency),
    [budgets, currency],
  );

  const insights = useMemo(() => {
    const out: string[] = [];
    if (flow.income > 0 && savingsRate !== null) {
      out.push(
        savingsRate >= 0
          ? `${currency} savings rate is ${savingsRate}% in ${period} (${formatMoney(flow.net, currency, hideBalances)} net).`
          : `${currency} expenses exceeded income by ${formatMoney(Math.abs(flow.net), currency, hideBalances)} in ${period}.`,
      );
    } else {
      out.push(
        `No ${currency} income recorded in ${period}; expenses total ${formatMoney(flow.expense, currency, hideBalances)}.`,
      );
    }
    if (categorySlices.length > 0) {
      const top = categorySlices[0];
      out.push(
        `Highest ${currency} spend is ${top.name} at ${formatMoney(top.amount, currency, hideBalances)} (${top.pct}%).`,
      );
    }
    const over = currencyBudgets.filter((b) => b.isOverBudget);
    if (over.length > 0) {
      out.push(`${over.length} ${currency} budget(s) exceeded their monthly limit.`);
    }
    return out;
  }, [flow, savingsRate, currency, period, hideBalances, categorySlices, currencyBudgets]);

  if (hydrated && !token) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 gap-4">
        <p className="text-[var(--mute)]">Please sign in first to view your analysis.</p>
        <Link href="/" className="ft-btn px-5 py-2.5 text-sm">
          Go to Sign In
        </Link>
      </div>
    );
  }

  const maxFlowVal = Math.max(1, ...monthlyFlow.map((m) => Math.max(m.income, m.expense)));
  const categoryTotal = categorySlices.reduce((sum, s) => sum + s.amount, 0);
  const walletTotal = walletSlices.reduce((sum, s) => sum + s.amount, 0);
  const balanceTotalLabel = summary
    ? `${formatMoney(summary.balances.USD, 'USD', hideBalances)} · ${formatMoney(summary.balances.ZWG, 'ZWG', hideBalances)}`
    : '—';

  return (
    <AppShell
      title="Analysis"
      subtitle="Balance pie charts, cash-flow graphs, category shares, and budget burn."
      user={user}
      period={period}
      onPeriodChange={setPeriod}
      hideBalances={hideBalances}
      onTogglePrivacy={togglePrivacy}
      onLogout={clearSession}
      actions={
        <div className="flex gap-1 rounded-2xl bg-black/25 p-1" role="group" aria-label="Currency">
          {(['USD', 'ZWG'] as const).map((cur) => (
            <button
              key={cur}
              type="button"
              onClick={() => setCurrency(cur)}
              className={`h-9 min-w-[52px] rounded-xl text-xs font-semibold transition ${
                currency === cur ? 'ft-btn shadow-none' : 'text-[var(--mute)]'
              }`}
            >
              {cur}
            </button>
          ))}
        </div>
      }
      banner={banner}
    >
      {/* KPI Strip */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="ft-panel p-5">
          <p className="text-xs text-[var(--mute)]">Total {currency}</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums">
            {summary ? formatMoney(summary.balances[currency], currency, hideBalances) : '—'}
          </p>
        </div>
        <div className="ft-panel p-5">
          <p className="text-xs text-[var(--mute)]">Income ({period})</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-300 tabular-nums">
            {formatMoney(flow.income, currency, hideBalances)}
          </p>
        </div>
        <div className="ft-panel p-5">
          <p className="text-xs text-[var(--mute)]">Expenses ({period})</p>
          <p className="mt-1.5 text-2xl font-bold text-pink-300 tabular-nums">
            {formatMoney(flow.expense, currency, hideBalances)}
          </p>
        </div>
        <div className="ft-panel p-5">
          <p className="text-xs text-[var(--mute)]">Savings Rate</p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums">
            {savingsRate === null ? '—' : `${savingsRate}%`}
          </p>
        </div>
      </section>

      {/* Balance Pie Chart + Plain-Language Summary */}
      <section className="grid gap-5 lg:grid-cols-2 items-start">
        <PieChartCard
          title="Balance Split (Pie Chart)"
          subtitle="USD vs. ZWG combined wallet balances"
          totalLabel={balanceTotalLabel}
          slices={balanceSlices}
          currency={currency}
          hideBalances={hideBalances}
          emptyText="No positive wallet balances to chart yet."
        />

        <div className="ft-panel p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Plain-Language Summary</h2>
            <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-[11px] font-medium text-violet-200">
              Client heuristic · AI API pending
            </span>
          </div>
          <ul className="space-y-2 text-sm text-[var(--mute)]">
            {insights.map((line, i) => (
              <li key={i} className="text-[var(--ink)]">
                • {line}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Graphs Row: Income vs Expense Bar Graph + Category Pie Chart */}
      <section className="grid gap-5 lg:grid-cols-2">
        <div className="ft-panel p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">Income vs. Expenses Graph</h2>
              <p className="text-xs text-[var(--mute)]">{currency} · Last 6 active periods</p>
            </div>
            <div className="flex items-center gap-3 text-xs text-[var(--mute)]">
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-full bg-emerald-400" /> In
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="h-2.5 w-2.5 rounded-full bg-pink-400" /> Out
              </span>
            </div>
          </div>

          {loading && monthlyFlow.length === 0 ? (
            <div className="h-52 rounded-2xl bg-black/20 animate-pulse" />
          ) : monthlyFlow.length === 0 ? (
            <p className="py-14 text-center text-sm text-[var(--mute)]">
              No {currency} transactions to graph yet.
            </p>
          ) : (
            <div className="space-y-2">
              <svg
                viewBox="0 0 540 210"
                className="h-[210px] w-full overflow-visible"
                role="img"
                aria-label="Income versus expenses bar graph"
              >
                <line
                  x1="36"
                  y1="175"
                  x2="528"
                  y2="175"
                  stroke="var(--line)"
                  strokeWidth="1.5"
                />
                {monthlyFlow.map((m, idx) => {
                  const slotW = (528 - 36) / monthlyFlow.length;
                  const groupX = 36 + idx * slotW + slotW * 0.18;
                  const barW = Math.min(26, slotW * 0.3);
                  const incH = (m.income / maxFlowVal) * 145;
                  const expH = (m.expense / maxFlowVal) * 145;
                  return (
                    <g key={m.period}>
                      <rect
                        x={groupX}
                        y={175 - incH}
                        width={barW}
                        height={Math.max(2, incH)}
                        rx="5"
                        fill="#34D399"
                      >
                        <title>
                          {m.period} Income: {formatMoney(m.income, currency, hideBalances)}
                        </title>
                      </rect>
                      <rect
                        x={groupX + barW + 5}
                        y={175 - expH}
                        width={barW}
                        height={Math.max(2, expH)}
                        rx="5"
                        fill="#F472B6"
                      >
                        <title>
                          {m.period} Expense: {formatMoney(m.expense, currency, hideBalances)}
                        </title>
                      </rect>
                      <text
                        x={groupX + barW + 2.5}
                        y="196"
                        textAnchor="middle"
                        className="fill-[var(--mute)] text-[11px] tabular-nums"
                      >
                        {m.period}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        <PieChartCard
          title="Spending by Category (Pie Chart)"
          subtitle={`Period ${period} expense distribution`}
          totalLabel={formatMoney(categoryTotal, currency, hideBalances)}
          slices={categorySlices}
          currency={currency}
          hideBalances={hideBalances}
          emptyText={`No ${currency} expenses logged in ${period}.`}
        />
      </section>

      {/* Second Row: Wallet Allocation Pie Chart + Budget Burn */}
      <section className="grid gap-5 lg:grid-cols-2">
        <PieChartCard
          title="Wallet Balance Share (Pie Chart)"
          subtitle={`Allocation across ${currency} wallets`}
          totalLabel={formatMoney(walletTotal, currency, hideBalances)}
          slices={walletSlices}
          currency={currency}
          hideBalances={hideBalances}
          emptyText={`No ${currency} wallets yet.`}
        />

        <div className="ft-panel p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Budget Burn ({period})</h2>
            <Link href="/budgets" className="text-xs font-medium text-[var(--cyan)] hover:underline">
              Edit budgets
            </Link>
          </div>
          {currencyBudgets.length === 0 ? (
            <p className="text-sm text-[var(--mute)]">
              No {currency} budgets set for {period}.
            </p>
          ) : (
            <ul className="space-y-3.5">
              {currencyBudgets.map((b) => (
                <li key={b.id} className="space-y-1.5">
                  <div className="flex justify-between text-sm tabular-nums">
                    <span className="font-medium">{b.category?.name ?? 'Category'}</span>
                    <span className={b.isOverBudget ? 'text-pink-300' : 'text-[var(--mute)]'}>
                      {formatMoney(b.spent, b.currency, hideBalances)} /{' '}
                      {formatMoney(b.limitAmount, b.currency, hideBalances)} ({b.utilizationPct}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, b.utilizationPct)}%`,
                        background: b.isOverBudget
                          ? 'linear-gradient(90deg, #FBBF24, #F472B6)'
                          : 'linear-gradient(90deg, #22D3EE, #8B5CF6)',
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </AppShell>
  );
}