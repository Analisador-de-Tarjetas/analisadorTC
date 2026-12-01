/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // v2.344.0: la escala se completa (faltaban el 300 y el 800). `brand` ES
        // el violeta de Tailwind: brand-600 y violet-600 son el mismo color
        // exacto. Tenerlo incompleto era lo que empujaba a escribir `violet-800`
        // suelto cuando hacía falta ese tono, y así se duplicó la paleta.
        brand: {
          50:  '#f5f3ff',
          100: '#ede9fe',
          200: '#ddd6fe',
          300: '#c4b5fd',
          400: '#a78bfa',
          500: '#8b5cf6',
          600: '#7c3aed',
          700: '#6d28d9',
          800: '#5b21b6',
          900: '#3b0764',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      // v2.343.0: LA ESCALA TIPOGRÁFICA.
      //
      // Antes había 13 tamaños distintos y seis eran inventados a mano
      // (text-[8px], [9px], [10px], [11px], [13px]). No era una escala: era el
      // resultado de achicar un pixel más cada vez que algo no entraba. El
      // tamaño MÁS USADO de toda la app era 10px —931 veces—, cuando el cuerpo
      // de texto de una app donde se leen números debería andar en 15.
      //
      // Estos cuatro escalones cubren el 95% de la interfaz y tienen nombre en
      // castellano a propósito: `text-aux` dice para qué es, `text-[10px]` solo
      // dice cuánto mide. Arriba de estos quedan los tamaños de display de
      // Tailwind (xl, 2xl, 3xl, 4xl) para los títulos y el número grande.
      //
      // El interlineado va atado a cada tamaño: letra más grande necesita más
      // aire, y si no se define acá termina definiéndose a mano en cada lugar.
      fontSize: {
        nota:   ['11px', { lineHeight: '1.35' }],  // sellos, metadata, letra al pie
        aux:    ['13px', { lineHeight: '1.45' }],  // ayudas, subtítulos, secundario
        cuerpo: ['15px', { lineHeight: '1.5'  }],  // el texto que se lee de verdad
        titulo: ['17px', { lineHeight: '1.35' }],  // títulos de card
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.25s ease-out',
        'pulse-soft': 'pulseSoft 2s cubic-bezier(0.4,0,0.6,1) infinite',
      },
      keyframes: {
        fadeIn:    { from: { opacity: 0 }, to: { opacity: 1 } },
        slideUp:   { from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
        pulseSoft: { '0%,100%': { opacity: 1 }, '50%': { opacity: 0.5 } },
      }
    },
  },
  plugins: [],
}
