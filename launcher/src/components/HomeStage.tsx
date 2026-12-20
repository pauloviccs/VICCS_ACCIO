import React from 'react';
import { Newspaper, ScrollText, ShieldCheck, Wand2 } from 'lucide-react';
import {
  AccioNewsPost,
  CharacterApplication,
  LauncherManifest,
  SyncInspectionReport,
} from '../types/launcher';
import { resolveApplicationHouse } from '../lib/theme';
import { soundFx } from '../lib/sound';
import { ArcaneDivider, ArcaneFrame } from './ArcaneOrnaments';
import { NewsHeroCarousel } from './NewsHeroCarousel';

interface HomeStageProps {
  manifest: LauncherManifest | null;
  manifestWarning: string | null;
  activeApp: CharacterApplication | null;
  syncReport: SyncInspectionReport | null;
  onOpenPortal: (url: string) => void;
  onOpenModsTab: () => void;
  newsPosts: AccioNewsPost[];
  newsLoading: boolean;
  reducedMotion: boolean;
  newsModalOpen: boolean;
  onOpenNews?: (postId?: string) => void;
}

export const HomeStage: React.FC<HomeStageProps> = ({
  manifest,
  manifestWarning,
  activeApp,
  syncReport,
  onOpenPortal,
  onOpenModsTab,
  newsPosts,
  newsLoading,
  reducedMotion,
  newsModalOpen,
  onOpenNews,
}) => {
  const { meta: houseMeta } = resolveApplicationHouse(activeApp);
  const latestNews = newsPosts[0] || null;

  return (
    <div className="space-y-5 pb-6">
      {/* Hero Section de Notícias em Slide (Inspiração Riot Client) */}
      <NewsHeroCarousel
        posts={newsPosts}
        loading={newsLoading}
        activeApp={activeApp}
        reducedMotion={reducedMotion}
        modalOpen={newsModalOpen}
        onOpenPost={(postId) => onOpenNews?.(postId)}
        onOpenPortal={onOpenPortal}
      />

      {manifestWarning && (
        <div className="border border-[#D89B35]/45 bg-[#2B080A]/35 px-4 py-2.5 text-xs text-[#F5D276] animate-stagger-in">
          {manifestWarning}
        </div>
      )}

      {/* Grid de Cards Animados */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Card 1: Identidade / Varinha */}
        <ArcaneFrame
          interactive
          className="p-5 space-y-3 animate-stagger-in"
          style={{ animationDelay: '60ms' }}
        >
          <div className="flex items-center justify-between">
            <span className="eyebrow text-[10px]">Registro Bruxo</span>
            <Wand2 className="h-4 w-4 text-[var(--house-accent)]" />
          </div>
          {activeApp ? (
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <img src={houseMeta.emblem} alt={houseMeta.name} className="h-11 w-11 object-contain" />
                <div>
                  <p className="font-display text-base text-[#F3EDE2]">{houseMeta.name}</p>
                  <p className="text-xs italic text-[#C2B6AA]">{houseMeta.motto}</p>
                </div>
              </div>
              <div className="border-t border-[var(--hair-soft)] pt-2.5 text-xs text-[#C2B6AA] space-y-1">
                <p>
                  <span className="text-[#96877A]">Varinha:</span>{' '}
                  <span className="text-[#F3EDE2]">{activeApp.wand_wood}</span> · {activeApp.wand_core}
                </p>
                <p>
                  <span className="text-[#96877A]">Medidas:</span> {activeApp.wand_length} ·{' '}
                  {activeApp.wand_flexibility}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-[#C2B6AA]">
              Faça login com sua conta Discord na coluna esquerda para exibir sua Casa, varinha de Ollivanders e bilhete do Expresso.
            </p>
          )}
        </ArcaneFrame>

        {/* Card 2: Integridade de Mods & Resources */}
        <ArcaneFrame
          interactive
          className="p-5 space-y-3 animate-stagger-in"
          style={{ animationDelay: '120ms' }}
        >
          <div className="flex items-center justify-between">
            <span className="eyebrow text-[10px]">Pacote do Servidor</span>
            <ShieldCheck className="h-4 w-4 text-[var(--house-accent)]" />
          </div>
          <div className="space-y-1.5">
            <p className="font-display text-lg text-[#F3EDE2]">
              {syncReport?.readyToPlay ? '100% Sincronizado' : 'Atualização Pendente'}
            </p>
            <p className="text-xs text-[#C2B6AA]">
              Inclui Beco Diagonal & Travessa do Tranco (<span className="font-mono">#1520949</span>), runtime ArcaneMP{' '}
              <span className="font-mono">{manifest?.clientRuntime.arcanempVersion || '1.16.1'}</span> e{' '}
              <span className="font-mono">{syncReport?.resourceCount || 35}</span> resources ativos.
            </p>
          </div>
          <button
            type="button"
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              onOpenModsTab();
            }}
            className="text-xs font-semibold text-[var(--house-accent)] transition hover:underline cursor-pointer"
          >
            Inspecionar Mods e Resources →
          </button>
        </ArcaneFrame>

        {/* Card 3: Última Notícia ou Notas da Versao */}
        <ArcaneFrame
          interactive
          className="p-5 space-y-3 animate-stagger-in"
          style={{ animationDelay: '180ms' }}
        >
          <div className="flex items-center justify-between">
            <span className="eyebrow text-[10px]">
              {latestNews ? 'O Profeta Diário' : 'Notas da Versão'}
            </span>
            {latestNews ? (
              <Newspaper className="h-4 w-4 text-[var(--house-accent)]" />
            ) : (
              <ScrollText className="h-4 w-4 text-[var(--house-accent)]" />
            )}
          </div>
          {latestNews ? (
            <>
              <p className="font-display text-sm text-[#F3EDE2] line-clamp-2 leading-snug">
                {latestNews.title}
              </p>
              <p className="text-xs text-[#C2B6AA] line-clamp-3 leading-relaxed">
                {latestNews.summary}
              </p>
            </>
          ) : (
            <>
              <p className="font-mono text-xs text-[var(--house-accent)]">
                Launcher v{manifest?.launcher.displayVersion || '0.0.4.a'} · Server v{manifest?.resources.serverVersion || '0.5.0'}
              </p>
              <ul className="space-y-1.5 text-xs text-[#C2B6AA]">
                {(manifest?.launcher.releaseNotes || []).slice(0, 3).map((note, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rotate-45 bg-[var(--house-accent)]" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {onOpenNews && (
            <button
              type="button"
              onMouseEnter={() => soundFx.playHover()}
              onClick={() => {
                soundFx.playClick();
                onOpenNews();
              }}
              className="text-xs font-semibold text-[var(--house-accent)] transition hover:underline cursor-pointer"
            >
              Abrir Notícias & Cristais →
            </button>
          )}
        </ArcaneFrame>
      </div>

      <div className="flex justify-center pt-2 opacity-60">
        <ArcaneDivider />
      </div>
    </div>
  );
};

