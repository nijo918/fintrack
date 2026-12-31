'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import type {
  Account,
  Category,
  Currency,
  RecurrenceCadence,
  RecurringBillItem,
} from '@/lib/types';
import { billStatusLabel, recurringBillsApi } from '@/lib/recurring-bills.api';

interface UpcomingBillsCardProps {
  bills: RecurringBillItem[];
  accounts?: Account[];
  categories?: Category[];
  hideBalances?: boolean;
  onPaid: () => Promise<void> | void;
  formatMoney?: (amount: number, currency: Currency) => string;
}

function defaultFormatMoney(amount: number, currency: Currency): string {
  if (currency === 'USD') {
    return `$${amount.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `ZWG ${amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function statusBadgeClass(status: RecurringBillItem['status']): string {
  switch (status) {
    case 'OVERDUE':
      return 'bg-red-500/15 text-red-400 border-red-500/30';
    case 'DUE_SOON':
      return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
    case 'PAUSED':
      return 'bg-slate-500/15 text-slate-400 border-slate-500/30';
    case 'UPCOMING':
      return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
  }
}

const selectClass =
  'w-full appearance-auto rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 [color-scheme:dark] focus:border-emerald-500 focus:outline-none';

export function UpcomingBillsCard({
  bills,
  accounts = [],
  categories = [],
  hideBalances = false,
  onPaid,
  formatMoney = defaultFormatMoney,
}: UpcomingBillsCardProps) {
  const [payingId, setPayingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [provider, setProvider] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [amount, setAmount] = useState('');
  const [cadence, setCadence] = useState<RecurrenceCadence>('MONTHLY');
  const [nextDueDate, setNextDueDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [saving, setSaving] = useState(false);

  const expenseCategories = useMemo(() => {
    const filtered = categories.filter((c) => c.type === 'EXPENSE');
    return filtered.length > 0 ? filtered : categories;
  }, [categories]);

  useEffect(() => {
    if (accounts.length === 0) return;
    const currentStillExists = accounts.some((a) => a.id === accountId);
    if (!currentStillExists) {
      setAccountId(accounts[0].id);
      setCurrency(accounts[0].currency);
    }
  }, [accounts, accountId]);

  async function handlePay(bill: RecurringBillItem) {
    setError(null);
    setPayingId(bill.id);
    try {
      await recurringBillsApi.pay(bill.id);
      await onPaid();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to pay bill');
    } finally {
      setPayingId(null);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!accountId) {
      setError('Select a wallet first.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await recurringBillsApi.create({
        accountId,
        categoryId: categoryId || undefined,
        name: name.trim(),
        provider: provider.trim() || undefined,
        currency,
        amount: Number(amount),
        cadence,
        nextDueDate: new Date(`${nextDueDate}T00:00:00.000Z`).toISOString(),
        autoPost: false,
      });
      setName('');
      setProvider('');
      setAmount('');
      setCategoryId('');
      setShowForm(false);
      await onPaid();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create bill');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="relative z-10 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-100">Upcoming Bills</h2>
          <span className="text-xs text-slate-400">{bills.length} active</span>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setShowForm((prev) => !prev);
          }}
          className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700"
        >
          {showForm ? 'Cancel' : '+ Add bill'}
        </button>
      </div>

      {error ? (
        <p className="mb-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </p>
      ) : null}

      {showForm ? (
        <form
          onSubmit={handleCreate}
          className="mb-4 space-y-2.5 rounded-lg border border-slate-800 bg-slate-950/70 p-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              placeholder="Bill name (e.g. ZESA)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
            />
            <input
              type="text"
              placeholder="Provider (optional)"
              value={provider}
              onChange={(e) => setProvider(e.target.value)}
              className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Wallet"
              required
              value={accountId}
              onChange={(e) => {
                const nextId = e.target.value;
                setAccountId(nextId);
                const found = accounts.find((a) => a.id === nextId);
                if (found) setCurrency(found.currency);
              }}
              className={selectClass}
            >
              {accounts.length === 0 ? (
                <option value="" className="bg-slate-900 text-slate-400">
                  No wallets loaded
                </option>
              ) : (
                accounts.map((acc) => (
                  <option key={acc.id} value={acc.id} className="bg-slate-900 text-slate-100">
                    {acc.name} ({acc.currency})
                  </option>
                ))
              )}
            </select>

            <select
              aria-label="Category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className={selectClass}
            >
              <option value="" className="bg-slate-900 text-slate-300">
                {expenseCategories.length === 0 ? 'No categories available' : 'No category'}
              </option>
              {expenseCategories.map((cat) => (
                <option key={cat.id} value={cat.id} className="bg-slate-900 text-slate-100">
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              placeholder="Amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100"
            />
            <select
              aria-label="Cadence"
              value={cadence}
              onChange={(e) => setCadence(e.target.value as RecurrenceCadence)}
              className={selectClass}
            >
              <option value="WEEKLY" className="bg-slate-900 text-slate-100">
                Weekly
              </option>
              <option value="MONTHLY" className="bg-slate-900 text-slate-100">
                Monthly
              </option>
              <option value="QUARTERLY" className="bg-slate-900 text-slate-100">
                Quarterly
              </option>
              <option value="YEARLY" className="bg-slate-900 text-slate-100">
                Yearly
              </option>
            </select>
            <input
              type="date"
              required
              value={nextDueDate}
              onChange={(e) => setNextDueDate(e.target.value)}
              className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-100 [color-scheme:dark]"
            />
          </div>

          <button
            type="submit"
            disabled={saving || accounts.length === 0}
            className="w-full rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save bill'}
          </button>
        </form>
      ) : null}

      {bills.length === 0 ? (
        <p className="text-sm text-slate-400">No active recurring bills scheduled.</p>
      ) : (
        <ul className="divide-y divide-slate-800">
          {bills.map((bill) => {
            const numericAmount = Number(bill.amount);
            const dueDateLabel = new Date(bill.nextDueDate).toLocaleDateString('en-GB', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
            });
            const isPaying = payingId === bill.id;

            return (
              <li
                key={bill.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium text-slate-100">
                      {bill.name}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusBadgeClass(
                        bill.status,
                      )}`}
                    >
                      {billStatusLabel(bill.status)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    Due {dueDateLabel} · {bill.cadence.toLowerCase()}
                    {bill.account ? ` · ${bill.account.name}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="font-semibold tabular-nums text-slate-100">
                    {hideBalances ? '••••' : formatMoney(numericAmount, bill.currency)}
                  </span>
                  <button
                    type="button"
                    disabled={!bill.isActive || isPaying}
                    onClick={() => handlePay(bill)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isPaying ? 'Paying...' : 'Pay now'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}