'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';
import { formatMoney, usePrivacyMode, useSession } from '@/lib/session';
import type {
  Account,
  BudgetItem,
  Category,
  Currency,
  SavingsGoalItem,
} from '@/lib/types';

const fieldClass =
  'h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] transition';

export default function BudgetsPage() {
  const { token, user, hydrated, clearSession } = useSession();
  const { hidden: hideBalances, toggle: togglePrivacy } = usePrivacyMode();

  const [period, setPeriod] = useState('2026-12');
  const [budgets, setBudgets] = useState<BudgetItem[]>([]);
  const [goals, setGoals] = useState<SavingsGoalItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);

  // Create budget form
  const [categoryId, setCategoryId] = useState('');
  const [budgetCurrency, setBudgetCurrency] = useState<Currency>('USD');
  const [limitAmount, setLimitAmount] = useState('');

  // Create goal form
  const [goalName, setGoalName] = useState('');
  const [goalCurrency, setGoalCurrency] = useState<Currency>('USD');
  const [targetAmount, setTargetAmount] = useState('');

  // Contribute form state per goal
  const [contribAccountByGoal, setContribAccountByGoal] = useState<Record<string, string>>({});
  const [contribAmountByGoal, setContribAmountByGoal] = useState<Record<string, string>>({});

  const loadAll = useCallback(
    async (activeToken: string, activePeriod: string) => {
      const [budgetList, goalList, catList, accList] = await Promise.all([
        apiFetch<BudgetItem[]>(`/budgets?period=${encodeURIComponent(activePeriod)}`, {
          token: activeToken,
          onUnauthorized: clearSession,
        }),
        apiFetch<SavingsGoalItem[]>('/savings-goals', {
          token: activeToken,
          onUnauthorized: clearSession,
        }),
        apiFetch<Category[]>('/categories', {
          token: activeToken,
          onUnauthorized: clearSession,
        }),
        apiFetch<Account[]>('/accounts', {
          token: activeToken,
          onUnauthorized: clearSession,
        }),
      ]);

      setBudgets(budgetList);
      setGoals(goalList);
      setCategories(catList.filter((c) => c.type === 'EXPENSE'));
      setAccounts(accList);

      setContribAccountByGoal((prev) => {
        const next = { ...prev };
        for (const g of goalList) {
          if (!next[g.id]) {
            const match = accList.find((a) => a.currency === g.currency);
            if (match) next[g.id] = match.id;
          }
        }
        return next;
      });
    },
    [clearSession],
  );

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    loadAll(token, period)
      .catch((err: Error) => setBanner({ kind: 'error', text: err.message }))
      .finally(() => setLoading(false));
  }, [token, period, loadAll]);

  async function handleCreateBudget(e: FormEvent) {
    e.preventDefault();
    if (!token || !categoryId) return;
    setBusy(true);
    setBanner(null);
    try {
      await apiFetch('/budgets', {
        method: 'POST',
        token,
        onUnauthorized: clearSession,
        body: JSON.stringify({
          categoryId,
          currency: budgetCurrency,
          limitAmount: Number(limitAmount),
          period,
        }),
      });
      setLimitAmount('');
      setBanner({ kind: 'success', text: 'Budget saved for ' + period + '.' });
      await loadAll(token, period);
    } catch (err) {
      setBanner({ kind: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteBudget(id: string) {
    if (!token) return;
    setBusy(true);
    setBanner(null);
    try {
      await apiFetch(`/budgets/${id}`, {
        method: 'DELETE',
        token,
        onUnauthorized: clearSession,
      });
      setBanner({ kind: 'success', text: 'Budget removed.' });
      await loadAll(token, period);
    } catch (err) {
      setBanner({ kind: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateGoal(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setBanner(null);
    try {
      await apiFetch('/savings-goals', {
        method: 'POST',
        token,
        onUnauthorized: clearSession,
        body: JSON.stringify({
          name: goalName.trim(),
          currency: goalCurrency,
          targetAmount: Number(targetAmount),
        }),
      });
      setGoalName('');
      setTargetAmount('');
      setBanner({ kind: 'success', text: 'Savings goal created.' });
      await loadAll(token, period);
    } catch (err) {
      setBanner({ kind: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleContribute(goalId: string) {
    if (!token) return;
    const accountId = contribAccountByGoal[goalId];
    const amount = Number(contribAmountByGoal[goalId] || 0);
    if (!accountId || amount <= 0) {
      setBanner({
        kind: 'error',
        text: 'Select a matching-currency wallet and enter an amount greater than 0.',
      });
      return;
    }

    setBusy(true);
    setBanner(null);
    try {
      await apiFetch(`/savings-goals/${goalId}/contribute`, {
        method: 'POST',
        token,
        onUnauthorized: clearSession,
        body: JSON.stringify({ accountId, amount }),
      });
      setContribAmountByGoal((prev) => ({ ...prev, [goalId]: '' }));
      setBanner({ kind: 'success', text: 'Contribution recorded.' });
      await loadAll(token, period);
    } catch (err) {
      setBanner({ kind: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  if (hydrated && !token) {
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col items-center justify-center p-6 gap-4">
        <p className="text-[var(--text-muted)]">Please sign in first from the dashboard.</p>
        <Link
          href="/"
          className="rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--accent-hover)]"
        >
          Go to Sign In
        </Link>
      </div>
    );
  }

  const overBudgetCount = budgets.filter((b) => b.isOverBudget).length;
  const nearLimitCount = budgets.filter((b) => !b.isOverBudget && b.utilizationPct >= 80).length;

  return (
    <AppShell
      title="Budgets & Savings Goals"
      subtitle="Monthly category limits and USD/ZWG targets funded from matching wallets."
      user={user}
      period={period}
      onPeriodChange={setPeriod}
      hideBalances={hideBalances}
      onTogglePrivacy={togglePrivacy}
      onLogout={clearSession}
      banner={banner}
    >
      {/* Summary Strip */}
      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">Budgets ({period})</p>
            <p className="text-xl font-semibold tabular-nums mt-0.5">{budgets.length}</p>
          </div>
          <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)]">
            Active
          </span>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">Approaching Limit</p>
            <p className="text-xl font-semibold tabular-nums mt-0.5">{nearLimitCount}</p>
          </div>
          <span className="rounded-full bg-[var(--warning-soft)] px-2.5 py-1 text-xs font-medium text-[var(--warning)]">
            80%+
          </span>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">Over Budget</p>
            <p className="text-xl font-semibold tabular-nums mt-0.5">{overBudgetCount}</p>
          </div>
          <span className="rounded-full bg-[var(--danger-soft)] px-2.5 py-1 text-xs font-medium text-[var(--danger-text)]">
            Alert
          </span>
        </div>
      </section>

      {/* Main Two-Column Workspace */}
      <section className="grid gap-6 lg:grid-cols-2 items-start">
        {/* Monthly Budgets Column */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 md:p-6 shadow-xs space-y-5">
          <div className="flex items-baseline justify-between border-b border-[var(--border)] pb-3.5">
            <div>
              <h2 className="text-base font-semibold">Monthly Budgets</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">Period {period}</p>
            </div>
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              {budgets.length} set
            </span>
          </div>

          <form onSubmit={handleCreateBudget} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6 space-y-1">
                <label
                  htmlFor="budget-category"
                  className="block text-xs font-medium text-[var(--text-muted)]"
                >
                  Category
                </label>
                <select
                  id="budget-category"
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className={fieldClass}
                >
                  <option value="">Choose expense category</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label
                  htmlFor="budget-currency"
                  className="block text-xs font-medium text-[var(--text-muted)]"
                >
                  Currency
                </label>
                <select
                  id="budget-currency"
                  value={budgetCurrency}
                  onChange={(e) => setBudgetCurrency(e.target.value as Currency)}
                  className={fieldClass}
                >
                  <option value="USD">USD</option>
                  <option value="ZWG">ZWG</option>
                </select>
              </div>

              <div className="sm:col-span-4 space-y-1">
                <label
                  htmlFor="budget-limit"
                  className="block text-xs font-medium text-[var(--text-muted)]"
                >
                  Monthly Limit
                </label>
                <input
                  id="budget-limit"
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  placeholder="0.00"
                  value={limitAmount}
                  onChange={(e) => setLimitAmount(e.target.value)}
                  className={`${fieldClass} tabular-nums`}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="h-10 w-full rounded-lg bg-[var(--accent)] text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 transition"
            >
              {busy ? 'Saving...' : 'Save Budget'}
            </button>
          </form>

          {loading && budgets.length === 0 ? (
            <div className="space-y-3">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="h-24 rounded-xl border border-[var(--border)] bg-[var(--bg)] animate-pulse"
                />
              ))}
            </div>
          ) : budgets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg)] px-4 py-8 text-center text-sm text-[var(--text-muted)]">
              No budgets set for {period}. Add a category limit above.
            </div>
          ) : (
            <ul className="space-y-3">
              {budgets.map((b) => {
                const isWarn = !b.isOverBudget && b.utilizationPct >= 80;
                const barColor = b.isOverBudget
                  ? 'bg-[var(--danger)]'
                  : isWarn
                    ? 'bg-[var(--warning)]'
                    : 'bg-[var(--accent)]';

                return (
                  <li
                    key={b.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-sm truncate">
                          {b.category?.name ?? 'Category'}
                        </span>
                        <span className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                          {b.currency}
                        </span>
                        {b.isOverBudget ? (
                          <span className="rounded-full bg-[var(--danger-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--danger-text)]">
                            Overspent
                          </span>
                        ) : isWarn ? (
                          <span className="rounded-full bg-[var(--warning-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--warning)]">
                            Near limit
                          </span>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleDeleteBudget(b.id)}
                        disabled={busy}
                        className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-[var(--danger-text)] hover:bg-[var(--danger-soft)] disabled:opacity-50 transition"
                      >
                        Remove
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[var(--text-muted)] tabular-nums">
                      <span>
                        Spent {formatMoney(b.spent, b.currency, hideBalances)} of{' '}
                        {formatMoney(b.limitAmount, b.currency, hideBalances)}
                      </span>
                      <span
                        className={`font-semibold ${
                          b.isOverBudget
                            ? 'text-[var(--danger-text)]'
                            : isWarn
                              ? 'text-[var(--warning)]'
                              : 'text-[var(--accent-text)]'
                        }`}
                      >
                        {b.utilizationPct}%
                      </span>
                    </div>

                    <div className="h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${barColor}`}
                        style={{ width: `${Math.min(100, b.utilizationPct)}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Savings Goals Column */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 md:p-6 shadow-xs space-y-5">
          <div className="flex items-baseline justify-between border-b border-[var(--border)] pb-3.5">
            <div>
              <h2 className="text-base font-semibold">Savings Goals</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Atomic wallet contributions
              </p>
            </div>
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              {goals.length} goals
            </span>
          </div>

          <form onSubmit={handleCreateGoal} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6 space-y-1">
                <label
                  htmlFor="goal-name"
                  className="block text-xs font-medium text-[var(--text-muted)]"
                >
                  Goal Name
                </label>
                <input
                  id="goal-name"
                  type="text"
                  required
                  placeholder="Emergency fund, Laptop"
                  value={goalName}
                  onChange={(e) => setGoalName(e.target.value)}
                  className={fieldClass}
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label
                  htmlFor="goal-currency"
                  className="block text-xs font-medium text-[var(--text-muted)]"
                >
                  Currency
                </label>
                <select
                  id="goal-currency"
                  value={goalCurrency}
                  onChange={(e) => setGoalCurrency(e.target.value as Currency)}
                  className={fieldClass}
                >
                  <option value="USD">USD</option>
                  <option value="ZWG">ZWG</option>
                </select>
              </div>

              <div className="sm:col-span-4 space-y-1">
                <label
                  htmlFor="goal-target"
                  className="block text-xs font-medium text-[var(--text-muted)]"
                >
                  Target
                </label>
                <input
                  id="goal-target"
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  placeholder="0.00"
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  className={`${fieldClass} tabular-nums`}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="h-10 w-full rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] text-sm font-medium text-[var(--accent-text)] hover:bg-[var(--accent)] hover:text-white disabled:opacity-50 transition"
            >
              {busy ? 'Creating...' : 'Create Savings Goal'}
            </button>
          </form>

          {loading && goals.length === 0 ? (
            <div className="space-y-3">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="h-28 rounded-xl border border-[var(--border)] bg-[var(--bg)] animate-pulse"
                />
              ))}
            </div>
          ) : goals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg)] px-4 py-8 text-center text-sm text-[var(--text-muted)]">
              No savings goals yet. Create one above to start funding.
            </div>
          ) : (
            <ul className="space-y-3">
              {goals.map((g) => {
                const matchingAccounts = accounts.filter((a) => a.currency === g.currency);
                return (
                  <li
                    key={g.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 text-sm tabular-nums">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium truncate">{g.name}</span>
                        <span className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                          {g.currency}
                        </span>
                      </div>
                      <span className="text-xs text-[var(--text-muted)] shrink-0">
                        {formatMoney(g.currentAmount, g.currency, hideBalances)} /{' '}
                        {formatMoney(g.targetAmount, g.currency, hideBalances)} ({g.progressPct}%)
                      </span>
                    </div>

                    <div className="h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent)] transition-all"
                        style={{ width: `${Math.min(100, g.progressPct)}%` }}
                      />
                    </div>

                    <div className="grid gap-2 sm:grid-cols-12 items-center">
                      <select
                        aria-label={`Wallet for ${g.name}`}
                        value={contribAccountByGoal[g.id] ?? ''}
                        onChange={(e) =>
                          setContribAccountByGoal((prev) => ({
                            ...prev,
                            [g.id]: e.target.value,
                          }))
                        }
                        className="sm:col-span-6 h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text)]"
                      >
                        {matchingAccounts.length === 0 ? (
                          <option value="">No {g.currency} wallet</option>
                        ) : (
                          matchingAccounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.name} ({formatMoney(acc.balance, acc.currency, hideBalances)})
                            </option>
                          ))
                        )}
                      </select>

                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        aria-label={`Contribution amount for ${g.name}`}
                        placeholder="Amount"
                        value={contribAmountByGoal[g.id] ?? ''}
                        onChange={(e) =>
                          setContribAmountByGoal((prev) => ({
                            ...prev,
                            [g.id]: e.target.value,
                          }))
                        }
                        className="sm:col-span-3 h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--text)] tabular-nums"
                      />

                      <button
                        type="button"
                        disabled={busy || matchingAccounts.length === 0}
                        onClick={() => handleContribute(g.id)}
                        className="sm:col-span-3 h-9 rounded-lg bg-[var(--accent)] px-3 text-xs font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 transition"
                      >
                        Contribute
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </AppShell>
  );
}