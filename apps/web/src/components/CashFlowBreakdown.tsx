'use client';

import { formatMoney } from '@/lib/session';
import type { Currency } from '@/lib/types';

interface CashFlowBreakdownProps {
  period: string;
  currency: Currency;
  income: number;
  expense: number;
  net: number;
  hideBalances?: boolean;
}

export function CashFlowBreakdown({
  period,
  currency,
  income,
  expense,
  net,
  hideBalances = false,
}: CashFlowBreakdownProps) {
  const savings = Math.max(0, income - expense);
  const totalVolume = Math.max(1, income + expense);

  const incomeShare = Math.round((income / totalVolume) * 100);
  const expenseShare = Math.round((expense / totalVolume) * 100);

  const savingsPct = income > 0 ? Math.round((savings / income) * 100) : 0;
  const expensePct = income > 0 ? Math.round((expense / income) * 100) : 0;

  return (
    <section className="ft-panel p-5 md:p-6 space-y-4" aria-label="Income, expenses, and savings breakdown">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-medium">Cash Flow Ratio</h2>
          <p className="text-xs text-[var(--mute)]">
            {period} · Stacked allocation &amp; net delta ({currency})
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
            net >= 0
              ? 'bg-emerald-400/15 text-emerald-300'
              : 'bg-pink-400/15 text-pink-300'
          }`}
        >
          {net >= 0 ? 'Net +' : 'Net '}
          {formatMoney(net, currency, hideBalances)}
        </span>
      </div>

      {/* Horizontal stacked ratio bar (distinct from /analysis pie & bar charts) */}
      <div className="space-y-2">
        <div
          className="flex h-3.5 w-full overflow-hidden rounded-full bg-white/10"
          role="img"
          aria-label={`Income ${incomeShare}% versus expense ${expenseShare}%`}
        >
          <div
            className="h-full bg-emerald-400 transition-all duration-500"
            style={{ width: `${Math.min(100, incomeShare)}%` }}
            title={`Income: ${formatMoney(income, currency, hideBalances)}`}
          />
          <div
            className="h-full bg-pink-400 transition-all duration-500"
            style={{ width: `${Math.min(100, expenseShare)}%` }}
            title={`Expenses: ${formatMoney(expense, currency, hideBalances)}`}
          />
        </div>
        <div className="flex justify-between text-[11px] text-[var(--mute)] tabular-nums">
          <span>Income share: {incomeShare}%</span>
          <span>Expense share: {expenseShare}%</span>
        </div>
      </div>

      {/* 3-column metric tiles with hairline delta indicators */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--line)] bg-black/20 p-3.5">
          <div className="flex items-center justify-between text-xs text-[var(--mute)]">
            <span>Income</span>
            <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-emerald-300 tabular-nums">
            {formatMoney(income, currency, hideBalances)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--mute)]">Baseline inflow</p>
        </div>

        <div className="rounded-2xl border border-[var(--line)] bg-black/20 p-3.5">
          <div className="flex items-center justify-between text-xs text-[var(--mute)]">
            <span>Expenses</span>
            <span className="h-2 w-2 rounded-full bg-pink-400" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-pink-300 tabular-nums">
            {formatMoney(expense, currency, hideBalances)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--mute)] tabular-nums">
            {income > 0 ? `${expensePct}% of income` : 'No income logged'}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--line)] bg-black/20 p-3.5">
          <div className="flex items-center justify-between text-xs text-[var(--mute)]">
            <span>Savings</span>
            <span className="h-2 w-2 rounded-full bg-cyan-300" aria-hidden="true" />
          </div>
          <p className="mt-1.5 text-lg font-bold text-cyan-300 tabular-nums">
            {formatMoney(savings, currency, hideBalances)}
          </p>
          <p className="mt-0.5 text-[11px] text-[var(--mute)] tabular-nums">
            {income > 0 ? `${savingsPct}% retained` : 'Set income to compute %'}
          </p>
        </div>
      </div>
    </section>
  );
}