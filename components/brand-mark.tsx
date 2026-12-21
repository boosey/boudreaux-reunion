export default function BrandMark({ size = 30, color = "#9A4A16" }: { size?: number; color?: string }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 34 34" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round">
      <path d="M17 31V15" />
      <path d="M17 20c-4 0-8-2-9-7" />
      <path d="M17 17c4 0 8-2 9-7" />
      <circle cx="17" cy="8" r="4" />
      <circle cx="7" cy="11" r="3" />
      <circle cx="27" cy="8" r="3" />
    </svg>
  );
}
