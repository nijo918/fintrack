import { Injectable, NotFoundException } from '@nestjs/common';
import { TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';

const DEFAULT_CATEGORIES: Array<{ name: string; type: TransactionType; icon: string }> = [
  { name: 'Allowance / Salary', type: 'INCOME', icon: 'wallet' },
  { name: 'Side Hustle', type: 'INCOME', icon: 'briefcase' },
  { name: 'Groceries', type: 'EXPENSE', icon: 'shopping-cart' },
  { name: 'Transport / Kombi', type: 'EXPENSE', icon: 'bus' },
  { name: 'Airtime & Data', type: 'EXPENSE', icon: 'smartphone' },
  { name: 'Rent & Utilities', type: 'EXPENSE', icon: 'home' },
  { name: 'Tuition & Books', type: 'EXPENSE', icon: 'book' },
  { name: 'EcoCash / Bank Fees', type: 'EXPENSE', icon: 'percent' },
];

@Injectable()
export class CategoriesService {
  constructor(private prisma: PrismaService) {}

  async findAll(userId: string) {
    let categories = await this.prisma.category.findMany({
      where: { userId },
      orderBy: [{ type: 'asc' }, { name: 'asc' }],
    });

    if (categories.length === 0) {
      await this.prisma.category.createMany({
        data: DEFAULT_CATEGORIES.map((c) => ({ ...c, userId })),
      });
      categories = await this.prisma.category.findMany({
        where: { userId },
        orderBy: [{ type: 'asc' }, { name: 'asc' }],
      });
    }

    return categories;
  }

  create(userId: string, dto: CreateCategoryDto) {
    return this.prisma.category.create({
      data: {
        userId,
        name: dto.name,
        type: dto.type,
        icon: dto.icon,
      },
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.category.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      throw new NotFoundException('Category not found');
    }
    return this.prisma.category.delete({ where: { id } });
  }
}