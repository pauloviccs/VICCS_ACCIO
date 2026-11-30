import React from 'react';

interface CornerProps {
  position: 'tl' | 'tr' | 'bl' | 'br';
}

const CornerBracket: React.FC<CornerProps> = ({ position }) => {
  const posClasses = {
    tl: 'top-[-1px] left-[-1px]',
    tr: 'top-[-1px] right-[-1px] -scale-x-100',
    bl: 'bottom-[-1px] left-[-1px] -scale-y-100',
    br: 'bottom-[-1px] right-[-1px] -scale-x-100 -scale-y-100',
  }[position];

  return (
    <svg
      className={`pointer-events-none absolute z-20 h-4 w-4 text-[var(--house-accent)] transition-transform duration-300 ${posClasses}`}
      viewBox="0 0 18 18"
      fill="none"
      aria-hidden="true"
    >
      <path d="M1 16V4L4 1H16" stroke="currentColor" strokeWidth="1.25" />
      <rect x="3.5" y="3.5" width="3" height="3" transform="rotate(45 5 5)" fill="currentColor" opacity="0.85" />
    </svg>
  );
};

interface ArcaneFrameProps {
  children: React.ReactNode;
  className?: string;
  interactive?: boolean;
  style?: React.CSSProperties;
}

export const ArcaneFrame: React.FC<ArcaneFrameProps> = ({
  children,
  className = '',
  interactive = false,
  style,
}) => (
  <div
    style={style}
    className={`frame ${interactive ? 'frame-interactive' : ''} ${className}`}
  >
    <CornerBracket position="tl" />
    <CornerBracket position="tr" />
    <CornerBracket position="bl" />
    <CornerBracket position="br" />
    {children}
  </div>
);

export const ArcaneDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    className={`h-3.5 w-60 text-[var(--house-accent)]/70 ${className}`}
    viewBox="0 0 240 14"
    fill="none"
    aria-hidden="true"
  >
    <line x1="0" y1="7" x2="98" y2="7" stroke="currentColor" strokeWidth="1" opacity="0.55" />
    <rect x="103" y="4.5" width="5" height="5" transform="rotate(45 105.5 7)" fill="currentColor" opacity="0.6" />
    <rect x="115" y="2.5" width="9" height="9" transform="rotate(45 119.5 7)" stroke="currentColor" strokeWidth="1.2" />
    <rect x="131" y="4.5" width="5" height="5" transform="rotate(45 133.5 7)" fill="currentColor" opacity="0.6" />
    <line x1="142" y1="7" x2="240" y2="7" stroke="currentColor" strokeWidth="1" opacity="0.55" />
  </svg>
);

