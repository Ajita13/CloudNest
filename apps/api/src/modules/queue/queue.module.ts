import { Global, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { AppConfigService } from '../../config/app-config.module';

export const QUEUE_NAMES = {
  BUILDS: 'cloudnest-builds',
  UPTIME: 'cloudnest-uptime',
  DOMAINS: 'cloudnest-domains',
} as const;

@Injectable()
export class QueueService implements OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  public readonly buildsQueue: Queue;
  public readonly uptimeQueue: Queue;
  public readonly domainsQueue: Queue;

  constructor(private readonly config: AppConfigService) {
    const redisUrl = new URL(this.config.get('REDIS_URL'));
    const connection = {
      host: redisUrl.hostname,
      port: Number(redisUrl.port || 6379),
      password: redisUrl.password || undefined,
      maxRetriesPerRequest: null,
      lazyConnect: true,
      enableOfflineQueue: false,
    };

    this.buildsQueue = new Queue(QUEUE_NAMES.BUILDS, { connection });
    this.uptimeQueue = new Queue(QUEUE_NAMES.UPTIME, { connection });
    this.domainsQueue = new Queue(QUEUE_NAMES.DOMAINS, { connection });

    for (const queue of [this.buildsQueue, this.uptimeQueue, this.domainsQueue]) {
      queue.on('error', (err) => {
        this.logger.warn(`Queue [${queue.name}] connection warning: ${err.message}`);
      });
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([
      this.buildsQueue.close(),
      this.uptimeQueue.close(),
      this.domainsQueue.close(),
    ]);
  }
}

@Global()
@Module({
  providers: [QueueService],
  exports: [QueueService],
})
export class QueueModule {}
