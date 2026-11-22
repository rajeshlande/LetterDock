/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef6ff', 100: '#d9eafe', 200: '#bcdcf7', 300: '#8ec7f0',
          400: '#59a8e5', 500: '#338bd2', 600: '#2470b5', 700: '#225a94',
          800: '#234d7a', 900: '#234168', 950: '#182a45',
        },
        gold: { 400: '#d4a437', 500: '#b8860b', 600: '#8f6600' },
      },
      fontFamily: {
        serif: ['"Noto Serif Devanagari"', 'Georgia', 'serif'],
        sans: ['"Noto Sans Devanagari"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(16,42,67,.06), 0 4px 16px rgba(16,42,67,.08)',
      },
    },
  },
  plugins: [],
}
