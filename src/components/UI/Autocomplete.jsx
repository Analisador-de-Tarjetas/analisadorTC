// src/components/UI/Autocomplete.jsx
// Input con autocomplete que sugiere de una lista mientras se escribe.
// Si se selecciona una sugerencia, dispara onSelect(item) con los datos asociados.

import { useState, useRef, useEffect } from 'react'

/**
 * @param {string}   value           - valor actual del input
 * @param {Function} onChange        - (str) => void
 * @param {Function} onSelect        - opcional: (item) => void cuando se elige una sugerencia
 * @param {Array}    suggestions     - lista de strings o de objetos { nombre, ...meta }
 * @param {string}   placeholder
 * @param {string}   className
 * @param {string}   labelField      - si suggestions son objetos, qué campo mostrar (default: 'nombre')
 */
export default function Autocomplete({
  value          = '',
  onChange,
  onSelect,
  suggestions    = [],
  placeholder    = '',
  className      = '',
  labelField     = 'nombre',
  type           = 'text',
  ...rest
}) {
  const [open,           setOpen     ] = useState(false)
  const [highlightIdx,   setHighlight] = useState(-1)
  const containerRef = useRef(null)
  const inputRef     = useRef(null)

  // Cerrar al hacer click afuera
  useEffect(() => {
    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  // Filtrar sugerencias según lo que escribió el usuario
  const filtered = (() => {
    if (!suggestions || suggestions.length === 0) return []
    const term = value.trim().toLowerCase()
    if (!term) return suggestions.slice(0, 8)
    return suggestions
      .filter(s => {
        const label = typeof s === 'string' ? s : (s[labelField] || '')
        return label.toLowerCase().includes(term)
      })
      .slice(0, 8)
  })()

  const handleSelect = (item) => {
    const label = typeof item === 'string' ? item : (item[labelField] || '')
    onChange(label)
    onSelect?.(item)
    setOpen(false)
    setHighlight(-1)
    inputRef.current?.blur()
  }

  const handleKeyDown = (e) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true)
      return
    }
    if (!open) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlight(idx => Math.min(idx + 1, filtered.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlight(idx => Math.max(idx - 1, -1))
    } else if (e.key === 'Enter' && highlightIdx >= 0) {
      e.preventDefault()
      handleSelect(filtered[highlightIdx])
    } else if (e.key === 'Escape') {
      setOpen(false)
      setHighlight(-1)
    }
  }

  const showDropdown = open && filtered.length > 0

  return (
    <div ref={containerRef} className="relative">
      <input
        ref={inputRef}
        type={type}
        className={`input ${className}`}
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setHighlight(-1) }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        autoComplete="off"
        {...rest}
      />

      {showDropdown && (
        <div className="absolute z-30 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
          {filtered.map((item, idx) => {
            const label = typeof item === 'string' ? item : (item[labelField] || '')
            const meta  = typeof item === 'object' ? item : null

            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleSelect(item)}
                onMouseEnter={() => setHighlight(idx)}
                className={`w-full text-left px-3 py-2 transition-colors ${
                  highlightIdx === idx ? 'bg-brand-50' : 'hover:bg-gray-50'
                }`}
              >
                <p className="text-cuerpo text-gray-900 truncate">{label}</p>
                {meta?.subtitulo && (
                  <p className="text-aux text-gray-500 truncate">{meta.subtitulo}</p>
                )}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
