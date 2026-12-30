import { useEffect, useState } from 'react';
import { Layout } from './components/Layout';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { CurriculumPage } from './pages/CurriculumPage';
import { LessonPage } from './pages/LessonPage';
import { TestsPage } from './pages/TestsPage';
import { SearchPage } from './pages/SearchPage';
import { AssistantPage } from './pages/AssistantPage';
import { DocumentsPage } from './pages/DocumentsPage';
import { AdminPage } from './pages/AdminPage';
import { apiRequest, setToken } from './lib/api';
import type { AppPage, Locale, User } from './types';

export default function App() {
  const [page, setPage] = useState<AppPage>('dashboard');
  const [lessonSlug, setLessonSlug] = useState<string>('');
  const [pendingTopicTestId, setPendingTopicTestId] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [locale, setLocale] = useState<Locale>(() => (localStorage.getItem('infoent_locale') as Locale) || 'ru');
  const [dark, setDark] = useState<boolean>(() => {
    const saved = localStorage.getItem('infoent_theme');
    return saved ? saved === 'dark' : true;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('infoent_theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    localStorage.setItem('infoent_locale', locale);
  }, [locale]);

  useEffect(() => {
    apiRequest<{ user: User }>('/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => {
        setToken(null);
      });
  }, []);

  const openLesson = (slug: string) => {
    setLessonSlug(slug);
    setPage('lesson');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setPage('dashboard');
  };

  const handleStartTopicTest = (topicId: string) => {
    setPendingTopicTestId(topicId);
    setPage('tests');
  };

  return (
    <Layout
      currentPage={page}
      onNavigate={(p) => {
        setPage(p);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }}
      user={user}
      onLogout={handleLogout}
      dark={dark}
      onToggleDark={() => setDark((d) => !d)}
      locale={locale}
      onToggleLocale={() => setLocale((l) => (l === 'ru' ? 'kk' : 'ru'))}
    >
      {page === 'auth' && (
        <AuthPage
          onSuccess={(u) => {
            setUser(u);
            setPage('dashboard');
          }}
        />
      )}

      {page === 'dashboard' && (
        <DashboardPage user={user} onNavigate={setPage} onOpenLesson={openLesson} />
      )}

      {page === 'curriculum' && (
        <CurriculumPage locale={locale} onOpenLesson={openLesson} />
      )}

      {page === 'lesson' && lessonSlug && (
        <LessonPage
          slug={lessonSlug}
          user={user}
          dark={dark}
          onBack={() => setPage('curriculum')}
          onStartTopicTest={handleStartTopicTest}
        />
      )}

      {page === 'tests' && (
        <TestsPage
          user={user}
          initialTopicId={pendingTopicTestId}
          onClearInitialTopic={() => setPendingTopicTestId(null)}
          onRequireAuth={() => setPage('auth')}
        />
      )}

      {page === 'exam' && (
        <TestsPage user={user} examModeOnly onRequireAuth={() => setPage('auth')} />
      )}

      {page === 'search' && <SearchPage onOpenLesson={openLesson} />}

      {page === 'assistant' && <AssistantPage />}

      {page === 'documents' && <DocumentsPage user={user} />}

      {page === 'admin' &&
        (user?.role === 'admin' ? (
          <AdminPage />
        ) : (
          <div className="card p-6 text-sm text-danger">
            Для доступа к административной панели войдите под учётной записью администратора.
          </div>
        ))}
    </Layout>
  );
}
