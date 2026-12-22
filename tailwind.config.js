/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          // Deep Forest Emerald — Sree Vasavi Transport Primary
          navy: '#0c3b31',
          'navy-dark': '#07261f',
          'navy-light': '#14594a',
          'navy-subtle': '#0f473b',
          
          // Warm Copper-Saffron — Sree Vasavi Transport Accent
          gold: '#ea8c25',
          'gold-light': '#f5a64b',
          'gold-dark': '#b8560b',
          'gold-subtle': '#fff7ed',
          
          // Functional Accents
          green: '#15803d',
          'green-dark': '#166534',
          'green-light': '#f0fdf4',
          bg: '#F4F7F6',
        }
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        display: ['Outfit', 'sans-serif'],
      },
      boxShadow: {
        'soft': '0 4px 20px -2px rgba(12, 59, 49, 0.06), 0 2px 6px -1px rgba(0, 0, 0, 0.04)',
        'soft-lg': '0 10px 30px -4px rgba(12, 59, 49, 0.12), 0 4px 12px -2px rgba(0, 0, 0, 0.05)',
        'glow-gold': '0 0 25px rgba(234, 140, 37, 0.35)',
        'glow-navy': '0 0 25px rgba(12, 59, 49, 0.25)',
      }
    },
  },
  plugins: [],
}
