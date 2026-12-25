import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

const config: Config = {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#EEF2FF',
          500: '#4F46E5',
          600: '#4338CA',
        },
        canvas: '#F8F9FE',
        surface: '#FFFFFF',
        border: '#E2E8F0',
        input: '#E2E8F0',
        ring: '#4F46E5',
        background: '#F8F9FE',
        foreground: '#0F172A',
        primary: {
          DEFAULT: '#4F46E5',
          foreground: '#FFFFFF',
          hover: '#4338CA',
          soft: '#EEF2FF',
        },
        secondary: {
          DEFAULT: '#F1F5F9',
          foreground: '#0F172A',
        },
        muted: {
          DEFAULT: '#F1F5F9',
          foreground: '#64748B',
        },
        accent: {
          DEFAULT: '#EEF2FF',
          foreground: '#4F46E5',
        },
        destructive: {
          DEFAULT: '#DC2626',
          foreground: '#FFFFFF',
        },
        card: {
          DEFAULT: '#FFFFFF',
          foreground: '#0F172A',
        },
        text: {
          primary: '#0F172A',
          secondary: '#475569',
          muted: '#64748B',
        },
        status: {
          successBg: '#DCFCE7',
          successText: '#166534',
          successIcon: '#16A34A',
          dangerBg: '#FEE2E2',
          dangerText: '#991B1B',
          dangerIcon: '#DC2626',
          warningBg: '#FEF3C7',
          warningText: '#92400E',
          warningIcon: '#D97706',
          neutralBg: '#F1F5F9',
          neutralText: '#334155',
          neutralIcon: '#64748B',
        },
        category: {
          blueBg: '#DBEAFE',
          blueIcon: '#2563EB',
          pinkBg: '#FCE7F3',
          pinkIcon: '#DB2777',
          yellowBg: '#FEF3C7',
          yellowIcon: '#D97706',
          purpleBg: '#F3E8FF',
          purpleIcon: '#7C3AED',
        },
      },
      borderRadius: {
        card: '16px',
        hero: '20px',
        control: '12px',
      },
      boxShadow: {
        soft: '0 2px 12px rgba(15, 23, 42, 0.04)',
        card: '0 4px 20px rgba(15, 23, 42, 0.05)',
      },
    },
  },
  plugins: [animate],
};

export default config;
