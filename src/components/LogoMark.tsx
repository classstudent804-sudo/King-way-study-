export function LogoMark({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="9" fill="url(#kwsGrad)" />
      {/* Crown emblem */}
      <path
        d="M9.5 14.5L13.2 10L18 14.2L22.8 10L26.5 14.5L24.8 20H11.2L9.5 14.5Z"
        fill="#FBBF24"
        fillOpacity="0.95"
      />
      {/* Open book spine */}
      <path
        d="M9 22.2C12.2 21.4 15.3 21.9 18 23.6C20.7 21.9 23.8 21.4 27 22.2V26.5C23.8 25.8 20.8 26.2 18 27.8C15.2 26.2 12.2 25.8 9 26.5V22.2Z"
        fill="white"
        fillOpacity="0.95"
      />
      <defs>
        <linearGradient id="kwsGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2563EB" />
          <stop offset="1" stopColor="#6D28D9" />
        </linearGradient>
      </defs>
    </svg>
  );
}
