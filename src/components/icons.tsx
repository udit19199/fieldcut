import type { ReactNode } from "react";

function Svg({ children, size = 20 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

type IconProps = { size?: number };

export function IconCompass({ size }: IconProps) {
  return (
    <Svg size={size}>
      <circle cx="12" cy="12" r="9" />
      <path d="m15.5 8.5-2 5-5 2 2-5z" />
    </Svg>
  );
}

export function IconSpark({ size }: IconProps) {
  return (
    <Svg size={size}>
      <path d="M10 4.5 12 10l5.5 2-5.5 2-2 5.5L8 14l-5.5-2L8 10z" />
      <path d="M18.5 3v4M16.5 5h4" />
    </Svg>
  );
}

export function IconScissors({ size }: IconProps) {
  return (
    <Svg size={size}>
      <circle cx="6" cy="6" r="2.5" />
      <circle cx="6" cy="18" r="2.5" />
      <path d="M8 7.5 20 17M8 16.5 20 7" />
    </Svg>
  );
}

export function IconStack({ size }: IconProps) {
  return (
    <Svg size={size}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </Svg>
  );
}

export function IconPlay({ size }: IconProps) {
  return (
    <Svg size={size}>
      <path d="M8 5.5v13l11-6.5z" />
    </Svg>
  );
}

export function IconPause({ size }: IconProps) {
  return (
    <Svg size={size}>
      <path d="M8 5.5v13M16 5.5v13" />
    </Svg>
  );
}

export function IconCheck({ size }: IconProps) {
  return (
    <Svg size={size}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Svg>
  );
}

export function IconX({ size }: IconProps) {
  return (
    <Svg size={size}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Svg>
  );
}

export function IconUpload({ size }: IconProps) {
  return (
    <Svg size={size}>
      <path d="M12 16V4M7 9l5-5 5 5M4.5 19.5h15" />
    </Svg>
  );
}

export function IconDownload({ size }: IconProps) {
  return (
    <Svg size={size}>
      <path d="M12 4v12M7 11l5 5 5-5M4.5 19.5h15" />
    </Svg>
  );
}

export function IconUndo({ size }: IconProps) {
  return (
    <Svg size={size}>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h9a7 7 0 0 1 0 14h-2" />
    </Svg>
  );
}

export function IconSend({ size }: IconProps) {
  return (
    <Svg size={size}>
      <path d="M12 19V5M6 11l6-6 6 6" />
    </Svg>
  );
}

export function IconStop({ size }: IconProps) {
  return (
    <Svg size={size}>
      <rect x="6.5" y="6.5" width="11" height="11" rx="2" />
    </Svg>
  );
}

export function IconTrash({ size }: IconProps) {
  return (
    <Svg size={size}>
      <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5" />
    </Svg>
  );
}

export function IconKey({ size }: IconProps) {
  return (
    <Svg size={size}>
      <circle cx="8" cy="15" r="4" />
      <path d="m11 12 8-8M16 7l3 3" />
    </Svg>
  );
}

export function IconChevron({ size }: IconProps) {
  return (
    <Svg size={size}>
      <path d="m6 9 6 6 6-6" />
    </Svg>
  );
}
