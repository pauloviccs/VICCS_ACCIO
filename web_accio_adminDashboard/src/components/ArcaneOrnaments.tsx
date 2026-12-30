import React from 'react';

interface ArcaneFrameProps {
  children: React.ReactNode;
  className?: string;
}

const CornerBracket: React.FC<{ posClass: string }> = ({ posClass }) => (
  <svg className={`frame-corner ${posClass}`} viewBox="0 0 40 40" aria-hidden="true">
    <path d="M.75 40V.75H40" strokeWidth="1.5" />
    <path d="M6 40V16Q6 6 16 6h24" opacity=".55" />
    <path d="M14 10l4 4-4 4-4-4z" className="fill-current" stroke="none" />
  </svg>
);

export const ArcaneFrame: React.FC<ArcaneFrameProps> = ({ children, className = '' }) => (
  <div className={`frame ${className}`.trim()}>
    <CornerBracket posClass="frame-corner-tl" />
    <CornerBracket posClass="frame-corner-tr" />
    <CornerBracket posClass="frame-corner-bl" />
    <CornerBracket posClass="frame-corner-br" />
    {children}
  </div>
);

export const ArcaneDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg className={`divider ${className}`} viewBox="0 0 240 14" aria-hidden="true">
    <path d="M100 7H0M140 7h100" />
    <path className="fill-current" d="M104 7l4-4 4 4-4 4zM128 7l4-4 4 4-4 4z" opacity=".6" />
    <path d="M120 1l6 6-6 6-6-6z" />
  </svg>
);

export const AccioEmblem: React.FC<{ className?: string }> = ({ className = 'h-9 w-9' }) => (
  <img
    src="/assets/accio-roleplay-icon.svg"
    alt="ACCIO Roleplay"
    className={`object-contain select-none ${className}`.trim()}
    draggable={false}
  />
);
