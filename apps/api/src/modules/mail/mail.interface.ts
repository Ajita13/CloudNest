export interface SendMailInput {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface SendMailResult {
  messageId: string;
  provider: 'smtp' | 'mock';
}

export interface MailProvider {
  sendMail(input: SendMailInput): Promise<SendMailResult>;
}
