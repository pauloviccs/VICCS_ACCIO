import React from 'react';
import {
  AlertTriangle,
  Download,
  Loader2,
  LogIn,
  Play,
  RefreshCw,
  WifiOff,
} from 'lucide-react';
import { soundFx } from '../lib/sound';

export type PlayActionTone =
  | 'play'
  | 'sync'
  | 'login'
  | 'update'
  | 'error'
  | 'offline'
  | 'launching';

export interface PlayActionPillProps {
  compact?: boolean;
  label: string;
  sublabel?: string;
  disabled?: boolean;
  busy?: boolean;
  progressPercent?: number | null;
  tone: PlayActionTone;
  onClick: () => void;
  reducedMotion?: boolean;
}

interface ToneVisualConfig {
  gradient: string;
  border: string;
  innerBorder: string;
  text: string;
  hoverGlow: string;
  sublabelText: string;
  barFill: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  spinWhenBusy?: boolean;
  alwaysSpin?: boolean;
}

const TONE_STYLES: Record<PlayActionTone, ToneVisualConfig> = {
  play: {
    gradient: 'bg-gradient-to-b from-[#5B1016] via-[#410A0E] to-[#2B080A]',
    border: 'border-[#D89B35]',
    innerBorder: 'border-[#F5D276]/28',
    text: 'text-[#F5D276]',
    hoverGlow: 'hover:shadow-[0_10px_30px_rgba(0,0,0,0.55),0_0_24px_rgba(216,155,53,0.34)] hover:border-[#F5D276]',
    sublabelText: 'text-[#C2B6AA]',
    barFill: 'from-[#9E4F1C] via-[#D89B35] to-[#F5D276]',
    Icon: Play,
  },
  sync: {
    gradient: 'bg-gradient-to-b from-[#4B2311] via-[#31150B] to-[#1A0507]',
    border: 'border-[#D89B35]/90',
    innerBorder: 'border-[#F5D276]/22',
    text: 'text-[#F5D276]',
    hoverGlow: 'hover:shadow-[0_10px_28px_rgba(0,0,0,0.5),0_0_20px_rgba(216,155,53,0.28)] hover:border-[#F5D276]',
    sublabelText: 'text-[#F5D276]/85',
    barFill: 'from-[#9E4F1C] via-[#D89B35] to-[#F5D276]',
    Icon: RefreshCw,
    spinWhenBusy: true,
  },
  login: {
    gradient: 'bg-gradient-to-b from-[#4B0E14] via-[#2B080A] to-[#1A0507]',
    border: 'border-[#D89B35]/85',
    innerBorder: 'border-[#D89B35]/24',
    text: 'text-[#F3EDE2]',
    hoverGlow: 'hover:shadow-[0_10px_26px_rgba(0,0,0,0.5),0_0_18px_rgba(216,155,53,0.24)] hover:border-[#F5D276]',
    sublabelText: 'text-[#C2B6AA]',
    barFill: 'from-[#9E4F1C] via-[#D89B35] to-[#F5D276]',
    Icon: LogIn,
  },
  update: {
    gradient: 'bg-gradient-to-b from-[#6B3314] via-[#451A0D] to-[#2B080A]',
    border: 'border-[#F5D276]',
    innerBorder: 'border-[#F5D276]/32',
    text: 'text-[#F5D276]',
    hoverGlow: 'hover:shadow-[0_10px_30px_rgba(0,0,0,0.55),0_0_24px_rgba(245,210,118,0.34)] hover:brightness-110',
    sublabelText: 'text-[#F5D276]/90',
    barFill: 'from-[#9E4F1C] via-[#D89B35] to-[#F5D276]',
    Icon: Download,
  },
  launching: {
    gradient: 'bg-gradient-to-b from-[#6B131B] via-[#4B0E14] to-[#2B080A]',
    border: 'border-[#F5D276]/90',
    innerBorder: 'border-[#F5D276]/30',
    text: 'text-[#F5D276]',
    hoverGlow: 'hover:shadow-[0_10px_28px_rgba(0,0,0,0.52),0_0_22px_rgba(245,210,118,0.28)]',
    sublabelText: 'text-[#F3EDE2]/90',
    barFill: 'from-[#D89B35] via-[#F5D276] to-[#FDF5E4]',
    Icon: Loader2,
    alwaysSpin: true,
  },
  offline: {
    gradient: 'bg-gradient-to-b from-[#23191A] via-[#1B1314] to-[#120C0D]',
    border: 'border-[#96877A]/55',
    innerBorder: 'border-[#C2B6AA]/15',
    text: 'text-[#C2B6AA]',
    hoverGlow: 'hover:border-[#C2B6AA]/80 hover:text-[#F3EDE2]',
    sublabelText: 'text-[#96877A]',
    barFill: 'from-[#96877A] to-[#C2B6AA]',
    Icon: WifiOff,
  },
  error: {
    gradient: 'bg-gradient-to-b from-[#5F1218] via-[#410A0E] to-[#1A0507]',
    border: 'border-[#D9776C]/85',
    innerBorder: 'border-[#F3EDE2]/18',
    text: 'text-[#F3EDE2]',
    hoverGlow: 'hover:shadow-[0_10px_28px_rgba(0,0,0,0.55),0_0_20px_rgba(217,119,108,0.28)] hover:border-[#F5D276]',
    sublabelText: 'text-[#E8B4AE]',
    barFill: 'from-[#B34B42] via-[#D9776C] to-[#F3EDE2]',
    Icon: AlertTriangle,
  },
};

function clampProgress(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export const PlayActionPill: React.FC<PlayActionPillProps> = ({
  compact = false,
  label,
  sublabel,
  disabled = false,
  busy = false,
  progressPercent = null,
  tone,
  onClick,
  reducedMotion = false,
}) => {
  const style = TONE_STYLES[tone];
  const Icon = style.Icon;
  const clampedProgress = clampProgress(progressPercent);
  const showProgress = clampedProgress !== null;
  const shouldSpin = !reducedMotion && (style.alwaysSpin || (style.spinWhenBusy && busy));

  const transitionClass = reducedMotion
    ? 'transition-colors duration-150'
    : 'transition-all duration-200 ease-out active:scale-[0.985]';

  const handleMouseEnter = () => {
    if (!disabled) {
      soundFx.playHover();
    }
  };

  const handleClick = () => {
    if (disabled) return;
    soundFx.playClick();
    onClick();
  };

  const sizeClass = compact
    ? 'px-5 py-1.5 text-xs tracking-[0.14em] gap-2 min-h-[34px]'
    : 'min-w-[230px] px-8 py-4 text-base tracking-[0.18em] gap-3';

  const iconClass = compact ? 'h-3.5 w-3.5 shrink-0' : 'h-4.5 w-4.5 shrink-0';

  const buttonNode = (
    <button
      type="button"
      onClick={handleClick}
      onMouseEnter={handleMouseEnter}
      disabled={disabled}
      aria-busy={busy || undefined}
      className={[
        'group relative inline-flex items-center justify-center rounded-full border font-display font-bold uppercase whitespace-nowrap',
        'shadow-[0_6px_22px_rgba(0,0,0,0.45)]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5D276] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0808]',
        style.gradient,
        style.border,
        style.text,
        !disabled ? `${style.hoverGlow} cursor-pointer` : 'opacity-65 cursor-not-allowed',
        !disabled && !reducedMotion ? 'hover:-translate-y-[1px]' : '',
        transitionClass,
        sizeClass,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Filete dourado interno */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-[3px] rounded-full border ${style.innerBorder}`}
      />

      {/* Brilho sutil ao passar o mouse (respeita reducedMotion) */}
      {!reducedMotion && !disabled && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-full"
        >
          <span className="absolute inset-y-0 -left-full w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-[#F5D276]/16 to-transparent transition-transform duration-700 ease-out group-hover:translate-x-[320%]" />
        </span>
      )}

      <Icon
        aria-hidden={true}
        className={[
          iconClass,
          'relative z-10',
          tone === 'play' ? 'fill-current' : '',
          shouldSpin ? 'animate-spin' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      />

      <span className="relative z-10 leading-none">{label}</span>

      {/* Barra fina de progresso dentro da pílula compacta */}
      {compact && showProgress && (
        <span
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={clampedProgress}
          className="pointer-events-none absolute inset-x-3 bottom-[3px] z-10 h-[2px] overflow-hidden rounded-full bg-[#1A0507]/85"
        >
          <span
            className={`block h-full rounded-full bg-gradient-to-r ${style.barFill} ${
              reducedMotion ? '' : 'transition-[width] duration-200 ease-out'
            }`}
            style={{ width: `${clampedProgress}%` }}
          />
        </span>
      )}
    </button>
  );

  if (compact) {
    return buttonNode;
  }

  return (
    <div className="inline-flex flex-col items-center gap-2">
      {buttonNode}

      {showProgress && (
        <div className="w-full min-w-[230px] max-w-[320px] px-2">
          <div
            role="progressbar"
            aria-label={sublabel ? `${label}: ${sublabel}` : label}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={clampedProgress}
            className="h-[3px] w-full overflow-hidden rounded-full border border-[#D89B35]/25 bg-[#1A0507]/95"
          >
            <div
              className={`h-full rounded-full bg-gradient-to-r ${style.barFill} ${
                reducedMotion ? '' : 'transition-[width] duration-250 ease-out'
              }`}
              style={{ width: `${clampedProgress}%` }}
            />
          </div>
        </div>
      )}

      {(sublabel || showProgress) && (
        <p
          className={`max-w-[360px] text-center text-xs leading-relaxed break-words ${style.sublabelText}`}
        >
          {sublabel}
          {showProgress && (
            <span className={`${sublabel ? 'ml-2' : ''} font-mono font-semibold text-[#F5D276]`}>
              {clampedProgress}%
            </span>
          )}
        </p>
      )}
    </div>
  );
};
