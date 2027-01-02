import React from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Minus, Square, X, Sparkles, RefreshCw } from 'lucide-react';
import { LauncherUpdateCheck, LauncherUpdateProgress, ServerProbeResult } from '../types/launcher';
import { soundFx } from '../lib/sound';

export interface TitleBarProps {
  pageTitle?: string;
  headerCenter?: React.ReactNode;
  headerRight?: React.ReactNode;
  displayVersion?: string;
  serverProbe?: ServerProbeResult | null;
  serverLabel?: string;
  updateInfo?: LauncherUpdateCheck | null;
  onApplyUpdate?: () => void;
  updatingApp?: boolean;
  updateProgress?: LauncherUpdateProgress | null;
  allSystemsOnline?: boolean;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  pageTitle = 'Início',
  headerCenter,
  headerRight,
  displayVersion,
  updateInfo = null,
  onApplyUpdate,
  updatingApp = false,
  updateProgress = null,
  allSystemsOnline = true,
}) => {
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  const appWindow = isTauri ? getCurrentWindow() : null;

  const updateLabel = updatingApp
    ? updateProgress?.phase === 'installing'
      ? 'Instalando...'
      : updateProgress?.phase === 'restarting'
        ? 'Reiniciando...'
        : updateProgress?.percent !== null && updateProgress?.percent !== undefined
          ? `Baixando ${updateProgress.percent}%`
          : 'Baixando...'
    : `v${updateInfo?.latestVersion ?? ''}`;

  const updateDisabled =
    updatingApp || !onApplyUpdate || (!updateInfo?.officialUpdate && !allSystemsOnline);

  const hasRightActions = Boolean(updateInfo?.updateAvailable || headerRight);

  return (
    <header
      data-tauri-drag-region
      className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-4 overflow-hidden border-b border-[var(--hair-soft)] bg-[#0F0607]/95 px-5"
    >
      {/* Esquerda: Título da página + versão discreta */}
      <div data-tauri-drag-region className="flex min-w-0 shrink-0 items-center gap-2.5">
        <h1
          data-tauri-drag-region
          className="truncate font-display text-lg font-normal tracking-[0.06em] text-[#F3EDE2]"
        >
          {pageTitle}
        </h1>
        {displayVersion && (
          <span
            data-tauri-drag-region
            className="shrink-0 rounded border border-[#D89B35]/25 bg-[#1A0507]/90 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#C2B6AA]"
          >
            v{displayVersion}
          </span>
        )}
      </div>

      {/* Centro: Slot opcional para abas segmentadas */}
      <div
        data-tauri-drag-region
        className="flex min-w-0 flex-1 items-center justify-center px-2"
      >
        {headerCenter}
      </div>

      {/* Direita: Atualização compacta (quando disponível) + ações + controles da janela */}
      <div className="flex shrink-0 items-center gap-2">
        {updateInfo?.updateAvailable && (
          <button
            type="button"
            disabled={updateDisabled}
            title={
              !updateInfo.officialUpdate && !allSystemsOnline
                ? 'Aguardando todos os sistemas ficarem online para atualizar.'
                : `Baixar e instalar atualização v${updateInfo.latestVersion} do Launcher`
            }
            aria-label={`Atualizar launcher para a versão ${updateInfo.latestVersion}`}
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              onApplyUpdate?.();
            }}
            className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[#D89B35]/45 bg-[#2B080A]/90 px-2.5 text-[11px] font-semibold tracking-wide text-[#F5D276] transition-colors duration-200 hover:border-[#F5D276]/70 hover:bg-[#2B080A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D89B35]/75 focus-visible:ring-offset-1 focus-visible:ring-offset-[#0F0607] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
          >
            {updatingApp ? (
              <RefreshCw
                className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span className="font-mono text-[10px]">{updateLabel}</span>
          </button>
        )}

        {headerRight}

        <div
          className={`flex items-center gap-0.5 ${
            hasRightActions ? 'ml-1 border-l border-[var(--hair-soft)] pl-2' : ''
          }`}
        >
          <button
            type="button"
            aria-label="Minimizar"
            title="Minimizar"
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              void appWindow?.minimize();
            }}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[#96877A] transition-colors duration-150 hover:bg-[#1A0507] hover:text-[#F5D276] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D89B35]/70 motion-reduce:transition-none"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Maximizar"
            title="Maximizar"
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              void appWindow?.toggleMaximize();
            }}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[#96877A] transition-colors duration-150 hover:bg-[#1A0507] hover:text-[#F5D276] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D89B35]/70 motion-reduce:transition-none"
          >
            <Square className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Fechar"
            title="Fechar"
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              void appWindow?.close();
            }}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md text-[#96877A] transition-colors duration-150 hover:bg-[#2B080A] hover:text-[#F3EDE2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D89B35]/70 motion-reduce:transition-none"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
};
