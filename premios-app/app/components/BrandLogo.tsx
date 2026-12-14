type BrandLogoProps = {
  size?: number;
  showWordmark?: boolean;
};

export default function BrandLogo({
  size = 40,
  showWordmark = true,
}: BrandLogoProps) {
  return (
    <span className="brand-lockup">
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        className="brand-mark"
        role={showWordmark ? undefined : "img"}
        aria-label={showWordmark ? undefined : "Trolas Awards"}
        aria-hidden={showWordmark ? true : undefined}
      >
        <circle cx="20" cy="20" r="20" fill="#D7193F" />
        <g
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.9"
          strokeLinecap="butt"
          strokeLinejoin="miter"
          strokeMiterlimit="4"
        >
          <path d="M9.8 14.6h8.4" />
          <path d="M14 14.6v11.8" />
          <path d="M20.8 26.4 25.6 13.6l4.8 12.8" />
          <path d="M22.7 21.9h5.8" />
        </g>
      </svg>
      {showWordmark && <span className="brand-wordmark">Trolas Awards</span>}
    </span>
  );
}
