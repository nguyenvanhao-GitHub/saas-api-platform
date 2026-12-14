import {
  Controller,
  Get,
  Headers,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import {
  AuthUserPayload,
  CurrentUser,
  JwtAuthGuard,
} from '../../core/auth/auth-guards';
import { ok } from '../../core/http/api-response';
import { GatewayService } from './gateway.service';

@ApiTags('SaaS Gateway & Rate Limiting')
@Controller('gateway')
export class GatewayController {
  constructor(private readonly gatewayService: GatewayService) {}

  @Post('execute')
  @ApiOperation({ summary: 'Execute API through metered Redis rate-limited gateway' })
  async execute(
    @Headers('x-api-key') apiKey: string,
    @Query('endpoint') endpoint = '/v1/data/query',
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const result = await this.gatewayService.executeApi(
      apiKey,
      endpoint,
      req.ip || '127.0.0.1',
    );

    const resetSeconds = 60 - (Math.floor(Date.now() / 1000) % 60);
    res.setHeader('X-Request-Id', `req_${uuidv4().replace(/-/g, '')}`);
    res.setHeader('X-RateLimit-Limit', String(result.rateLimitPerMinute));
    res.setHeader('X-RateLimit-Remaining', String(result.remainingQuota));
    res.setHeader('X-RateLimit-Reset-Seconds', String(resetSeconds));

    return res.status(200).json(ok(result, 'Giao dịch API thành công'));
  }

  @Get('stats/me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get realtime API usage stats from Redis' })
  async getMyStats(@CurrentUser() user: AuthUserPayload) {
    return ok(await this.gatewayService.getUserStats(user.userId));
  }
}
