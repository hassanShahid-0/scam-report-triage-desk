import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuditAction, Role } from '../common/enums';
import { AuthUser, JwtPayload } from '../common/types';
import { User } from '../users/user.entity';
import { PublicUser, UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { ChangePasswordDto, UpdateProfileDto } from './dto/update-profile.dto';

export interface AuthResponse {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
  user: PublicUser;
}

const INVALID_CREDENTIALS = 'Invalid email or password';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  hashPassword(plain: string): Promise<string> {
    return bcrypt.hash(plain, Number(this.config.get('BCRYPT_ROUNDS', 10)));
  }

  verifyPassword(plain: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }

  /** Public self-registration always creates a REPORTER; officers come only from the seed script. */
  async register(dto: RegisterDto): Promise<AuthResponse> {
    const existing = await this.users.findByEmail(dto.email);
    if (existing) throw new ConflictException('An account with this email already exists');

    const user = this.userRepo.create({
      fullName: dto.fullName,
      email: dto.email.toLowerCase(),
      passwordHash: await this.hashPassword(dto.password),
      role: Role.REPORTER,
    });
    await this.userRepo.save(user);
    return this.issueToken(user);
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this.users.findByEmailWithPassword(dto.email);
    // Same message for unknown email and wrong password: no user enumeration.
    if (!user || !user.isActive) throw new UnauthorizedException(INVALID_CREDENTIALS);
    const ok = await this.verifyPassword(dto.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException(INVALID_CREDENTIALS);
    return this.issueToken(user);
  }

  /** Logout = bump tokenVersion, which invalidates every token issued before now. */
  async logout(user: AuthUser): Promise<void> {
    await this.userRepo.increment({ id: user.id }, 'tokenVersion', 1);
  }

  /** Called by JwtAuthGuard for every protected request. */
  async validatePayload(payload: JwtPayload): Promise<AuthUser> {
    if (!payload?.sub) throw new UnauthorizedException('Invalid token');
    const user = await this.users.findById(payload.sub);
    if (!user || !user.isActive) throw new UnauthorizedException('Invalid token');
    if (user.tokenVersion !== payload.tv) {
      throw new UnauthorizedException('Token has been revoked, please log in again');
    }
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      tokenVersion: user.tokenVersion,
    };
  }

  async me(user: AuthUser) {
    const entity = await this.users.findById(user.id);
    if (!entity) throw new UnauthorizedException('Invalid token');
    return UsersService.toPublic(entity);
  }

  async updateProfile(user: AuthUser, dto: UpdateProfileDto) {
    const entity = await this.users.findById(user.id);
    if (!entity) throw new UnauthorizedException('Invalid token');
    const before = entity.fullName;
    entity.fullName = dto.fullName;
    await this.userRepo.save(entity);
    if (before !== dto.fullName) {
      await this.audit.record(null, {
        actor: user,
        action: AuditAction.UPDATE,
        entityType: 'User',
        entityId: user.id,
        summary: `${dto.fullName} updated their profile name`,
        changes: { fullName: { old: before, new: dto.fullName } },
      });
    }
    return UsersService.toPublic(entity);
  }

  /** Changing the password also revokes all existing sessions and returns a fresh token. */
  async changePassword(user: AuthUser, dto: ChangePasswordDto): Promise<AuthResponse> {
    const entity = await this.users.findByIdWithPassword(user.id);
    if (!entity) throw new UnauthorizedException('Invalid token');
    const ok = await this.verifyPassword(dto.currentPassword, entity.passwordHash);
    if (!ok) throw new BadRequestException(['currentPassword: Current password is incorrect']);
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(['newPassword: New password must differ from the current one']);
    }
    entity.passwordHash = await this.hashPassword(dto.newPassword);
    entity.tokenVersion += 1;
    await this.userRepo.save(entity);
    await this.audit.record(null, {
      actor: user,
      action: AuditAction.UPDATE,
      entityType: 'User',
      entityId: user.id,
      summary: `${entity.fullName} changed their password`,
      changes: { passwordChanged: { old: null, new: true } },
    });
    return this.issueToken(entity);
  }

  private async issueToken(user: User): Promise<AuthResponse> {
    const payload: JwtPayload = { sub: user.id, role: user.role, tv: user.tokenVersion };
    const accessToken = await this.jwt.signAsync(payload);
    return {
      accessToken,
      tokenType: 'Bearer',
      expiresIn: this.config.get<string>('JWT_EXPIRES_IN', '60m'),
      user: UsersService.toPublic(user),
    };
  }
}
