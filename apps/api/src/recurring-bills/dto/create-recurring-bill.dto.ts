import { Currency, RecurrenceCadence } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  IsPositive,
} from 'class-validator';

export class CreateRecurringBillDto {
  @IsString()
  accountId!: string;

  @IsOptional()
  @IsString()
  categoryId?: string;

  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  provider?: string;

  @IsEnum(Currency)
  currency!: Currency;

  @IsNumber({ maxDecimalPlaces: 2 })
  @IsPositive()
  amount!: number;

  @IsEnum(RecurrenceCadence)
  cadence!: RecurrenceCadence;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  dayOfMonth?: number;

  @IsDateString()
  nextDueDate!: string;

  @IsOptional()
  @IsBoolean()
  autoPost?: boolean;
}