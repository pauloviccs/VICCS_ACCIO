import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Upload,
  Save,
  Copy,
  Check,
  Loader2,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { clearLauncherReleaseCache, fetchLauncherRelease } from '../lib/launcher';
import { soundManager } from '../lib/audio';

const LAUNCHER_BUCKET = 'launcher-updates';
const ALLOWED_EXT_RE = /\.(exe|msi|zip|sig)$/i;
const SHA256_RE = /^[a-f0-9]{64}$/;

function sanitizeFileName(raw: string): string {
  const base = raw.split(/[/\\]/).pop() || '';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_').trim();
  if (!cleaned || cleaned.includes('..')) {
    throw new Error('Nome de arquivo inválido.');
  }
  if (cleaned.toLowerCase() === 'latest.json') {
    throw new Error('Não é permitido sobrescrever latest.json diretamente.');
  }
  if (!ALLOWED_EXT_RE.test(cleaned)) {
    throw new Error('Formato não permitido. Envie apenas .exe, .msi, .zip ou .sig.');
  }
  return cleaned;
}

function isValidHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

async function computeSha256Hex(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const LauncherAdminPanel: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [hashing, setHashing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [semver, setSemver] = useState('0.0.10');
  const [displayVersion, setDisplayVersion] = useState('0.0.10.a');
  const [channel, setChannel] = useState('alpha');
  const [releaseTag, setReleaseTag] = useState('');
  const [installerUrl, setInstallerUrl] = useState('');
  const [installerSha256, setInstallerSha256] = useState('');
  const [releaseNotesText, setReleaseNotesText] = useState('');
  const [preservedSummary, setPreservedSummary] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadCurrent = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: queryErr } = await supabase
        .from('accio_settings')
        .select('value')
        .eq('key', 'launcher_manifest')
        .maybeSingle();

      if (queryErr) throw queryErr;
      const root = (data?.value ?? {}) as Record<string, unknown>;
      const launcher = (root.launcher ?? {}) as Record<string, unknown>;

      setSemver(String(launcher.semver || ''));
      setDisplayVersion(String(launcher.displayVersion || launcher.semver || ''));
      setChannel(String(launcher.channel || 'alpha'));
      setReleaseTag(String(launcher.releaseTag || ''));
      setInstallerUrl(String(launcher.installerUrl || ''));
      setInstallerSha256(String(launcher.installerSha256 || '').toLowerCase());
      const notes = Array.isArray(launcher.releaseNotes)
        ? launcher.releaseNotes.map((n) => String(n)).join('\n')
        : '';
      setReleaseNotesText(notes);

      const keptKeys = Object.keys(root).filter((k) => k !== 'launcher');
      setPreservedSummary(keptKeys.length ? keptKeys.join(', ') : 'nenhuma chave adicional');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao ler configuração do launcher.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCurrent();
  }, []);

  const handleFileUpload = async (file: File) => {
    setError(null);
    setSuccess(null);
    let safeName = '';
    try {
      safeName = sanitizeFileName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Arquivo inválido.');
      return;
    }

    setHashing(true);
    let computedHash = '';
    try {
      computedHash = await computeSha256Hex(file);
      setInstallerSha256(computedHash);
    } catch (err) {
      setHashing(false);
      setError(err instanceof Error ? err.message : 'Não foi possível calcular SHA-256 do arquivo.');
      return;
    }
    setHashing(false);

    setUploading(true);
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      const objectPath = `releases/${stamp}/${Date.now()}-${safeName}`;

      const { error: uploadErr } = await supabase.storage
        .from(LAUNCHER_BUCKET)
        .upload(objectPath, file, {
          cacheControl: '3600',
          contentType: file.type || 'application/octet-stream',
          upsert: false,
        });

      if (uploadErr) {
        throw new Error(uploadErr.message || 'Falha ao enviar arquivo ao Supabase Storage.');
      }

      const { data: pubData } = supabase.storage
        .from(LAUNCHER_BUCKET)
        .getPublicUrl(objectPath);

      if (!pubData?.publicUrl) {
        throw new Error('Upload concluído, mas não foi possível gerar a URL pública.');
      }

      setInstallerUrl(pubData.publicUrl);
      setInstallerSha256(computedHash);
      soundManager.playSparkle();
      setSuccess(
        `Upload concluído em ${LAUNCHER_BUCKET}/${objectPath}. URL e SHA-256 preenchidos — clique em "Salvar Launcher" para publicar no site.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro durante o upload para o Supabase Storage.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const cleanUrl = installerUrl.trim();
    const cleanHash = installerSha256.trim().toLowerCase();
    if (!isValidHttpUrl(cleanUrl)) {
      setError('Informe uma URL válida (https:// ou http://) para o instalador do launcher.');
      return;
    }
    if (cleanHash && !SHA256_RE.test(cleanHash)) {
      setError('O SHA-256 deve conter exatamente 64 caracteres hexadecimais.');
      return;
    }

    setSaving(true);
    try {
      const { data: currentRow, error: readErr } = await supabase
        .from('accio_settings')
        .select('value')
        .eq('key', 'launcher_manifest')
        .single();

      if (readErr) throw readErr;

      const root = (currentRow?.value ?? {}) as Record<string, unknown>;
      const prevLauncher = (root.launcher ?? {}) as Record<string, unknown>;
      const nextNotes = releaseNotesText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

      const nextValue = {
        ...root,
        launcher: {
          ...prevLauncher,
          semver: semver.trim() || String(prevLauncher.semver || '0.0.10'),
          displayVersion: displayVersion.trim() || semver.trim() || String(prevLauncher.displayVersion || '0.0.10'),
          channel: channel.trim() || 'alpha',
          releaseTag: releaseTag.trim(),
          installerUrl: cleanUrl,
          installerSha256: cleanHash,
          releaseNotes: nextNotes,
        },
      };

      const { error: updateErr } = await supabase
        .from('accio_settings')
        .update({ value: nextValue })
        .eq('key', 'launcher_manifest');

      if (updateErr) throw updateErr;

      clearLauncherReleaseCache();
      void fetchLauncherRelease({ force: true });
      soundManager.playSparkle();
      setSuccess('Link de download do Launcher atualizado com sucesso no Supabase e ativo no site.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar configuração do launcher.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyHash = async () => {
    if (!installerSha256) return;
    try {
      await navigator.clipboard.writeText(installerSha256);
      setCopied(true);
      soundManager.playClick();
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center gap-2 text-xs text-[#ece7da]/70">
        <Loader2 className="h-4 w-4 animate-spin text-[var(--house-accent)]" />
        <span>Carregando configuração do Launcher...</span>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="p-4 sm:p-6 overflow-y-auto flex-1 flex flex-col space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#100303] border border-[var(--house-border)] p-4">
        <div>
          <h3 className="font-display text-base text-[#F5D276] flex items-center gap-2">
            <Download className="w-4 h-4 text-[#D89B35]" />
            <span>Launcher Oficial — Link de Download &amp; Upload</span>
          </h3>
          <p className="text-xs text-[#ece7da]/70 mt-0.5">
            Envie o instalador direto para o Supabase Storage (<code className="text-[#F5D276]">{LAUNCHER_BUCKET}</code>) ou altere a URL manualmente. Apenas o bloco <code className="text-[#F5D276]">launcher</code> é atualizado (preservando: {preservedSummary}).
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            soundManager.playClick();
            void loadCurrent();
          }}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-[#141010] border border-[var(--house-border)] text-xs text-[#ece7da] hover:border-[#D89B35] transition cursor-pointer shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Recarregar</span>
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3 border border-[#CF4A4A]/50 bg-[#2B080A] text-xs text-[#F2B8B1]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#CF4A4A]" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 p-3 border border-[#6e9e81]/60 bg-[#0d1d14] text-xs text-[#9de0b7]">
          <Check className="w-4 h-4 shrink-0 mt-0.5 text-[#6e9e81]" />
          <span>{success}</span>
        </div>
      )}

      <div className="bg-[#0A0808] border border-[var(--hair-soft)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#D89B35] block">
            Upload direto para Supabase Storage
          </span>
          <span className="text-xs text-[#ece7da]/65">
            Selecione o instalador (<code className="text-[#F5D276]">.exe</code>, <code className="text-[#F5D276]">.msi</code>, <code className="text-[#F5D276]">.zip</code> ou <code className="text-[#F5D276]">.sig</code>). O SHA-256 é calculado automaticamente no navegador.
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".exe,.msi,.zip,.sig"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFileUpload(f);
            }}
          />
          <button
            type="button"
            disabled={uploading || hashing}
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 bg-[#2B080A] hover:bg-[#471115] border border-[#D89B35] text-xs font-bold text-[#F5D276] flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
          >
            {(uploading || hashing) ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            <span>
              {hashing ? 'Calculando SHA-256' : uploading ? 'Enviando arquivo' : 'Enviar Instalador'}
            </span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#0A0808] border border-[var(--hair-soft)] p-4">
        <label className="sm:col-span-2 block">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5D276]/90 block mb-1">
            URL de Download (installerUrl)
          </span>
          <div className="flex gap-2">
            <input
              type="url"
              required
              value={installerUrl}
              onChange={(e) => setInstallerUrl(e.target.value)}
              placeholder="https://...supabase.co/storage/v1/object/public/launcher-updates/Accio_RP_Launcher_..."
              className="flex-1 bg-[#141010] border border-[var(--house-border)] px-3 py-2 text-xs text-[#ece7da] focus:border-[#D89B35] focus:outline-none"
            />
            {isValidHttpUrl(installerUrl) && (
              <a
                href={installerUrl.trim()}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 bg-[#141010] border border-[var(--house-border)] text-xs text-[#F5D276] hover:border-[#D89B35] flex items-center gap-1.5 shrink-0"
                title="Testar link de download"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Testar</span>
              </a>
            )}
          </div>
        </label>

        <label className="sm:col-span-2 block">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5D276]/90 block mb-1">
            SHA-256 do Instalador (64 hex)
          </span>
          <div className="flex gap-2">
            <input
              type="text"
              value={installerSha256}
              onChange={(e) => setInstallerSha256(e.target.value)}
              placeholder="4f2dc58fa267f72c6f4538ea6e5d8c12eea9d85af18a70309c1ce9ca5dba5207"
              className="flex-1 bg-[#141010] border border-[var(--house-border)] px-3 py-2 text-xs font-mono text-[#ece7da] focus:border-[#D89B35] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleCopyHash}
              disabled={!installerSha256}
              className="px-3 py-2 bg-[#141010] border border-[var(--house-border)] text-xs text-[#ece7da] hover:border-[#D89B35] flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-40"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#6e9e81]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copiado' : 'Copiar'}</span>
            </button>
          </div>
        </label>

        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5D276]/90 block mb-1">
            Versão Exibida (displayVersion)
          </span>
          <input
            type="text"
            value={displayVersion}
            onChange={(e) => setDisplayVersion(e.target.value)}
            placeholder="0.0.10.a"
            className="w-full bg-[#141010] border border-[var(--house-border)] px-3 py-2 text-xs text-[#ece7da] focus:border-[#D89B35] focus:outline-none"
          />
        </label>

        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5D276]/90 block mb-1">
            Semver
          </span>
          <input
            type="text"
            value={semver}
            onChange={(e) => setSemver(e.target.value)}
            placeholder="0.0.10"
            className="w-full bg-[#141010] border border-[var(--house-border)] px-3 py-2 text-xs text-[#ece7da] focus:border-[#D89B35] focus:outline-none"
          />
        </label>

        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5D276]/90 block mb-1">
            Canal (channel)
          </span>
          <input
            type="text"
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            placeholder="alpha"
            className="w-full bg-[#141010] border border-[var(--house-border)] px-3 py-2 text-xs text-[#ece7da] focus:border-[#D89B35] focus:outline-none"
          />
        </label>

        <label className="block">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5D276]/90 block mb-1">
            Release Tag
          </span>
          <input
            type="text"
            value={releaseTag}
            onChange={(e) => setReleaseTag(e.target.value)}
            placeholder="launcher-v0.0.10.a"
            className="w-full bg-[#141010] border border-[var(--house-border)] px-3 py-2 text-xs text-[#ece7da] focus:border-[#D89B35] focus:outline-none"
          />
        </label>

        <label className="sm:col-span-2 block">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#F5D276]/90 block mb-1">
            Notas da Versão (1 linha por item)
          </span>
          <textarea
            rows={4}
            value={releaseNotesText}
            onChange={(e) => setReleaseNotesText(e.target.value)}
            className="w-full bg-[#141010] border border-[var(--house-border)] px-3 py-2 text-xs text-[#ece7da] focus:border-[#D89B35] focus:outline-none"
          />
        </label>
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="submit"
          disabled={saving || uploading || hashing}
          className="px-5 py-2.5 bg-[#D89B35] hover:bg-[#F5D276] text-[#0A0808] text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
          <span>{saving ? 'Salvando' : 'Salvar Launcher'}</span>
        </button>
      </div>
    </form>
  );
};

export default LauncherAdminPanel;
