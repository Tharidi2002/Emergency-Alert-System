/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./App.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        cobalt: '#0A2540',
        cobaltLight: '#13375B',
        alertOrange: '#FF6B00',
        signalCyan: '#00D2FF',
      },
    },
  },
  plugins: [],
};