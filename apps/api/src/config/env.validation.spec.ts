import { validate } from './env.validation';

const setNodeEnv = (value: string | undefined) => {
  (process.env as Record<string, string | undefined>).NODE_ENV = value;
};

describe('validate', () => {
  const originalEnv = process.env.NODE_ENV;
  const valid = {
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
    JWT_SECRET: 'a'.repeat(32),
    CORS_ORIGIN: 'https://app.example.com',
    RESEND_API_KEY: 're_test-key',
    EMAIL_FROM: 'verified@example.com',
  };

  afterEach(() => {
    setNodeEnv(originalEnv);
    jest.restoreAllMocks();
  });

  describe('in production', () => {
    beforeEach(() => setNodeEnv('production'));

    it('accepts a complete, strong configuration', () => {
      expect(() => validate(valid)).not.toThrow();
    });

    it('requires CORS_ORIGIN so credentials are never reflected to arbitrary origins', () => {
      const { CORS_ORIGIN, ...withoutCors } = valid;

      expect(() => validate(withoutCors)).toThrow('CORS_ORIGIN');
    });

    it('requires the selected provider configuration for production verification emails', () => {
      const { RESEND_API_KEY, EMAIL_FROM, ...withoutResend } = valid;

      expect(() => validate(withoutResend)).toThrow('RESEND_API_KEY and EMAIL_FROM');
    });

    it('requires the SendGrid key when SendGrid is selected', () => {
      const { RESEND_API_KEY, ...withoutResend } = valid;

      expect(() =>
        validate({
          ...withoutResend,
          EMAIL_PROVIDER: 'sendgrid',
          SENDGRID_API_KEY: undefined,
        }),
      ).toThrow('SENDGRID_API_KEY and EMAIL_FROM');
    });

    it('rejects a short JWT_SECRET', () => {
      expect(() => validate({ ...valid, JWT_SECRET: 'short' })).toThrow('at least 32 characters');
    });

    it('rejects a short JWT_REFRESH_SECRET', () => {
      expect(() => validate({ ...valid, JWT_REFRESH_SECRET: 'short' })).toThrow('JWT_REFRESH_SECRET');
    });

    it('requires both Google web OAuth credentials when either is configured', () => {
      expect(() => validate({ ...valid, GOOGLE_CLIENT_ID: 'web-client-id' })).toThrow(
        'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set together',
      );
    });

    it('requires the Google callback URL when web OAuth is configured', () => {
      expect(() =>
        validate({
          ...valid,
          GOOGLE_CLIENT_ID: 'web-client-id',
          GOOGLE_CLIENT_SECRET: 'web-client-secret',
        }),
      ).toThrow('GOOGLE_CALLBACK_URL must be set');
    });

    it('requires a monthly Price ID and webhook secret when Stripe is enabled', () => {
      expect(() => validate({ ...valid, STRIPE_SECRET_KEY: 'sk_test_key' })).toThrow(
        'STRIPE_PREMIUM_PRICE_ID and STRIPE_WEBHOOK_SECRET',
      );
    });

    it('rejects placeholder Price IDs and webhook secrets in production', () => {
      expect(() =>
        validate({
          ...valid,
          STRIPE_SECRET_KEY: 'sk_test_key',
          STRIPE_PREMIUM_PRICE_ID: 'price_...',
          STRIPE_WEBHOOK_SECRET: 'whsec_...',
          FRONTEND_URL: 'https://app.example.com',
        }),
      ).toThrow('STRIPE_PREMIUM_PRICE_ID');
    });

    it('fails fast when a required variable is missing', () => {
      const { DATABASE_URL, ...withoutDatabase } = valid;

      expect(() => validate(withoutDatabase)).toThrow();
    });
  });

  describe('in development', () => {
    it('warns instead of crashing when variables are missing', () => {
      setNodeEnv('development');
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

      expect(() => validate({})).not.toThrow();
      expect(warn).toHaveBeenCalled();
    });
  });
});
