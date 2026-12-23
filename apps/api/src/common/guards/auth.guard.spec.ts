import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ALLOW_UNVERIFIED_KEY } from '../decorators/allow-unverified.decorator';
import { JwtAuthGuard } from './auth.guard';

const mockPassportCanActivate = jest.fn();

jest.mock('@nestjs/passport', () => ({
  AuthGuard: () =>
    class {
      canActivate(context: ExecutionContext) {
        return mockPassportCanActivate(context);
      }
    },
}));

describe('JwtAuthGuard email verification', () => {
  const handler = () => undefined;
  const controller = class {};

  function createContext(user?: { isEmailVerified?: boolean }) {
    return {
      getHandler: () => handler,
      getClass: () => controller,
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    } as unknown as ExecutionContext;
  }

  function createGuard(allowUnverified = false, isPublic = false) {
    const reflector = {
      getAllAndOverride: (key: string) => {
        if (key === IS_PUBLIC_KEY) return isPublic;
        if (key === ALLOW_UNVERIFIED_KEY) return allowUnverified;
        return undefined;
      },
    } as unknown as Reflector;
    return new JwtAuthGuard(reflector);
  }

  beforeEach(() => {
    mockPassportCanActivate.mockReset();
    mockPassportCanActivate.mockResolvedValue(true);
  });

  it('blocks authenticated users whose email is not verified', async () => {
    await expect(createGuard().canActivate(createContext({ isEmailVerified: false }))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('allows the explicitly exempt verification endpoints for unverified users', async () => {
    await expect(
      createGuard(true).canActivate(createContext({ isEmailVerified: false })),
    ).resolves.toBe(true);
  });

  it('allows public routes without invoking passport authentication', async () => {
    await expect(createGuard(false, true).canActivate(createContext())).resolves.toBe(true);
    expect(mockPassportCanActivate).not.toHaveBeenCalled();
  });
});
