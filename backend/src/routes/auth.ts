import { Router } from 'express';
import { z } from 'zod';
import { db, newId, nowIso } from '../db.js';
import { hashPassword, requireAuth, signToken, verifyPassword } from '../auth.js';

const router = Router();

const registerSchema = z.object({
  email: z.string().email('Введите корректный email'),
  password: z.string().min(6, 'Пароль должен содержать минимум 6 символов'),
  full_name: z.string().min(2, 'Введите имя'),
  grade: z.string().optional(),
  locale: z.enum(['ru', 'kk']).optional(),
});

const loginSchema = z.object({
  email: z.string().email('Введите корректный email'),
  password: z.string().min(1, 'Введите пароль'),
});

router.post('/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ошибка валидации' });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'Пользователь с таким email уже существует' });
    return;
  }

  const userId = newId();
  const ts = nowIso();
  db.prepare('INSERT INTO users (id, email, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
    userId,
    email,
    hashPassword(parsed.data.password),
    'student',
    ts,
    ts
  );
  db.prepare(
    `INSERT INTO profiles (id, user_id, full_name, locale, grade, target_score, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 40, ?, ?)`
  ).run(newId(), userId, parsed.data.full_name.trim(), parsed.data.locale || 'ru', parsed.data.grade || '11', ts, ts);

  const token = signToken(userId, 'student');
  res.status(201).json({
    token,
    user: {
      id: userId,
      email,
      role: 'student',
      full_name: parsed.data.full_name.trim(),
      locale: parsed.data.locale || 'ru',
    },
  });
});

router.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Ошибка валидации' });
    return;
  }

  const email = parsed.data.email.trim().toLowerCase();
  const user = db
    .prepare(
      `SELECT u.id, u.email, u.password_hash, u.role, p.full_name, p.locale
       FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
       WHERE u.email = ?`
    )
    .get(email) as
    | { id: string; email: string; password_hash: string; role: 'student' | 'admin'; full_name: string; locale: 'ru' | 'kk' }
    | undefined;

  if (!user || !verifyPassword(parsed.data.password, user.password_hash)) {
    res.status(401).json({ error: 'Неверный email или пароль' });
    return;
  }

  const token = signToken(user.id, user.role);
  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      full_name: user.full_name || user.email,
      locale: user.locale || 'ru',
    },
  });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.patch('/profile', requireAuth, (req, res) => {
  const schema = z.object({
    full_name: z.string().min(2).optional(),
    locale: z.enum(['ru', 'kk']).optional(),
    target_score: z.number().int().min(1).max(140).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Некорректные данные профиля' });
    return;
  }
  const updates: string[] = [];
  const params: Array<string | number> = [];
  if (parsed.data.full_name) {
    updates.push('full_name = ?');
    params.push(parsed.data.full_name.trim());
  }
  if (parsed.data.locale) {
    updates.push('locale = ?');
    params.push(parsed.data.locale);
  }
  if (typeof parsed.data.target_score === 'number') {
    updates.push('target_score = ?');
    params.push(parsed.data.target_score);
  }
  if (updates.length > 0) {
    updates.push('updated_at = ?');
    params.push(nowIso());
    params.push(req.user!.id);
    db.prepare(`UPDATE profiles SET ${updates.join(', ')} WHERE user_id = ?`).run(...params);
  }
  res.json({ ok: true });
});

export default router;
