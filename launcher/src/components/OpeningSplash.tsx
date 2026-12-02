import React, { useEffect, useState } from 'react';
import { ArcaneDivider, ArcaneFrame } from './ArcaneOrnaments';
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

  useEffect(() => {
    const exitDelay = reducedMotion ? 180 : 1450;
    const finishDelay = reducedMotion ? 260 : 1950;
    const t1 = window.setTimeout(() => setExiting(true), exitDelay);
    const t2 = window.setTimeout(() => onComplete(), finishDelay);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [onComplete, reducedMotion]);

  const handleSkip = () => {
    soundFx.playClick();
    setExiting(true);
    window.setTimeout(onComplete, 220);
  };

  return (
    <div
      onClick={handleSkip}
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#090e17] transition-all duration-500 ease-[var(--ease-sheet)] ${
        exiting ? 'opacity-0 scale-[1.03] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="animate-mist absolute -top-24 left-1/2 h-[480px] w-[480px] -translate-x-1/2 rounded-full bg-[var(--house-glow)] blur-[110px]" />
      </div>

      <ArcaneFrame className="relative flex flex-col items-center px-12 py-10 text-center shadow-[0_30px_90px_rgba(0,0,0,0.85)]">
        <div className="animate-splash-emblem relative mb-5 h-28 w-28 overflow-hidden rounded-2xl border border-[var(--house-border-strong)] shadow-[0_0_40px_var(--house-glow)]">
          <img
            src="/assets/logohigh_4x.jpg"
            alt="Accio Roleplay"
            className="h-full w-full object-cover"
            draggable={false}
          />
          <div className="animate-title-glint pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent" />
        </div>

        <span className="eyebrow mb-2 text-[11px]">Hogwarts Legacy · ArcaneMP</span>
        <div className="relative overflow-hidden">
          <h1 className="font-display title-metallic text-3xl tracking-[0.14em]">
            ACCIO RP LAUNCHER
          </h1>
          <div className="animate-title-glint pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#fff4d4]/60 to-transparent" />
        </div>

        <ArcaneDivider className="my-4" />

        <p className="font-mono text-xs tracking-[0.2em] text-[#b6bbc5]">
          VERSÃO {displayVersion.toUpperCase()} · PREPARANDO O EXPRESSO DE HOGWARTS
        </p>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleSkip();
          }}
          className="mt-5 text-[11px] uppercase tracking-[0.2em] text-[#8b93a1] transition hover:text-[#ead6a6] cursor-pointer"
        >
          Clique para pular
        </button>
      </ArcaneFrame>
    </div>
  );
};

