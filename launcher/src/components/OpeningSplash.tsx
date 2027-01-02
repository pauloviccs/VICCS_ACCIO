import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundFx } from '../lib/sound';

interface OpeningSplashProps {
  displayVersion: string;
  onComplete: () => void;
  reducedMotion: boolean;
}

export const OpeningSplash: React.FC<OpeningSplashProps> = ({
  displayVersion,
  onComplete,
  reducedMotion,
}) => {
  const [exiting, setExiting] = useState(false);
  const completedRef = useRef(false);
  const skipTimerRef = useRef<number | null>(null);

  const finish = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  useEffect(() => {
    const exitDelay = reducedMotion ? 60 : 600;
    const finishDelay = reducedMotion ? 180 : 850;
    const t1 = window.setTimeout(() => setExiting(true), exitDelay);
    const t2 = window.setTimeout(finish, finishDelay);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      if (skipTimerRef.current !== null) {
        window.clearTimeout(skipTimerRef.current);
      }
    };
  }, [finish, reducedMotion]);

  const handleSkip = () => {
    if (completedRef.current) return;
    soundFx.playClick();
    setExiting(true);
    if (skipTimerRef.current !== null) {
      window.clearTimeout(skipTimerRef.current);
    }
    skipTimerRef.current = window.setTimeout(finish, reducedMotion ? 60 : 180);
  };

  return (
    <div
      role="presentation"
      data-version={displayVersion}
      onClick={handleSkip}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
          e.preventDefault();
          handleSkip();
        }
      }}
      tabIndex={0}
      aria-label="Abertura do Accio Roleplay"
      className={`fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-[#0A0808] outline-none ${
        reducedMotion ? 'duration-0' : 'transition-opacity duration-[250ms] ease-out'
      } ${exiting ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
    >
      {/* Halo dourado sutil */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          className="absolute left-1/2 top-1/2 h-[380px] w-[380px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-[96px]"
          style={{
            background:
              'radial-gradient(circle, rgba(216, 155, 53, 0.22) 0%, rgba(43, 8, 10, 0.18) 52%, transparent 75%)',
          }}
        />
      </div>

      {/* Marca Accio isolada */}
      <div
        className={`relative h-28 w-28 overflow-hidden rounded-3xl border border-[#D89B35]/60 bg-[#14090A] shadow-[0_0_52px_rgba(216,155,53,0.28),0_20px_60px_rgba(0,0,0,0.75)] sm:h-32 sm:w-32 ${
          reducedMotion ? '' : 'transition-transform duration-[250ms] ease-out'
        } ${exiting && !reducedMotion ? 'scale-[1.03]' : 'scale-100'}`}
      >
        <img
          src="/assets/logohigh_4x.jpg"
          alt="Accio Roleplay"
          className="h-full w-full object-cover"
          draggable={false}
        />
      </div>
    </div>
  );
};
