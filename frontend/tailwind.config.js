/** Colours are taken from the hostel buildings: pink walls, oxblood porches, teal shutters, neem trees. */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    colors: {
      transparent: 'transparent', current: 'currentColor', white: '#ffffff',
      wall: { DEFAULT: '#f0a79c', deep: '#dd8b7f', tint: '#fbe9e5' },
      porch: { DEFAULT: '#a12a2a', dark: '#7f1d20', tint: '#f8e4e2' },
      shutter: { DEFAULT: '#1e5450', dark: '#143b39', light: '#3d7d77', tint: '#dfecea' },
      ink: { DEFAULT: '#17302f', soft: '#506462' },
      lime: '#f5f7f6',
      line: { DEFAULT: '#d6dfdd', strong: '#8fa3a0' },
      neem: { DEFAULT: '#38743a', tint: '#e3efe1' },
      sun: { DEFAULT: '#8a5a00', mark: '#d1930f', tint: '#fbefd3' },
      night: '#0f2b2a',
    },
    fontFamily: { sans: ['Mukta', 'system-ui', 'sans-serif'], sign: ['Khand', 'Mukta', 'sans-serif'] },
    borderRadius: { none: '0', sm: '3px', DEFAULT: '6px', lg: '10px', full: '9999px' },
    extend: { maxWidth: { page: '76rem' } },
  },
};
