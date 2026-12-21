import jwt, { type SignOptions } from 'jsonwebtoken';
import { config } from '../config';

export interface JwtPayload {
  sub: number;
  role: 'admin' | 'member';
  tv: number;
  did: string;
  jti: string;
}

export function signAuthToken(payload: JwtPayload): string {
  const options: SignOptions = {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, config.jwtSecret, options);
}

export function verifyAuthToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, config.jwtSecret, {
    algorithms: ['HS256'],
  }) as unknown as Record<string, unknown>;
  const sub = Number(decoded.sub);
  const tv = Number(decoded.tv);
  const role = decoded.role === 'admin' ? 'admin' : 'member';
  const did = typeof decoded.did === 'string' ? decoded.did : '';
  const jti = typeof decoded.jti === 'string' ? decoded.jti : '';
  if (!Number.isInteger(sub) || !Number.isInteger(tv) || !did || !jti) {
    throw new Error('Malformed token payload');
  }
  return { sub, role, tv, did, jti };
}
