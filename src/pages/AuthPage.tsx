import React, { useState } from 'react';
import { LogIn, UserPlus } from 'lucide-react';
import { apiRequest, setToken } from '../lib/api';
import type { User } from '../types';

interface AuthPageProps {
  onSuccess: (user: User) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({ onSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : { email, password, full_name: fullName, locale: 'ru' };
      const res = await apiRequest<{ token: string; user: User }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setToken(res.token);
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка авторизации');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md py-8 sm:py-12">
      <div className="card p-6 sm:p-8 space-y-6">
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-ink">
            {mode === 'login' ? 'Вход в INFO ENT' : 'Регистрация ученика'}
          </h1>
          <p className="text-sm text-muted">
            {mode === 'login'
              ? 'Войдите, чтобы сохранять прогресс, заметки и результаты тестов.'
              : 'Создайте аккаунт для системной подготовки к ЕНТ по информатике.'}
          </p>
        </div>

        <div className="grid grid-cols-2 rounded-lg bg-surface-2 p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`rounded-md py-2 transition-colors ${
              mode === 'login' ? 'bg-surface text-ink shadow-sm' : 'text-muted'
            }`}
          >
            Вход
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`rounded-md py-2 transition-colors ${
              mode === 'register' ? 'bg-surface text-ink shadow-sm' : 'text-muted'
            }`}
          >
            Регистрация
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-ink">Имя и фамилия</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Айдос Нурланов"
                className="input-field"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-ink">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@example.kz"
              className="input-field"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-ink">Пароль</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Минимум 6 символов"
              className="input-field"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-xs text-danger">
              {error}
            </div>
          )}

          <button type="submit" disabled={loading} className="w-full btn-primary">
            {mode === 'login' ? <LogIn className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
            {loading ? 'Подождите...' : mode === 'login' ? 'Войти' : 'Создать аккаунт'}
          </button>
        </form>

        <div className="rounded-lg bg-surface-2 px-3.5 py-3 text-xs text-muted space-y-1">
          <div className="font-medium text-ink">Локальная админ-учётка (для проверки):</div>
          <div className="font-mono">admin@infoent.kz / AdminEnt2026!</div>
        </div>
      </div>
    </div>
  );
};
