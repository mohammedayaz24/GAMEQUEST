/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      colors: {
        obsidian: '#0B0F17',
        surface: '#121826',
        amberGlow: '#F59E0B',
        emeraldPulse: '#10B981',
        skyAccent: '#38BDF8',
      },
    },
  },
  plugins: [],
};
