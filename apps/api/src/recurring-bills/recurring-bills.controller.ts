import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateRecurringBillDto } from './dto/create-recurring-bill.dto';
import { UpdateRecurringBillDto } from './dto/update-recurring-bill.dto';
import { RecurringBillsService } from './recurring-bills.service';

@UseGuards(JwtAuthGuard)
@Controller('recurring-bills')
export class RecurringBillsController {
  constructor(private readonly recurringBillsService: RecurringBillsService) {}

  private getUserId(req: { user?: { userId?: string; sub?: string; id?: string } }): string {
    return req.user?.userId ?? req.user?.sub ?? req.user?.id ?? '';
  }

  @Get()
  findAll(@Req() req: { user?: { userId?: string; sub?: string; id?: string } }) {
    return this.recurringBillsService.findAll(this.getUserId(req));
  }

  @Post()
  create(
    @Req() req: { user?: { userId?: string; sub?: string; id?: string } },
    @Body() dto: CreateRecurringBillDto,
  ) {
    return this.recurringBillsService.create(this.getUserId(req), dto);
  }

  @Patch(':id')
  update(
    @Req() req: { user?: { userId?: string; sub?: string; id?: string } },
    @Param('id') id: string,
    @Body() dto: UpdateRecurringBillDto,
  ) {
    return this.recurringBillsService.update(this.getUserId(req), id, dto);
  }

  @Post(':id/pay')
  pay(
    @Req() req: { user?: { userId?: string; sub?: string; id?: string } },
    @Param('id') id: string,
    @Headers('x-client-id') clientId?: string,
  ) {
    return this.recurringBillsService.pay(this.getUserId(req), id, clientId);
  }

  @Delete(':id')
  remove(
    @Req() req: { user?: { userId?: string; sub?: string; id?: string } },
    @Param('id') id: string,
  ) {
    return this.recurringBillsService.remove(this.getUserId(req), id);
  }
}