/** @type {import('tailwindcss').Config} */
module.exports = {
  // Files where NativeWind looks for class names.
  content: ['./App.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],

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
        // Used by modules 4 and 6.
        cobalt: '#0c2742',
        cobaltLight: '#143a60',
        alertOrange: '#fd6f03',
        signalCyan: '#07cefe',
      },
    },
  },

  plugins: [],
};
