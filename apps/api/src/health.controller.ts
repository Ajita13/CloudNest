import { Controller, Get } from '@nestjs/common';
import { parseServerEnv } from '@cloudnest/shared';

@Controller('health')
export class HealthController {
  @Get()
  getHealth() {
    const env = parseServerEnv(process.env);
    return {
      status: 'ok',
      service: 'cloudnest-api',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    };
  }
}
