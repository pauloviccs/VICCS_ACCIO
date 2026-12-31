import React, { useState, useEffect, useRef } from 'react';
import { ArrowRight, AlertTriangle } from 'lucide-react';
import { TOTAL_PIONEER_SLOTS, TARGET_PHASE_END_DATE } from '../lib/constants';
import { ArcaneFrame } from './ArcaneOrnaments';
import { AccioIcon } from './AccioIcon';
import { LauncherDownloadButton } from './LauncherDownloadButton';

interface HeroProps {
  onOpenForm: () => void;
  totalRegistered: number;
  hasApplication: boolean;
  onViewTicket: () => void;
  onOpenLetter: () => void;
  onOpenValidation: () => void;
  targetEndDate?: string | null;
}

export const Hero: React.FC<HeroProps> = ({
  onOpenForm,
  totalRegistered,
  hasApplication,
  onViewTicket,
  onOpenLetter,
  onOpenValidation,
  targetEndDate,
}) => {
  const [timeLeft, setTimeLeft] = useState({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  });

  useEffect(() => {
    const target = targetEndDate ? new Date(targetEndDate).getTime() : new Date(TARGET_PHASE_END_DATE).getTime();

    const updateTimer = () => {
      const now = Date.now();
      const difference = Math.max(target - now, 0);

      const days = Math.floor(difference / (1000 * 60 * 60 * 24));
      const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((difference % (1000 * 60)) / 1000);

      setTimeLeft({ days, hours, minutes, seconds });
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [targetEndDate]);

  const heroRef = useRef<HTMLElement | null>(null);
  const bgDepthRef = useRef<HTMLDivElement | null>(null);
  const castleDepthRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isCoarsePointer =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(pointer: coarse)').matches;
    if (prefersReducedMotion || isCoarsePointer) return;

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let rafId: number | null = null;

    const animate = () => {
      currentX += (targetX - currentX) * 0.06;
      currentY += (targetY - currentY) * 0.06;

      if (bgDepthRef.current) {
        const tx = (-currentX * 20).toFixed(2);
        const ty = (-currentY * 14).toFixed(2);
        const rx = (currentY * 1.4).toFixed(3);
        const ry = (-currentX * 1.8).toFixed(3);
        bgDepthRef.current.style.transform = `perspective(1200px) translate3d(${tx}px, ${ty}px, 0) rotateX(${rx}deg) rotateY(${ry}deg) scale(1.14)`;
      }

      if (castleDepthRef.current) {
        const cx = (-currentX * 32).toFixed(2);
        const cy = (-currentY * 18).toFixed(2);
        castleDepthRef.current.style.transform = `translate3d(${cx}px, ${cy}px, 0) scale(1.06)`;
      }

      if (Math.abs(targetX - currentX) > 0.001 || Math.abs(targetY - currentY) > 0.001) {
        rafId = requestAnimationFrame(animate);
      } else {
        rafId = null;
      }
    };

    const schedule = () => {
      if (rafId === null) {
        rafId = requestAnimationFrame(animate);
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = heroRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0 || rect.height === 0) return;
      // Normaliza entre -1 e +1 relativo ao centro do viewport/hero
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      targetX = Math.max(-1, Math.min(1, nx));
      targetY = Math.max(-1, Math.min(1, ny));
      schedule();
    };

    const handlePointerLeave = () => {
      targetX = 0;
      targetY = 0;
      schedule();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('pointerleave', handlePointerLeave);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('pointerleave', handlePointerLeave);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  const percentage = Math.min(Math.round((totalRegistered / TOTAL_PIONEER_SLOTS) * 100), 100);

  const scrollToBanners = () => {
    const el = document.getElementById('castle-exploration');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <header id="top" ref={heroRef} className="hero">
      {/* Camadas Atmosféricas ArcaneMP + Emblema Full-Bleed + Silhueta com Profundidade por Pointer */}
      <div
        className="hero-image pointer-events-none select-none overflow-hidden"
        aria-hidden="true"
      >
        <div
          ref={bgDepthRef}
          className="absolute -inset-10 opacity-28 mix-blend-screen will-change-transform"
          style={{ transform: 'perspective(1200px) translate3d(0px, 0px, 0) scale(1.14)' }}
        >
          <img
            src="/assets/accio-roleplay-banner.png"
            alt=""
            draggable={false}
            className="w-full h-full object-cover object-center opacity-85"
          />
        </div>
        <svg
          ref={castleDepthRef}
          viewBox="0 0 1440 720"
          preserveAspectRatio="xMidYMax slice"
          className="absolute inset-x-0 bottom-0 w-full h-full opacity-55 will-change-transform"
          style={{ transform: 'translate3d(0px, 0px, 0) scale(1.06)' }}
          fill="#0A0808"
        >
          <path d="M0 720V540l95-35 75 20 85-55 70 18 65-95 16-78 14 78 24 12 18-130 14 130 32-28 22-165 10-48 10 48 22 165 28 24 18-108 14 108 40 16 28-64 26 64 55-22 65 40 95-45 120 35 110-50 130 35 125-42 84 22V720H0z" />
          <g fill="#F5D276" opacity="0.45">
            <rect x="466" y="340" width="4" height="10" rx="2" />
            <rect x="476" y="348" width="4" height="10" rx="2" />
            <rect x="524" y="295" width="4" height="12" rx="2" />
            <rect x="534" y="315" width="4" height="12" rx="2" />
            <rect x="576" y="355" width="4" height="10" rx="2" />
            <rect x="615" y="420" width="3" height="8" rx="1.5" />
          </g>
        </svg>
      </div>
      <div className="hero-shade" aria-hidden="true" />
      <div className="castle-mist" aria-hidden="true" />
      <div className="castle-mist castle-mist-near" aria-hidden="true" />
      <div className="castle-light" aria-hidden="true" />

      <div className="relative z-10 flex flex-1 flex-col">
        <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 sm:px-6 pt-[calc(7.5rem+env(safe-area-inset-top,0px))] sm:pt-36 lg:pt-32 pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] sm:pb-12">

          {/* Bloco Principal Central */}
          <div className="mx-auto max-w-3xl text-center my-auto pb-8">
            <button
              type="button"
              onClick={onOpenLetter}
              className="accio-icon-trigger inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 max-w-full px-3.5 sm:px-4 py-1.5 bg-[#141010]/90 hover:bg-[#1D1515] border border-[var(--house-border)] text-xs text-[#ece7da] mb-5 shadow-lg transition cursor-pointer backdrop-blur-md"
            >
              <AccioIcon name="carta" size={15} className="text-[var(--house-accent)] shrink-0" />
              <span className="eyebrow text-[9.5px] sm:text-[10px]">Carta Oficial de Convocação</span>
              <span className="text-[#96877a] max-[400px]:hidden" aria-hidden="true">·</span>
              <span className="text-[#c2b6aa] whitespace-nowrap">Abrir Carta</span>
            </button>

            <div className="mx-auto mb-5 flex justify-center">
              <img
                src="/assets/accio-roleplay-vertical.svg"
                alt="ACCIO Roleplay — Onde Cada Escolha Molda a História"
                draggable={false}
                className="h-28 sm:h-36 w-auto drop-shadow-[0_12px_28px_rgba(0,0,0,0.75)] select-none"
              />
            </div>

            <h1 className="hero-title sr-only">
              ACCIO
              <span className="hero-title-sub">Roleplay</span>
            </h1>

            <p className="font-display mt-3 text-[clamp(1.35rem,2vw,1.7rem)] text-[#f3ede2]">
              Sua Carta de Hogwarts Finalmente Chegou.
            </p>

            <p className="mx-auto mt-3 max-w-[54ch] text-pretty text-[#d7cec3]">
              O primeiro servidor de Roleplay sério em Hogwarts Legacy construído com Arcane MP.
              Escreva sua história, garanta seu assento no Expresso e viva o verdadeiro mundo bruxo.
            </p>

            {/* CTAs Chanfrados Hexagonais ArcaneMP */}
            <div className="mt-8 flex flex-wrap justify-center gap-3 max-sm:flex-col">
              {hasApplication ? (
                <>
                  <button type="button" onClick={onOpenValidation} className="btn-primary accio-icon-trigger">
                    <AccioIcon name="validacao" size={18} />
                    <span>Minhas Fichas &amp; Código</span>
                  </button>
                  <button type="button" onClick={onViewTicket} className="btn-secondary accio-icon-trigger">
                    <AccioIcon name="bilhete" size={18} />
                    <span>Bilhete &amp; Código</span>
                  </button>
                  <button type="button" onClick={onOpenForm} className="btn-secondary accio-icon-trigger">
                    <AccioIcon name="ficha" size={18} />
                    <span>Novo Personagem</span>
                  </button>
                  <LauncherDownloadButton variant="hero" />
                </>
              ) : (
                <>
                  <button type="button" onClick={onOpenForm} className="btn-primary accio-icon-trigger">
                    <AccioIcon name="ficha" size={18} />
                    <span>Garantir Vaga de Pioneiro</span>
                  </button>
                  <button type="button" onClick={scrollToBanners} className="btn-secondary accio-icon-trigger">
                    <AccioIcon name="casa" size={18} />
                    <span>Explorar as Casas</span>
                  </button>
                  <LauncherDownloadButton variant="hero" />
                </>
              )}
            </div>

            {/* Barra de Progresso Emoldurada do Livro da Admissão */}
            <div className="mt-24 sm:mt-7 mx-auto max-w-lg text-left">
              <ArcaneFrame className="px-7 py-6 sm:px-8 sm:py-7 bg-[#141010]/90 backdrop-blur-md">
                <div className="flex justify-between items-center gap-4 text-xs font-semibold mb-3">
                  <span className="eyebrow text-[10px]">Livro da Admissão · 1º Lote</span>
                  <span className="text-[var(--house-accent)] font-mono text-xs font-bold shrink-0">
                    {totalRegistered} / {TOTAL_PIONEER_SLOTS} ({percentage}%)
                  </span>
                </div>

                <div className="w-full h-2.5 bg-[#0A0808] overflow-hidden p-0.5 border border-[var(--house-border)]">
                  <div
                    className="h-full bg-gradient-to-r from-[var(--house-secondary)] via-[var(--house-btn-mid)] to-[var(--house-btn-start)] transition-all duration-1000 relative"
                    style={{ width: `${Math.max(percentage, totalRegistered > 0 ? 5 : 0)}%` }}
                  >
                    {totalRegistered > 0 && (
                      <div className="absolute right-0 top-0 bottom-0 w-2 bg-white/70 blur-[2px] animate-pulse" />
                    )}
                  </div>
                </div>

                <p className="text-[11px] text-[#96877a] mt-3 flex items-start gap-2 leading-snug">
                  <AlertTriangle className="w-3.5 h-3.5 text-[var(--house-accent)] flex-shrink-0 mt-0.5" />
                  <span>Pré-Registro limitado por prazo estipulado ou até 100 vagas no Livro da Admissão.</span>
                </p>
              </ArcaneFrame>
            </div>
          </div>

          {/* Barra Inferior 3 Colunas Estilo hero-facts do ArcaneMP */}
          <dl className="hero-facts mx-auto mt-auto w-full max-w-4xl text-center">
            <div>
              <dt>
                <span className="live-dot" aria-hidden="true" />
                <span className="tabular-nums">{totalRegistered}</span> inscritos agora
              </dt>
              <dd>De {TOTAL_PIONEER_SLOTS} vagas do 1º Lote ({percentage}%)</dd>
            </div>
            <div>
              <dt className="tabular-nums">
                {String(timeLeft.days).padStart(2, '0')}d : {String(timeLeft.hours).padStart(2, '0')}h :{' '}
                {String(timeLeft.minutes).padStart(2, '0')}m : {String(timeLeft.seconds).padStart(2, '0')}s
              </dt>
              <dd>Encerramento do Pré-Registro em tempo real</dd>
            </div>
            <div>
              <dt className="inline-flex items-center gap-1.5">
                <span>Anos 2000 · Arcane MP</span>
                <ArrowRight className="w-4 h-4 text-[var(--house-accent)] hidden sm:inline" />
              </dt>
              <dd>Discord OAuth2, Varinha 3D &amp; Pergaminho PDF</dd>
            </div>
          </dl>
        </div>
      </div>
    </header>
  );
};
