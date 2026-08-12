import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#05070d',
        panel: '#0c111c',
        line: '#1d2939',
        accent: '#67e8f9',
      },
      boxShadow: {
        glow: '0 0 50px rgba(103, 232, 249, 0.10)',
      },
    },
  },
  plugins: [],
};

export default config;
