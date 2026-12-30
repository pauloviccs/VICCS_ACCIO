import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  FileText,
  FolderOpen,
  FolderSearch,
  RefreshCw,
  Save,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  ClientLogInspection,
  DiscordUser,
  EnvironmentDiagnostics,
  LauncherSettings,
  LauncherUpdateCheck,
  LauncherUpdateProgress,
  LogExportResult,
  LogOverview,
} from '../types/launcher';
import { tauriBridge } from '../lib/tauriBridge';
import { soundFx } from '../lib/sound';
import { formatBytesCompact, formatCooldownMmSs } from '../lib/clientLogValidation';
import { ArcaneFrame } from './ArcaneOrnaments';

interface SettingsStageProps {
  settings: LauncherSettings | null;
  diagnostics: EnvironmentDiagnostics | null;
  updateInfo: LauncherUpdateCheck | null;
  logsOverview: LogOverview | null;
  clientLogInspection: ClientLogInspection | null;
  clientLogCooldown: number;
  user: DiscordUser | null;
  allSystemsOnline: boolean;
  isRefreshing: boolean;
  updatingApp: boolean;
  updateProgress?: LauncherUpdateProgress | null;
  onSaveSettings: (next: LauncherSettings) => Promise<void>;
  onCheckUpdate: () => void;
  onInstallUpdate: () => void;
  onExportLog: () => Promise<LogExportResult>;
  onOpenSendClientLog: () => void;
  onOpenClientLogsFolder: () => void;
  onOpenFolder: (path: string) => void;
}

export const SettingsStage: React.FC<SettingsStageProps> = ({
  settings,
  diagnostics,
  updateInfo,
  logsOverview,
  clientLogInspection,
  clientLogCooldown,
  user,
  allSystemsOnline,
  isRefreshing,
  updatingApp,
  updateProgress = null,
  onSaveSettings,
  onCheckUpdate,
  onInstallUpdate,
  onExportLog,
  onOpenSendClientLog,
  onOpenClientLogsFolder,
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
            <h2 className="font-display text-2xl text-[#F3EDE2]">Configurações do Launcher</h2>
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
            <label className="mb-1 block text-xs font-semibold text-[#F3EDE2]">
              Pasta do Hogwarts Legacy (Steam / Epic)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={draft.hogwartsLegacyDir || diagnostics?.hogwartsLegacyDir || ''}
                onChange={(e) => setDraft({ ...draft, hogwartsLegacyDir: e.target.value || null })}
                placeholder="Ex: C:\Program Files (x86)\Steam\steamapps\common\Hogwarts Legacy"
                className="flex-1 border border-[var(--hair)] bg-[#0A0808] px-3 py-2 font-mono text-xs text-[#F3EDE2] outline-none transition focus:border-[var(--house-border-strong)]"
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
            <label className="mb-1 block text-xs font-semibold text-[#F3EDE2]">
              Pasta do Runtime ArcaneMP Client
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={draft.arcanempClientDir}
                onChange={(e) => setDraft({ ...draft, arcanempClientDir: e.target.value })}
                className="flex-1 border border-[var(--hair)] bg-[#0A0808] px-3 py-2 font-mono text-xs text-[#F3EDE2] outline-none transition focus:border-[var(--house-border-strong)]"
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
            <label className="mb-1 block text-xs font-semibold text-[#F3EDE2]">
              URL do Manifesto Oficial (Mods, Versão & Server)
            </label>
            <input
              type="text"
              value={draft.manifestUrl}
              onChange={(e) => setDraft({ ...draft, manifestUrl: e.target.value })}
              className="w-full border border-[var(--hair)] bg-[#0A0808] px-3 py-2 font-mono text-xs text-[#F3EDE2] outline-none transition focus:border-[var(--house-border-strong)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-[var(--hair-soft)] pt-3 sm:grid-cols-2">
          <label className="flex items-center justify-between border border-[var(--hair-soft)] bg-[#1D1515]/75 px-3.5 py-2.5 text-xs cursor-pointer transition hover:border-[var(--house-border)]">
            <span className="text-[#F3EDE2]">Efeitos Sonoros Mágicos (UI)</span>
            <input
              type="checkbox"
              checked={draft.soundEnabled}
              onChange={(e) => setDraft({ ...draft, soundEnabled: e.target.checked })}
              className="h-4 w-4 accent-[var(--house-accent)]"
            />
          </label>

          <label className="flex items-center justify-between border border-[var(--hair-soft)] bg-[#1D1515]/75 px-3.5 py-2.5 text-xs cursor-pointer transition hover:border-[var(--house-border)]">
            <span className="text-[#F3EDE2]">Reduzir Animações (Acessibilidade)</span>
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
      <ArcaneFrame className="p-5 space-y-3 animate-stagger-in" style={{ animationDelay: '90ms' }}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="eyebrow text-[10px]">
              Atualizações (Canal {draft.updateChannel} · {updateInfo?.source === 'tauri-updater' ? 'Tauri 2 Assinado' : 'Manifesto'})
            </span>
            <p className="font-mono text-xs text-[#F3EDE2]">
              Versão instalada: <strong>v{updateInfo?.currentVersion || '0.0.10.a'}</strong> · Última conhecida:{' '}
              <strong>v{updateInfo?.latestVersion || '0.0.10.a'}</strong>
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isRefreshing || updatingApp}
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
                disabled={updatingApp || (!updateInfo.officialUpdate && !allSystemsOnline)}
                title={
                  !updateInfo.officialUpdate && !allSystemsOnline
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
                <span>
                  {updatingApp
                    ? updateProgress?.phase === 'installing'
                      ? 'Instalando...'
                      : updateProgress?.phase === 'restarting'
                        ? 'Reiniciando...'
                        : updateProgress?.percent !== null && updateProgress?.percent !== undefined
                          ? `Baixando ${updateProgress.percent}%`
                          : 'Baixando...'
                    : `Instalar v${updateInfo.latestVersion}`}
                </span>
              </button>
            )}
          </div>
        </div>

        {updatingApp && updateProgress && (
          <div className="space-y-1.5 border-t border-[var(--hair-soft)] pt-2.5">
            <div className="flex items-center justify-between font-mono text-[11px] text-[#C2B6AA]">
              <span>
                {updateProgress.phase === 'downloading'
                  ? 'Baixando pacote assinado...'
                  : updateProgress.phase === 'installing'
                    ? 'Verificando assinatura e instalando em modo passivo...'
                    : 'Reiniciando Launcher...'}
              </span>
              {updateProgress.percent !== null && <span>{updateProgress.percent}%</span>}
            </div>
            <div className="h-1.5 w-full overflow-hidden bg-[#0A0808] border border-[var(--hair-soft)]">
              <div
                className="h-full bg-[var(--house-accent)] transition-all duration-200"
                style={{ width: `${updateProgress.percent ?? 35}%` }}
              />
            </div>
          </div>
        )}
      </ArcaneFrame>

      {/* Suporte — Log do Cliente ArcaneMP */}
      <ArcaneFrame className="p-5 space-y-3.5 animate-stagger-in" style={{ animationDelay: '130ms' }}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-[260px] flex-1 items-start gap-3">
            <img
              src="/assets/UI_T_FG_OwlMail.png"
              alt="Suporte"
              className="h-11 w-11 shrink-0 rounded-sm border border-[var(--house-border)] bg-[#0A0808] object-contain p-1"
            />
            <div className="min-w-0 space-y-1">
              <span className="eyebrow text-[10px]">Suporte</span>
              <h3 className="font-display text-lg text-[#F3EDE2]">Suporte ao Jogador</h3>
              <p className="text-xs text-[#C2B6AA]">
                Envie automaticamente o log mais recente do cliente selecionado diretamente para a equipe. Credenciais e tokens são removidos antes do envio.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!user || clientLogCooldown > 0}
              title={
                !user
                  ? 'Entre com sua conta Discord para enviar o log do cliente.'
                  : clientLogCooldown > 0
                    ? `Aguarde ${formatCooldownMmSs(clientLogCooldown)} para enviar outro log.`
                    : undefined
              }
              onMouseEnter={() => soundFx.playHover()}
              onClick={() => {
                soundFx.playClick();
                onOpenSendClientLog();
              }}
              className="btn-bevel-primary inline-flex min-h-[44px] cursor-pointer items-center gap-2 px-4 py-2.5 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-50"
            >
              {clientLogCooldown > 0 ? (
                <>
                  <Clock className="h-4 w-4" />
                  <span>Aguarde {formatCooldownMmSs(clientLogCooldown)}</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Enviar log do cliente</span>
                </>
              )}
            </button>

            <button
              type="button"
              onMouseEnter={() => soundFx.playHover()}
              onClick={() => {
                soundFx.playClick();
                onOpenClientLogsFolder();
              }}
              className="btn-bevel-secondary inline-flex min-h-[44px] cursor-pointer items-center gap-2 px-4 py-2.5 text-xs font-semibold"
            >
              <FolderOpen className="h-4 w-4 text-[var(--house-accent)]" />
              <span>Abrir pasta de logs</span>
            </button>
          </div>
        </div>

        <div className="space-y-1 border border-[var(--hair-soft)] bg-[#0A0808]/90 px-3.5 py-2.5 font-mono text-[11px] text-[#C2B6AA]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 truncate">
              <span className="text-[#96877A]">Pasta do cliente:</span>{' '}
              {clientLogInspection?.logsDir || `${draft.arcanempClientDir}\\logs`}
            </span>
            {!user && (
              <span className="text-[#F5D276]">Entre com sua conta Discord para enviar o log.</span>
            )}
          </div>
          {clientLogInspection?.found ? (
            <p className="truncate text-[#9fd3b4]">
              Log mais recente: <strong>{clientLogInspection.fileName}</strong> (
              {formatBytesCompact(clientLogInspection.sizeBytes)}) ·{' '}
              {clientLogInspection.modifiedDisplay || '-'}
              {clientLogInspection.willCompress ? ' · será compactado em .zip' : ''}
            </p>
          ) : (
            <p className="truncate text-[#C2B6AA]">
              {clientLogInspection?.message ||
                'Abra o jogo ao menos uma vez para gerar o log do cliente.'}
            </p>
          )}
        </div>
      </ArcaneFrame>

      {/* Logs & Diagnostico Simples (Launcher — preservado intacto) */}
      <ArcaneFrame className="p-5 space-y-3.5 animate-stagger-in" style={{ animationDelay: '180ms' }}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="eyebrow text-[10px]">Diagnóstico & Suporte</span>
            <h3 className="font-display text-lg text-[#F3EDE2]">Logs do Launcher (.log)</h3>
            <p className="text-xs text-[#C2B6AA]">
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

        <div className="border border-[var(--hair-soft)] bg-[#0A0808]/90 px-3.5 py-2.5 font-mono text-[11px] text-[#C2B6AA] space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="truncate">
              <span className="text-[#96877A]">Pasta:</span> {latestLog?.logsDir || logsOverview?.logsDir || '...'}
            </span>
            {logsOverview && (
              <span className="text-[#96877A]">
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
              <p className="text-[#F5D276] truncate">
                Sessão ativa: <strong>{logsOverview.sessionLogName}</strong>
              </p>
            )
          )}
        </div>
      </ArcaneFrame>
    </form>
  );
};

