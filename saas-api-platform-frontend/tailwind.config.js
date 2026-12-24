/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{html,ts}'],
  darkMode: 'class',
  theme: {
    extend: {
      // Templates use w-4.5/h-4.5 for icons, which Tailwind v3 does not ship.
      spacing: { 4.5: '1.125rem' },
      fontFamily: {
        sans: ['"Inter Variable"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono Variable"', 'ui-monospace', 'monospace'],
      },
      borderRadius: { xl: '10px', '2xl': '14px' },
      boxShadow: {
        card: '0 1px 2px rgba(16, 27, 46, 0.04), 0 8px 24px rgba(16, 27, 46, 0.05)',
        pop: '0 18px 48px rgba(16, 27, 46, 0.18)',
      },
      // Named by their use, so that a page never has to know the shade behind them.
      colors: {
        canvas: '#e9eef5', // behind the cards
        surface: '#ffffff', // cards, fields, menus
        soft: '#f4f6fa', // table heads, quiet buttons, boxes inside a card
        hover: '#e7ecf4',
        line: '#dde4ee',
        edge: '#cdd5e1', // borders of fields and buttons
        ink: '#101b2e', // headings and values
        body: '#344054',
        muted: '#566a89', // the lightest grey that is still easy to read on the canvas
        faint: '#94a3b8', // icons and dots, not text
        navy: { DEFAULT: '#0b2c61', deep: '#08214b', text: '#b9cbe6', label: '#8fa8d0' },
        // 600 is the colour of buttons, 700 that of links.
        brand: {
          50: '#eff5ff',
          100: '#dbe8fe',
          200: '#bfd7fe',
          300: '#93bbfd',
          400: '#5b95f5',
          500: '#3b82f6',
          600: '#1e6fea',
          700: '#1a5fd0',
          800: '#1a4fae',
          900: '#0b2c61',
        },
      },
    },
  },
  plugins: [],
};
