import { IsEnum, IsNumber, IsOptional, IsPositive, IsString, IsUUID, Matches } from 'class-validator';
import { Currency } from '@prisma/client';

export class CreateBudgetDto {
  @IsUUID()
  categoryId: string;

  @IsEnum(Currency)
  currency: Currency;

  @IsNumber()
  @IsPositive()
  limitAmount: number;

  // Format: YYYY-MM (defaults to current UTC month if omitted)
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}$/, { message: 'period must be YYYY-MM' })
  period?: string;
}