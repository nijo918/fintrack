import { IsNumber, IsPositive, IsUUID } from 'class-validator';

export class ContributeGoalDto {
  @IsUUID()
  accountId: string;

  @IsNumber()
  @IsPositive()
  amount: number;
}