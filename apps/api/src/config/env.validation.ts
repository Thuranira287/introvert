import { plainToInstance } from 'class-transformer';
import { IsEnum, IsIn, IsNumber, IsOptional, IsString, Matches, validateSync } from 'class-validator';

enum Environment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
}

enum EmailProvider {
  Resend = 'resend',
  SendGrid = 'sendgrid',
}

class EnvironmentVariables {
  @IsEnum(Environment)
  @IsOptional()
  NODE_ENV: Environment = Environment.Development;

  @IsNumber()
  @IsOptional()
  PORT: number = 4000;

  @IsString()
  DATABASE_URL: string;

  @IsString()
  JWT_SECRET: string;

  @IsString()
  @IsOptional()
  JWT_REFRESH_SECRET?: string;

  @IsString()
  @IsOptional()
  GEMINI_API_KEY?: string;

  @IsString()
  @IsOptional()
  OPENAI_API_KEY?: string;

  @IsString()
  @IsOptional()
  OLLAMA_BASE_URL?: string;

  @IsString()
  @IsOptional()
  FIREBASE_PROJECT_ID?: string;

  @IsString()
  @IsOptional()
  CORS_ORIGIN?: string;

  @IsString()
  @IsOptional()
  STRIPE_SECRET_KEY?: string;

  @IsString()
  @IsOptional()
  @Matches(/^price_[A-Za-z0-9]+$/)
  STRIPE_PREMIUM_PRICE_ID?: string;

  @IsString()
  @IsOptional()
  @Matches(/^whsec_[A-Za-z0-9]+$/)
  STRIPE_WEBHOOK_SECRET?: string;

  @IsString()
  @IsOptional()
  DISABLE_CRON?: string;

  @IsString()
  @IsOptional()
  @IsIn(Object.values(EmailProvider))
  EMAIL_PROVIDER: EmailProvider = EmailProvider.Resend;

  @IsString()
  @IsOptional()
  RESEND_API_KEY?: string;

  @IsString()
  @IsOptional()
  SENDGRID_API_KEY?: string;

  @IsString()
  @IsOptional()
  EMAIL_FROM?: string;

  @IsString()
  @IsOptional()
  EMAIL_SENDER?: string;

  @IsString()
  @IsOptional()
  FRONTEND_URL?: string;

  @IsString()
  @IsOptional()
  GOOGLE_CLIENT_ID?: string;

  @IsString()
  @IsOptional()
  GOOGLE_CLIENT_SECRET?: string;

  @IsString()
  @IsOptional()
  GOOGLE_CALLBACK_URL?: string;

  @IsString()
  @IsOptional()
  GOOGLE_IOS_CLIENT_ID?: string;

  @IsString()
  @IsOptional()
  GOOGLE_ANDROID_CLIENT_ID?: string;

  @IsString()
  @IsOptional()
  CLOUDINARY_CLOUD_NAME?: string;

  @IsString()
  @IsOptional()
  CLOUDINARY_API_KEY?: string;

  @IsString()
  @IsOptional()
  CLOUDINARY_API_SECRET?: string;
}

const MIN_PRODUCTION_SECRET_LENGTH = 32;

export function validate(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig, { skipMissingProperties: false });

  if (errors.length > 0) {
    // In development, warn instead of crashing so partial .env setups still run.
    if (process.env.NODE_ENV === 'production') {
      throw new Error(errors.toString());
    }
    // eslint-disable-next-line no-console
    console.warn('[env] Missing/invalid environment variables:', errors.map((e) => e.property).join(', '));
  }

  if (process.env.NODE_ENV === 'production') {
    if (!validatedConfig.CORS_ORIGIN) {
      throw new Error('CORS_ORIGIN must be set in production');
    }

    const hasGoogleClientId = Boolean(validatedConfig.GOOGLE_CLIENT_ID);
    const hasGoogleClientSecret = Boolean(validatedConfig.GOOGLE_CLIENT_SECRET);
    if (hasGoogleClientId !== hasGoogleClientSecret) {
      throw new Error('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set together');
    }
    if (hasGoogleClientId && !validatedConfig.GOOGLE_CALLBACK_URL) {
      throw new Error('GOOGLE_CALLBACK_URL must be set when Google sign-in is enabled');
    }
    if (validatedConfig.STRIPE_SECRET_KEY) {
      if (!validatedConfig.STRIPE_PREMIUM_PRICE_ID || !validatedConfig.STRIPE_WEBHOOK_SECRET) {
        throw new Error('STRIPE_PREMIUM_PRICE_ID and STRIPE_WEBHOOK_SECRET must be set when Stripe is enabled');
      }
      if (!validatedConfig.FRONTEND_URL) {
        throw new Error('FRONTEND_URL must be set when Stripe Checkout is enabled');
      }
    }
    const emailApiKey =
      validatedConfig.EMAIL_PROVIDER === EmailProvider.Resend
        ? validatedConfig.RESEND_API_KEY
        : validatedConfig.SENDGRID_API_KEY;
    if (!emailApiKey || !(validatedConfig.EMAIL_FROM || validatedConfig.EMAIL_SENDER)) {
      const keyName = validatedConfig.EMAIL_PROVIDER === EmailProvider.Resend ? 'RESEND_API_KEY' : 'SENDGRID_API_KEY';
      throw new Error(`${keyName} and EMAIL_FROM (or EMAIL_SENDER) must be set in production`);
    }

    const weak = (['JWT_SECRET', 'JWT_REFRESH_SECRET'] as const).filter((key) => {
      const value = validatedConfig[key];
      return value !== undefined && value.length < MIN_PRODUCTION_SECRET_LENGTH;
    });
    if (weak.length > 0) {
      throw new Error(`${weak.join(', ')} must be at least ${MIN_PRODUCTION_SECRET_LENGTH} characters in production`);
    }
  }

  return validatedConfig;
}
