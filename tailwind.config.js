/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f5f4ff', 100: '#edebff', 200: '#dcd7ff', 300: '#c1b7ff',
          400: '#a38fff', 500: '#7d68ff', 600: '#604bff', 700: '#503cd5',
          800: '#4131ad', 900: '#302777', 950: '#242047',
        },
        gold: { 400: '#9a8aff', 500: '#6b56f4', 600: '#513dd3' },
      },
      fontFamily: {
        serif: ['"Noto Serif Devanagari"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '"Noto Sans Devanagari"', 'sans-serif'],
      },
      boxShadow: {
        card: '0 4px 20px rgba(51,43,111,.035)',
      },
    },
  },
  plugins: [],
}
