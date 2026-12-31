import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SavingsGoalsService } from './savings-goals.service';
import { CreateSavingsGoalDto } from './dto/create-savings-goal.dto';
import { ContributeGoalDto } from './dto/contribute-goal.dto';

@UseGuards(JwtAuthGuard)
@Controller('savings-goals')
export class SavingsGoalsController {
  constructor(private goalsService: SavingsGoalsService) {}

  @Post()
  create(@Req() req: any, @Body() dto: CreateSavingsGoalDto) {
    return this.goalsService.create(req.user.id, dto);
  }

  @Get()
  findAll(@Req() req: any) {
    return this.goalsService.findAll(req.user.id);
  }

  @Post(':id/contribute')
  contribute(@Req() req: any, @Param('id') id: string, @Body() dto: ContributeGoalDto) {
    return this.goalsService.contribute(req.user.id, id, dto);
  }

  @Delete(':id')
  remove(@Req() req: any, @Param('id') id: string) {
    return this.goalsService.remove(req.user.id, id);
  }
}