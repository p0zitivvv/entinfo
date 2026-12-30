import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { config } from './config.js';
import { db, newId, nowIso } from './db.js';

export interface AuthUser {
  id: string;
  email: string;
  role: 'student' | 'admin';
  full_name: string;
  locale: 'ru' | 'kk';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

interface TokenPayload {
  sub: string;
  role: 'student' | 'admin';
  exp: number;
}

export function signToken(userId: string, role: 'student' | 'admin'): string {
  const payload: TokenPayload = {
    sub: userId,
    role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', config.authSecret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', config.authSecret).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as TokenPayload;
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function getOrCreateDefaultStudent(): AuthUser {
  const email = 'student@infoent.kz';
  let row = db
    .prepare(
      `SELECT u.id, u.email, u.role, p.full_name, p.locale
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
       WHERE u.email = ?`
    )
    .get(email) as AuthUser | undefined;

  if (!row) {
    const id = newId();
    const ts = nowIso();
    db.prepare('INSERT INTO users (id, email, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      id,
      email,
      hashPassword(crypto.randomBytes(16).toString('hex')),
      'student',
      ts,
      ts
    );
    db.prepare(
      `INSERT INTO profiles (id, user_id, full_name, locale, target_score, grade, created_at, updated_at)
       VALUES (?, ?, ?, 'ru', 40, '11', ?, ?)`
    ).run(newId(), id, 'Ученик ЕНТ', ts, ts);

    row = {
      id,
      email,
      role: 'student',
      full_name: 'Ученик ЕНТ',
      locale: 'ru',
    };
  }
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    full_name: row.full_name || 'Ученик ЕНТ',
    locale: (row.locale as 'ru' | 'kk') || 'ru',
  };
}

export function attachUser(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let token = '';
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  }
  if (token) {
    const payload = verifyToken(token);
    if (payload) {
      const row = db
        .prepare(
          `SELECT u.id, u.email, u.role, p.full_name, p.locale
           FROM users u
           LEFT JOIN profiles p ON p.user_id = u.id
           WHERE u.id = ?`
        )
        .get(payload.sub) as AuthUser | undefined;
      if (row) {
        req.user = {
          id: row.id,
          email: row.email,
          role: row.role,
          full_name: row.full_name || row.email,
          locale: (row.locale as 'ru' | 'kk') || 'ru',
        };
        next();
        return;
      }
    }
  }
  // No login required for students: automatically attach local student profile
  req.user = getOrCreateDefaultStudent();
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Требуется авторизация. Войдите в аккаунт.' });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Требуется авторизация администратора.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Доступ запрещён. Нужны права администратора.' });
    return;
  }
  next();
}
