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
          // Dynamic Firm Primary: Dark Blue (Sree Vasavi Transport) / Green (Sree Vasavi Logistics)
          navy: 'rgb(var(--brand-navy) / <alpha-value>)',
          'navy-dark': 'rgb(var(--brand-navy-dark) / <alpha-value>)',
          'navy-light': 'rgb(var(--brand-navy-light) / <alpha-value>)',
          'navy-subtle': 'rgb(var(--brand-navy-subtle) / <alpha-value>)',
          
          // Warm Copper-Saffron — Accent
          gold: '#ea8c25',
          'gold-light': '#f5a64b',
          'gold-dark': '#b8560b',
          'gold-subtle': '#fff7ed',
          
          // Functional Accents
          green: '#15803d',
          'green-dark': '#166534',
          'green-light': '#f0fdf4',
          bg: 'rgb(var(--brand-bg) / <alpha-value>)',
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
