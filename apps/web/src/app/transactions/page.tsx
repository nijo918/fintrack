'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';
import { formatMoney, usePrivacyMode, useSession } from '@/lib/session';
import type { Currency, TransactionItem, TransactionType } from '@/lib/types';

function escapeCsv(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export default function TransactionsPage() {
  const { token, user, hydrated, clearSession } = useSession();
  const { hidden: hideBalances, toggle: togglePrivacy } = usePrivacyMode();

  const [items, setItems] = useState<TransactionItem[]>([]);
  const [currencyFilter, setCurrencyFilter] = useState<'ALL' | Currency>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | TransactionType>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);

  const loadTransactions = useCallback(
    async (activeToken: string) => {
      const data = await apiFetch<TransactionItem[]>('/transactions', {
        token: activeToken,
        onUnauthorized: clearSession,
      });
      setItems(data);
    },
    [clearSession],
  );

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    loadTransactions(token)
      .catch((err: Error) => setBanner({ kind: 'error', text: err.message }))
      .finally(() => setLoading(false));
  }, [token, loadTransactions]);

  async function handleDelete(id: string) {
    if (!token) return;
    setBusyId(id);
    setBanner(null);
    try {
      await apiFetch(`/transactions/${id}`, {
        method: 'DELETE',
        token,
        onUnauthorized: clearSession,
      });
      setItems((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteId(null);
      setBanner({ kind: 'success', text: 'Transaction deleted and wallet balance reversed.' });
    } catch (err) {
      setBanner({ kind: 'error', text: (err as Error).message });
    } finally {
      setBusyId(null);
    }
  }

  if (hydrated && !token) {
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col items-center justify-center p-6 gap-4">
        <p className="text-[var(--text-muted)]">Please sign in first to view your ledger.</p>
        <Link
          href="/"
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
        >
          Go to Sign In
        </Link>
      </div>
    );
  }

  const filtered = items.filter((tx) => {
    if (currencyFilter !== 'ALL' && tx.currency !== currencyFilter) return false;
    if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const hay = [tx.description ?? '', tx.category?.name ?? '', tx.account?.name ?? '']
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  function handleExportCsv() {
    const header = ['Date', 'Type', 'Currency', 'Amount', 'Wallet', 'Category', 'Description'];
    const rows = filtered.map((tx) => [
      new Date(tx.date).toISOString().slice(0, 10),
      tx.type,
      tx.currency,
      Number(tx.amount).toFixed(2),
      tx.account?.name ?? '',
      tx.category?.name ?? '',
      tx.description ?? '',
    ]);
    const csv = [header, ...rows]
      .map((cols) => cols.map((c) => escapeCsv(String(c))).join(','))
      .join('\r\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fintrack-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AppShell
      title="Transactions"
      subtitle="Search, filter, export CSV or PDF, and reverse entries with atomic balance updates."
      user={user}
      hideBalances={hideBalances}
      onTogglePrivacy={togglePrivacy}
      onLogout={clearSession}
      actions={
        <Link
          href="/wallets"
          className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] transition"
        >
          + Log Entry
        </Link>
      }
      banner={banner}
    >
      {/* Toolbar */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-xs flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['ALL', 'USD', 'ZWG'] as const).map((cur) => (
            <button
              key={cur}
              type="button"
              aria-pressed={currencyFilter === cur}
              onClick={() => setCurrencyFilter(cur)}
              className={`h-9 rounded-lg px-3 text-xs font-medium border transition ${
                currencyFilter === cur
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {cur}
            </button>
          ))}
          <span className="mx-1 h-5 w-px bg-[var(--border)] hidden sm:inline-block" />
          {(['ALL', 'EXPENSE', 'INCOME'] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={typeFilter === t}
              onClick={() => setTypeFilter(t)}
              className={`h-9 rounded-lg px-3 text-xs font-medium border transition ${
                typeFilter === t
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="tx-search" className="sr-only">
            Search transactions
          </label>
          <input
            id="tx-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search description, wallet..."
            className="h-9 flex-1 sm:w-56 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          />
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="h-9 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)] disabled:opacity-40 transition"
          >
            Export CSV
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => window.print()}
            className="h-9 rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-subtle)] disabled:opacity-40 transition"
          >
            Print / PDF
          </button>
        </div>
      </section>

      {/* Ledger Table */}
      <section className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[var(--border)] bg-[var(--surface-subtle)]/60 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3">Wallet</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3 text-right no-print">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border)]">
            {loading && items.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[var(--text-muted)]">
                  Loading transactions...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-[var(--text-muted)]">
                  No transactions match the selected filters.
                </td>
              </tr>
            ) : (
              filtered.map((tx) => {
                const isConfirming = confirmDeleteId === tx.id;
                return (
                  <tr key={tx.id} className="hover:bg-[var(--surface-subtle)]/40 transition">
                    <td className="px-4 py-3 text-[var(--text-muted)] whitespace-nowrap tabular-nums">
                      {new Date(tx.date).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 font-medium">
                      {tx.description || tx.category?.name || tx.type}
                    </td>
                    <td className="px-4 py-3 text-[var(--text-muted)] whitespace-nowrap">
                      {tx.account?.name ?? 'Wallet'}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                        tx.type === 'INCOME'
                          ? 'text-[var(--accent-text)]'
                          : 'text-[var(--danger-text)]'
                      }`}
                    >
                      {tx.type === 'INCOME' ? '+' : '-'}
                      {formatMoney(tx.amount, tx.currency, hideBalances)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap no-print">
                      {isConfirming ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === tx.id}
                            onClick={() => handleDelete(tx.id)}
                            className="rounded-md bg-[var(--danger)] px-2.5 py-1 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50"
                          >
                            {busyId === tx.id ? 'Reversing...' : 'Reverse'}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === tx.id}
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === tx.id}
                          onClick={() => setConfirmDeleteId(tx.id)}
                          className="rounded-md border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-2.5 py-1 text-xs font-medium text-[var(--danger-text)] hover:opacity-90 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>
    </AppShell>
  );
}