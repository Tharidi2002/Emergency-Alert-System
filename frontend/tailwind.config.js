/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.tsx', './src/**/*.{js,jsx,ts,tsx}'],

  presets: [require('nativewind/preset')],

  theme: {
    extend: {
      colors: {
        dmeas: {
          navy: '#0c2742',
          cyan: '#07cefe',
          orange: '#fd6f03',
        },
      },
    },
  },

  plugins: [],
};
