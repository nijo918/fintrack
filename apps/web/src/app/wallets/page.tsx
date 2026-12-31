'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { apiFetch } from '@/lib/api';
import { formatMoney, usePrivacyMode, useSession } from '@/lib/session';
import type { Account, AccountType, Category, Currency, TransactionType } from '@/lib/types';

const ACCOUNT_TYPES: AccountType[] = ['ECOCASH', 'ONEMONEY', 'INNBUCKS', 'CASH', 'BANK'];

const fieldClass =
  'h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)]/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] transition';

export default function WalletsPage() {
  const { token, user, hydrated, clearSession } = useSession();
  const { hidden: hideBalances, toggle: togglePrivacy } = usePrivacyMode();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);

  // Add wallet form
  const [walletName, setWalletName] = useState('');
  const [walletType, setWalletType] = useState<AccountType>('ECOCASH');
  const [walletCurrency, setWalletCurrency] = useState<Currency>('USD');
  const [walletBalance, setWalletBalance] = useState('0');

  // Log transaction form
  const [txAccountId, setTxAccountId] = useState('');
  const [txCategoryId, setTxCategoryId] = useState('');
  const [txType, setTxType] = useState<TransactionType>('EXPENSE');
  const [txAmount, setTxAmount] = useState('');
  const [txDescription, setTxDescription] = useState('');

  const loadData = useCallback(
    async (activeToken: string) => {
      const [accs, cats] = await Promise.all([
        apiFetch<Account[]>('/accounts', { token: activeToken, onUnauthorized: clearSession }),
        apiFetch<Category[]>('/categories', { token: activeToken, onUnauthorized: clearSession }),
      ]);
      setAccounts(accs);
      setCategories(cats);
      setTxAccountId((prev) => prev || accs[0]?.id || '');
    },
    [clearSession],
  );

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    loadData(token)
      .catch((err: Error) => setBanner({ kind: 'error', text: err.message }))
      .finally(() => setLoading(false));
  }, [token, loadData]);

  async function handleCreateWallet(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setBusy(true);
    setBanner(null);
    try {
      await apiFetch<Account>('/accounts', {
        method: 'POST',
        token,
        onUnauthorized: clearSession,
        body: JSON.stringify({
          name: walletName.trim(),
          type: walletType,
          currency: walletCurrency,
          balance: Number(walletBalance || 0),
        }),
      });
      setWalletName('');
      setWalletBalance('0');
      setBanner({ kind: 'success', text: 'Wallet created.' });
      await loadData(token);
    } catch (err) {
      setBanner({ kind: 'error', text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateTransaction(e: FormEvent) {
    e.preventDefault();
    if (!token || !txAccountId) return;
    const selectedAccount = accounts.find((a) => a.id === txAccountId);
    if (!selectedAccount) return;

    setBusy(true);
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
          currency: selectedAccount.currency,
          description: txDescription.trim() || undefined,
          date: new Date().toISOString(),
          clientId: crypto.randomUUID(),
        }),
      });
      setTxAmount('');
      setTxDescription('');
      setBanner({ kind: 'success', text: 'Transaction recorded with idempotent clientId.' });
      await loadData(token);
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

  const totalUsd = accounts
    .filter((a) => a.currency === 'USD')
    .reduce((sum, a) => sum + Number(a.balance), 0);
  const totalZwg = accounts
    .filter((a) => a.currency === 'ZWG')
    .reduce((sum, a) => sum + Number(a.balance), 0);
  const filteredCategories = categories.filter((c) => c.type === txType);

  return (
    <AppShell
      title="Wallets & Transactions"
      subtitle="Manage USD and ZWG wallets, mobile money channels, and ledger entries."
      user={user}
      hideBalances={hideBalances}
      onTogglePrivacy={togglePrivacy}
      onLogout={clearSession}
      banner={banner}
    >
      {/* Summary Strip */}
      <section className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">USD Wallets</p>
            <p className="text-xl font-semibold tabular-nums mt-0.5">
              {formatMoney(totalUsd, 'USD', hideBalances)}
            </p>
          </div>
          <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)]">
            USD
          </span>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">ZWG Wallets</p>
            <p className="text-xl font-semibold tabular-nums mt-0.5">
              {formatMoney(totalZwg, 'ZWG', hideBalances)}
            </p>
          </div>
          <span className="rounded-full bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)]">
            ZWG
          </span>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-[var(--text-muted)]">Connected Wallets</p>
            <p className="text-xl font-semibold tabular-nums mt-0.5">{accounts.length}</p>
          </div>
          <Link
            href="/transactions"
            className="text-xs font-medium text-[var(--accent-text)] hover:underline"
          >
            Ledger →
          </Link>
        </div>
      </section>

      {/* Wallet Cards */}
      {loading && accounts.length === 0 ? (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-28 rounded-2xl border border-[var(--border)] bg-[var(--surface)] animate-pulse"
            />
          ))}
        </section>
      ) : accounts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-4 py-8 text-center text-sm text-[var(--text-muted)]">
          No wallets yet. Create your first EcoCash, InnBucks, Cash, or Bank wallet below.
        </div>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-xs flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">
                  {acc.type}
                </span>
                <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-text)]">
                  {acc.currency}
                </span>
              </div>
              <div>
                <p className="text-sm font-medium text-[var(--text-muted)]">{acc.name}</p>
                <p className="text-2xl font-semibold tabular-nums mt-0.5">
                  {formatMoney(acc.balance, acc.currency, hideBalances)}
                </p>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Forms Workspace */}
      <section className="grid gap-6 lg:grid-cols-2 items-start">
        <form
          onSubmit={handleCreateTransaction}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 md:p-6 shadow-xs space-y-4"
        >
          <div className="border-b border-[var(--border)] pb-3.5">
            <h2 className="text-base font-semibold">Log Transaction</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Updates wallet balance atomically
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5 space-y-1">
              <label
                htmlFor="tx-type"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                Type
              </label>
              <select
                id="tx-type"
                value={txType}
                onChange={(e) => {
                  setTxType(e.target.value as TransactionType);
                  setTxCategoryId('');
                }}
                className={fieldClass}
              >
                <option value="EXPENSE">Expense</option>
                <option value="INCOME">Income</option>
              </select>
            </div>

            <div className="sm:col-span-7 space-y-1">
              <label
                htmlFor="tx-amount"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                Amount
              </label>
              <input
                id="tx-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="0.00"
                value={txAmount}
                onChange={(e) => setTxAmount(e.target.value)}
                className={`${fieldClass} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-6 space-y-1">
              <label
                htmlFor="tx-account"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                Wallet
              </label>
              <select
                id="tx-account"
                required
                value={txAccountId}
                onChange={(e) => setTxAccountId(e.target.value)}
                className={fieldClass}
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-6 space-y-1">
              <label
                htmlFor="tx-category"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                Category
              </label>
              <select
                id="tx-category"
                value={txCategoryId}
                onChange={(e) => setTxCategoryId(e.target.value)}
                className={fieldClass}
              >
                <option value="">No category</option>
                {filteredCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="tx-description"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Description
            </label>
            <input
              id="tx-description"
              type="text"
              placeholder="Kombi fare, Airtime, ZESA token"
              value={txDescription}
              onChange={(e) => setTxDescription(e.target.value)}
              className={fieldClass}
            />
          </div>

          <button
            type="submit"
            disabled={busy || accounts.length === 0}
            className="h-10 w-full rounded-lg bg-[var(--accent)] text-sm font-medium text-white hover:bg-[var(--accent-hover)] disabled:opacity-50 transition"
          >
            {busy ? 'Saving...' : 'Save Transaction'}
          </button>
        </form>

        <form
          onSubmit={handleCreateWallet}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 md:p-6 shadow-xs space-y-4"
        >
          <div className="border-b border-[var(--border)] pb-3.5">
            <h2 className="text-base font-semibold">Add Wallet</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Create a new USD or ZWG account
            </p>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="wallet-name"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Wallet Name
            </label>
            <input
              id="wallet-name"
              type="text"
              required
              placeholder="InnBucks USD, EcoCash ZWG"
              value={walletName}
              onChange={(e) => setWalletName(e.target.value)}
              className={fieldClass}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-12">
            <div className="sm:col-span-6 space-y-1">
              <label
                htmlFor="wallet-type"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                Channel Type
              </label>
              <select
                id="wallet-type"
                value={walletType}
                onChange={(e) => setWalletType(e.target.value as AccountType)}
                className={fieldClass}
              >
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-6 space-y-1">
              <label
                htmlFor="wallet-currency"
                className="block text-xs font-medium text-[var(--text-muted)]"
              >
                Currency
              </label>
              <select
                id="wallet-currency"
                value={walletCurrency}
                onChange={(e) => setWalletCurrency(e.target.value as Currency)}
                className={fieldClass}
              >
                <option value="USD">USD</option>
                <option value="ZWG">ZWG</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="wallet-balance"
              className="block text-xs font-medium text-[var(--text-muted)]"
            >
              Opening Balance
            </label>
            <input
              id="wallet-balance"
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              value={walletBalance}
              onChange={(e) => setWalletBalance(e.target.value)}
              className={`${fieldClass} tabular-nums`}
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="h-10 w-full rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] text-sm font-medium text-[var(--accent-text)] hover:bg-[var(--accent)] hover:text-white disabled:opacity-50 transition"
          >
            {busy ? 'Creating...' : 'Create Wallet'}
          </button>
        </form>
      </section>
    </AppShell>
  );
}