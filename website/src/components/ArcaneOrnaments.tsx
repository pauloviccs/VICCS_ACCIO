import React from 'react';

interface ArcaneFrameProps {
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  scrollable?: boolean;
  style?: React.CSSProperties;
}

const CornerBracket: React.FC<{ posClass: string }> = ({ posClass }) => (
  <svg
    className={`frame-corner ${posClass}`}
    viewBox="0 0 40 40"
    aria-hidden="true"
  >
    <path d="M.75 40V.75H40" strokeWidth="1.5" />
    <path d="M6 40V16Q6 6 16 6h24" opacity=".55" />
    <path d="M14 10l4 4-4 4-4-4z" className="fill-current" stroke="none" />
  </svg>
);

export const ArcaneFrame: React.FC<ArcaneFrameProps> = ({
  children,
  className = '',
  bodyClassName = '',
  scrollable = false,
  style,
}) => {
  return (
    <div
      className={`frame ${scrollable ? 'frame-scrollable flex flex-col' : ''} ${className}`.trim()}
      style={style}
    >
      <CornerBracket posClass="frame-corner-tl" />
      <CornerBracket posClass="frame-corner-tr" />
      <CornerBracket posClass="frame-corner-bl" />
      <CornerBracket posClass="frame-corner-br" />
      {scrollable ? (
        <div
          className={`relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar ${bodyClassName}`.trim()}
        >
          {children}
        </div>
      ) : (
        children
      )}
    </div>
  );
};

export const ArcaneDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    className={`divider ${className}`}
    viewBox="0 0 240 14"
    aria-hidden="true"
  >
    <path d="M100 7H0M140 7h100" />
    <path
      className="fill-current"
      d="M104 7l4-4 4 4-4 4zM128 7l4-4 4 4-4 4z"
      opacity=".6"
    />
    <path d="M120 1l6 6-6 6-6-6z" />
  </svg>
);

/**
 * Emblema vetorial oficial ACCIO Roleplay extraído da nova IDV (0. Assets/svg/accio-roleplay-icon-solid-4.svg)
 */
export const AccioEmblem: React.FC<{ className?: string }> = ({ className = 'size-9' }) => (
  <img
    src="/assets/accio-roleplay-icon.svg"
    alt="Emblema ACCIO Roleplay"
    className={`object-contain select-none ${className}`.trim()}
    draggable={false}
  />
);

