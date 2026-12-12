import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Role } from '../common/enums';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const user = {
    id: 'u1',
    email: 'a@b.test',
    fullName: 'A',
    role: Role.REPORTER,
    tokenVersion: 3,
    isActive: true,
  } as User;
  const users = { findById: jest.fn(async () => user) } as unknown as UsersService;
  const config = new ConfigService({ BCRYPT_ROUNDS: 10, JWT_EXPIRES_IN: '60m' });
  const service = new AuthService(
    {} as Repository<User>,
    users,
    new JwtService({ secret: 'unit-test-secret' }),
    config,
    {} as AuditService,
  );

  it('hashes passwords with bcrypt and verifies them', async () => {
    const hash = await service.hashPassword('Secret123');
    expect(hash).not.toContain('Secret123');
    expect(hash).toMatch(/^\$2[aby]\$10\$/);
    await expect(service.verifyPassword('Secret123', hash)).resolves.toBe(true);
    await expect(service.verifyPassword('wrong-pass1', hash)).resolves.toBe(false);
  });

  it('accepts a token whose version matches the user', async () => {
    await expect(
      service.validatePayload({ sub: 'u1', role: Role.REPORTER, tv: 3 }),
    ).resolves.toMatchObject({ id: 'u1', role: Role.REPORTER });
  });

  it('rejects a token issued before logout (stale tokenVersion)', async () => {
    await expect(
      service.validatePayload({ sub: 'u1', role: Role.REPORTER, tv: 2 }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a token for a deactivated user', async () => {
    (users.findById as jest.Mock).mockResolvedValueOnce({ ...user, isActive: false });
    await expect(
      service.validatePayload({ sub: 'u1', role: Role.REPORTER, tv: 3 }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
