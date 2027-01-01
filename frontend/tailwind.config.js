/** @type {import('tailwindcss').Config} */
module.exports = {
  // Files where NativeWind looks for class names.
  content: ['./App.tsx', './src/**/*.{js,jsx,ts,tsx}'],

  presets: [require('nativewind/preset')],

  theme: {
    extend: {
      colors: {
        // Used by modules 5 and 7, like bg-dmeas-navy.
        dmeas: {
          navy: '#0c2742',
          cyan: '#07cefe',
          orange: '#fd6f03',
        },
        // Used by modules 1 and 2, like bg-navy.
        navy: '#0A2540',
        page: '#EDF2F6',
        brand: '#FE7004',
        cyan: '#02D1FD',
      },
    },
  },

  plugins: [],
};
