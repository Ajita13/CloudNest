import { Global, Injectable, Logger, Module } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { AppConfigService } from '../../config/app-config.module';
import type { MailProvider, SendMailInput, SendMailResult } from './mail.interface';

export class MockMailProvider implements MailProvider {
  public readonly outbox: Array<SendMailInput & { messageId: string; sentAt: string }> = [];

  async sendMail(input: SendMailInput): Promise<SendMailResult> {
    const messageId = `mock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    this.outbox.push({ ...input, messageId, sentAt: new Date().toISOString() });
    return { messageId, provider: 'mock' };
  }
}

export class SmtpMailProvider implements MailProvider {
  private readonly transporter: Transporter;

  constructor(
    private readonly fromAddress: string,
    host: string,
    port: number,
    secure: boolean,
    user?: string,
    pass?: string,
  ) {
    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      ...(user && pass ? { auth: { user, pass } } : {}),
    });
  }

  async sendMail(input: SendMailInput): Promise<SendMailResult> {
    const info = await this.transporter.sendMail({
      from: this.fromAddress,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });
    return { messageId: info.messageId, provider: 'smtp' };
  }
}

@Injectable()
export class MailService implements MailProvider {
  private readonly logger = new Logger(MailService.name);
  public readonly provider: MailProvider;

  constructor(private readonly config: AppConfigService) {
    if (this.config.get('MAIL_PROVIDER') === 'mock') {
      this.provider = new MockMailProvider();
    } else {
      this.provider = new SmtpMailProvider(
        this.config.get('MAIL_FROM'),
        this.config.get('SMTP_HOST'),
        this.config.get('SMTP_PORT'),
        this.config.get('SMTP_SECURE'),
        this.config.get('SMTP_USER') || undefined,
        this.config.get('SMTP_PASS') || undefined,
      );
    }
  }

  async sendMail(input: SendMailInput): Promise<SendMailResult> {
    this.logger.debug({ to: input.to, subject: input.subject }, 'Dispatching email');
    return this.provider.sendMail(input);
  }
}

@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
