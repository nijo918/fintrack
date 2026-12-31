import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSavingsGoalDto } from './dto/create-savings-goal.dto';
import { ContributeGoalDto } from './dto/contribute-goal.dto';

@Injectable()
export class SavingsGoalsService {
  constructor(private prisma: PrismaService) {}

  create(userId: string, dto: CreateSavingsGoalDto) {
    return this.prisma.savingsGoal.create({
      data: {
        userId,
        name: dto.name,
        currency: dto.currency,
        targetAmount: new Prisma.Decimal(dto.targetAmount),
        currentAmount: new Prisma.Decimal(0),
        targetDate: dto.targetDate ? new Date(dto.targetDate) : null,
      },
    });
  }

  async findAll(userId: string) {
    const goals = await this.prisma.savingsGoal.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    return goals.map((g) => {
      const target = Number(g.targetAmount);
      const current = Number(g.currentAmount);
      const progressPct = target > 0 ? Math.min(100, Number(((current / target) * 100).toFixed(1))) : 0;
      return {
        ...g,
        targetAmount: target,
        currentAmount: current,
        progressPct,
      };
    });
  }

  async contribute(userId: string, goalId: string, dto: ContributeGoalDto) {
    const goal = await this.prisma.savingsGoal.findFirst({
      where: { id: goalId, userId },
    });
    if (!goal) {
      throw new NotFoundException('Savings goal not found');
    }

    const account = await this.prisma.account.findFirst({
      where: { id: dto.accountId, userId },
    });
    if (!account) {
      throw new NotFoundException('Account not found');
    }

    if (account.currency !== goal.currency) {
      throw new BadRequestException(
        `Account currency (${account.currency}) must match goal currency (${goal.currency})`,
      );
    }

    const amount = new Prisma.Decimal(dto.amount);
    if (account.balance.lt(amount)) {
      throw new BadRequestException('Insufficient account balance for contribution');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.account.update({
        where: { id: account.id },
        data: { balance: { decrement: amount } },
      });

      return tx.savingsGoal.update({
        where: { id: goal.id },
        data: { currentAmount: { increment: amount } },
      });
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.savingsGoal.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new NotFoundException('Savings goal not found');
    }
    return this.prisma.savingsGoal.delete({ where: { id } });
  }
}