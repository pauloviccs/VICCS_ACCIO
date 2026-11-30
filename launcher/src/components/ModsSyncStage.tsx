import React from 'react';
import { CheckCircle2, Download, FolderOpen, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import { EnvironmentDiagnostics, LauncherManifest, SyncInspectionReport } from '../types/launcher';
import { soundFx } from '../lib/sound';
import { ArcaneFrame } from './ArcaneOrnaments';

interface ModsSyncStageProps {
  manifest: LauncherManifest | null;
  syncReport: SyncInspectionReport | null;
  diagnostics: EnvironmentDiagnostics | null;
  isSyncing: boolean;
  isRefreshing: boolean;
  allSystemsOnline: boolean;
  onSyncNow: () => void;
  onRefreshCheck: () => void;
  onClearCache: () => void;
  onOpenFolder: (path: string) => void;
}

function renderStatusBadge(status: string) {
  if (status === 'synced') {
    return (
      <span className="inline-flex items-center gap-1 border border-[#6e9e81]/60 bg-[#123524]/45 px-2 py-0.5 font-mono text-[10px] text-[#9fd3b4]">
        <CheckCircle2 className="h-3 w-3" /> Sincronizado
      </span>
    );
  }
  if (status === 'needs_register') {
    return (
      <span className="inline-flex items-center gap-1 border border-[#c9b07a]/60 bg-[#2e2410]/45 px-2 py-0.5 font-mono text-[10px] text-[#ead6a6]">
        <ShieldAlert className="h-3 w-3" /> Registrar
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 border border-[#b5675e]/60 bg-[#5b1009]/45 px-2 py-0.5 font-mono text-[10px] text-[#f2b8b1]">
      <ShieldAlert className="h-3 w-3" /> {status === 'outdated' ? 'Desatualizado' : 'Pendente'}
    </span>
  );
}

export const ModsSyncStage: React.FC<ModsSyncStageProps> = ({
  manifest,
  syncReport,
  diagnostics,
  isSyncing,
  isRefreshing,
  allSystemsOnline,
  onSyncNow,
  onRefreshCheck,
  onClearCache,
  onOpenFolder,
}) => {
  const gameRunning = Boolean(diagnostics?.gameRunning);
  return (
    <div className="space-y-5 pb-6">
      <ArcaneFrame className="p-5 flex flex-wrap items-center justify-between gap-4 animate-stagger-in">
        <div className="space-y-1">
          <span className="eyebrow text-[10px]">Verificação de Integridade</span>
          <h2 className="font-display text-2xl text-[#ece7da]">Mods, Runtime & Resources</h2>
          <p className="text-xs text-[#b6bbc5]">
            Mantém os mods CurseForge (<span className="font-mono">Documents\Hogwarts Legacy\Mods\87986</span> +{' '}
            <span className="font-mono">library.json</span>) e pacotes do ArcaneMP 100% alinhados com o servidor.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={isSyncing || isRefreshing}
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              onRefreshCheck();
            }}
            className="btn-bevel-secondary inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing || isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Verificando...' : 'Reverificar'}</span>
          </button>

          <button
            type="button"
            disabled={isSyncing || gameRunning || !allSystemsOnline}
            title={
              !allSystemsOnline
                ? 'Aguardando todos os sistemas ficarem online para sincronizar.'
                : gameRunning
                  ? 'Feche o Hogwarts Legacy antes de sincronizar.'
                  : undefined
            }
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              onSyncNow();
            }}
            className="btn-bevel-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-bold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              {isSyncing
                ? 'Sincronizando...'
                : !allSystemsOnline
                  ? 'Aguardando Sistemas'
                  : 'Sincronizar Tudo'}
            </span>
          </button>
        </div>
      </ArcaneFrame>

      {/* Mods Obrigatorios */}
      <ArcaneFrame className="p-5 space-y-3 animate-stagger-in" style={{ animationDelay: '70ms' }}>
        <div className="flex items-center justify-between">
          <span className="eyebrow text-[10px]">Mods Obrigatórios do Servidor</span>
          {diagnostics?.documentsModsDir && (
            <button
              type="button"
              onMouseEnter={() => soundFx.playHover()}
              onClick={() => {
                soundFx.playClick();
                onOpenFolder(diagnostics.documentsModsDir);
              }}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--house-accent)] transition hover:underline cursor-pointer"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>Abrir Pasta Mods</span>
            </button>
          )}
        </div>

        <div className="space-y-2">
          {(syncReport?.mods || []).map((mod) => (
            <div
              key={mod.id}
              className="flex flex-wrap items-center justify-between gap-3 border border-[var(--hair-soft)] bg-[#0d1422]/80 px-4 py-3 transition-all duration-200 hover:border-[var(--house-border)]"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm text-[#ece7da]">{mod.name}</span>
                  <span className="font-mono text-[10px] text-[#8b93a1]">{mod.versionLabel}</span>
                </div>
                <p className="text-xs text-[#b6bbc5]">{mod.detail}</p>
              </div>
              {renderStatusBadge(mod.status)}
            </div>
          ))}
        </div>
      </ArcaneFrame>

      {/* Runtime ArcaneMP & Cache de Resources */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ArcaneFrame className="p-5 space-y-3 animate-stagger-in" style={{ animationDelay: '130ms' }}>
          <div className="flex items-center justify-between">
            <span className="eyebrow text-[10px]">Runtime ArcaneMP ({manifest?.clientRuntime.arcanempVersion})</span>
            {diagnostics?.arcanempClientDir && (
              <button
                type="button"
                onMouseEnter={() => soundFx.playHover()}
                onClick={() => {
                  soundFx.playClick();
                  onOpenFolder(diagnostics.arcanempClientDir);
                }}
                className="inline-flex items-center gap-1 text-xs text-[var(--house-accent)] hover:underline cursor-pointer"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                <span>Abrir Client</span>
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {(syncReport?.runtimeFiles || []).map((rf) => (
              <div
                key={rf.id}
                className="flex items-center justify-between gap-2 border border-[var(--hair-soft)] bg-[#0d1422]/65 px-3 py-2 text-xs"
              >
                <span className="truncate font-mono text-[11px] text-[#ece7da]">{rf.name}</span>
                {renderStatusBadge(rf.status)}
              </div>
            ))}
          </div>
        </ArcaneFrame>

        <ArcaneFrame className="p-5 space-y-3 animate-stagger-in" style={{ animationDelay: '180ms' }}>
          <div className="flex items-center justify-between">
            <span className="eyebrow text-[10px]">
              Resources do Servidor ({manifest?.resources.count || 35} módulos)
            </span>
            <button
              type="button"
              disabled={isSyncing || gameRunning || !allSystemsOnline}
              title={
                !allSystemsOnline
                  ? 'Aguardando todos os sistemas ficarem online.'
                  : gameRunning
                    ? 'Feche o Hogwarts Legacy antes de limpar o cache.'
                    : undefined
              }
              onMouseEnter={() => soundFx.playHover()}
              onClick={() => {
                soundFx.playClick();
                onClearCache();
              }}
              className="inline-flex items-center gap-1 border border-[var(--hair)] bg-[#0d1422] px-2.5 py-1 text-[11px] text-[#b6bbc5] transition hover:border-[#b5675e]/60 hover:text-[#f2b8b1] cursor-pointer disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Trash2 className="h-3 w-3" />
              <span>Limpar Cache .fwpak</span>
            </button>
          </div>
          <p className="text-xs leading-relaxed text-[#b6bbc5]">
            Os scripts e WebViews CEF (<span className="font-mono">30 hmp-*</span> +{' '}
            <span className="font-mono">5 viccs-*</span>) são verificados por hash SHA-256 na conexão com o servidor.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {(manifest?.resources.items || []).map((res) => (
              <span
                key={res.name}
                className={`border px-2 py-0.5 font-mono text-[10px] ${
                  res.kind === 'viccs'
                    ? 'border-[var(--house-border-strong)] bg-[#0d1422] text-[var(--house-accent)]'
                    : 'border-[var(--hair-soft)] bg-[#090e17] text-[#8b93a1]'
                }`}
              >
                {res.name}
              </span>
            ))}
          </div>
        </ArcaneFrame>
      </div>
    </div>
  );
};

