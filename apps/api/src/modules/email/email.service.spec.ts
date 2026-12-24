import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { EmailService } from './email.service';

jest.mock('axios');
const mockedPost = axios.post as jest.Mock;

const RESET_URL = 'https://app.example.com/reset-password?token=secret-token-value';

function buildService(settings: Record<string, string | undefined>): EmailService {
  const config = { get: (key: string) => settings[key] };
  return new EmailService(config as unknown as ConfigService);
}

describe('EmailService', () => {
  const originalEnv = process.env.NODE_ENV;
  let logSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    if (jest.isMockFunction(axios.isAxiosError)) {
      (axios.isAxiosError as jest.Mock).mockImplementation((error) => Boolean(error?.isAxiosError));
    }
    logSpy = jest.spyOn(Logger.prototype, 'log');
    warnSpy = jest.spyOn(Logger.prototype, 'warn');
    errorSpy = jest.spyOn(Logger.prototype, 'error');
  });

  afterEach(() => {
    (process.env as Record<string, string | undefined>).NODE_ENV = originalEnv;
    jest.restoreAllMocks();
  });

  describe('when configured', () => {
    const settings = {
      EMAIL_PROVIDER: 'sendgrid',
      SENDGRID_API_KEY: 'SG.test-key',
      EMAIL_SENDER: 'App <no-reply@example.com>',
    };

    it('sends the reset link through SendGrid with the configured sender and API key', async () => {
      mockedPost.mockResolvedValue({ status: 200 });

      await buildService(settings).sendPasswordReset('user@example.com', RESET_URL);

      const [url, body, options] = mockedPost.mock.calls[0];
      expect(url).toBe('https://api.sendgrid.com/v3/mail/send');
      expect(body).toMatchObject({
        from: { email: 'no-reply@example.com', name: 'App' },
        personalizations: [{ to: [{ email: 'user@example.com' }] }],
      });
      expect(body.content[0].value).toContain(RESET_URL);
      expect(options.headers.Authorization).toBe('Bearer SG.test-key');
    });

    it('sends through the provider selected in the environment', async () => {
      mockedPost.mockResolvedValue({ status: 200 });

      await buildService({
        EMAIL_PROVIDER: 'resend',
        RESEND_API_KEY: 're_test-key',
        EMAIL_FROM: 'Introvert Corner <verified@example.com>',
      }).sendEmailVerification('user@example.com', 'https://app.example.com/verify-email?token=abc');

      const [url, body, options] = mockedPost.mock.calls[0];
      expect(url).toBe('https://api.resend.com/emails');
      expect(body).toMatchObject({
        from: 'Introvert Corner <verified@example.com>',
        to: ['user@example.com'],
        subject: 'Verify your Introvert Corner email',
      });
      expect(body.html).toContain('https://app.example.com/verify-email?token=abc');
      expect(options.headers.Authorization).toBe('Bearer re_test-key');
    });

    it('escapes the link when embedding it in HTML', async () => {
      mockedPost.mockResolvedValue({ status: 200 });

      await buildService(settings).sendPasswordReset('user@example.com', 'https://x.test/?a=1&b="2"');

      expect(mockedPost.mock.calls[0][1].content[0].value).toContain('a=1&amp;b=&quot;2&quot;');
    });

    it('keeps password reset responses generic when delivery fails and avoids logging the full address', async () => {
      mockedPost.mockRejectedValue(new Error('provider down'));

      await expect(buildService(settings).sendPasswordReset('user@example.com', RESET_URL)).resolves.toBeUndefined();

      const logged = JSON.stringify(errorSpy.mock.calls);
      expect(logged).not.toContain('secret-token-value');
      expect(logged).not.toContain('user@example.com');
    });
  });

  describe('sendEmailVerification', () => {
    it('sends the verification link through SendGrid', async () => {
      mockedPost.mockResolvedValue({ status: 200 });

      await buildService({
        EMAIL_PROVIDER: 'sendgrid',
        SENDGRID_API_KEY: 'SG.test-key',
        EMAIL_SENDER: 'verified@example.com',
      }).sendEmailVerification('user@example.com', 'https://app.example.com/verify-email?token=abc');

      const [url, body, options] = mockedPost.mock.calls[0];
      expect(url).toBe('https://api.sendgrid.com/v3/mail/send');
      expect(body.personalizations[0].to).toEqual([{ email: 'user@example.com' }]);
      expect(body.content[0].value).toContain('https://app.example.com/verify-email?token=abc');
      expect(options.headers.Authorization).toBe('Bearer SG.test-key');
    });

    it('surfaces verification delivery failures to the caller without logging sensitive details', async () => {
      mockedPost.mockRejectedValue({ isAxiosError: true, response: { status: 401 } });

      await expect(
        buildService({ EMAIL_PROVIDER: 'sendgrid', SENDGRID_API_KEY: 'SG.test-key' }).sendEmailVerification(
          'user@example.com',
          'https://app.example.com/verify-email?token=secret-token',
        ),
      ).rejects.toThrow('Transactional email delivery failed');

      const logged = JSON.stringify(errorSpy.mock.calls);
      expect(logged).toContain('sendgrid HTTP 401');
      expect(logged).not.toContain('secret-token');
      expect(logged).not.toContain('user@example.com');
    });

    it('never logs the link in production when unconfigured', async () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';

      await expect(
        buildService({}).sendEmailVerification('user@example.com', 'https://x.test/verify-email?token=top-secret'),
      ).rejects.toThrow('resend is not configured');

      expect(JSON.stringify([...logSpy.mock.calls, ...warnSpy.mock.calls])).not.toContain('top-secret');
    });
  });

  describe('when not configured', () => {
    it('skips sending in production and never logs the reset link', async () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';

      await buildService({}).sendPasswordReset('user@example.com', RESET_URL);

      expect(mockedPost).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalled();
      expect(JSON.stringify([...logSpy.mock.calls, ...warnSpy.mock.calls])).not.toContain('secret-token-value');
    });

    it('prints the link for developers outside production', async () => {
      (process.env as Record<string, string | undefined>).NODE_ENV = 'development';

      await buildService({}).sendPasswordReset('user@example.com', RESET_URL);

      expect(mockedPost).not.toHaveBeenCalled();
      expect(JSON.stringify(logSpy.mock.calls)).toContain('secret-token-value');
    });
  });
});
