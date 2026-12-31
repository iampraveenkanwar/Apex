import React from 'react';
import type { ApexIconName } from '../../core/registry/types';

export interface ApexIconProps {
  readonly name: ApexIconName;
  readonly size?: number;
  readonly strokeWidth?: number;
  readonly className?: string;
}

type IconRenderer = (strokeWidth: number) => React.ReactNode;

const ICON_PATHS: Readonly<Record<ApexIconName, IconRenderer>> = {
  home: (sw) => (
    <>
      <path
        d="M3.5 10.75L12 3.75L20.5 10.75V19.25C20.5 20.08 19.83 20.75 19 20.75H5C4.17 20.75 3.5 20.08 3.5 19.25V10.75Z"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinejoin="round"
      />
      <path
        d="M9.5 20.75V14.25H14.5V20.75"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  explore: (sw) => (
    <>
      <rect
        x="3.75"
        y="3.75"
        width="7.25"
        height="7.25"
        rx="2"
        stroke="currentColor"
        strokeWidth={sw}
      />
      <rect
        x="13"
        y="3.75"
        width="7.25"
        height="7.25"
        rx="2"
        stroke="currentColor"
        strokeWidth={sw}
      />
      <rect
        x="3.75"
        y="13"
        width="7.25"
        height="7.25"
        rx="2"
        stroke="currentColor"
        strokeWidth={sw}
      />
      <rect
        x="13"
        y="13"
        width="7.25"
        height="7.25"
        rx="2"
        stroke="currentColor"
        strokeWidth={sw}
      />
    </>
  ),
  connection: (sw) => (
    <>
      <path
        d="M4.5 9.25C8.64 5.25 15.36 5.25 19.5 9.25"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
      <path
        d="M7.5 12.6C10.05 10.15 13.95 10.15 16.5 12.6"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
      <path
        d="M10.35 15.8C11.27 14.9 12.73 14.9 13.65 15.8"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
      <circle cx="12" cy="18.75" r="1.2" fill="currentColor" />
    </>
  ),
  routines: (sw) => (
    <>
      <path
        d="M9 6.5H19.5M9 12H19.5M9 17.5H19.5"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
      <circle cx="5" cy="6.5" r="1.15" fill="currentColor" />
      <circle cx="5" cy="12" r="1.15" fill="currentColor" />
      <circle cx="5" cy="17.5" r="1.15" fill="currentColor" />
    </>
  ),
  settings: (sw) => (
    <>
      <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth={sw} />
      <path
        d="M12 3.25V5.2M12 18.8V20.75M5.81 5.81L7.2 7.2M16.8 16.8L18.19 18.19M3.25 12H5.2M18.8 12H20.75M5.81 18.19L7.2 16.8M16.8 7.2L18.19 5.81"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
    </>
  ),
  search: (sw) => (
    <>
      <circle cx="10.75" cy="10.75" r="6.25" stroke="currentColor" strokeWidth={sw} />
      <path
        d="M15.4 15.4L20 20"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
    </>
  ),
  star: (sw) => (
    <path
      d="M12 3.8L14.48 8.83L20.03 9.64L16.01 13.55L16.96 19.08L12 16.47L7.04 19.08L7.99 13.55L3.97 9.64L9.52 8.83L12 3.8Z"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinejoin="round"
    />
  ),
  'star-filled': (sw) => (
    <path
      d="M12 3.8L14.48 8.83L20.03 9.64L16.01 13.55L16.96 19.08L12 16.47L7.04 19.08L7.99 13.55L3.97 9.64L9.52 8.83L12 3.8Z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinejoin="round"
    />
  ),
  pin: (sw) => (
    <>
      <path
        d="M8.5 4.5H15.5L14.5 10.25L17.25 13V14.5H6.75V13L9.5 10.25L8.5 4.5Z"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinejoin="round"
      />
      <path
        d="M12 14.5V20.25"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
    </>
  ),
  'pin-filled': (sw) => (
    <>
      <path
        d="M8.5 4.5H15.5L14.5 10.25L17.25 13V14.5H6.75V13L9.5 10.25L8.5 4.5Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinejoin="round"
      />
      <path
        d="M12 14.5V20.25"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
    </>
  ),
  plus: (sw) => (
    <path
      d="M12 4.75V19.25M4.75 12H19.25"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
    />
  ),
  'chevron-right': (sw) => (
    <path
      d="M9.25 5.75L15.5 12L9.25 18.25"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  'chevron-up': (sw) => (
    <path
      d="M5.75 14.75L12 8.5L18.25 14.75"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  'chevron-down': (sw) => (
    <path
      d="M5.75 9.25L12 15.5L18.25 9.25"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  close: (sw) => (
    <path
      d="M6.25 6.25L17.75 17.75M17.75 6.25L6.25 17.75"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
    />
  ),
  check: (sw) => (
    <path
      d="M5.25 12.5L9.75 17L18.75 7.5"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  warning: (sw) => (
    <>
      <path
        d="M12 4.25L20.25 18.75H3.75L12 4.25Z"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinejoin="round"
      />
      <path
        d="M12 10V13.75"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
      <circle cx="12" cy="16.4" r="0.9" fill="currentColor" />
    </>
  ),
  trash: (sw) => (
    <>
      <path
        d="M4.75 6.75H19.25M9.5 4.25H14.5M7 6.75L7.85 18.75C7.92 19.6 8.63 20.25 9.48 20.25H14.52C15.37 20.25 16.08 19.6 16.15 18.75L17 6.75"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  download: (sw) => (
    <>
      <path
        d="M12 4.25V15.25M12 15.25L8 11.25M12 15.25L16 11.25"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5 17.5V18.75C5 19.44 5.56 20 6.25 20H17.75C18.44 20 19 19.44 19 18.75V17.5"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
    </>
  ),
  upload: (sw) => (
    <>
      <path
        d="M12 15.25V4.25M12 4.25L8 8.25M12 4.25L16 8.25"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M5 17.5V18.75C5 19.44 5.56 20 6.25 20H17.75C18.44 20 19 19.44 19 18.75V17.5"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
    </>
  ),
  refresh: (sw) => (
    <>
      <path
        d="M19.25 11.5C18.97 7.6 15.72 4.5 11.75 4.5C8.57 4.5 5.87 6.48 4.78 9.28"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
      <path
        d="M4.75 12.5C5.03 16.4 8.28 19.5 12.25 19.5C15.43 19.5 18.13 17.52 19.22 14.72"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
      <path
        d="M16.5 11.5H19.5V8.5M7.5 12.5H4.5V15.5"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  play: (sw) => (
    <path
      d="M7.5 5.5L18.5 12L7.5 18.5V5.5Z"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinejoin="round"
    />
  ),
  sliders: (sw) => (
    <>
      <path
        d="M4.5 7H19.5M4.5 12H19.5M4.5 17H19.5"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
      <circle cx="8.5" cy="7" r="2" fill="var(--bg-surface)" stroke="currentColor" strokeWidth={sw} />
      <circle cx="15.5" cy="12" r="2" fill="var(--bg-surface)" stroke="currentColor" strokeWidth={sw} />
      <circle cx="10.5" cy="17" r="2" fill="var(--bg-surface)" stroke="currentColor" strokeWidth={sw} />
    </>
  ),
  phone: (sw) => (
    <>
      <rect
        x="7"
        y="3.25"
        width="10"
        height="17.5"
        rx="2.5"
        stroke="currentColor"
        strokeWidth={sw}
      />
      <path
        d="M10.5 6H13.5M11.25 18H12.75"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
    </>
  ),
  'face-id': (sw) => (
    <>
      <path
        d="M4.5 8.5V6C4.5 5.17 5.17 4.5 6 4.5H8.5M15.5 4.5H18C18.83 4.5 19.5 5.17 19.5 6V8.5M4.5 15.5V18C4.5 18.83 5.17 19.5 6 19.5H8.5M15.5 19.5H18C18.83 19.5 19.5 18.83 19.5 18V15.5"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
      <path
        d="M9.25 9.25V10.75M14.75 9.25V10.75M12 9.25V13H10.9M9.25 15.25C10.1 16.25 13.9 16.25 14.75 15.25"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  hash: (sw) => (
    <path
      d="M5 9.25H19M5 14.75H19M10 4.5L8.25 19.5M15.75 4.5L14 19.5"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
    />
  ),
  text: (sw) => (
    <path
      d="M5 6.5H19M12 6.5V18.5M8.5 18.5H15.5"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinecap="round"
    />
  ),
  cards: (sw) => (
    <>
      <rect
        x="8"
        y="4.25"
        width="10.75"
        height="14.5"
        rx="2"
        stroke="currentColor"
        strokeWidth={sw}
      />
      <path
        d="M8 7.5H6.25C5.28 7.5 4.5 8.28 4.5 9.25V18.75C4.5 19.72 5.28 20.5 6.25 20.5H13.75C14.72 20.5 15.5 19.72 15.5 18.75V18.75"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
    </>
  ),
  sparkles: (sw) => (
    <>
      <path
        d="M12 3.75L13.65 8.35L18.25 10L13.65 11.65L12 16.25L10.35 11.65L5.75 10L10.35 8.35L12 3.75Z"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinejoin="round"
      />
      <path
        d="M18 15.5L18.75 17.5L20.75 18.25L18.75 19L18 21L17.25 19L15.25 18.25L17.25 17.5L18 15.5Z"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinejoin="round"
      />
    </>
  ),
  eye: (sw) => (
    <>
      <path
        d="M3.25 12C5.2 8.25 8.35 6.25 12 6.25C15.65 6.25 18.8 8.25 20.75 12C18.8 15.75 15.65 17.75 12 17.75C8.35 17.75 5.2 15.75 3.25 12Z"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.75" stroke="currentColor" strokeWidth={sw} />
    </>
  ),
  calculator: (sw) => (
    <>
      <rect
        x="5.25"
        y="3.75"
        width="13.5"
        height="16.5"
        rx="2.5"
        stroke="currentColor"
        strokeWidth={sw}
      />
      <path
        d="M8.5 7.5H15.5"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
      <circle cx="8.75" cy="11.75" r="0.95" fill="currentColor" />
      <circle cx="12" cy="11.75" r="0.95" fill="currentColor" />
      <circle cx="15.25" cy="11.75" r="0.95" fill="currentColor" />
      <circle cx="8.75" cy="15.75" r="0.95" fill="currentColor" />
      <circle cx="12" cy="15.75" r="0.95" fill="currentColor" />
      <circle cx="15.25" cy="15.75" r="0.95" fill="currentColor" />
    </>
  ),
  notes: (sw) => (
    <>
      <rect
        x="5.25"
        y="3.75"
        width="13.5"
        height="16.5"
        rx="2.2"
        stroke="currentColor"
        strokeWidth={sw}
      />
      <path
        d="M8.5 8.5H15.5M8.5 12H15.5M8.5 15.5H12.75"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
    </>
  ),
  globe: (sw) => (
    <>
      <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth={sw} />
      <ellipse cx="12" cy="12" rx="3.75" ry="8.25" stroke="currentColor" strokeWidth={sw} />
      <path
        d="M4 12H20"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
    </>
  ),
  camera: (sw) => (
    <>
      <path
        d="M4.25 8.75C4.25 7.78 5.03 7 6 7H8.1L9.5 5H14.5L15.9 7H18C18.97 7 19.75 7.78 19.75 8.75V17.25C19.75 18.22 18.97 19 18 19H6C5.03 19 4.25 18.22 4.25 17.25V8.75Z"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinejoin="round"
      />
      <circle cx="12" cy="13" r="3.2" stroke="currentColor" strokeWidth={sw} />
    </>
  ),
  remote: (sw) => (
    <>
      <rect
        x="7.5"
        y="4.25"
        width="9"
        height="15.5"
        rx="3.2"
        stroke="currentColor"
        strokeWidth={sw}
      />
      <circle cx="12" cy="9.5" r="1.75" stroke="currentColor" strokeWidth={sw} />
      <circle cx="12" cy="14.75" r="1" fill="currentColor" />
    </>
  ),
  link: (sw) => (
    <>
      <path
        d="M10.25 13.75L13.75 10.25"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
      <path
        d="M9.5 16.5L7.75 18.25C6.37 19.63 4.13 19.63 2.75 18.25C1.37 16.87 1.37 14.63 2.75 13.25L4.5 11.5"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
      <path
        d="M14.5 7.5L16.25 5.75C17.63 4.37 19.87 4.37 21.25 5.75C22.63 7.13 22.63 9.37 21.25 10.75L19.5 12.5"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
      />
    </>
  ),
  layers: (sw) => (
    <>
      <path
        d="M12 4.5L20 8.75L12 13L4 8.75L12 4.5Z"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinejoin="round"
      />
      <path
        d="M4 12.5L12 16.75L20 12.5M4 16L12 20.25L20 16"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  wrench: (sw) => (
    <path
      d="M14.8 5.2C13.5 5.6 12.6 6.8 12.6 8.2C12.6 8.7 12.7 9.1 12.9 9.5L6.1 16.3C5.4 17 5.4 18.1 6.1 18.8C6.8 19.5 7.9 19.5 8.6 18.8L15.4 12C15.8 12.2 16.2 12.3 16.7 12.3C18.1 12.3 19.3 11.4 19.7 10.1L17.2 10.6L15.7 9.1L16.2 6.6L14.8 5.2Z"
      stroke="currentColor"
      strokeWidth={sw}
      strokeLinejoin="round"
    />
  ),
  clock: (sw) => (
    <>
      <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth={sw} />
      <path
        d="M12 7.75V12.25L15 14"
        stroke="currentColor"
        strokeWidth={sw}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
};

export function ApexIcon({
  name,
  size = 20,
  strokeWidth = 1.65,
  className,
}: ApexIconProps): React.ReactElement {
  const renderPaths = ICON_PATHS[name];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
      style={{ flexShrink: 0, display: 'block' }}
    >
      {renderPaths(strokeWidth)}
    </svg>
  );
}
