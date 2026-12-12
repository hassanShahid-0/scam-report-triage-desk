import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../enums';
import { RolesGuard } from './roles.guard';

function contextFor(role: Role | null): ExecutionContext {
  return {
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => ({ user: role ? { id: 'u', role } : undefined }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const reflector = new Reflector();
  const guard = new RolesGuard(reflector);

  afterEach(() => jest.restoreAllMocks());

  it('allows an OFFICER on an officer-only route', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockImplementation((key) => (key === 'roles' ? [Role.OFFICER] : undefined));
    expect(guard.canActivate(contextFor(Role.OFFICER))).toBe(true);
  });

  it('rejects a REPORTER on an officer-only route with 403', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockImplementation((key) => (key === 'roles' ? [Role.OFFICER] : undefined));
    expect(() => guard.canActivate(contextFor(Role.REPORTER))).toThrow(ForbiddenException);
  });

  it('allows any authenticated user when no @Roles() metadata is present', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(guard.canActivate(contextFor(Role.REPORTER))).toBe(true);
  });

  it('skips the check for @Public() routes', () => {
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockImplementation((key) => (key === 'isPublic' ? true : [Role.OFFICER]));
    expect(guard.canActivate(contextFor(null))).toBe(true);
  });
});
