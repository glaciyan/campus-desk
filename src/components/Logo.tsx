interface Props {
  size?: number;
  className?: string;
}

const BLUE = '#519AF2';

/** App icon: a book, a pencil and a set square bursting out of a blue square (same artwork as public/favicon.svg). */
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
      <rect width="1024" height="1024" rx="230" fill={BLUE} />
      <g transform="translate(263 421) rotate(-20)">
        <rect x="-110" y="-150" width="220" height="300" rx="30" fill="#fff" />
        <rect x="-66" y="-150" width="18" height="300" fill={BLUE} />
      </g>
      <g transform="translate(670 287) rotate(35)">
        <path
          d="M-32 -76 L0 -164 L32 -76 V90 H-32 Z"
          fill="#fff"
          stroke="#fff"
          strokeWidth="16"
          strokeLinejoin="round"
        />
        <rect x="-40" y="114" width="80" height="56" rx="20" fill="#fff" />
      </g>
      <g transform="translate(573 739) rotate(15)">
        <path
          d="M-75 -145 L-75 75 L145 75 Z"
          fill="none"
          stroke="#fff"
          strokeWidth="44"
          strokeLinejoin="round"
        />
      </g>
      <g fill="none" stroke="#fff" strokeWidth="34" strokeLinecap="round">
        <path d="M471 399 L447 333" />
        <path d="M630 533 L699 545" />
        <path d="M443 610 L403 668" />
      </g>
      <g fill="#fff">
        <circle cx="426" cy="277" r="20" />
        <circle cx="758" cy="555" r="20" />
        <circle cx="369" cy="717" r="20" />
      </g>
    </svg>
  );
}
