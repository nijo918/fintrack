import { IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';

export enum AccountType {
  CASH = 'CASH',
  BANK = 'BANK',
  ECOCASH = 'ECOCASH',
  ONEMONEY = 'ONEMONEY',
  INNBUCKS = 'INNBUCKS',
}

export enum Currency {
  USD = 'USD',
  ZWG = 'ZWG',
}

export class CreateAccountDto {
  @IsNotEmpty()
  @IsString()
  name: string;

  @IsEnum(AccountType)
  type: AccountType;

  @IsOptional()
  @IsEnum(Currency)
  currency?: Currency;

  @IsOptional()
  @IsNumber()
  balance?: number;
}