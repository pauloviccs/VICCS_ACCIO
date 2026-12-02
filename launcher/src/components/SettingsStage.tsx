import React, { useEffect, useState } from 'react';
import { Check, Copy, FileText, FolderOpen, FolderSearch, RefreshCw, Save, Sparkles } from 'lucide-react';
import {
  EnvironmentDiagnostics,
  LauncherSettings,
  LauncherUpdateCheck,
  LogExportResult,
  LogOverview,
} from '../types/launcher';
import { tauriBridge } from '../lib/tauriBridge';
import { soundFx } from '../lib/sound';
import { ArcaneFrame } from './ArcaneOrnaments';

interface SettingsStageProps {
  settings: LauncherSettings | null;
  diagnostics: EnvironmentDiagnostics | null;
  updateInfo: LauncherUpdateCheck | null;
  logsOverview: LogOverview | null;
  allSystemsOnline: boolean;
  isRefreshing: boolean;
  updatingApp: boolean;
  onSaveSettings: (next: LauncherSettings) => Promise<void>;
  onCheckUpdate: () => void;
  onInstallUpdate: () => void;
  onExportLog: () => Promise<LogExportResult>;
  onOpenFolder: (path: string) => void;
}

export const SettingsStage: React.FC<SettingsStageProps> = ({
  settings,
  diagnostics,
  updateInfo,
  logsOverview,
  allSystemsOnline,
  isRefreshing,
  updatingApp,
  onSaveSettings,
  onCheckUpdate,
  onInstallUpdate,
  onExportLog,
  onOpenFolder,
}) => {
  const [draft, setDraft] = useState<LauncherSettings | null>(settings);
  const [saving, setSaving] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [exportingLog, setExportingLog] = useState(false);
  const [latestLog, setLatestLog] = useState<LogExportResult | null>(null);
  const [copiedLog, setCopiedLog] = useState(false);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  if (!draft) return null;

  const pickHlDir = async () => {
    soundFx.playClick();
    const selected = await tauriBridge.pickDirectory(
      'Selecione a pasta onde Hogwarts Legacy está instalado',
      draft.hogwartsLegacyDir || undefined
    );
    if (typeof selected === 'string' && selected) {
      setDraft({ ...draft, hogwartsLegacyDir: selected });
    }
  };

  const pickClientDir = async () => {
    soundFx.playClick();
    const selected = await tauriBridge.pickDirectory(
      'Selecione a pasta do cliente ArcaneMP',
      draft.arcanempClientDir
    );
    if (typeof selected === 'string' && selected) {
      setDraft({ ...draft, arcanempClientDir: selected });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    soundFx.playClick();
    setSaving(true);
    try {
      await onSaveSettings(draft);
      setSavedFeedback(true);
      window.setTimeout(() => setSavedFeedback(false), 2200);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5 pb-6">
      <ArcaneFrame className="p-5 space-y-4 animate-stagger-in">
        <div className="flex items-center justify-between">
          <div>
            <span className="eyebrow text-[10px]">Diretórios & Rede</span>
            <h2 className="font-display text-2xl text-[#ece7da]">Configurações do Launcher</h2>
          </div>
          <button
            type="submit"
            disabled={saving}
            onMouseEnter={() => soundFx.playHover()}
            className="btn-bevel-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{savedFeedback ? 'Salvo!' : saving ? 'Salvando...' : 'Salvar Ajustes'}</span>
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#ece7da]">
              Pasta do Hogwarts Legacy (Steam / Epic)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={draft.hogwartsLegacyDir || diagnostics?.hogwartsLegacyDir || ''}
                onChange={(e) => setDraft({ ...draft, hogwartsLegacyDir: e.target.value || null })}
                placeholder="Ex: C:\Program Files (x86)\Steam\steamapps\common\Hogwarts Legacy"
                className="flex-1 border border-[var(--hair)] bg-[#090e17] px-3 py-2 font-mono text-xs text-[#ece7da] outline-none transition focus:border-[var(--house-border-strong)]"
              />
              <button
                type="button"
                onClick={pickHlDir}
                onMouseEnter={() => soundFx.playHover()}
                className="btn-bevel-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer"
              >
                <FolderSearch className="h-3.5 w-3.5" />
                <span>Procurar</span>
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#ece7da]">
              Pasta do Runtime ArcaneMP Client
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={draft.arcanempClientDir}
                onChange={(e) => setDraft({ ...draft, arcanempClientDir: e.target.value })}
                className="flex-1 border border-[var(--hair)] bg-[#090e17] px-3 py-2 font-mono text-xs text-[#ece7da] outline-none transition focus:border-[var(--house-border-strong)]"
              />
              <button
                type="button"
                onClick={pickClientDir}
                onMouseEnter={() => soundFx.playHover()}
                className="btn-bevel-secondary inline-flex items-center gap-1.5 px-3 py-2 text-xs cursor-pointer"
              >
                <FolderSearch className="h-3.5 w-3.5" />
                <span>Procurar</span>
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#ece7da]">
              URL do Manifesto Oficial (Mods, Versão & Server)
            </label>
            <input
              type="text"
              value={draft.manifestUrl}
              onChange={(e) => setDraft({ ...draft, manifestUrl: e.target.value })}
              className="w-full border border-[var(--hair)] bg-[#090e17] px-3 py-2 font-mono text-xs text-[#ece7da] outline-none transition focus:border-[var(--house-border-strong)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-[var(--hair-soft)] pt-3 sm:grid-cols-2">
          <label className="flex items-center justify-between border border-[var(--hair-soft)] bg-[#0d1422]/75 px-3.5 py-2.5 text-xs cursor-pointer transition hover:border-[var(--house-border)]">
            <span className="text-[#ece7da]">Efeitos Sonoros Mágicos (UI)</span>
            <input
              type="checkbox"
              checked={draft.soundEnabled}
              onChange={(e) => setDraft({ ...draft, soundEnabled: e.target.checked })}
              className="h-4 w-4 accent-[var(--house-accent)]"
            />
          </label>

          <label className="flex items-center justify-between border border-[var(--hair-soft)] bg-[#0d1422]/75 px-3.5 py-2.5 text-xs cursor-pointer transition hover:border-[var(--house-border)]">
            <span className="text-[#ece7da]">Reduzir Animações (Acessibilidade)</span>
            <input
              type="checkbox"
              checked={draft.reducedMotion}
              onChange={(e) => setDraft({ ...draft, reducedMotion: e.target.checked })}
              className="h-4 w-4 accent-[var(--house-accent)]"
            />
          </label>
        </div>
      </ArcaneFrame>

      {/* Atualizacao do Proprio Launcher */}
      <ArcaneFrame className="p-5 flex flex-wrap items-center justify-between gap-4 animate-stagger-in" style={{ animationDelay: '90ms' }}>
        <div className="space-y-1">
          <span className="eyebrow text-[10px]">Atualizações (Canal {draft.updateChannel})</span>
          <p className="font-mono text-xs text-[#ece7da]">
            Versão instalada: <strong>v{updateInfo?.currentVersion || '0.0.4.a'}</strong> · Última conhecida:{' '}
            <strong>v{updateInfo?.latestVersion || '0.0.4.a'}</strong>
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={isRefreshing}
            onMouseEnter={() => soundFx.playHover()}
            onClick={() => {
              soundFx.playClick();
              onCheckUpdate();
            }}
            className="btn-bevel-secondary inline-flex items-center gap-2 px-3.5 py-2 text-xs cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>{isRefreshing ? 'Verificando...' : 'Verificar Atualização'}</span>
          </button>

          {updateInfo?.updateAvailable && (
            <button
              type="button"
              disabled={!allSystemsOnline || updatingApp}
              title={
                !allSystemsOnline
                  ? 'Aguardando todos os sistemas ficarem online para atualizar.'
                  : undefined
              }
              onMouseEnter={() => soundFx.playHover()}
              onClick={() => {
                soundFx.playSparkle();
                onInstallUpdate();
              }}
              className="btn-bevel-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-bold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{updatingApp ? 'Baixando...' : `Instalar v${updateInfo.latestVersion}`}</span>
            </button>
          )}
        </div>
      </ArcaneFrame>

      {/* Logs & Diagnostico Simples */}
      <ArcaneFrame className="p-5 space-y-3.5 animate-stagger-in" style={{ animationDelay: '150ms' }}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="eyebrow text-[10px]">Diagnóstico & Suporte</span>
            <h3 className="font-display text-lg text-[#ece7da]">Logs do Launcher (.log)</h3>
            <p className="text-xs text-[#b6bbc5]">
              Gere um arquivo datado e numerado (<span className="font-mono">data_hora_log_NNN.log</span>) ou abra a pasta de logs para enviar ao suporte.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exportingLog}
              onMouseEnter={() => soundFx.playHover()}
              onClick={async () => {
                soundFx.playClick();
                setExportingLog(true);
                try {
                  const res = await onExportLog();
                  setLatestLog(res);
                  soundFx.playSparkle();
                } finally {
                  setExportingLog(false);
                }
              }}
              className="btn-bevel-primary inline-flex items-center gap-2 px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{exportingLog ? 'Gerando Log...' : 'Gerar Log (.log)'}</span>
            </button>

            <button
              type="button"
              disabled={exportingLog}
              onMouseEnter={() => soundFx.playHover()}
              onClick={async () => {
                soundFx.playClick();
                setExportingLog(true);
                try {
                  const res = latestLog || (await onExportLog());
                  setLatestLog(res);
                  await navigator.clipboard.writeText(res.content);
                  setCopiedLog(true);
                  window.setTimeout(() => setCopiedLog(false), 2200);
                } finally {
                  setExportingLog(false);
                }
              }}
              className="btn-bevel-secondary inline-flex items-center gap-2 px-3.5 py-2 text-xs cursor-pointer disabled:opacity-50"
            >
              {copiedLog ? <Check className="h-3.5 w-3.5 text-[#9fd3b4]" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedLog ? 'Copiado!' : 'Copiar Log'}</span>
            </button>

            <button
              type="button"
              onMouseEnter={() => soundFx.playHover()}
              onClick={() => {
                soundFx.playClick();
                const targetDir = latestLog?.logsDir || logsOverview?.logsDir;
                if (targetDir) {
                  onOpenFolder(targetDir);
                }
              }}
              disabled={!latestLog?.logsDir && !logsOverview?.logsDir}
              className="btn-bevel-secondary inline-flex items-center gap-2 px-3.5 py-2 text-xs cursor-pointer disabled:opacity-50"
            >
              <FolderOpen className="h-3.5 w-3.5 text-[var(--house-accent)]" />
              <span>Abrir Pasta de Logs</span>
            </button>
          </div>
        </div>

        <div className="border border-[var(--hair-soft)] bg-[#090e17]/90 px-3.5 py-2.5 font-mono text-[11px] text-[#b6bbc5] space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="truncate">
              <span className="text-[#8b93a1]">Pasta:</span> {latestLog?.logsDir || logsOverview?.logsDir || '...'}
            </span>
            {logsOverview && (
              <span className="text-[#8b93a1]">
                {logsOverview.fileCount} arquivo(s) · {logsOverview.entryCount} evento(s) nesta sessão
              </span>
            )}
          </div>
          {latestLog ? (
            <p className="text-[#9fd3b4] truncate">
              Último log gerado: <strong>{latestLog.fileName}</strong> ({latestLog.lineCount} linhas)
            </p>
          ) : (
            logsOverview?.sessionLogName && (
              <p className="text-[#ead6a6] truncate">
                Sessão ativa: <strong>{logsOverview.sessionLogName}</strong>
              </p>
            )
          )}
        </div>
      </ArcaneFrame>
    </form>
  );
};

