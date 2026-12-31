import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Currency, Prisma, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBudgetDto } from './dto/create-budget.dto';

function parsePeriod(period?: string): { year: number; month: number } {
  if (period) {
    const [yearStr, monthStr] = period.split('-');
    return { year: Number(yearStr), month: Number(monthStr) };
  }
  const now = new Date();
  return {
    year: now.getUTCFullYear(),
    month: now.getUTCMonth() + 1,
  };
}

function getPeriodBounds(year: number, month: number) {
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
  return { start, end };
}

@Injectable()
export class BudgetsService {
  constructor(private prisma: PrismaService) {}

  async create(userId: string, dto: CreateBudgetDto) {
    const category = await this.prisma.category.findFirst({
      where: { id: dto.categoryId, userId },
    });
    if (!category) {
      throw new NotFoundException('Category not found');
    }

    const { year, month } = parsePeriod(dto.period);

    const duplicate = await this.prisma.budget.findFirst({
      where: {
        userId,
        categoryId: dto.categoryId,
        currency: dto.currency,
        year,
        month,
      },
    });
    if (duplicate) {
      throw new ConflictException('Budget already exists for this category, currency, and period');
    }

    return this.prisma.budget.create({
      data: {
        userId,
        categoryId: dto.categoryId,
        currency: dto.currency,
        year,
        month,
        amount: new Prisma.Decimal(dto.limitAmount),
      },
      include: {
        category: { select: { id: true, name: true, type: true, icon: true } },
      },
    });
  }

  async findAll(userId: string, period?: string) {
    const { year, month } = parsePeriod(period);
    const { start, end } = getPeriodBounds(year, month);

    const budgets = await this.prisma.budget.findMany({
      where: { userId, year, month },
      include: {
        category: { select: { id: true, name: true, type: true, icon: true } },
      },
      orderBy: [{ year: 'desc' }, { month: 'desc' }],
    });

    const expenses = await this.prisma.transaction.groupBy({
      by: ['categoryId', 'currency'],
      where: {
        userId,
        type: TransactionType.EXPENSE,
        categoryId: { not: null },
        date: { gte: start, lt: end },
      },
      _sum: { amount: true },
    });

    const spendMap = new Map<string, number>();
    for (const row of expenses) {
      if (!row.categoryId) continue;
      spendMap.set(
        `${row.categoryId}:${row.currency as Currency}`,
        Number(row._sum.amount ?? 0),
      );
    }

    return budgets.map((b) => {
      const limit = Number(b.amount);
      const spent = spendMap.get(`${b.categoryId}:${b.currency}`) ?? 0;
      const remaining = Number((limit - spent).toFixed(2));
      const utilizationPct = limit > 0 ? Number(((spent / limit) * 100).toFixed(1)) : 0;

      return {
        ...b,
        period: `${b.year}-${String(b.month).padStart(2, '0')}`,
        limitAmount: limit,
        spent,
        remaining,
        utilizationPct,
        isOverBudget: spent > limit,
      };
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.budget.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new NotFoundException('Budget not found');
    }
    return this.prisma.budget.delete({ where: { id } });
  }
}