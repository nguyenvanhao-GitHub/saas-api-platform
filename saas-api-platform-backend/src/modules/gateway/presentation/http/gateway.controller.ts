import {
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { CurrentUser, Public } from '../../../../shared/auth/decorators';
import { ok } from '../../../../shared/http/api-response';
import { GatewayExecutionService } from '../../application/gateway-execution.service';
import { ExecuteQueryDto } from './dto/gateway.dto';

@ApiTags('Gateway')
@Controller('gateway')
export class GatewayController {
  constructor(private readonly gateway: GatewayExecutionService) {}

  @Public()
  @Post('execute')
  @HttpCode(HttpStatus.OK)
  @ApiSecurity('X-API-KEY')
  @ApiOperation({ summary: 'Execute an API call through the metered, rate-limited gateway' })
  async execute(
    @Headers('x-api-key') apiKey: string,
    @Query() query: ExecuteQueryDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.gateway.executeApi(apiKey, query.endpoint, req.ip ?? '127.0.0.1');
    res.setHeader('X-Request-Id', `req_${randomUUID().replace(/-/g, '')}`);
    res.setHeader('X-RateLimit-Limit', String(result.rateLimitPerMinute));
    res.setHeader('X-RateLimit-Remaining', String(result.remainingQuota));
    return ok(result, 'Giao dịch API thành công');
  }

  @Get('stats/me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Realtime usage statistics for the current user' })
  async myStats(@CurrentUser() user: AuthUser) {
    return ok(await this.gateway.getUserStats(user.userId));
  }
}
