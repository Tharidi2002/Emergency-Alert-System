module.exports = {
  // Files where NativeWind looks for class names.
  content: ['./App.tsx', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      // DMEAS brand colours, used like bg-navy or text-brand.
      colors: {
        navy: '#0A2540',
        page: '#EDF2F6',
        brand: '#FE7004',
        cyan: '#02D1FD',
      },
    },
  },
  plugins: [],
};
