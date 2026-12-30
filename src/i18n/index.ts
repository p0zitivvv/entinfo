import type { Locale } from '../types';

export const translations = {
  ru: {
    appName: 'INFO ENT',
    subtitle: 'Подготовка к ЕНТ по информатике',
    nav: {
      dashboard: 'Главная',
      curriculum: 'Программа',
      tests: 'Тесты',
      exam: 'Симулятор ЕНТ',
      search: 'Поиск',
      documents: 'Учебники',
      admin: 'Админ',
      login: 'Войти',
      logout: 'Выйти',
    },
    difficulty: {
      basic: 'Базовый',
      medium: 'Средний',
      hard: 'Сложный',
    },
    status: {
      DRAFT: 'Черновик',
      GENERATED: 'Сгенерирован',
      REVIEW_REQUIRED: 'На проверке',
      APPROVED: 'Одобрен',
      PUBLISHED: 'Опубликован',
    },
  },
  kk: {
    appName: 'INFO ENT',
    subtitle: 'Информатикадан ҰБТ-ға дайындық',
    nav: {
      dashboard: 'Басты бет',
      curriculum: 'Бағдарлама',
      tests: 'Тесттер',
      exam: 'ҰБТ симуляторы',
      search: 'Іздеу',
      documents: 'Оқулықтар',
      admin: 'Әкімші',
      login: 'Кіру',
      logout: 'Шығу',
    },
    difficulty: {
      basic: 'Базалық',
      medium: 'Орташа',
      hard: 'Күрделі',
    },
    status: {
      DRAFT: 'Жоба',
      GENERATED: 'Жасалған',
      REVIEW_REQUIRED: 'Тексеруде',
      APPROVED: 'Бекітілген',
      PUBLISHED: 'Жарияланған',
    },
  },
} as const;

export function getT(locale: Locale) {
  return translations[locale] || translations.ru;
}
