import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTransactionDto } from './dto/create-transaction.dto';

@Injectable()
export class TransactionsService {
  constructor(private prisma: PrismaService) {}

  async create(userId: string, dto: CreateTransactionDto) {
    // 1. Offline sync deduplication: return existing record if clientId already synced
    if (dto.clientId) {
      const existing = await this.prisma.transaction.findUnique({
        where: { clientId: dto.clientId },
      });
      if (existing && existing.userId === userId) {
        return existing;
      }
    }

    // 2. Verify account belongs to user
    const account = await this.prisma.account.findFirst({
      where: { id: dto.accountId, userId },
    });
    if (!account) {
      throw new NotFoundException('Account not found');
    }

    const currency = dto.currency ?? account.currency;
    if (currency !== account.currency) {
      throw new BadRequestException(
        `Transaction currency (${currency}) must match account currency (${account.currency})`,
      );
    }

    // 3. Verify optional category belongs to user
    if (dto.categoryId) {
      const category = await this.prisma.category.findFirst({
        where: { id: dto.categoryId, userId },
      });
      if (!category) {
        throw new NotFoundException('Category not found');
      }
    }

    const amount = new Prisma.Decimal(dto.amount);
    const delta =
      dto.type === TransactionType.INCOME ? amount : amount.neg();

    // 4. Atomically record transaction + update account balance
    return this.prisma.$transaction(async (tx) => {
      const transaction = await tx.transaction.create({
        data: {
          clientId: dto.clientId,
          userId,
          accountId: dto.accountId,
          categoryId: dto.categoryId,
          type: dto.type,
          amount,
          currency,
          description: dto.description,
          date: dto.date ? new Date(dto.date) : new Date(),
        },
        include: {
          account: { select: { id: true, name: true, type: true, currency: true } },
          category: { select: { id: true, name: true, type: true, icon: true } },
        },
      });

      await tx.account.update({
        where: { id: account.id },
        data: { balance: { increment: delta } },
      });

      return transaction;
    });
  }

  findAll(userId: string, accountId?: string) {
    return this.prisma.transaction.findMany({
      where: {
        userId,
        ...(accountId ? { accountId } : {}),
      },
      include: {
        account: { select: { id: true, name: true, type: true, currency: true } },
        category: { select: { id: true, name: true, type: true, icon: true } },
      },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async findOne(userId: string, id: string) {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id, userId },
      include: {
        account: { select: { id: true, name: true, type: true, currency: true } },
        category: { select: { id: true, name: true, type: true, icon: true } },
      },
    });
    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }
    return transaction;
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.transaction.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      throw new NotFoundException('Transaction not found');
    }

    // Reverse the original balance effect
    const reverseDelta =
      existing.type === TransactionType.INCOME
        ? existing.amount.neg()
        : existing.amount;

    return this.prisma.$transaction(async (tx) => {
      await tx.account.update({
        where: { id: existing.accountId },
        data: { balance: { increment: reverseDelta } },
      });

      return tx.transaction.delete({ where: { id } });
    });
  }
}