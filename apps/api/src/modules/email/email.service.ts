import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';

const SENDGRID_ENDPOINT = 'https://api.sendgrid.com/v3/mail/send';
const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const REQUEST_TIMEOUT_MS = 10_000;
const DEFAULT_FROM = 'Introvert Corner <no-reply@introvertcorner.app>';
type EmailProvider = 'resend' | 'sendgrid';

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  return `${local.slice(0, 1)}***@${domain ?? ''}`;
}

/**
 * Transactional email through the provider configured in the environment.
 * Provider failures are logged and surfaced to callers.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly apiKey?: string;
  private readonly sender: string;
  private readonly provider: EmailProvider;
  private readonly isProduction: boolean;

  constructor(config: ConfigService) {
    this.provider = config.get<EmailProvider>('EMAIL_PROVIDER') || 'resend';
    this.apiKey = config.get<string>(this.provider === 'resend' ? 'RESEND_API_KEY' : 'SENDGRID_API_KEY') || undefined;
    this.sender = config.get<string>('EMAIL_FROM') || config.get<string>('EMAIL_SENDER') || DEFAULT_FROM;
    this.isProduction = process.env.NODE_ENV === 'production';
  }

  async sendPasswordReset(to: string, resetUrl: string): Promise<void> {
    if (!this.apiKey && !this.isProduction) {
      // Local development convenience only; reset links are never logged in production.
      this.logger.log(`Password reset link for ${maskEmail(to)}: ${resetUrl}`);
    }

    const safeUrl = escapeHtml(resetUrl);
    try {
      await this.send(
        to,
        'Reset your Introvert Corner password',
        `<p>We received a request to reset your password.</p>
<p><a href="${safeUrl}">Choose a new password</a></p>
<p>This link expires in one hour. If you didn't request it, you can safely ignore this email.</p>`,
      );
    } catch {
      // Keep the response generic so password-reset requests don't reveal whether an address exists.
    }
  }

  async sendEmailVerification(to: string, verifyUrl: string): Promise<boolean> {
    if (!this.apiKey && !this.isProduction) {
      this.logger.log(`Email verification link for ${maskEmail(to)}: ${verifyUrl}`);
    }

    return this.send(
      to,
      'Verify your Introvert Corner email',
      `<p>Welcome to Introvert Corner.</p>
<p><a href="${escapeHtml(verifyUrl)}">Verify your email address</a></p>
<p>This link expires in 24 hours. If you didn't create an account, you can ignore this email.</p>`,
    );
  }

  private async send(to: string, subject: string, html: string): Promise<boolean> {
    if (!this.apiKey) {
      const keyName = this.provider === 'resend' ? 'RESEND_API_KEY' : 'SENDGRID_API_KEY';
      this.logger.warn(`Email "${subject}" to ${maskEmail(to)} was not sent: ${keyName} is not configured`);
      if (this.isProduction) throw new Error(`${this.provider} is not configured`);
      return false;
    }

    try {
      await axios.post(
        this.provider === 'resend' ? RESEND_ENDPOINT : SENDGRID_ENDPOINT,
        this.provider === 'resend'
          ? { from: this.sender, to: [to], subject, html }
          : {
              personalizations: [{ to: [{ email: to }] }],
              from: this.getSendGridSender(),
              subject,
              content: [{ type: 'text/html', value: html }],
            },
        { headers: { Authorization: `Bearer ${this.apiKey}` }, timeout: REQUEST_TIMEOUT_MS },
      );
      return true;
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      this.logger.error(
        `Failed to send email "${subject}" to ${maskEmail(to)}${status ? ` (${this.provider} HTTP ${status})` : ''}`,
      );
      throw new Error('Transactional email delivery failed');
    }
  }

  private getSendGridSender(): { email: string; name?: string } {
    const senderMatch = this.sender.match(/^(.*?)\s*<([^<>]+)>$/);
    return senderMatch
      ? { email: senderMatch[2].trim(), name: senderMatch[1].trim() || 'Introvert Corner' }
      : { email: this.sender };
  }
}
