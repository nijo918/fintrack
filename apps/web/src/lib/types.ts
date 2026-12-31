export type Currency = 'USD' | 'ZWG';
export type AccountType = 'CASH' | 'BANK' | 'ECOCASH' | 'ONEMONEY' | 'INNBUCKS';
export type TransactionType = 'INCOME' | 'EXPENSE';
export type RecurrenceCadence = 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
export type BillStatus = 'PAUSED' | 'OVERDUE' | 'DUE_SOON' | 'UPCOMING';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
}

export interface AuthResponse {
  accessToken: string;
  user: UserProfile;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  balance: number | string;
}

export interface Category {
  id: string;
  name: string;
  type: TransactionType;
  icon?: string | null;
}

export interface TransactionItem {
  id: string;
  type: TransactionType;
  amount: number | string;
  currency: Currency;
  description?: string | null;
  date: string;
  clientId?: string | null;
  account?: { id: string; name: string; type: AccountType; currency: Currency };
  category?: { id: string; name: string; type: TransactionType; icon?: string | null } | null;
}

export interface BudgetItem {
  id: string;
  categoryId: string;
  currency: Currency;
  year: number;
  month: number;
  period: string;
  limitAmount: number;
  spent: number;
  remaining: number;
  utilizationPct: number;
  isOverBudget: boolean;
  category?: { id: string; name: string; type: TransactionType; icon?: string | null };
}

export interface SavingsGoalItem {
  id: string;
  name: string;
  currency: Currency;
  targetAmount: number;
  currentAmount: number;
  progressPct: number;
  targetDate?: string | null;
}

export interface RecurringBillAccount {
  id: string;
  name: string;
  type?: AccountType;
  currency: Currency;
}

export interface RecurringBillCategory {
  id: string;
  name: string;
  type?: TransactionType;
  icon?: string | null;
}

export interface RecurringBillItem {
  id: string;
  accountId: string;
  categoryId?: string | null;
  name: string;
  provider?: string | null;
  currency: Currency;
  amount: number | string;
  cadence: RecurrenceCadence;
  dayOfMonth?: number | null;
  nextDueDate: string;
  isActive: boolean;
  autoPost: boolean;
  status: BillStatus;
  account?: RecurringBillAccount;
  category?: RecurringBillCategory | null;
}

export interface PayRecurringBillResponse {
  transaction: TransactionItem;
  bill: RecurringBillItem;
}

export interface DashboardSummary {
  period: string;
  balances: Record<Currency, number>;
  cashFlow: Record<
    Currency,
    { income: number; expense: number; net: number; savingsRate?: number | null }
  >;
  accountsCount: number;
  budgetsCount: number;
  savingsGoals: SavingsGoalItem[];
  upcomingBills?: RecurringBillItem[];
  recentTransactions: TransactionItem[];
}