import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AppConfigService } from '../../config/app-config.module';
import { PrismaService } from '../prisma/prisma.module';
import { RedisService } from '../redis/redis.module';
import { StorageService } from '../storage/storage.module';

@ApiTags('Health')
@Controller()
export class HealthController {
  constructor(
    private readonly config: AppConfigService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly storage: StorageService,
  ) {}

  @Get('health')
  @ApiOperation({ summary: 'Liveness probe' })
  @ApiResponse({ status: 200, description: 'API process is alive' })
  getHealth() {
    return {
      status: 'ok',
      service: 'cloudnest-api',
      environment: this.config.get('NODE_ENV'),
      timestamp: new Date().toISOString(),
    };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe checking PostgreSQL, Redis, and Object Storage' })
  @ApiResponse({ status: 200, description: 'All backing dependencies are ready' })
  @ApiResponse({ status: 503, description: 'One or more dependencies are unavailable' })
  async getReady(@Res() res: Response) {
    const [databaseOk, redisOk, storageOk] = await Promise.all([
      this.prisma.ping(),
      this.redis.ping(),
      this.storage.ping(),
    ]);

    const ready = databaseOk && redisOk && storageOk;
    const statusCode = ready ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;

    res.status(statusCode).json({
      status: ready ? 'ready' : 'degraded',
      checks: {
        database: databaseOk ? 'up' : 'down',
        redis: redisOk ? 'up' : 'down',
        storage: storageOk ? 'up' : 'down',
      },
      timestamp: new Date().toISOString(),
    });
  }
}
