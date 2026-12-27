/**
 * Three brand colours, and everything else derived from them:
 *   maroon #8b1f41  porch; its tint is the rose of the walls
 *   indigo #1a237e  shutters; its shades are the text and the night
 *   cream  #fdf6e3  the page; its deeper relative is the lamplight
 * Green (neem) and amber (sun) only ever mean good and waiting.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    colors: {
      transparent: 'transparent', current: 'currentColor', white: '#ffffff',
      wall: { DEFAULT: '#e6acb8', deep: '#c97d90', tint: '#f8e3e3' },
      porch: { DEFAULT: '#8b1f41', dark: '#64132d', tint: '#f8e1e6' },
      shutter: { DEFAULT: '#1a237e', dark: '#10164f', light: '#4c56b3', tint: '#e2e4f5' },
      lamp: { DEFAULT: '#f8d98a', tint: '#fcefc8' },
      ink: { DEFAULT: '#15183a', soft: '#50536f' },
      cream: '#fdf6e3',
      line: { DEFAULT: '#e8dcc0', strong: '#8a8579' },
      neem: { DEFAULT: '#2c6b35', tint: '#dff0dc' },
      sun: { DEFAULT: '#7a4f00', mark: '#b57a00', tint: '#fcefc8' },
      night: '#0a0e36',
    },
    fontFamily: { sans: ['"Anek Variable"', '"Anek Devanagari"', 'system-ui', 'sans-serif'] },
    borderRadius: { none: '0', sm: '4px', DEFAULT: '8px', lg: '14px', full: '9999px' },
    extend: { maxWidth: { page: '104rem' } },
  },
};
