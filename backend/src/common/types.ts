import { Role } from './enums';

/** Shape of the user object attached to every authenticated request. */
export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  tokenVersion: number;
}

export interface JwtPayload {
  sub: string;
  role: Role;
  tv: number;
  iat?: number;
  exp?: number;
}
