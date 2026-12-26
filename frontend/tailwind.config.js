/** Colours are taken from the hostel buildings: pink walls, oxblood porches, teal shutters, and lamplight in the windows. */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    colors: {
      transparent: 'transparent', current: 'currentColor', white: '#ffffff',
      wall: { DEFAULT: '#f2a498', deep: '#dc8377', tint: '#fbe3de' },
      porch: { DEFAULT: '#9c2227', dark: '#6f151b', tint: '#f9e1df' },
      shutter: { DEFAULT: '#14544f', dark: '#0c3634', light: '#2f7a73', tint: '#d9ebe8' },
      lamp: { DEFAULT: '#ffd36e', tint: '#fff0c9' },
      ink: { DEFAULT: '#142b2a', soft: '#4a5f5d' },
      lime: '#fdf6f4',
      line: { DEFAULT: '#e8d5d0', strong: '#92918e' },
      neem: { DEFAULT: '#2c6b35', tint: '#dff0dc' },
      sun: { DEFAULT: '#805300', mark: '#d1930f', tint: '#fff0c9' },
      night: '#0a2625',
    },
    fontFamily: { sans: ['"Anek Variable"', '"Anek Devanagari"', 'system-ui', 'sans-serif'] },
    borderRadius: { none: '0', sm: '4px', DEFAULT: '8px', lg: '14px', full: '9999px' },
    extend: { maxWidth: { page: '104rem' } },
  },
};
