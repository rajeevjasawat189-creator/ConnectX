export function BrandLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="36" height="36" rx="10" className="fill-blue-600" />
      <path
        d="M11.5 11.5L24.5 24.5M24.5 11.5L11.5 24.5"
        stroke="white"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle cx="11.5" cy="11.5" r="2.6" className="fill-sky-200" />
      <circle cx="24.5" cy="24.5" r="2.6" className="fill-white" />
      <circle cx="18" cy="18" r="2.2" className="fill-blue-600" stroke="white" strokeWidth="1.6" />
    </svg>
  );
}
