import React from 'react';

interface HomeSkeletonProps {
  reducedMotion: boolean;
}

export const HomeSkeleton: React.FC<HomeSkeletonProps> = ({ reducedMotion }) => {
  const pulse = reducedMotion ? '' : 'animate-pulse';

  return (
    <div
      aria-busy="true"
      aria-label="Carregando visão geral"
      className="space-y-6 pb-8"
    >
      {/* Hero na forma final exata da Visão Geral */}
      <section className="relative flex min-h-[430px] flex-col justify-between overflow-hidden rounded-2xl border border-[#D89B35]/20 bg-[#1A0507] p-6 lg:min-h-[480px] lg:p-8 xl:min-h-[540px] xl:p-10">
        {/* Camada atmosférica à direita */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 right-0 w-full bg-[#2B080A]/55 md:w-[68%] ${pulse}`}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#110607] via-[#1A0507]/88 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0F0607]/90 via-transparent to-[#110607]/30"
        />

        {/* Coluna esquerda: eyebrow, título, subtítulo e botão secundário */}
        <div className="relative z-10 max-w-[540px] space-y-4 pt-2 lg:pt-4">
          <div className={`h-3.5 w-44 rounded-full bg-[#D89B35]/25 ${pulse}`} />

          <div className="space-y-2.5">
            <div className={`h-9 w-[92%] rounded-lg bg-[#F3EDE2]/16 xl:h-11 ${pulse}`} />
            <div className={`h-9 w-[66%] rounded-lg bg-[#F3EDE2]/12 xl:h-11 ${pulse}`} />
          </div>

          <div className="space-y-2 pt-1">
            <div className={`h-4 w-full rounded-full bg-[#C2B6AA]/14 ${pulse}`} />
            <div className={`h-4 w-[82%] rounded-full bg-[#C2B6AA]/12 ${pulse}`} />
          </div>

          <div className="pt-2">
            <div
              className={`h-10 w-36 rounded-full border border-[#D89B35]/25 bg-[#2B080A]/75 ${pulse}`}
            />
          </div>
        </div>

        {/* Rodapé do hero: pílula JOGAR à esquerda + 2 cards de apoio à direita */}
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4 pt-8">
          <div className="shrink-0 space-y-2.5">
            <div
              className={`h-[54px] w-[216px] rounded-full border border-[#D89B35]/30 bg-[#D89B35]/20 ${pulse}`}
            />
            <div className={`h-3.5 w-[184px] rounded-full bg-[#C2B6AA]/16 ${pulse}`} />
          </div>

          <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:w-auto lg:min-w-[440px] lg:max-w-[520px] xl:min-w-[480px] xl:max-w-[560px]">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-xl border border-[#D89B35]/18 bg-[#0F0607]/85"
              >
                <div className={`h-[84px] w-full bg-[#2B080A]/65 lg:h-[90px] ${pulse}`} />
                <div className="space-y-2 p-3">
                  <div className={`h-3 w-20 rounded-full bg-[#D89B35]/22 ${pulse}`} />
                  <div className={`h-3.5 w-[90%] rounded-full bg-[#F3EDE2]/14 ${pulse}`} />
                  <div className={`h-3.5 w-[64%] rounded-full bg-[#F3EDE2]/10 ${pulse}`} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Estrutura abaixo da primeira dobra */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className={`h-5 w-52 rounded-md bg-[#F3EDE2]/14 ${pulse}`} />
          <div className={`h-4 w-24 rounded-full bg-[#D89B35]/18 ${pulse}`} />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-xl border border-[#D89B35]/16 bg-[#14090A]"
            >
              <div className={`aspect-[16/9] w-full bg-[#2B080A]/50 ${pulse}`} />
              <div className="space-y-2.5 p-4">
                <div className={`h-3 w-24 rounded-full bg-[#D89B35]/20 ${pulse}`} />
                <div className={`h-4 w-[88%] rounded-full bg-[#F3EDE2]/14 ${pulse}`} />
                <div className={`h-3.5 w-full rounded-full bg-[#C2B6AA]/12 ${pulse}`} />
                <div className={`h-3.5 w-[72%] rounded-full bg-[#C2B6AA]/10 ${pulse}`} />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
