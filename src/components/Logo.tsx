interface Props {
  size?: number;
  className?: string;
}

/** App icon: white check on a rounded blue square (same artwork as public/favicon.svg). */
export default function Logo({ size = 26, className }: Props) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 1024 1024"
      role="img"
      aria-label="Campus Desk"
    >
      <rect width="1024" height="1024" rx="230" fill="#519AF2" />
      <path
        d="M258 526 L436 704 L768 344"
        fill="none"
        stroke="#fff"
        strokeWidth="124"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
