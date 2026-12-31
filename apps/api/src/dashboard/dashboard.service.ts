import { BadRequestException, Injectable } from '@nestjs/common';
import { Currency, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type DashboardBillStatus = 'OVERDUE' | 'DUE_SOON' | 'UPCOMING';

function parsePeriod(period?: string): { year: number; month: number; label: string } {
  if (period !== undefined) {
    const match = /^(\d{4})-(\d{2})$/.exec(period);
    if (!match) {
      throw new BadRequestException('period must be YYYY-MM');
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) {
      throw new BadRequestException('period month must be between 01 and 12');
    }
    return { year, month, label: period };
  }

  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  return { year, month, label: `${year}-${String(month).padStart(2, '0')}` };
}

function computeDashboardBillStatus(nextDueDate: Date, now: Date): DashboardBillStatus {
  const diffDays = (nextDueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays < 0) return 'OVERDUE';
  if (diffDays <= 7) return 'DUE_SOON';
  return 'UPCOMING';
}

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  async getSummary(userId: string, period?: string) {
    const { year, month, label } = parsePeriod(period);
    const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
    const now = new Date();

    const [accounts, monthlyTotals, recentTransactions, budgets, goals, upcomingBillsRaw] =
      await Promise.all([
        this.prisma.account.findMany({
          where: { userId },
          orderBy: { createdAt: 'asc' },
        }),
        this.prisma.transaction.groupBy({
          by: ['currency', 'type'],
          where: {
            userId,
            date: { gte: start, lt: end },
          },
          _sum: { amount: true },
        }),
        this.prisma.transaction.findMany({
          where: { userId },
          include: {
            account: { select: { id: true, name: true, type: true, currency: true } },
            category: { select: { id: true, name: true, type: true, icon: true } },
          },
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
          take: 10,
        }),
        this.prisma.budget.findMany({
          where: { userId, year, month },
          include: {
            category: { select: { id: true, name: true, icon: true } },
          },
        }),
        this.prisma.savingsGoal.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
        }),
        this.prisma.recurringBill.findMany({
          where: { userId, isActive: true },
          include: {
            account: { select: { id: true, name: true, type: true, currency: true } },
            category: { select: { id: true, name: true, icon: true } },
          },
          orderBy: { nextDueDate: 'asc' },
          take: 5,
        }),
      ]);

    const balances: Record<Currency, number> = { USD: 0, ZWG: 0 };
    for (const acc of accounts) {
      balances[acc.currency] = Number(
        (balances[acc.currency] + Number(acc.balance)).toFixed(2),
      );
    }

    const cashFlow: Record<
      Currency,
      { income: number; expense: number; net: number; savingsRate: number | null }
    > = {
      USD: { income: 0, expense: 0, net: 0, savingsRate: null },
      ZWG: { income: 0, expense: 0, net: 0, savingsRate: null },
    };

    for (const row of monthlyTotals) {
      const amount = Number(row._sum.amount ?? 0);
      if (row.type === TransactionType.INCOME) {
        cashFlow[row.currency].income += amount;
      } else if (row.type === TransactionType.EXPENSE) {
        cashFlow[row.currency].expense += amount;
      }
    }

    for (const cur of Object.keys(cashFlow) as Currency[]) {
      cashFlow[cur].income = Number(cashFlow[cur].income.toFixed(2));
      cashFlow[cur].expense = Number(cashFlow[cur].expense.toFixed(2));
      cashFlow[cur].net = Number(
        (cashFlow[cur].income - cashFlow[cur].expense).toFixed(2),
      );
      cashFlow[cur].savingsRate =
        cashFlow[cur].income > 0
          ? Number(
              (
                ((cashFlow[cur].income - cashFlow[cur].expense) /
                  cashFlow[cur].income) *
                100
              ).toFixed(1),
            )
          : null;
    }

    const savingsSummary = goals.map((g) => {
      const target = Number(g.targetAmount);
      const current = Number(g.currentAmount);
      return {
        id: g.id,
        name: g.name,
        currency: g.currency,
        targetAmount: target,
        currentAmount: current,
        progressPct:
          target > 0 ? Math.min(100, Number(((current / target) * 100).toFixed(1))) : 0,
      };
    });

    const upcomingBills = upcomingBillsRaw.map((bill) => ({
      id: bill.id,
      name: bill.name,
      provider: bill.provider,
      currency: bill.currency,
      amount: Number(bill.amount),
      cadence: bill.cadence,
      dayOfMonth: bill.dayOfMonth,
      nextDueDate: bill.nextDueDate,
      isActive: bill.isActive,
      autoPost: bill.autoPost,
      status: computeDashboardBillStatus(bill.nextDueDate, now),
      account: bill.account,
      category: bill.category,
    }));

    return {
      period: label,
      balances,
      cashFlow,
      accountsCount: accounts.length,
      budgetsCount: budgets.length,
      savingsGoals: savingsSummary,
      upcomingBills,
      recentTransactions,
    };
  }
}