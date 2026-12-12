import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { JwtPayload } from '../types';
import { AuthService } from '../../auth/auth.service';

/**
 * Global guard: every route needs a valid Bearer token unless it is marked @Public().
 * 1. verifies the JWT signature and expiry,
 * 2. loads the user and compares the token's `tv` claim with users.tokenVersion,
 *    so a logout (which bumps tokenVersion) revokes every earlier token.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly auth: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const header: string | undefined = request.headers?.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing bearer token');
    }
    const token = header.slice(7).trim();

    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch (err) {
      const expired = (err as Error)?.name === 'TokenExpiredError';
      throw new UnauthorizedException(expired ? 'Token has expired' : 'Invalid token');
    }

    request.user = await this.auth.validatePayload(payload);
    return true;
  }
}
