import React from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Minus, Square, X, Sparkles, RefreshCw } from 'lucide-react';
import { LauncherUpdateCheck, LauncherUpdateProgress, ServerProbeResult } from '../types/launcher';
import { soundFx } from '../lib/sound';

interface TitleBarProps {
  displayVersion: string;
  serverProbe: ServerProbeResult | null;
  serverLabel: string;
  updateInfo: LauncherUpdateCheck | null;
  onApplyUpdate: () => void;
  updatingApp: boolean;
  updateProgress?: LauncherUpdateProgress | null;
  allSystemsOnline: boolean;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  displayVersion,
  serverProbe,
  serverLabel,
  updateInfo,
  onApplyUpdate,
  updatingApp,
  updateProgress = null,
  allSystemsOnline,
}) => {
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  const appWindow = isTauri ? getCurrentWindow() : null;

  return (
    <header
      data-tauri-drag-region
      className="relative z-30 flex h-12 shrink-0 items-center justify-between border-b border-[var(--hair)] bg-[#0A0808]/95 px-4 backdrop-blur-md"
    >
      <div data-tauri-drag-region className="flex items-center gap-3">
        <div className="relative h-7 w-7 overflow-hidden rounded-md border border-[var(--house-border-strong)] shadow-[0_0_14px_var(--house-glow)] transition-transform duration-300 hover:scale-105">
          <img src="/favicon.png" alt="Accio RP" className="h-full w-full object-cover" draggable={false} />
        </div>
        <div data-tauri-drag-region className="flex items-center gap-2.5">
          <span className="font-display text-sm tracking-[0.14em] text-[#F3EDE2]">
            ACCIO RP LAUNCHER
          </span>
          <span className="border border-[var(--hair)] bg-[#1D1515] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--house-accent)]">
            v{displayVersion}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {updateInfo?.updateAvailable && (
          <button
            type="button"
            disabled={updatingApp || (!updateInfo.officialUpdate && !allSystemsOnline)}
            title={
              !updateInfo.officialUpdate && !allSystemsOnline
                ? 'Aguardando todos os sistemas ficarem online para atualizar.'
                : 'Baixar e instalar atualização assinada do Launcher'
            }
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              onApplyUpdate();
            }}
            className="flex items-center gap-1.5 border border-[#6e9e81]/70 bg-[#123524]/70 px-2.5 py-1 text-[11px] font-semibold text-[#d7efe0] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#1a4932] active:scale-95 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            {updatingApp ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>
              {updatingApp
                ? updateProgress?.phase === 'installing'
                  ? 'Instalando...'
                  : updateProgress?.phase === 'restarting'
                    ? 'Reiniciando...'
                    : updateProgress?.percent !== null && updateProgress?.percent !== undefined
                      ? `Baixando ${updateProgress.percent}%`
                      : 'Baixando...'
                : `Atualizar p/ v${updateInfo.latestVersion}`}
            </span>
          </button>
        )}

        <div className="flex items-center gap-2 border border-[var(--hair-soft)] bg-[#1D1515]/90 px-3 py-1 text-xs">
          <span
            className={`h-2 w-2 rounded-full ${
              serverProbe?.online
                ? 'animate-live-dot bg-[#6e9e81] shadow-[0_0_8px_#6e9e81]'
                : 'bg-[#b5675e]'
            }`}
          />
          <span className="text-[#F3EDE2] font-medium">{serverLabel}</span>
          {serverProbe?.online && serverProbe.latencyMs !== null && (
            <span className="font-mono text-[10px] text-[#96877A]">{serverProbe.latencyMs}ms</span>
          )}
          {serverProbe && !serverProbe.online && (
            <span className="font-mono text-[10px] text-[#f2b8b1]">Offline</span>
          )}
        </div>

        <div className="flex items-center gap-1 pl-1">
          <button
            type="button"
            aria-label="Minimizar"
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              void appWindow?.minimize();
            }}
            className="flex h-8 w-8 items-center justify-center border border-transparent text-[#C2B6AA] transition-all duration-200 hover:border-[var(--hair)] hover:bg-[#1D1515] hover:text-[#F5D276] active:scale-90 cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="Maximizar"
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              void appWindow?.toggleMaximize();
            }}
            className="flex h-8 w-8 items-center justify-center border border-transparent text-[#C2B6AA] transition-all duration-200 hover:border-[var(--hair)] hover:bg-[#1D1515] hover:text-[#F5D276] active:scale-90 cursor-pointer"
          >
            <Square className="h-3 w-3" />
          </button>
          <button
            type="button"
            aria-label="Fechar"
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              void appWindow?.close();
            }}
            className="flex h-8 w-8 items-center justify-center border border-transparent text-[#C2B6AA] transition-all duration-200 hover:border-[#b5675e]/60 hover:bg-[#5b1009]/60 hover:text-[#F3EDE2] active:scale-90 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
};

