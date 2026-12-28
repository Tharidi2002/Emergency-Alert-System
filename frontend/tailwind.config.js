/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        cobalt: '#0c2742',
        cobaltLight: '#143a60',
        alertOrange: '#fd6f03',
        signalCyan: '#07cefe',
      },
    },
  },
  plugins: [],
};
