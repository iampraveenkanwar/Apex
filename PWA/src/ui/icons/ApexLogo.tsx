import React from 'react';

export interface ApexLogoProps {
  readonly size?: number;
  readonly showWordmark?: boolean;
  readonly className?: string;
}

export function ApexLogo({
  size = 28,
  showWordmark = true,
  className,
}: ApexLogoProps): React.ReactElement {
  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '9px',
        minWidth: 0,
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        style={{ flexShrink: 0 }}
      >
        <rect
          x="1.25"
          y="1.25"
          width="25.5"
          height="25.5"
          rx="7.5"
          fill="#101015"
          stroke="rgba(255, 255, 255, 0.12)"
          strokeWidth="1.2"
        />
        <path
          d="M14 6.75L20.85 19.75H16.9L14 14.1L11.1 19.75H7.15L14 6.75Z"
          stroke="#C7C9D1"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M10.4 17.55H17.6"
          stroke="rgba(199, 201, 209, 0.48)"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <circle cx="14" cy="6.75" r="1.65" fill="#8B7FE8" />
      </svg>

      {showWordmark ? (
        <span
          style={{
            fontSize: '1.125rem',
            fontWeight: 650,
            letterSpacing: '-0.025em',
            color: 'var(--text-primary)',
            lineHeight: 1,
          }}
        >
          Apex
        </span>
      ) : null}
    </span>
  );
}
