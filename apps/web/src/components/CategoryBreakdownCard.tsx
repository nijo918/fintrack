'use client';

import { useMemo, useState } from 'react';
import { formatMoney } from '@/lib/session';
import type { Currency, TransactionItem } from '@/lib/types';

interface CategoryBreakdownCardProps {
  transactions: TransactionItem[];
  period: string;
}

export function CategoryBreakdownCard({ transactions, period }: CategoryBreakdownCardProps) {
  const [currency, setCurrency] = useState<Currency>('USD');

  const rows = useMemo(() => {
    const totals = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type !== 'EXPENSE' || tx.currency !== currency) continue;
      const txPeriod = tx.date.slice(0, 7);
      if (txPeriod !== period) continue;
      const label = tx.category?.name || 'Uncategorized';
      totals.set(label, (totals.get(label) ?? 0) + Number(tx.amount));
    }
    const entries = [...totals.entries()].sort((a, b) => b[1] - a[1]);
    const grandTotal = entries.reduce((sum, [, val]) => sum + val, 0);
    return {
      grandTotal,
      items: entries.map(([name, amount]) => ({
        name,
        amount,
        pct: grandTotal > 0 ? Math.round((amount / grandTotal) * 100) : 0,
      })),
    };
  }, [transactions, period, currency]);

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-medium">Spending by Category</h2>
          <p className="text-xs text-zinc-400">
            {period} · Total {formatMoney(rows.grandTotal, currency)}
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
          {(['USD', 'ZWG'] as const).map((cur) => (
            <button
              key={cur}
              type="button"
              onClick={() => setCurrency(cur)}
              className={`rounded-md px-2.5 py-1 ${
                currency === cur ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400'
              }`}
            >
              {cur}
            </button>
          ))}
        </div>
      </div>

      {rows.items.length === 0 ? (
        <p className="text-sm text-zinc-400">
          No {currency} expenses recorded in {period}.
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.items.map((item) => (
            <li key={item.name} className="space-y-1">
              <div className="flex justify-between text-sm tabular-nums">
                <span>{item.name}</span>
                <span className="text-zinc-400">
                  {formatMoney(item.amount, currency)} ({item.pct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-400/90"
                  style={{ width: `${Math.min(100, item.pct)}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}