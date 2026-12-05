import { Global, Injectable, Module } from '@nestjs/common';
import { parseServerEnv, type ServerEnv } from '@cloudnest/shared';

@Injectable()
export class AppConfigService {
  private readonly env: ServerEnv;

  constructor(rawEnv: Record<string, string | undefined> = process.env) {
    this.env = parseServerEnv(rawEnv);
  }

  get all(): ServerEnv {
    return this.env;
  }

  get<K extends keyof ServerEnv>(key: K): ServerEnv[K] {
    return this.env[key];
  }

  get corsOrigins(): string[] {
    return this.env.CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
  }
}

@Global()
@Module({
  providers: [
    {
      provide: AppConfigService,
      useFactory: () => new AppConfigService(process.env),
    },
  ],
  exports: [AppConfigService],
})
export class AppConfigModule {}
