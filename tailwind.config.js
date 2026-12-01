/** Escala tipográfica de 4 escalones: nota < aux < cuerpo < titulo. No usar text-xs/sm/lg sueltos. */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'media',
  theme: {
    extend: {
      fontSize: {
        nota: ['0.75rem', '1rem'],
        aux: ['0.875rem', '1.25rem'],
        cuerpo: ['1rem', '1.5rem'],
        titulo: ['1.25rem', '1.75rem'],
      },
    },
  },
  plugins: [],
};
