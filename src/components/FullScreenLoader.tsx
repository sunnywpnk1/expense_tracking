// components/FullScreenLoader.tsx
export default function FullScreenLoader({
  label = "Loading...",
}: { label?: string }) {
  return (
    <div
      className="flex min-h-screen items-center justify-center bg-gray-100"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="flex items-center gap-3">
        {/* Spinner */}
        <svg
          className="h-6 w-6 animate-spin text-blue-600"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z"
          />
        </svg>

        {/* Label */}
        <span className="text-xl font-semibold text-blue-600 animate-pulse">
          {label}
        </span>
      </div>
    </div>
  );
}
