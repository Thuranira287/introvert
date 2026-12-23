import { ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthGuard } from '@nestjs/passport';
import { Response } from 'express';

@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  constructor(private readonly config: ConfigService) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<{ path: string }>();
    const clientId = this.config.get<string>('GOOGLE_CLIENT_ID');
    const clientSecret = this.config.get<string>('GOOGLE_CLIENT_SECRET');

    if (request.path.endsWith('/auth/google') && (!clientId || !clientSecret)) {
      const frontendUrl = (
        this.config.get<string>('FRONTEND_URL') ||
        this.config.get<string>('CORS_ORIGIN')?.split(',')[0] ||
        'http://localhost:3000'
      ).replace(/\/+$/, '');
      context
        .switchToHttp()
        .getResponse<Response>()
        .redirect(`${frontendUrl}/login?error=google_not_configured`);
      return true;
    }

    return super.canActivate(context);
  }
}
