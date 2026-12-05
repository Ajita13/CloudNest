import { describe, expect, it } from 'vitest';
import { AppConfigService } from '../../config/app-config.module';
import { MailService, MockMailProvider } from './mail.module';

describe('MailService', () => {
  it('records messages in MockMailProvider when MAIL_PROVIDER=mock', async () => {
    const config = new AppConfigService({ MAIL_PROVIDER: 'mock' });
    const mailService = new MailService(config);

    const result = await mailService.sendMail({
      to: 'user@example.com',
      subject: 'Welcome to CloudNest',
      text: 'Verify your email',
    });

    expect(result.provider).toBe('mock');
    expect(mailService.provider).toBeInstanceOf(MockMailProvider);
    expect((mailService.provider as MockMailProvider).outbox).toHaveLength(1);
  });
});
