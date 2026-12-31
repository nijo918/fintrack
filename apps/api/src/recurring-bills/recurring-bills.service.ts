import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { RecurrenceCadence, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRecurringBillDto } from './dto/create-recurring-bill.dto';
import { UpdateRecurringBillDto } from './dto/update-recurring-bill.dto';

export type BillStatus = 'PAUSED' | 'OVERDUE' | 'DUE_SOON' | 'UPCOMING';

function computeStatus(nextDueDate: Date, isActive: boolean, now = new Date()): BillStatus {
  if (!isActive) return 'PAUSED';
  const diffMs = nextDueDate.getTime() - now.getTime();
  const diffDays = diffMs / (1000 * 60 * 60 * 24);
  if (diffDays < 0) return 'OVERDUE';
  if (diffDays <= 7) return 'DUE_SOON';
  return 'UPCOMING';
}

function addDaysUtc(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

function addMonthsClampedUtc(date: Date, months: number, preferredDay?: number | null): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const targetDay = preferredDay ?? date.getUTCDate();
  const lastDayOfTargetMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const clampedDay = Math.min(targetDay, lastDayOfTargetMonth);
  return new Date(
    Date.UTC(
      year,
      month,
      clampedDay,
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds(),
    ),
  );
}

function advanceDueDate(
  current: Date,
  cadence: RecurrenceCadence,
  dayOfMonth?: number | null,
): Date {
  switch (cadence) {
    case RecurrenceCadence.WEEKLY:
      return addDaysUtc(current, 7);
    case RecurrenceCadence.MONTHLY:
      return addMonthsClampedUtc(current, 1, dayOfMonth);
    case RecurrenceCadence.QUARTERLY:
      return addMonthsClampedUtc(current, 3, dayOfMonth);
    case RecurrenceCadence.YEARLY:
      return addMonthsClampedUtc(current, 12, dayOfMonth);
  }
}

@Injectable()
export class RecurringBillsService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertAccountForUser(userId: string, accountId: string, currency?: string) {
    const account = await this.prisma.account.findFirst({
      where: { id: accountId, userId },
    });
    if (!account) {
      throw new NotFoundException('Account not found');
    }
    if (currency && account.currency !== currency) {
      throw new BadRequestException('Bill currency must match account currency');
    }
    return account;
  }

  async findAll(userId: string) {
    const bills = await this.prisma.recurringBill.findMany({
      where: { userId },
      include: {
        account: { select: { id: true, name: true, currency: true, type: true } },
        category: { select: { id: true, name: true, icon: true } },
      },
      orderBy: { nextDueDate: 'asc' },
    });

    const now = new Date();
    return bills.map((bill) => ({
      ...bill,
      amount: Number(bill.amount),
      status: computeStatus(bill.nextDueDate, bill.isActive, now),
    }));
  }

  async create(userId: string, dto: CreateRecurringBillDto) {
    await this.assertAccountForUser(userId, dto.accountId, dto.currency);

    const bill = await this.prisma.recurringBill.create({
      data: {
        userId,
        accountId: dto.accountId,
        categoryId: dto.categoryId ?? null,
        name: dto.name,
        provider: dto.provider ?? null,
        currency: dto.currency,
        amount: dto.amount,
        cadence: dto.cadence,
        dayOfMonth: dto.dayOfMonth ?? null,
        nextDueDate: new Date(dto.nextDueDate),
        autoPost: dto.autoPost ?? false,
      },
    });

    return {
      ...bill,
      amount: Number(bill.amount),
      status: computeStatus(bill.nextDueDate, bill.isActive),
    };
  }

  async update(userId: string, id: string, dto: UpdateRecurringBillDto) {
    const existing = await this.prisma.recurringBill.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      throw new NotFoundException('Recurring bill not found');
    }

    const nextAccountId = dto.accountId ?? existing.accountId;
    const nextCurrency = dto.currency ?? existing.currency;
    await this.assertAccountForUser(userId, nextAccountId, nextCurrency);

    const updated = await this.prisma.recurringBill.update({
      where: { id },
      data: {
        accountId: dto.accountId,
        categoryId: dto.categoryId,
        name: dto.name,
        provider: dto.provider,
        currency: dto.currency,
        amount: dto.amount,
        cadence: dto.cadence,
        dayOfMonth: dto.dayOfMonth,
        nextDueDate: dto.nextDueDate ? new Date(dto.nextDueDate) : undefined,
        isActive: dto.isActive,
        autoPost: dto.autoPost,
      },
    });

    return {
      ...updated,
      amount: Number(updated.amount),
      status: computeStatus(updated.nextDueDate, updated.isActive),
    };
  }

  async pay(userId: string, id: string, clientId?: string) {
    return this.prisma.$transaction(async (tx) => {
      const bill = await tx.recurringBill.findFirst({
        where: { id, userId },
      });
      if (!bill) {
        throw new NotFoundException('Recurring bill not found');
      }
      if (!bill.isActive) {
        throw new BadRequestException('Recurring bill is paused');
      }

      const account = await tx.account.findFirst({
        where: { id: bill.accountId, userId },
      });
      if (!account) {
        throw new NotFoundException('Account not found');
      }
      if (account.currency !== bill.currency) {
        throw new BadRequestException('Bill currency must match account currency');
      }

      if (clientId) {
        const existingTx = await tx.transaction.findFirst({
          where: { userId, clientId },
        });
        if (existingTx) {
          return { transaction: existingTx, bill };
        }
      }

      const transaction = await tx.transaction.create({
        data: {
          clientId: clientId ?? null,
          userId,
          accountId: bill.accountId,
          categoryId: bill.categoryId,
          type: TransactionType.EXPENSE,
          amount: bill.amount,
          currency: bill.currency,
          description: bill.provider ? `${bill.name} (${bill.provider})` : bill.name,
          date: new Date(),
        },
      });

      await tx.account.update({
        where: { id: bill.accountId },
        data: {
          balance: { decrement: bill.amount },
        },
      });

      const nextDueDate = advanceDueDate(bill.nextDueDate, bill.cadence, bill.dayOfMonth);
      const updatedBill = await tx.recurringBill.update({
        where: { id: bill.id },
        data: { nextDueDate },
      });

      return {
        transaction,
        bill: {
          ...updatedBill,
          amount: Number(updatedBill.amount),
          status: computeStatus(updatedBill.nextDueDate, updatedBill.isActive),
        },
      };
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.recurringBill.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      throw new NotFoundException('Recurring bill not found');
    }
    await this.prisma.recurringBill.delete({ where: { id } });
    return { deleted: true, id };
  }
}