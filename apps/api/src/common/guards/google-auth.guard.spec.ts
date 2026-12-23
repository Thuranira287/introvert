import { ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleAuthGuard } from './google-auth.guard';

describe('GoogleAuthGuard', () => {
  it('returns to login with a helpful error when Google OAuth is not configured', () => {
    const response = { redirect: jest.fn() };
    const config = { get: jest.fn().mockReturnValue(undefined) };
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ path: '/api/v1/auth/google' }),
        getResponse: () => response,
      }),
    } as unknown as ExecutionContext;
    const guard = new GoogleAuthGuard(config as unknown as ConfigService);

    expect(guard.canActivate(context)).toBe(true);
    expect(response.redirect).toHaveBeenCalledWith(
      'http://localhost:3000/login?error=google_not_configured',
    );
  });
});
