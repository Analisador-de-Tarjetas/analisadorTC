// src/components/UI/LoadingSpinner.jsx
export default function LoadingSpinner({ fullScreen = false, size = 'md' }) {
  const sizes = { sm: 'w-4 h-4', md: 'w-6 h-6', lg: 'w-8 h-8' }

  const spinner = (
    <div className={`${sizes[size]} border-2 border-gray-200 border-t-brand-600 rounded-full animate-spin`} />
  )

  if (fullScreen) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        {spinner}
      </div>
    )
  }

  return spinner
}
