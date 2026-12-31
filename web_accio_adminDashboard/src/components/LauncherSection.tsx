import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  History,
  Lock,
  RefreshCw,
  ShieldCheck,
  Undo2,
  Upload,
} from 'lucide-react';
import { ArcaneFrame } from './ArcaneOrnaments';
import { dashboardApi } from '../lib/api';
import type {
  LauncherHistoryEntry,
  LauncherManifestInfo,
  StaffUser,
} from '../types';

interface LauncherSectionProps {
  token: string;
  user: StaffUser;
  onNotify: (type: 'ok' | 'error', message: string) => void;
}

const ALLOWED_EXTS = ['.exe', '.msi', '.zip', '.sig'];
const SHA256_RE = /^[a-f0-9]{64}$/i;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
}

function inferSemverFromName(name: string): string | null {
  const match = /(\d+\.\d+\.\d+(?:[-+.][0-9A-Za-z]+)?)/.exec(name);
  return match ? match[1] : null;
}

async function computeFileSha256Hex(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const bytes = new Uint8Array(digest);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function uploadFileWithProgress(
  signedUrl: string,
  file: File,
  contentType: string,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', signedUrl, true);
    xhr.setRequestHeader('Content-Type', contentType || 'application/octet-stream');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(`Falha no upload para o Supabase Storage (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Erro de rede ao enviar arquivo para o Supabase Storage.'));
    };

    xhr.onabort = () => {
      reject(new Error('Upload cancelado.'));
    };

    xhr.send(file);
  });
}

export const LauncherSection: React.FC<LauncherSectionProps> = ({
  token,
  user,
  onNotify,
}) => {
  const isSuperAdmin = user.role === 'super_admin';

  const [loading, setLoading] = useState(true);
  const [bucket, setBucket] = useState('launcher-updates');
  const [currentLauncher, setCurrentLauncher] = useState<LauncherManifestInfo>({});
  const [preservedKeys, setPreservedKeys] = useState<string[]>([]);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [history, setHistory] = useState<LauncherHistoryEntry[]>([]);

  // Form state
  const [semver, setSemver] = useState('');
  const [displayVersion, setDisplayVersion] = useState('');
  const [channel, setChannel] = useState('alpha');
  const [releaseTag, setReleaseTag] = useState('');
  const [githubRepo, setGithubRepo] = useState('');
  const [installerUrl, setInstallerUrl] = useState('');
  const [installerSha256, setInstallerSha256] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [reason, setReason] = useState('');

  // Upload state
  const [uploadStage, setUploadStage] = useState<'idle' | 'hashing' | 'signing' | 'uploading' | 'done' | 'error'>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadFileName, setUploadFileName] = useState('');
  const [uploadFileSize, setUploadFileSize] = useState(0);
  const [uploadedObjectPath, setUploadedObjectPath] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [publishing, setPublishing] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const hydrateForm = useCallback((launcher: LauncherManifestInfo) => {
    setSemver(String(launcher.semver || ''));
    setDisplayVersion(String(launcher.displayVersion || ''));
    setChannel(String(launcher.channel || 'alpha'));
    setReleaseTag(String(launcher.releaseTag || ''));
    setGithubRepo(String(launcher.githubRepo || ''));
    setInstallerUrl(String(launcher.installerUrl || ''));
    setInstallerSha256(String(launcher.installerSha256 || ''));
    setReleaseNotes(String(launcher.releaseNotes || ''));
  }, []);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await dashboardApi.getLauncher(token, 30);
      setBucket(res.bucket || 'launcher-updates');
      setCurrentLauncher(res.launcher || {});
      setPreservedKeys(Array.isArray(res.preservedKeys) ? res.preservedKeys : []);
      setUpdatedAt(res.updatedAt || null);
      setHistory(Array.isArray(res.history) ? res.history : []);
      hydrateForm(res.launcher || {});
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao carregar dados do launcher.');
    } finally {
      setLoading(false);
    }
  }, [token, hydrateForm, onNotify]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const handleFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !isSuperAdmin) return;

    setUploadError(null);
    setUploadedObjectPath('');

    const ext = getFileExtension(file.name);
    if (file.name.trim().toLowerCase() === 'latest.json') {
      const msg = 'Não é permitido sobrescrever latest.json diretamente por este painel.';
      setUploadError(msg);
      setUploadStage('error');
      onNotify('error', msg);
      return;
    }
    if (!ALLOWED_EXTS.includes(ext)) {
      const msg = `Extensão inválida (${ext || 'sem extensão'}). Permitidas: ${ALLOWED_EXTS.join(', ')}.`;
      setUploadError(msg);
      setUploadStage('error');
      onNotify('error', msg);
      return;
    }

    setUploadFileName(file.name);
    setUploadFileSize(file.size);
    setUploadProgress(0);

    try {
      setUploadStage('hashing');
      const sha256 = await computeFileSha256Hex(file);
      setInstallerSha256(sha256);

      const inferred = inferSemverFromName(file.name);
      if (inferred && !semver.trim()) {
        setSemver(inferred);
      }

      setUploadStage('signing');
      const signed = await dashboardApi.createLauncherUploadUrl(token, {
        fileName: file.name,
        contentType: file.type || '',
        sizeBytes: file.size,
      });

      setUploadStage('uploading');
      await uploadFileWithProgress(
        signed.signedUrl,
        file,
        signed.contentType,
        setUploadProgress,
      );

      setInstallerUrl(signed.publicUrl);
      setUploadedObjectPath(signed.objectPath);
      setUploadStage('done');
      onNotify('ok', `Upload concluído no bucket ${signed.bucket}. Revise e clique em Publicar.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro durante o upload do instalador.';
      setUploadError(msg);
      setUploadStage('error');
      onNotify('error', msg);
    }
  };

  const handlePublish = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isSuperAdmin) return;

    const cleanUrl = installerUrl.trim();
    const cleanHash = installerSha256.trim().toLowerCase();
    if (!semver.trim()) {
      onNotify('error', 'Informe a versão semver (ex.: 0.0.10).');
      return;
    }
    if (!cleanUrl.startsWith('https://') && !cleanUrl.startsWith('http://')) {
      onNotify('error', 'installerUrl deve começar com https:// ou http://.');
      return;
    }
    if (!SHA256_RE.test(cleanHash)) {
      onNotify('error', 'installerSha256 deve conter exatamente 64 caracteres hexadecimais.');
      return;
    }

    setPublishing(true);
    try {
      const res = await dashboardApi.publishLauncher(token, {
        semver: semver.trim(),
        displayVersion: displayVersion.trim() || `v${semver.trim()}`,
        channel,
        releaseTag: releaseTag.trim(),
        githubRepo: githubRepo.trim(),
        installerUrl: cleanUrl,
        installerSha256: cleanHash,
        releaseNotes,
        reason: reason.trim(),
      });
      setCurrentLauncher(res.launcher);
      setPreservedKeys(res.preservedKeys || preservedKeys);
      setUpdatedAt(res.updatedAt || null);
      setHistory(res.history || []);
      hydrateForm(res.launcher);
      setReason('');
      onNotify('ok', `Launcher ${res.launcher.displayVersion} publicado preservando demais chaves do manifesto.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao publicar versão do launcher.');
    } finally {
      setPublishing(false);
    }
  };

  const handleUndo = async (entry: LauncherHistoryEntry) => {
    if (!isSuperAdmin) return;
    setUndoingId(entry.id);
    try {
      const res = await dashboardApi.undoLauncherHistory(token, entry.id);
      setCurrentLauncher(res.launcher);
      setPreservedKeys(res.preservedKeys || preservedKeys);
      setUpdatedAt(res.updatedAt || null);
      setHistory(res.history || []);
      hydrateForm(res.launcher);
      onNotify('ok', `Rollback aplicado: ${res.launcher.displayVersion || res.launcher.semver || 'Launcher'}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao desfazer publicação.');
    } finally {
      setUndoingId(null);
    }
  };

  const handleCopyCurrentHash = async () => {
    const hash = String(currentLauncher.installerSha256 || '');
    if (!hash) return;
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      onNotify('error', 'Não foi possível copiar o hash.');
    }
  };

  const hashValid = SHA256_RE.test(installerSha256.trim());
  const urlValid =
    installerUrl.trim().startsWith('https://') || installerUrl.trim().startsWith('http://');

  return (
    <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-5 max-w-[1440px] w-full mx-auto">
      {/* Header */}
      <ArcaneFrame className="p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="eyebrow text-[10px]">Distribuição &amp; Integridade</span>
              <span className="text-[#96877a]">·</span>
              <span className="font-mono-num text-[11px] text-[#c2b6aa]">
                Bucket: {bucket}
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F5D276] tracking-[0.06em]">
              Launcher Oficial
            </h2>
            <p className="text-sm text-[#c2b6aa] leading-relaxed">
              Envie instaladores diretamente para o Supabase Storage via signed URL e atualize apenas a chave{' '}
              <code className="font-mono-num text-[#F5D276]">launcher_manifest.launcher</code> sem tocar em pacotes ou mods.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={loading}
            className="btn-secondary text-[10px] py-2 px-3 shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar Status
          </button>
        </div>

        {/* Diegetic Status Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="border border-[#D89B35]/30 bg-[#0F0B0B] px-3 py-2.5">
            <div className="text-[10px] uppercase tracking-[0.12em] text-[#96877a]">Versão Publicada</div>
            <div className="font-display text-lg font-bold text-[#F5D276] mt-0.5 break-words">
              {currentLauncher.displayVersion || currentLauncher.semver || 'Não definida'}
            </div>
          </div>
          <div className="border border-[#D89B35]/25 bg-[#0F0B0B] px-3 py-2.5">
            <div className="text-[10px] uppercase tracking-[0.12em] text-[#96877a]">Canal &amp; Semver</div>
            <div className="font-mono-num text-sm text-[#f3ede2] mt-1 break-words">
              {String(currentLauncher.channel || '—').toUpperCase()} · {currentLauncher.semver || '—'}
            </div>
          </div>
          <div className="border border-[#D89B35]/25 bg-[#0F0B0B] px-3 py-2.5">
            <div className="text-[10px] uppercase tracking-[0.12em] text-[#96877a]">Última Atualização</div>
            <div className="font-mono-num text-xs text-[#c2b6aa] mt-1 break-words">
              {updatedAt ? new Date(updatedAt).toLocaleString('pt-BR') : '—'}
            </div>
          </div>
          <div className="border border-emerald-500/30 bg-[#0d1612] px-3 py-2.5">
            <div className="text-[10px] uppercase tracking-[0.12em] text-emerald-300">Chaves Preservadas</div>
            <div className="font-mono-num text-[11px] text-emerald-100 mt-1 break-words">
              {preservedKeys.length > 0 ? preservedKeys.join(', ') : 'Aguardando leitura'}
            </div>
          </div>
        </div>

        {/* Active Download & Hash Summary */}
        {currentLauncher.installerUrl && (
          <div className="border border-[#D89B35]/25 bg-[#141010] p-3 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.14em] text-[#D89B35]">
                <Download className="h-3.5 w-3.5" />
                URL Pública Ativa
              </span>
              <a
                href={String(currentLauncher.installerUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-[#F5D276] hover:underline"
              >
                <span>Testar Link</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <code className="font-mono-num text-[11px] text-[#f3ede2] break-all">
              {String(currentLauncher.installerUrl)}
            </code>
            {currentLauncher.installerSha256 && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                <code className="font-mono-num text-[11px] text-[#c2b6aa] break-all">
                  SHA-256: {String(currentLauncher.installerSha256)}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyCurrentHash()}
                  className="inline-flex items-center gap-1 border border-[#D89B35]/35 bg-[#1D1515] px-2 py-0.5 font-mono-num text-[10px] text-[#F5D276] hover:border-[#F5D276] cursor-pointer"
                >
                  <Copy className="h-3 w-3" />
                  <span>{copiedHash ? 'Copiado' : 'Copiar Hash'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {!isSuperAdmin && (
          <div className="border border-amber-400/40 bg-amber-950/35 px-4 py-2.5 flex items-center gap-2.5 text-xs text-amber-100">
            <Lock className="h-4 w-4 text-amber-300 shrink-0" />
            <span>
              Modo leitura: seu cargo ({user.role}) pode consultar a versão atual e o histórico. Apenas{' '}
              <strong className="text-[#F5D276]">super_admin</strong> pode enviar instaladores, publicar ou desfazer.
            </span>
          </div>
        )}
      </ArcaneFrame>

      {/* Main Grid: Upload + Publish Form | History */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 space-y-5">
          {/* Direct Upload Panel */}
          <ArcaneFrame className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D89B35]/20 pb-3">
              <div>
                <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#F5D276]">
                  1. Upload Direto para Supabase Storage
                </h3>
                <p className="text-xs text-[#96877a] mt-0.5">
                  O hash SHA-256 é calculado localmente no navegador antes do envio. Aceita .exe, .msi, .zip e .sig (nunca sobrescreve latest.json).
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".exe,.msi,.zip,.sig"
                className="hidden"
                onChange={(e) => void handleFileSelected(e)}
                disabled={!isSuperAdmin || uploadStage === 'hashing' || uploadStage === 'signing' || uploadStage === 'uploading'}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={!isSuperAdmin || uploadStage === 'hashing' || uploadStage === 'signing' || uploadStage === 'uploading'}
                className="btn-primary text-[10px] py-2 px-4"
              >
                <Upload className="h-3.5 w-3.5" />
                Selecionar Instalador
              </button>
            </div>

            {uploadStage !== 'idle' && (
              <div className="border border-[#D89B35]/30 bg-[#0F0B0B] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#f3ede2] break-all">
                    {uploadFileName} ({formatBytes(uploadFileSize)})
                  </span>
                  <span className="font-mono-num text-[11px] text-[#F5D276]">
                    {uploadStage === 'hashing' && 'Calculando SHA-256…'}
                    {uploadStage === 'signing' && 'Solicitando URL assinada…'}
                    {uploadStage === 'uploading' && `Enviando… ${uploadProgress}%`}
                    {uploadStage === 'done' && 'Upload concluído (100%)'}
                    {uploadStage === 'error' && 'Falha no envio'}
                  </span>
                </div>

                <div className="h-2 w-full bg-[#1D1515] border border-[#D89B35]/25 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-150 ${
                      uploadStage === 'error'
                        ? 'bg-red-500'
                        : uploadStage === 'done'
                          ? 'bg-emerald-400'
                          : 'bg-gradient-to-r from-[#9E4F1C] via-[#D89B35] to-[#F5D276]'
                    }`}
                    style={{
                      width: `${
                        uploadStage === 'hashing'
                          ? 20
                          : uploadStage === 'signing'
                            ? 35
                            : uploadStage === 'done'
                              ? 100
                              : uploadProgress
                      }%`,
                    }}
                  />
                </div>

                {uploadedObjectPath && (
                  <p className="font-mono-num text-[11px] text-emerald-300 flex items-start gap-1.5 break-all">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>Objeto salvo em: {bucket}/{uploadedObjectPath}</span>
                  </p>
                )}

                {uploadError && (
                  <p className="text-xs text-red-300 break-words">{uploadError}</p>
                )}
              </div>
            )}
          </ArcaneFrame>

          {/* Manifest Edit & Publish Form */}
          <ArcaneFrame className="p-5">
            <form onSubmit={(e) => void handlePublish(e)} className="space-y-4">
              <div className="border-b border-[#D89B35]/20 pb-3">
                <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#F5D276]">
                  2. Revisar Metadados e Publicar
                </h3>
                <p className="text-xs text-[#96877a] mt-0.5">
                  Você também pode editar URL e SHA-256 manualmente caso o instalador já esteja hospedado.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <label className="space-y-1">
                  <span className="block text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                    Semver
                  </span>
                  <input
                    type="text"
                    value={semver}
                    onChange={(e) => setSemver(e.target.value)}
                    disabled={!isSuperAdmin}
                    placeholder="0.0.10"
                    className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-55 focus:border-[#F5D276]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="block text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                    Versão Exibida
                  </span>
                  <input
                    type="text"
                    value={displayVersion}
                    onChange={(e) => setDisplayVersion(e.target.value)}
                    disabled={!isSuperAdmin}
                    placeholder="v0.0.10.a"
                    className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-55 focus:border-[#F5D276]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="block text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                    Canal
                  </span>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value)}
                    disabled={!isSuperAdmin}
                    className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-3 py-2 text-xs text-[#f3ede2] disabled:opacity-55 focus:border-[#F5D276]"
                  >
                    <option value="alpha">alpha</option>
                    <option value="beta">beta</option>
                    <option value="rc">rc</option>
                    <option value="stable">stable</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="block text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                    Release Tag
                  </span>
                  <input
                    type="text"
                    value={releaseTag}
                    onChange={(e) => setReleaseTag(e.target.value)}
                    disabled={!isSuperAdmin}
                    placeholder="launcher-v0.0.10"
                    className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-55 focus:border-[#F5D276]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="flex items-center justify-between text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                  <span>URL do Instalador (installerUrl)</span>
                  {installerUrl.trim() && (
                    <span className={urlValid ? 'text-emerald-300 font-mono-num' : 'text-red-300 font-mono-num'}>
                      {urlValid ? 'HTTP(S) válido' : 'URL inválida'}
                    </span>
                  )}
                </span>
                <input
                  type="url"
                  value={installerUrl}
                  onChange={(e) => setInstallerUrl(e.target.value)}
                  disabled={!isSuperAdmin}
                  placeholder="https://siwjyavftankitbdagzo.supabase.co/storage/v1/object/public/launcher-updates/..."
                  className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-55 focus:border-[#F5D276]"
                />
              </label>

              <label className="block space-y-1">
                <span className="flex items-center justify-between text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Hash SHA-256 (installerSha256)
                  </span>
                  {installerSha256.trim() && (
                    <span className={hashValid ? 'text-emerald-300 font-mono-num' : 'text-red-300 font-mono-num'}>
                      {hashValid ? '64 hex válido' : `${installerSha256.trim().length}/64 hex`}
                    </span>
                  )}
                </span>
                <input
                  type="text"
                  value={installerSha256}
                  onChange={(e) => setInstallerSha256(e.target.value)}
                  disabled={!isSuperAdmin}
                  placeholder="64 caracteres hexadecimais"
                  className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-55 focus:border-[#F5D276]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="block text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                    Repositório GitHub (opcional)
                  </span>
                  <input
                    type="text"
                    value={githubRepo}
                    onChange={(e) => setGithubRepo(e.target.value)}
                    disabled={!isSuperAdmin}
                    placeholder="org/repo"
                    className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-55 focus:border-[#F5D276]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="block text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                    Motivo da Publicação (auditoria)
                  </span>
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    disabled={!isSuperAdmin}
                    placeholder="Correção de auto-update"
                    className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-3 py-2 text-xs text-[#f3ede2] disabled:opacity-55 focus:border-[#F5D276]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="block text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                  Notas da Versão (releaseNotes)
                </span>
                <textarea
                  rows={4}
                  value={releaseNotes}
                  onChange={(e) => setReleaseNotes(e.target.value)}
                  disabled={!isSuperAdmin}
                  placeholder="Descreva as melhorias e correções desta versão..."
                  className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-3 py-2 text-xs text-[#f3ede2] leading-relaxed disabled:opacity-55 focus:border-[#F5D276]"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#D89B35]/20">
                <p className="text-[11px] text-[#96877a]">
                  Um snapshot completo de rollback será salvo antes de atualizar a chave <code className="font-mono-num text-[#c2b6aa]">.launcher</code>.
                </p>
                <button
                  type="submit"
                  disabled={!isSuperAdmin || publishing || !urlValid || !hashValid}
                  className="btn-primary py-2.5 px-5"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {publishing ? 'Publicando…' : 'Publicar Nova Versão'}
                </button>
              </div>
            </form>
          </ArcaneFrame>
        </div>

        {/* History & Rollback Column */}
        <ArcaneFrame className="p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2 border-b border-[#D89B35]/20 pb-3">
            <History className="h-4 w-4 text-[#D89B35]" />
            <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#F5D276]">
              Histórico &amp; Rollback
            </h3>
          </div>

          {history.length === 0 ? (
            <div className="border border-[#D89B35]/15 bg-[#0F0B0B] p-4 text-xs text-[#96877a] leading-relaxed">
              Nenhuma publicação registrada pelo painel até o momento.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1 custom-scrollbar">
              {history.map((entry) => (
                <div
                  key={entry.id}
                  className="border border-[#D89B35]/25 bg-[#0F0B0B] p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="font-display text-xs font-bold text-[#F5D276] break-words">
                        {entry.label}
                      </span>
                      <div className="font-mono-num text-[10px] text-[#96877a] mt-0.5">
                        {new Date(entry.timestamp).toLocaleString('pt-BR')} · {entry.actor?.username || 'Sistema'}
                      </div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 font-mono-num text-[10px] uppercase border ${
                        entry.action === 'undo'
                          ? 'border-amber-400/45 bg-amber-950/50 text-amber-200'
                          : 'border-[#D89B35]/40 bg-[#2B080A] text-[#F5D276]'
                      }`}
                    >
                      {entry.action === 'undo' ? 'Rollback' : 'Publish'}
                    </span>
                  </div>

                  {entry.diff && (
                    <div className="font-mono-num text-[11px] text-[#c2b6aa] break-words">
                      {String(entry.diff.from ?? '—')} → <span className="text-[#f3ede2]">{String(entry.diff.to ?? '—')}</span>
                    </div>
                  )}

                  {entry.reason && (
                    <p className="text-[11px] text-[#96877a] break-words">{entry.reason}</p>
                  )}

                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => void handleUndo(entry)}
                      disabled={undoingId === entry.id}
                      className="btn-secondary py-1 px-2.5 text-[10px] w-full"
                    >
                      <Undo2 className="h-3 w-3" />
                      {undoingId === entry.id ? 'Desfazendo…' : 'Desfazer'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </ArcaneFrame>
      </div>
    </main>
  );
};
