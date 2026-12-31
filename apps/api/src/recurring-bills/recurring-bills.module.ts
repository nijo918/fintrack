import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { RecurringBillsController } from './recurring-bills.controller';
import { RecurringBillsService } from './recurring-bills.service';

@Module({
  imports: [PrismaModule],
  controllers: [RecurringBillsController],
  providers: [RecurringBillsService],
  exports: [RecurringBillsService],
})
export class RecurringBillsModule {}