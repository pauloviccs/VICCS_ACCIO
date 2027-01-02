import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Cpu,
  ExternalLink,
  FolderOpen,
  History,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  Undo2,
  WifiOff,
} from 'lucide-react';
import { ArcaneFrame } from './ArcaneOrnaments';
import type { ActorInfo, StaffUser } from '../types';

interface ArcaneMPSectionProps {
  token: string;
  user: StaffUser;
  onNotify: (type: 'ok' | 'error', message: string) => void;
}

type RequiredFileEntry =
  | string
  | {
      path: string;
      sha256?: string;
      size?: number;
    };

interface ClientRuntimeData {
  arcanempVersion?: string;
  frameworkVersion?: string;
  archiveUrl?: string;
  archiveSha256?: string;
  archiveSize?: number;
  requiredFiles?: RequiredFileEntry[];
  [key: string]: unknown;
}

interface LocalSanitizedStatus {
  manifestFound: boolean;
  parseError?: boolean;
  serverVersion: string | null;
  resourceCount: number | null;
  arcanempVersion: string | null;
  frameworkVersion: string | null;
  archiveUrl: string | null;
  archiveSha256: string | null;
  archiveSize: number | null;
  requiredFiles: RequiredFileEntry[];
  generatedAt: string | null;
  server: {
    found: boolean;
    name: string | null;
    port: number | null;
    modsCount: number;
    parseError?: boolean;
  };
}

interface ArcaneMpHistoryEntry {
  id: string;
  timestamp: string;
  resource: string;
  path: string;
  label: string;
  action: 'publish' | 'undo' | string;
  actor: ActorInfo;
  reason: string;
  diff?: {
    valueChanged: boolean;
    from: unknown;
    to: unknown;
  };
  undoneHistoryId?: string;
}

interface ArcaneMpStatusResponse {
  settingsKey: string;
  supabaseConfigured: boolean;
  readOnly: boolean;
  mode: 'online' | 'offline_readonly' | string;
  notice: string | null;
  clientRuntime: ClientRuntimeData | null;
  updatedAt: string | null;
  preservedKeys: string[];
  localStatus: LocalSanitizedStatus;
  versionMismatch: boolean;
  allowedHosts: string[];
  history: ArcaneMpHistoryEntry[];
}

interface VerifyUrlResult {
  ok: boolean;
  status: number;
  contentLength: number | null;
  contentType: string | null;
  url: string;
  expectedSha256: string | null;
  checkedAt: string;
}

interface RequiredFileRow {
  id: string;
  path: string;
  sha256?: string;
  size?: number;
}

const SEMVER_RE = /^\d+\.\d+\.\d+(?:[-+.][0-9A-Za-z.-]+)?$/;
const SHA256_RE = /^[a-f0-9]{64}$/i;
const WINDOWS_ABS_RE = /^[a-zA-Z]:/;

function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function shortHash(hash: string | null | undefined): string {
  if (!hash) return '—';
  const clean = hash.trim();
  if (clean.length <= 20) return clean;
  return `${clean.slice(0, 12)}…${clean.slice(-8)}`;
}

function inferSemverFromName(name: string): string | null {
  const withoutZip = String(name || '').replace(/\.zip$/i, '');
  const match = /(\d+\.\d+\.\d+(?:[-+.][0-9A-Za-z.-]+)?)/.exec(withoutZip);
  return match ? match[1] : null;
}

function isValidRequiredPath(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 260) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('\\') || WINDOWS_ABS_RE.test(trimmed)) return false;
  const normalized = trimmed.replace(/\\/g, '/');
  const segs = normalized.split('/');
  return !segs.some((seg) => !seg || seg === '.' || seg === '..');
}

function toRequiredRows(entries: RequiredFileEntry[] | undefined): RequiredFileRow[] {
  if (!Array.isArray(entries)) return [];
  return entries
    .map((entry, idx) => {
      if (typeof entry === 'string') {
        return { id: `rf-${idx}-${entry}`, path: entry };
      }
      if (entry && typeof entry === 'object' && typeof entry.path === 'string') {
        return {
          id: `rf-${idx}-${entry.path}`,
          path: entry.path,
          ...(entry.sha256 ? { sha256: entry.sha256 } : {}),
          ...(entry.size !== undefined ? { size: entry.size } : {}),
        };
      }
      return null;
    })
    .filter((item): item is RequiredFileRow => item !== null);
}

async function computeFileSha256Hex(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function uploadZipToSignedUrl(
  signedUrl: string,
  file: File,
  contentType: string,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', signedUrl, true);
    xhr.setRequestHeader('Content-Type', contentType || 'application/zip');
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error(`Falha no upload para o Storage (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error('Erro de rede ao enviar .zip para o Storage.'));
    xhr.send(file);
  });
}

function uploadZipToStaging(
  token: string,
  file: File,
  onProgress: (percent: number) => void,
): Promise<{
  safeFileName: string;
  stagingPath: string;
  sizeBytes: number;
  archiveSha256: string;
  suggestedVersion: string | null;
}> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/arcanemp/upload-url', true);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', 'application/zip');
    xhr.setRequestHeader('X-Archive-Filename', encodeURIComponent(file.name));
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onProgress(Math.min(100, Math.round((evt.loaded / evt.total) * 100)));
      }
    };
    xhr.onload = () => {
      let data: Record<string, unknown> = {};
      try {
        data = JSON.parse(xhr.responseText || '{}') as Record<string, unknown>;
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as {
          safeFileName: string;
          stagingPath: string;
          sizeBytes: number;
          archiveSha256: string;
          suggestedVersion: string | null;
        });
      } else {
        reject(new Error(String(data.error || `Falha ao enviar .zip (HTTP ${xhr.status}).`)));
      }
    };
    xhr.onerror = () => reject(new Error('Erro de rede ao enviar .zip para staging.'));
    xhr.send(file);
  });
}

async function apiJson<T>(url: string, token: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(String(data.error || `Erro HTTP ${res.status}`));
  }
  return data as T;
}

export const ArcaneMPSection: React.FC<ArcaneMPSectionProps> = ({
  token,
  user,
  onNotify,
}) => {
  const isSuperAdmin = user.role === 'super_admin';
  const canVerify = user.role === 'admin' || user.role === 'super_admin';

  const [loading, setLoading] = useState(true);
  const [statusData, setStatusData] = useState<ArcaneMpStatusResponse | null>(null);

  // Form state (Passo 2)
  const [arcanempVersion, setArcanempVersion] = useState('');
  const [frameworkVersion, setFrameworkVersion] = useState('');
  const [archiveUrl, setArchiveUrl] = useState('');
  const [archiveSha256, setArchiveSha256] = useState('');
  const [archiveSize, setArchiveSize] = useState('');
  const [requiredRows, setRequiredRows] = useState<RequiredFileRow[]>([]);
  const [newRequiredPath, setNewRequiredPath] = useState('');
  const [reason, setReason] = useState('');

  // Upload state (FilePickerField 1-clique para .zip)
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploadStage, setUploadStage] = useState<'idle' | 'hashing' | 'signing' | 'uploading' | 'done' | 'error'>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadInfo, setUploadInfo] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Verification & Publish state (Passo 3)
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyUrlResult | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [copiedHash, setCopiedHash] = useState<string | null>(null);

  const hydrateFromRuntime = useCallback((runtime: ClientRuntimeData | null) => {
    setArcanempVersion(String(runtime?.arcanempVersion || ''));
    setFrameworkVersion(String(runtime?.frameworkVersion || ''));
    setArchiveUrl(String(runtime?.archiveUrl || ''));
    setArchiveSha256(String(runtime?.archiveSha256 || ''));
    setArchiveSize(
      runtime?.archiveSize !== undefined && runtime?.archiveSize !== null
        ? String(runtime.archiveSize)
        : '',
    );
    setRequiredRows(toRequiredRows(runtime?.requiredFiles));
    setVerifyResult(null);
    setVerifyError(null);
  }, []);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiJson<ArcaneMpStatusResponse>('/api/arcanemp?limit=50', token);
      setStatusData(data);
      hydrateFromRuntime(data.clientRuntime);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao carregar status do ArcaneMP.');
    } finally {
      setLoading(false);
    }
  }, [token, hydrateFromRuntime, onNotify]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const invalidateVerification = () => {
    if (verifyResult || verifyError) {
      setVerifyResult(null);
      setVerifyError(null);
    }
  };

  const handleZipPicked = async (file: File | undefined) => {
    if (!file || !isSuperAdmin) return;
    setUploadError(null);
    setUploadInfo(null);
    if (!file.name.toLowerCase().endsWith('.zip')) {
      const msg = 'Apenas arquivos .zip (ex.: arcanemp-client-1.21.1.zip) são aceitos.';
      setUploadError(msg);
      setUploadStage('error');
      onNotify('error', msg);
      return;
    }

    setUploadProgress(0);
    try {
      setUploadStage('hashing');
      const localSha = await computeFileSha256Hex(file);
      setArchiveSha256(localSha);
      setArchiveSize(String(file.size));
      invalidateVerification();

      const inferred = inferSemverFromName(file.name);
      if (inferred) {
        setArcanempVersion(inferred);
      }

      setUploadStage('signing');
      const target = await apiJson<{
        mode: 'supabase_signed' | 'staging';
        signedUrl: string | null;
        publicUrl: string | null;
        objectPath: string | null;
        contentType: string;
        safeFileName: string;
        suggestedVersion: string | null;
      }>('/api/arcanemp/upload-url', token, {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          contentType: file.type || 'application/zip',
          sizeBytes: file.size,
        }),
      });

      if (target.mode === 'supabase_signed' && target.signedUrl && target.publicUrl) {
        setUploadStage('uploading');
        await uploadZipToSignedUrl(target.signedUrl, file, target.contentType, setUploadProgress);
        setArchiveUrl(target.publicUrl);
        setUploadInfo(`Enviado para Supabase Storage: ${target.objectPath}`);
        setUploadStage('done');
        onNotify('ok', `Pacote ${target.safeFileName} enviado. Teste a URL (HTTP 200) antes de publicar.`);
      } else {
        setUploadStage('uploading');
        const staged = await uploadZipToStaging(token, file, setUploadProgress);
        setArchiveSha256(staged.archiveSha256);
        setArchiveSize(String(staged.sizeBytes));
        setUploadInfo(`Staging seguro salvo: ${staged.stagingPath} (SHA-256 verificado no servidor). Informe a URL pública final.`);
        setUploadStage('done');
        onNotify('ok', `Pacote salvo em staging seguro com SHA-256 calculado no servidor.`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao enviar arquivo .zip.';
      setUploadError(msg);
      setUploadStage('error');
      onNotify('error', msg);
    }
  };

  const handleAddRequiredFile = () => {
    const clean = newRequiredPath.trim().replace(/\\/g, '/');
    if (!clean) return;
    if (!isValidRequiredPath(clean)) {
      onNotify('error', 'Caminho inválido: não use ".." ou caminho absoluto.');
      return;
    }
    if (requiredRows.some((r) => r.path.toLowerCase() === clean.toLowerCase())) {
      onNotify('error', 'Este arquivo já está na lista.');
      return;
    }
    setRequiredRows((prev) => [...prev, { id: `rf-${Date.now()}-${clean}`, path: clean }]);
    setNewRequiredPath('');
  };

  const handleVerifyUrl = async () => {
    if (!canVerify) return;
    const cleanUrl = archiveUrl.trim();
    const cleanSha = archiveSha256.trim().toLowerCase();
    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      setVerifyError('Informe uma URL HTTP/HTTPS válida antes de testar.');
      return;
    }
    if (cleanSha && !SHA256_RE.test(cleanSha)) {
      setVerifyError('SHA-256 inválido: informe exatamente 64 caracteres hexadecimais.');
      return;
    }

    setVerifying(true);
    setVerifyError(null);
    setVerifyResult(null);
    try {
      const result = await apiJson<VerifyUrlResult>('/api/arcanemp/verify-url', token, {
        method: 'POST',
        body: JSON.stringify({
          url: cleanUrl,
          expectedSha256: cleanSha || undefined,
        }),
      });
      setVerifyResult(result);
      if (result.ok) {
        onNotify('ok', `URL validada com HTTP ${result.status}.`);
      } else {
        setVerifyError(`Servidor respondeu HTTP ${result.status}. Corrija o arquivo antes de publicar.`);
        onNotify('error', `Probe retornou HTTP ${result.status}.`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao verificar URL.';
      setVerifyError(msg);
      onNotify('error', msg);
    } finally {
      setVerifying(false);
    }
  };

  const arcanempSemverOk = SEMVER_RE.test(arcanempVersion.trim());
  const frameworkSemverOk = SEMVER_RE.test(frameworkVersion.trim());
  const urlValid =
    archiveUrl.trim().startsWith('https://') || archiveUrl.trim().startsWith('http://');
  const shaValid = SHA256_RE.test(archiveSha256.trim());
  const requiredFilesValid = useMemo(
    () => requiredRows.every((row) => isValidRequiredPath(row.path)),
    [requiredRows],
  );
  const probePassed = Boolean(
    verifyResult &&
      verifyResult.ok &&
      (verifyResult.status === 200 || verifyResult.status === 206),
  );
  const readyForCutover = Boolean(
    probePassed &&
      shaValid &&
      arcanempSemverOk &&
      frameworkSemverOk &&
      urlValid &&
      requiredFilesValid,
  );
  const canPublish = Boolean(
    isSuperAdmin &&
      statusData &&
      !statusData.readOnly &&
      readyForCutover &&
      !publishing,
  );

  const handlePublish = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canPublish || !statusData) return;

    setPublishing(true);
    try {
      const serializedRequired = requiredRows.map((row) => {
        const cleanPath = row.path.trim().replace(/\\/g, '/');
        if (row.sha256 || row.size !== undefined) {
          return {
            path: cleanPath,
            ...(row.sha256 ? { sha256: row.sha256 } : {}),
            ...(row.size !== undefined ? { size: row.size } : {}),
          };
        }
        return cleanPath;
      });

      const res = await apiJson<{
        clientRuntime: ClientRuntimeData;
        updatedAt: string | null;
        preservedKeys: string[];
        history: ArcaneMpHistoryEntry[];
      }>('/api/arcanemp', token, {
        method: 'PUT',
        body: JSON.stringify({
          arcanempVersion: arcanempVersion.trim(),
          frameworkVersion: frameworkVersion.trim(),
          archiveUrl: archiveUrl.trim(),
          archiveSha256: archiveSha256.trim().toLowerCase(),
          ...(archiveSize.trim() ? { archiveSize: Number(archiveSize.trim()) } : {}),
          requiredFiles: serializedRequired,
          expectedUpdatedAt: statusData.updatedAt,
          reason: reason.trim(),
        }),
      });

      setStatusData((prev) =>
        prev
          ? {
              ...prev,
              clientRuntime: res.clientRuntime,
              updatedAt: res.updatedAt,
              preservedKeys: res.preservedKeys || prev.preservedKeys,
              history: res.history || prev.history,
              versionMismatch: false,
            }
          : prev,
      );
      setReason('');
      onNotify('ok', `ArcaneMP v${res.clientRuntime.arcanempVersion} publicado no manifesto!`);
      void loadStatus();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao publicar ArcaneMP.');
    } finally {
      setPublishing(false);
    }
  };

  const handleUndo = async (entry: ArcaneMpHistoryEntry) => {
    if (!isSuperAdmin || !statusData || statusData.readOnly) return;
    setUndoingId(entry.id);
    try {
      const res = await apiJson<{
        clientRuntime: ClientRuntimeData;
        updatedAt: string | null;
        preservedKeys: string[];
        history: ArcaneMpHistoryEntry[];
      }>(`/api/arcanemp/history/${encodeURIComponent(entry.id)}/undo`, token, {
        method: 'POST',
        body: JSON.stringify({
          expectedUpdatedAt: statusData.updatedAt,
          reason: `Rollback de ${entry.label}`,
        }),
      });

      setStatusData((prev) =>
        prev
          ? {
              ...prev,
              clientRuntime: res.clientRuntime,
              updatedAt: res.updatedAt,
              preservedKeys: res.preservedKeys || prev.preservedKeys,
              history: res.history || prev.history,
            }
          : prev,
      );
      hydrateFromRuntime(res.clientRuntime);
      onNotify('ok', `Rollback aplicado: ArcaneMP v${res.clientRuntime.arcanempVersion || '—'}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao desfazer publicação.');
    } finally {
      setUndoingId(null);
    }
  };

  const copyHash = async (key: string, value: string | null | undefined) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedHash(key);
      window.setTimeout(() => setCopiedHash(null), 1600);
    } catch {
      onNotify('error', 'Não foi possível copiar o hash.');
    }
  };

  const published = statusData?.clientRuntime;
  const local = statusData?.localStatus;

  return (
    <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-5 max-w-[1440px] w-full mx-auto">
      {/* Header */}
      <ArcaneFrame className="p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="eyebrow text-[10px]">Runtime &amp; Virada Segura</span>
              <span className="text-[#96877a]">·</span>
              <span className="font-mono-num text-[11px] text-[#c2b6aa]">
                Chave: launcher_manifest.clientRuntime
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F5D276] tracking-[0.06em] flex items-center gap-2.5">
              <Cpu className="h-6 w-6 text-[#D89B35] shrink-0" />
              <span>Atualizar ArcaneMP</span>
            </h2>
            <p className="text-sm text-[#c2b6aa] leading-relaxed">
              Fluxo guiado em 3 passos para atualizar apenas{' '}
              <code className="font-mono-num text-[#F5D276]">clientRuntime</code> no manifesto sem tocar em{' '}
              <code className="font-mono-num text-[#c2b6aa]">.launcher</code>,{' '}
              <code className="font-mono-num text-[#c2b6aa]">resources</code> ou{' '}
              <code className="font-mono-num text-[#c2b6aa]">curseforgeMods</code>.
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

        {/* Alerta de divergência de versão */}
        {statusData?.versionMismatch && (
          <div
            role="alert"
            className="border border-amber-400/60 bg-amber-950/45 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-100"
          >
            <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <strong className="text-amber-200 uppercase tracking-[0.08em]">
                Divergência de versão detectada:
              </strong>{' '}
              O runtime publicado no Launcher ({published?.arcanempVersion || '—'} / FW{' '}
              {published?.frameworkVersion || '—'}) difere do manifesto local sanitizado (
              {local?.arcanempVersion || '—'} / FW {local?.frameworkVersion || '—'}). Revise e valide a URL antes de publicar.
            </div>
          </div>
        )}

        {statusData?.readOnly && (
          <div className="border border-sky-400/45 bg-sky-950/35 px-4 py-2.5 flex items-center gap-2.5 text-xs text-sky-100">
            <WifiOff className="h-4 w-4 text-sky-300 shrink-0" />
            <span>{statusData.notice || 'Supabase não configurado: modo offline somente leitura.'}</span>
          </div>
        )}

        {!isSuperAdmin && (
          <div className="border border-amber-400/40 bg-amber-950/35 px-4 py-2.5 flex items-center gap-2.5 text-xs text-amber-100">
            <Lock className="h-4 w-4 text-amber-300 shrink-0" />
            <span>
              Seu cargo ({user.role}) permite{' '}
              {canVerify ? 'consultar e testar URLs' : 'apenas leitura'}. Upload, publicação e rollback exigem{' '}
              <strong className="text-[#F5D276]">super_admin</strong>.
            </span>
          </div>
        )}
      </ArcaneFrame>

      {/* PASSO 1 — Comparativo lado a lado */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-xs font-bold uppercase tracking-[0.14em] text-[#F5D276]">
            Passo 1 · Comparativo Lado a Lado
          </h3>
          {statusData?.preservedKeys && statusData.preservedKeys.length > 0 && (
            <span className="font-mono-num text-[10px] text-emerald-300">
              Preservadas: {statusData.preservedKeys.join(', ')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Card Esquerdo: Publicado no Launcher */}
          <ArcaneFrame className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-[#D89B35]/20 pb-2.5">
              <span className="inline-flex items-center gap-2 font-display text-xs font-bold uppercase tracking-[0.1em] text-[#F5D276]">
                <Cpu className="h-4 w-4 text-[#D89B35]" />
                Publicado no Launcher
              </span>
              <span
                className={`px-2 py-0.5 font-mono-num text-[10px] uppercase border ${
                  statusData?.supabaseConfigured
                    ? 'border-emerald-400/45 bg-emerald-950/50 text-emerald-200'
                    : 'border-sky-400/45 bg-sky-950/50 text-sky-200'
                }`}
              >
                {statusData?.supabaseConfigured ? 'Supabase' : 'Local Fallback'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="border border-[#D89B35]/20 bg-[#0F0B0B] px-3 py-2">
                <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">ArcaneMP</div>
                <div className="font-mono-num text-base font-bold text-[#F5D276]">
                  {published?.arcanempVersion || '—'}
                </div>
              </div>
              <div className="border border-[#D89B35]/20 bg-[#0F0B0B] px-3 py-2">
                <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Framework</div>
                <div className="font-mono-num text-base font-bold text-[#f3ede2]">
                  {published?.frameworkVersion || '—'}
                </div>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#96877a]">SHA-256:</span>
                <div className="flex items-center gap-1.5 min-w-0">
                  <code className="font-mono-num text-[11px] text-[#f3ede2] truncate">
                    {shortHash(published?.archiveSha256)}
                  </code>
                  {published?.archiveSha256 && (
                    <button
                      type="button"
                      onClick={() => void copyHash('pub', published.archiveSha256)}
                      className="text-[#D89B35] hover:text-[#F5D276] cursor-pointer"
                      title="Copiar SHA-256"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  )}
                  {copiedHash === 'pub' && (
                    <span className="text-[10px] text-emerald-300">OK</span>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#96877a]">Arquivos obrigatórios:</span>
                <span className="font-mono-num text-[#f3ede2]">
                  {Array.isArray(published?.requiredFiles) ? published.requiredFiles.length : 0}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#96877a]">Última atualização:</span>
                <span className="font-mono-num text-[11px] text-[#c2b6aa]">
                  {statusData?.updatedAt
                    ? new Date(statusData.updatedAt).toLocaleString('pt-BR')
                    : '—'}
                </span>
              </div>
              {published?.archiveUrl && (
                <div className="pt-1 border-t border-white/10 flex items-center justify-between gap-2">
                  <code className="font-mono-num text-[10.5px] text-[#c2b6aa] truncate">
                    {published.archiveUrl}
                  </code>
                  <a
                    href={published.archiveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] text-[#F5D276] hover:underline shrink-0"
                  >
                    Abrir
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          </ArcaneFrame>

          {/* Card Direito: Servidor Local sanitizado */}
          <ArcaneFrame className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 border-b border-[#D89B35]/20 pb-2.5">
              <span className="inline-flex items-center gap-2 font-display text-xs font-bold uppercase tracking-[0.1em] text-[#F5D276]">
                <Server className="h-4 w-4 text-[#D89B35]" />
                Servidor Local (Sanitizado)
              </span>
              <span className="px-2 py-0.5 font-mono-num text-[10px] uppercase border border-[#D89B35]/35 bg-[#1D1515] text-[#c2b6aa]">
                Somente Leitura
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="border border-[#D89B35]/20 bg-[#0F0B0B] px-3 py-2">
                <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Server</div>
                <div className="font-mono-num text-xs font-bold text-[#f3ede2] truncate" title={local?.serverVersion || ''}>
                  {local?.serverVersion || '—'}
                </div>
              </div>
              <div className="border border-[#D89B35]/20 bg-[#0F0B0B] px-3 py-2">
                <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Resources</div>
                <div className="font-mono-num text-sm font-bold text-[#F5D276]">
                  {local?.resourceCount ?? '—'}
                </div>
              </div>
              <div className="border border-[#D89B35]/20 bg-[#0F0B0B] px-3 py-2">
                <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">ArcaneMP</div>
                <div className="font-mono-num text-sm font-bold text-[#f3ede2]">
                  {local?.arcanempVersion || '—'}
                </div>
              </div>
              <div className="border border-[#D89B35]/20 bg-[#0F0B0B] px-3 py-2">
                <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Framework</div>
                <div className="font-mono-num text-sm font-bold text-[#f3ede2]">
                  {local?.frameworkVersion || '—'}
                </div>
              </div>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#96877a]">server.json (sanitizado):</span>
                <span className="font-mono-num text-[11px] text-[#f3ede2]">
                  {local?.server?.found
                    ? `porta ${local.server.port ?? '—'} · ${local.server.modsCount} mod(s)${local.server.name ? ` · ${local.server.name}` : ''}`
                    : 'não encontrado'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#96877a]">SHA-256 local:</span>
                <code className="font-mono-num text-[11px] text-[#c2b6aa]">
                  {shortHash(local?.archiveSha256)}
                </code>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#96877a]">Segredos expostos:</span>
                <span className="font-mono-num text-[11px] text-emerald-300">
                  0 (tokens/senhas filtrados)
                </span>
              </div>
            </div>
          </ArcaneFrame>
        </div>
      </section>

      {/* Main grid: Passo 2 + Passo 3 | Histórico */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <form onSubmit={(e) => void handlePublish(e)} className="xl:col-span-2 space-y-5">
          {/* PASSO 2 — Formulário de Atualização */}
          <ArcaneFrame className="p-5 space-y-4">
            <div className="border-b border-[#D89B35]/20 pb-3">
              <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#F5D276]">
                Passo 2 · Pacote &amp; Metadados do Runtime
              </h3>
              <p className="text-xs text-[#96877a] mt-0.5">
                Envie <code className="font-mono-num text-[#c2b6aa]">arcanemp-client-&lt;versao&gt;.zip</code> em 1 clique ou preencha URL e SHA-256 manualmente.
              </p>
            </div>

            {/* FilePickerField pattern for .zip */}
            <div className="space-y-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip,application/zip"
                disabled={!isSuperAdmin || uploadStage === 'hashing' || uploadStage === 'signing' || uploadStage === 'uploading'}
                className="hidden"
                onChange={(e) => {
                  const picked = e.target.files?.[0];
                  e.target.value = '';
                  void handleZipPicked(picked);
                }}
              />
              <button
                type="button"
                disabled={!isSuperAdmin || uploadStage === 'hashing' || uploadStage === 'signing' || uploadStage === 'uploading'}
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (isSuperAdmin) setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  void handleZipPicked(e.dataTransfer?.files?.[0]);
                }}
                className={`w-full border border-dashed px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                  dragging
                    ? 'border-[#F5D276] bg-[#3B1014]/80'
                    : 'border-[#D89B35]/45 bg-[#120c0c] hover:border-[#F5D276]/80 hover:bg-[#1e1012]'
                } ${!isSuperAdmin ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {uploadStage === 'hashing' || uploadStage === 'signing' || uploadStage === 'uploading' ? (
                    <Loader2 className="h-4 w-4 text-[#F5D276] animate-spin shrink-0" />
                  ) : (
                    <FolderOpen className="h-4 w-4 text-[#D89B35] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#F5D276] truncate">
                      {uploadStage === 'hashing' && 'Calculando SHA-256 local…'}
                      {uploadStage === 'signing' && 'Preparando destino seguro…'}
                      {uploadStage === 'uploading' && `Enviando .zip… ${uploadProgress}%`}
                      {(uploadStage === 'idle' || uploadStage === 'done' || uploadStage === 'error') &&
                        'Selecionar arcanemp-client-<versao>.zip'}
                    </div>
                    <div className="text-[10.5px] text-[#96877a] truncate">
                      Valida extensão .zip e magic bytes PK\x03\x04 com hash SHA-256 no servidor
                    </div>
                  </div>
                </div>
                <span className="shrink-0 px-2 py-0.5 text-[10px] font-display uppercase tracking-[0.1em] border border-[#D89B35]/40 text-[#f3ede2] bg-[#2B080A]/70">
                  Procurar…
                </span>
              </button>

              {(uploadStage === 'uploading' || uploadStage === 'hashing' || uploadStage === 'signing') && (
                <div className="h-1.5 w-full bg-[#0A0808] border border-[#D89B35]/25 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#9E4F1C] via-[#D89B35] to-[#F5D276] transition-all duration-150"
                    style={{
                      width: `${uploadStage === 'hashing' ? 20 : uploadStage === 'signing' ? 35 : uploadProgress}%`,
                    }}
                  />
                </div>
              )}

              {uploadInfo && (
                <div className="flex items-start gap-1.5 text-[11px] text-emerald-300 break-all">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{uploadInfo}</span>
                </div>
              )}
              {uploadError && (
                <div className="flex items-start gap-1.5 text-[11px] text-red-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="flex items-center justify-between text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                  <span>arcanempVersion</span>
                  {arcanempVersion.trim() && (
                    <span className={arcanempSemverOk ? 'text-emerald-300 font-mono-num' : 'text-red-300 font-mono-num'}>
                      {arcanempSemverOk ? 'SemVer OK' : 'Inválido'}
                    </span>
                  )}
                </span>
                <input
                  type="text"
                  value={arcanempVersion}
                  onChange={(e) => setArcanempVersion(e.target.value)}
                  disabled={!isSuperAdmin}
                  placeholder="1.21.1"
                  className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-55 focus:border-[#F5D276]"
                />
              </label>

              <label className="space-y-1">
                <span className="flex items-center justify-between text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                  <span>frameworkVersion</span>
                  {frameworkVersion.trim() && (
                    <span className={frameworkSemverOk ? 'text-emerald-300 font-mono-num' : 'text-red-300 font-mono-num'}>
                      {frameworkSemverOk ? 'SemVer OK' : 'Inválido'}
                    </span>
                  )}
                </span>
                <input
                  type="text"
                  value={frameworkVersion}
                  onChange={(e) => setFrameworkVersion(e.target.value)}
                  disabled={!isSuperAdmin}
                  placeholder="46.1.0"
                  className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-55 focus:border-[#F5D276]"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                  archiveSize (bytes, opc.)
                </span>
                <input
                  type="number"
                  min={0}
                  value={archiveSize}
                  onChange={(e) => setArchiveSize(e.target.value)}
                  disabled={!isSuperAdmin}
                  placeholder="363806157"
                  className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-55 focus:border-[#F5D276]"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="flex items-center justify-between text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                <span>URL do Pacote (archiveUrl)</span>
                {archiveUrl.trim() && (
                  <span className={urlValid ? 'text-emerald-300 font-mono-num' : 'text-red-300 font-mono-num'}>
                    {urlValid ? 'HTTP(S) válido' : 'Inválida'}
                  </span>
                )}
              </span>
              <input
                type="url"
                value={archiveUrl}
                onChange={(e) => {
                  setArchiveUrl(e.target.value);
                  invalidateVerification();
                }}
                disabled={!isSuperAdmin}
                placeholder="http://45.146.81.41:27080/client/arcanemp-client-1.21.1.zip"
                className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-55 focus:border-[#F5D276]"
              />
            </label>

            <label className="block space-y-1">
              <span className="flex items-center justify-between text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Hash SHA-256 (archiveSha256)
                </span>
                {archiveSha256.trim() && (
                  <span className={shaValid ? 'text-emerald-300 font-mono-num' : 'text-red-300 font-mono-num'}>
                    {shaValid ? '64 hex válido' : `${archiveSha256.trim().length}/64 hex`}
                  </span>
                )}
              </span>
              <input
                type="text"
                value={archiveSha256}
                onChange={(e) => {
                  setArchiveSha256(e.target.value);
                  invalidateVerification();
                }}
                disabled={!isSuperAdmin}
                placeholder="64 caracteres hexadecimais"
                className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-55 focus:border-[#F5D276]"
              />
            </label>

            {/* Lista editável de requiredFiles */}
            <div className="space-y-2 border-t border-[#D89B35]/15 pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                  requiredFiles ({requiredRows.length})
                </span>
                {!requiredFilesValid && (
                  <span className="text-[10px] font-mono-num text-red-300">
                    Há caminho inválido (sem &quot;..&quot; ou path absoluto)
                  </span>
                )}
              </div>

              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1 custom-scrollbar">
                {requiredRows.map((row) => {
                  const rowOk = isValidRequiredPath(row.path);
                  return (
                    <div
                      key={row.id}
                      className={`flex items-center gap-2 border px-2.5 py-1.5 bg-[#0F0B0B] ${
                        rowOk ? 'border-[#D89B35]/20' : 'border-red-500/50'
                      }`}
                    >
                      <input
                        type="text"
                        value={row.path}
                        disabled={!isSuperAdmin}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          setRequiredRows((prev) =>
                            prev.map((item) =>
                              item.id === row.id
                                ? { id: item.id, path: nextVal }
                                : item,
                            ),
                          );
                        }}
                        className="flex-1 min-w-0 bg-transparent font-mono-num text-[11px] text-[#f3ede2] focus:outline-none disabled:opacity-65"
                      />
                      {row.size !== undefined && (
                        <span className="hidden sm:inline font-mono-num text-[10px] text-[#96877a] shrink-0">
                          {formatBytes(row.size)}
                        </span>
                      )}
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => setRequiredRows((prev) => prev.filter((item) => item.id !== row.id))}
                          className="text-red-300/80 hover:text-red-200 p-0.5 cursor-pointer shrink-0"
                          title="Remover arquivo"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {isSuperAdmin && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newRequiredPath}
                    onChange={(e) => setNewRequiredPath(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddRequiredFile();
                      }
                    }}
                    placeholder="Adicionar caminho relativo (ex.: files/paks/RemoteAvatar_P.pak)"
                    className="flex-1 min-w-0 bg-[#0A0808] border border-[#D89B35]/30 px-3 py-1.5 font-mono-num text-[11px] text-[#f3ede2] focus:border-[#F5D276]"
                  />
                  <button
                    type="button"
                    onClick={handleAddRequiredFile}
                    className="btn-secondary py-1.5 px-3 text-[10px] shrink-0"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar
                  </button>
                </div>
              )}
            </div>

            <label className="block space-y-1">
              <span className="block text-[10px] font-display uppercase tracking-[0.12em] text-[#D89B35]">
                Motivo da Atualização (auditoria)
              </span>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={!isSuperAdmin}
                placeholder="Virada ArcaneMP v1.21.1"
                className="w-full bg-[#0A0808] border border-[#D89B35]/30 px-3 py-2 text-xs text-[#f3ede2] disabled:opacity-55 focus:border-[#F5D276]"
              />
            </label>
          </ArcaneFrame>

          {/* PASSO 3 — Validação & Publicação */}
          <ArcaneFrame className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D89B35]/20 pb-3">
              <div>
                <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#F5D276]">
                  Passo 3 · Testar URL &amp; Publicar no Manifesto
                </h3>
                <p className="text-xs text-[#96877a] mt-0.5">
                  A publicação permanece bloqueada até o probe HTTP 200 passar e o SHA-256 (64 hex) estar válido.
                </p>
              </div>
              {readyForCutover && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 border border-emerald-400/60 bg-emerald-950/60 text-emerald-200 font-display text-[11px] font-bold uppercase tracking-[0.1em]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Pronto para Virada
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleVerifyUrl()}
                disabled={!canVerify || verifying || !urlValid}
                className="btn-secondary py-2 px-4 text-[10px]"
              >
                {verifying ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3.5 w-3.5" />
                )}
                {verifying ? 'Testando…' : 'Testar URL (HTTP 200)'}
              </button>

              <button
                type="submit"
                disabled={!canPublish}
                className="btn-primary py-2.5 px-5"
              >
                <CheckCircle2 className="h-4 w-4" />
                {publishing ? 'Publicando…' : 'Publicar no Manifesto'}
              </button>
            </div>

            {verifyResult && (
              <div
                className={`border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                  probePassed
                    ? 'border-emerald-400/45 bg-emerald-950/40 text-emerald-100'
                    : 'border-red-400/45 bg-red-950/40 text-red-100'
                }`}
              >
                <div className="font-mono-num">
                  HTTP {verifyResult.status} · Tamanho: {formatBytes(verifyResult.contentLength)}
                  {verifyResult.contentType ? ` · ${verifyResult.contentType}` : ''}
                </div>
                <div className="font-mono-num text-[10px] opacity-80">
                  Verificado em {new Date(verifyResult.checkedAt).toLocaleTimeString('pt-BR')}
                </div>
              </div>
            )}

            {verifyError && (
              <div className="border border-red-400/45 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-100 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-red-300 shrink-0 mt-0.5" />
                <span>{verifyError}</span>
              </div>
            )}

            {statusData && statusData.allowedHosts.length > 0 && (
              <p className="text-[11px] text-[#96877a]">
                Hosts permitidos no probe (proteção SSRF):{' '}
                <code className="font-mono-num text-[#c2b6aa]">
                  {statusData.allowedHosts.join(', ')}
                </code>
              </p>
            )}
          </ArcaneFrame>
        </form>

        {/* Histórico & Rollback */}
        <ArcaneFrame className="p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2 border-b border-[#D89B35]/20 pb-3">
            <History className="h-4 w-4 text-[#D89B35]" />
            <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#F5D276]">
              Histórico &amp; Rollback
            </h3>
          </div>

          {!statusData || statusData.history.length === 0 ? (
            <div className="border border-[#D89B35]/15 bg-[#0F0B0B] p-4 text-xs text-[#96877a] leading-relaxed">
              Nenhuma atualização do <code className="font-mono-num text-[#c2b6aa]">clientRuntime</code> registrada ainda.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[680px] overflow-y-auto pr-1 custom-scrollbar">
              {statusData.history.map((entry) => (
                <div
                  key={entry.id}
                  className="border border-[#D89B35]/25 bg-[#0F0B0B] p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="font-display text-xs font-bold text-[#F5D276]">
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
                    <div className="font-mono-num text-[11px] text-[#c2b6aa]">
                      {String(entry.diff.from ?? '—')} →{' '}
                      <span className="text-[#f3ede2]">{String(entry.diff.to ?? '—')}</span>
                    </div>
                  )}

                  {entry.reason && (
                    <p className="text-[11px] text-[#96877a] break-words">{entry.reason}</p>
                  )}

                  {isSuperAdmin && !statusData.readOnly && (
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
