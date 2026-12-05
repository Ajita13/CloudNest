import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { AppConfigModule, AppConfigService } from './config/app-config.module';
import { RequestIdMiddleware, type RequestWithId } from './common/middleware/request-id.middleware';
import { PrismaModule } from './modules/prisma/prisma.module';
import { RedisModule } from './modules/redis/redis.module';
import { QueueModule } from './modules/queue/queue.module';
import { StorageModule } from './modules/storage/storage.module';
import { MailModule } from './modules/mail/mail.module';
import { HealthModule } from './modules/health/health.module';

@Module({
  imports: [
    AppConfigModule,
    LoggerModule.forRootAsync({
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL'),
          genReqId: (req) => (req as RequestWithId).id ?? 'unknown',
          redact: {
            paths: ['req.headers.authorization', 'req.headers.cookie', '*.password', '*.token'],
            remove: true,
          },
          autoLogging: config.get('NODE_ENV') !== 'test',
        },
      }),
    }),
    PrismaModule,
    RedisModule,
    QueueModule,
    StorageModule,
    MailModule,
    HealthModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
