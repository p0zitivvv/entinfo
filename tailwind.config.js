/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        bg: 'var(--color-bg)',
        surface: 'var(--color-surface)',
        'surface-2': 'var(--color-surface-2)',
        primary: {
          DEFAULT: 'rgb(var(--color-accent-rgb) / <alpha-value>)',
          hover: 'var(--color-accent-hover)',
          soft: 'var(--color-primary-soft)',
        },
        accent: 'rgb(var(--color-accent-rgb) / <alpha-value>)',
        ink: 'var(--color-text)',
        muted: 'var(--color-text-secondary)',
        line: 'var(--color-border)',
        success: {
          DEFAULT: '#4ADE80',
          soft: 'var(--color-success-soft)',
        },
        danger: {
          DEFAULT: '#F87171',
          soft: 'var(--color-danger-soft)',
        },
        warning: {
          DEFAULT: '#FBBF24',
          soft: 'var(--color-warning-soft)',
        },
      },
    },
  },
  plugins: [],
};
