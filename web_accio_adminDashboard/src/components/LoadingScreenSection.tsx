import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Film,
  Info,
  Link2,
  Music,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ArcaneFrame } from './ArcaneOrnaments';
import { dashboardApi } from '../lib/api';
import type { LoadingScreenConfig, LoadingVideoItem, StaffUser } from '../types';

interface LoadingScreenSectionProps {
  token: string;
  user: StaffUser;
  onNotify: (type: 'ok' | 'error', message: string) => void;
}

const MAX_VIDEO_BYTES = 250 * 1024 * 1024;
const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);
const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;

function extractYoutubeIdClient(rawUrl: string): { id: string | null; isYoutubeDomain: boolean } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { id: null, isYoutubeDomain: false };

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (/^(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return { id: null, isYoutubeDomain: false };
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return { id: null, isYoutubeDomain: false };
  }

  const host = parsed.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return { id: null, isYoutubeDomain: false };

  const segments = parsed.pathname.split('/').filter(Boolean);
  let id = '';
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    id = segments[0] || '';
  } else if (parsed.pathname === '/watch') {
    id = parsed.searchParams.get('v') || '';
  } else if (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'v' || segments[0] === 'live') {
    id = segments[1] || '';
  } else if (parsed.searchParams.has('v')) {
    id = parsed.searchParams.get('v') || '';
  }

  id = id.trim();
  return { id: YOUTUBE_ID_RE.test(id) ? id : null, isYoutubeDomain: true };
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function ToggleRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!checked)}
      aria-pressed={checked}
      className={`w-full text-left border px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
        checked
          ? 'border-[#D89B35]/60 bg-[#2B080A]/60 text-[#F5D276]'
          : 'border-[#D89B35]/20 bg-[#0f0b0b] text-[#c2b6aa]'
      } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:border-[#D89B35]/75'}`}
    >
      <div className="min-w-0">
        <div className="text-xs font-semibold text-[#f3ede2]">{label}</div>
        <div className="text-[11px] text-[#96877a] leading-snug mt-0.5">{description}</div>
      </div>
      <span
        className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full border transition-colors ${
          checked
            ? 'border-[#F5D276]/80 bg-[#D89B35]'
            : 'border-[#D89B35]/30 bg-[#1D1515]'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
            checked ? 'translate-x-5 bg-[#0A0808]' : 'translate-x-0.5 bg-[#96877a]'
          }`}
        />
      </span>
    </button>
  );
}

const EMPTY_CONFIG: LoadingScreenConfig = {
  enabled: true,
  title: 'ACCIO RP',
  subtitle: 'Sincronizando Hogwarts...',
  videoUrl: '',
  audioUrl: '',
  posterUrl: '',
  audioVolume: 0.45,
  loop: true,
  muted: false,
  autoPlay: true,
  tipText: '',
  websiteNoticeTitle: '',
  websiteNoticeBody: '',
  btn1Label: '',
  btn1Url: '',
  btn2Label: '',
  btn2Url: '',
  btn3Label: '',
  btn3Url: '',
  minDisplayMs: 1200,
  fadeOutMs: 550,
};

export function LoadingScreenSection({ token, user, onNotify }: LoadingScreenSectionProps) {
  const canWrite = Boolean(user.canWrite);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [deletingFile, setDeletingFile] = useState<string | null>(null);

  const [savedConfig, setSavedConfig] = useState<LoadingScreenConfig>(EMPTY_CONFIG);
  const [draft, setDraft] = useState<LoadingScreenConfig>(EMPTY_CONFIG);
  const [videos, setVideos] = useState<LoadingVideoItem[]>([]);
  const [hotReloadSeconds, setHotReloadSeconds] = useState(5);
  const [overrideExists, setOverrideExists] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [overrideFile, setOverrideFile] = useState('viccs-loading.json');

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const data = await dashboardApi.getLoadingConfig(token);
      setSavedConfig(data.config);
      setDraft(data.config);
      setVideos(data.videos || []);
      setHotReloadSeconds(data.hotReloadSeconds || 5);
      setOverrideExists(Boolean(data.overrideExists));
      setUpdatedAt(data.updatedAt || null);
      setOverrideFile(data.overrideFile || 'viccs-loading.json');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao carregar configuração da tela de carregamento.');
    } finally {
      setLoading(false);
    }
  }, [token, onNotify]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const audioAnalysis = useMemo(() => {
    const raw = String(draft.audioUrl || '').trim();
    if (!raw) return { status: 'empty' as const, id: null as string | null, message: '' };
    const yt = extractYoutubeIdClient(raw);
    if (yt.id) {
      return { status: 'youtube' as const, id: yt.id, message: `YouTube ID: ${yt.id}` };
    }
    if (yt.isYoutubeDomain) {
      return {
        status: 'error' as const,
        id: null,
        message: 'Link do YouTube inválido. Use watch?v=..., youtu.be/..., /embed/..., /shorts/... ou music.youtube.com.',
      };
    }
    const lower = raw.toLowerCase();
    if (lower.startsWith('fw://') || lower.startsWith('https://') || lower.startsWith('http://')) {
      const pathOnly = lower.split('?')[0].split('#')[0];
      const isDirectAudio = /\.(mp3|ogg|wav)$/.test(pathOnly);
      return {
        status: 'direct' as const,
        id: null,
        message: isDirectAudio ? 'Áudio direto reconhecido (.mp3 / .ogg / .wav).' : 'URL de áudio externa válida.',
      };
    }
    return {
      status: 'error' as const,
      id: null,
      message: 'Informe um link do YouTube válido ou uma URL https://, http:// ou fw://.',
    };
  }, [draft.audioUrl]);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(savedConfig),
    [draft, savedConfig],
  );

  const updateField = <K extends keyof LoadingScreenConfig>(key: K, value: LoadingScreenConfig[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    if (!canWrite) return;
    if (audioAnalysis.status === 'error') {
      onNotify('error', audioAnalysis.message);
      return;
    }
    setSaving(true);
    try {
      const payload: Partial<LoadingScreenConfig> = {
        enabled: Boolean(draft.enabled),
        title: draft.title.trim(),
        subtitle: draft.subtitle.trim(),
        videoUrl: draft.videoUrl.trim(),
        audioUrl: draft.audioUrl.trim(),
        posterUrl: draft.posterUrl.trim(),
        audioVolume: Number(draft.audioVolume),
        loop: Boolean(draft.loop),
        muted: Boolean(draft.muted),
        autoPlay: Boolean(draft.autoPlay),
        tipText: draft.tipText.trim(),
        websiteNoticeTitle: draft.websiteNoticeTitle.trim(),
        websiteNoticeBody: draft.websiteNoticeBody.trim(),
        btn1Label: draft.btn1Label.trim(),
        btn1Url: draft.btn1Url.trim(),
        btn2Label: draft.btn2Label.trim(),
        btn2Url: draft.btn2Url.trim(),
        btn3Label: draft.btn3Label.trim(),
        btn3Url: draft.btn3Url.trim(),
        minDisplayMs: Math.round(Number(draft.minDisplayMs)),
        fadeOutMs: Math.round(Number(draft.fadeOutMs)),
      };
      const res = await dashboardApi.updateLoadingConfig(token, payload);
      setSavedConfig(res.config);
      setDraft(res.config);
      setVideos(res.videos || []);
      setOverrideExists(Boolean(res.overrideExists));
      setUpdatedAt(res.updatedAt || null);
      onNotify('ok', `Tela de carregamento salva! Hot-reload aplicado em até ${res.hotReloadSeconds}s.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Erro ao salvar tela de carregamento.');
    } finally {
      setSaving(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !canWrite) return;

    setUploadError(null);
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.mp4') && !lowerName.endsWith('.webm')) {
      setUploadError('Formato inválido. Envie apenas arquivos .mp4 ou .webm.');
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setUploadError('Arquivo excede o limite máximo de 250 MB.');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    try {
      const res = await dashboardApi.uploadLoadingVideo(token, file, (pct) => {
        setUploadProgress(pct);
      });
      setVideos(res.videos || []);
      setUploadProgress(100);
      onNotify('ok', `Vídeo enviado: ${res.video.filename} (${formatBytes(res.video.sizeBytes)}).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao enviar vídeo.';
      setUploadError(msg);
      onNotify('error', msg);
    } finally {
      setUploading(false);
    }
  };

  const handleUseVideo = (video: LoadingVideoItem) => {
    if (!canWrite) return;
    updateField('videoUrl', video.url);
    onNotify('ok', `Vídeo selecionado no rascunho: ${video.filename}. Clique em Salvar para aplicar.`);
  };

  const handleDeleteVideo = async (video: LoadingVideoItem) => {
    if (!canWrite) return;
    setDeletingFile(video.filename);
    try {
      const res = await dashboardApi.deleteLoadingVideo(token, video.filename);
      setVideos(res.videos || []);
      onNotify('ok', `Vídeo excluído: ${video.filename}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao excluir vídeo.');
    } finally {
      setDeletingFile(null);
    }
  };

  const inputClass =
    'w-full bg-[#0A0808] border border-[#D89B35]/30 focus:border-[#F5D276] px-3 py-2 text-xs text-[#f3ede2] placeholder-[#6e6157] outline-none disabled:opacity-60 disabled:cursor-not-allowed';
  const labelClass = 'block text-[10px] font-display font-bold uppercase tracking-[0.14em] text-[#D89B35] mb-1.5';

  return (
    <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-5 max-w-[1520px] w-full mx-auto panel-enter">
      {/* Cabeçalho */}
      <ArcaneFrame className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="eyebrow text-[10px]">Mídia & Imersão</span>
              <span className="text-[#96877a]">·</span>
              <span className="font-mono-num text-[11px] text-[#c2b6aa]">{overrideFile}</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-display uppercase tracking-[0.1em] border border-emerald-400/40 bg-emerald-950/40 text-emerald-200">
                Hot-reload {hotReloadSeconds}s
              </span>
              {!canWrite && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-display uppercase tracking-[0.1em] border border-[#D89B35]/40 bg-[#2B080A] text-[#F5D276]">
                  Somente leitura (mod)
                </span>
              )}
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F5D276] tracking-[0.06em] flex items-center gap-2.5">
              <Film className="h-6 w-6 text-[#D89B35] shrink-0" />
              Tela de Carregamento
            </h2>
            <p className="font-serif-editorial text-base text-[#c2b6aa] mt-1">
              Gerencie o vídeo de fundo (.mp4 / .webm), áudio do YouTube ou direto, textos, botões e transições de entrada no servidor.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void fetchAll()}
              disabled={loading || saving}
              className="btn-secondary text-[10px] py-2 px-3"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Recarregar
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={!canWrite || saving || loading || audioAnalysis.status === 'error'}
              className="btn-primary text-[10px] py-2 px-4"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? 'Salvando…' : isDirty ? 'Salvar alterações' : 'Salvar'}
            </button>
          </div>
        </div>

        <div className="mt-4 pt-3 border-t border-[#D89B35]/18 flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] text-[#c2b6aa]">
          <span>
            Status do override:{' '}
            <strong className={overrideExists ? 'text-[#F5D276]' : 'text-[#96877a]'}>
              {overrideExists ? 'Ativo' : 'Usando default.json'}
            </strong>
          </span>
          <span>
            Última gravação:{' '}
            <strong className="font-mono-num text-[#f3ede2]">{formatDate(updatedAt)}</strong>
          </span>
          <span>
            Vídeos no servidor:{' '}
            <strong className="font-mono-num text-[#f3ede2]">{videos.length}</strong>
          </span>
          {isDirty && (
            <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
              <AlertTriangle className="h-3.5 w-3.5" />
              Existem alterações não salvas
            </span>
          )}
        </div>
      </ArcaneFrame>

      {loading ? (
        <ArcaneFrame className="p-10 text-center text-sm text-[#c2b6aa]">
          Carregando configurações da tela de carregamento…
        </ArcaneFrame>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Coluna Esquerda: Vídeo + Áudio */}
          <div className="xl:col-span-7 space-y-5 min-w-0">
            {/* Upload e biblioteca de vídeos */}
            <ArcaneFrame className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#F5D276] flex items-center gap-2">
                    <Film className="h-4 w-4 text-[#D89B35]" />
                    Vídeo de Fundo (.mp4 / .webm)
                  </h3>
                  <p className="text-xs text-[#96877a] mt-0.5">
                    Envie um vídeo local (máx. 250 MB) ou informe uma URL <code className="font-mono-num text-[#c2b6aa]">fw://</code> ou HTTPS.
                  </p>
                </div>

                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".mp4,.webm,video/mp4,video/webm"
                    onChange={(e) => void handleFileChange(e)}
                    className="hidden"
                    disabled={!canWrite || uploading}
                  />
                  <button
                    type="button"
                    disabled={!canWrite || uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-secondary text-[10px] py-2 px-3 border-[#D89B35]/60 text-[#F5D276]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    {uploading ? `Enviando ${uploadProgress}%…` : 'Enviar vídeo'}
                  </button>
                </div>
              </div>

              {/* Aviso .fwpak */}
              <div className="border border-amber-400/45 bg-[#2B080A]/75 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-100">
                <Info className="h-4 w-4 text-[#F5D276] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Aviso importante:</strong> novos arquivos <code className="font-mono-num text-[#F5D276]">.mp4</code> /{' '}
                  <code className="font-mono-num text-[#F5D276]">.webm</code> enviados para{' '}
                  <code className="font-mono-num text-[#F5D276]">ui/assets/videos/</code> exigem{' '}
                  <strong>restart do servidor</strong> para entrar no pacote <code className="font-mono-num text-[#F5D276]">.fwpak</code>{' '}
                  enviado aos jogadores.
                </p>
              </div>

              {uploading && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-[#F5D276]">
                    <span>Enviando vídeo via streaming…</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="h-2 w-full bg-[#0A0808] border border-[#D89B35]/30 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#9E4F1C] via-[#D89B35] to-[#F5D276] transition-all duration-150"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {uploadError && (
                <div className="border border-red-400/50 bg-red-950/45 px-3 py-2 text-xs text-red-200 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div>
                <label htmlFor="loading-video-url" className={labelClass}>
                  URL do vídeo ativo
                </label>
                <input
                  id="loading-video-url"
                  type="text"
                  value={draft.videoUrl}
                  disabled={!canWrite}
                  onChange={(e) => updateField('videoUrl', e.target.value)}
                  placeholder="fw://resources/viccs-loading/ui/assets/videos/intro.mp4 ou https://..."
                  className={`${inputClass} font-mono-num`}
                />
              </div>

              <div>
                <label htmlFor="loading-poster-url" className={labelClass}>
                  Imagem de fallback (posterUrl — opcional)
                </label>
                <input
                  id="loading-poster-url"
                  type="text"
                  value={draft.posterUrl}
                  disabled={!canWrite}
                  onChange={(e) => updateField('posterUrl', e.target.value)}
                  placeholder="fw://resources/viccs-loading/ui/assets/poster.jpg ou https://..."
                  className={`${inputClass} font-mono-num`}
                />
              </div>

              {/* Lista de vídeos salvos */}
              <div className="pt-1 space-y-2">
                <div className="text-[10px] font-display font-bold uppercase tracking-[0.14em] text-[#c2b6aa]">
                  Vídeos salvos em ui/assets/videos/ ({videos.length})
                </div>
                {videos.length === 0 ? (
                  <div className="border border-[#D89B35]/20 bg-[#0f0b0b] px-4 py-5 text-center text-xs text-[#96877a]">
                    Nenhum arquivo <code className="font-mono-num">.mp4</code> ou <code className="font-mono-num">.webm</code> salvo ainda.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {videos.map((video) => {
                      const selectedInDraft = draft.videoUrl.trim() === video.url;
                      return (
                        <div
                          key={video.filename}
                          className={`border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 ${
                            selectedInDraft
                              ? 'border-[#F5D276]/70 bg-[#2B080A]/65'
                              : 'border-[#D89B35]/22 bg-[#0f0b0b]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono-num text-xs font-semibold text-[#f3ede2] break-all">
                                {video.filename}
                              </span>
                              {video.isActive && (
                                <span className="px-1.5 py-0.5 text-[10px] font-mono-num border border-emerald-400/50 bg-emerald-950/60 text-emerald-200">
                                  Ativo
                                </span>
                              )}
                              {selectedInDraft && !video.isActive && (
                                <span className="px-1.5 py-0.5 text-[10px] font-mono-num border border-[#F5D276]/50 bg-[#2B080A] text-[#F5D276]">
                                  No rascunho
                                </span>
                              )}
                            </div>
                            <div className="font-mono-num text-[10px] text-[#96877a] mt-0.5">
                              {formatBytes(video.sizeBytes)} · {formatDate(video.modifiedAt)}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={!canWrite || selectedInDraft}
                              onClick={() => handleUseVideo(video)}
                              className="btn-secondary text-[10px] py-1.5 px-2.5"
                            >
                              {selectedInDraft ? 'Selecionado' : 'Usar este vídeo'}
                            </button>
                            <button
                              type="button"
                              disabled={!canWrite || deletingFile === video.filename}
                              onClick={() => void handleDeleteVideo(video)}
                              className="inline-flex items-center gap-1 border border-red-400/40 bg-red-950/40 hover:bg-red-900/60 text-red-200 px-2.5 py-1.5 text-[10px] font-display font-bold uppercase tracking-[0.1em] transition-colors disabled:opacity-45 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                              {deletingFile === video.filename ? 'Excluindo…' : 'Excluir'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </ArcaneFrame>

            {/* Áudio do YouTube + Controles de Reprodução */}
            <ArcaneFrame className="p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#F5D276] flex items-center gap-2">
                  <Music className="h-4 w-4 text-[#D89B35]" />
                  Áudio Ambiente (YouTube ou Direto)
                </h3>
                <p className="text-xs text-[#96877a] mt-0.5">
                  Cole qualquer link do YouTube (<code className="font-mono-num text-[#c2b6aa]">watch?v=</code>,{' '}
                  <code className="font-mono-num text-[#c2b6aa]">youtu.be</code>,{' '}
                  <code className="font-mono-num text-[#c2b6aa]">embed</code>,{' '}
                  <code className="font-mono-num text-[#c2b6aa]">shorts</code> ou{' '}
                  <code className="font-mono-num text-[#c2b6aa]">music.youtube.com</code>) ou uma URL direta{' '}
                  <code className="font-mono-num text-[#c2b6aa]">.mp3/.ogg/.wav</code>.
                </p>
              </div>

              <div>
                <label htmlFor="loading-audio-url" className={labelClass}>
                  Áudio do YouTube / URL de áudio
                </label>
                <input
                  id="loading-audio-url"
                  type="text"
                  value={draft.audioUrl}
                  disabled={!canWrite}
                  onChange={(e) => updateField('audioUrl', e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... ou fw://resources/viccs-loading/ui/assets/tema.mp3"
                  className={`${inputClass} font-mono-num ${
                    audioAnalysis.status === 'error' ? 'border-red-400/70 focus:border-red-300' : ''
                  }`}
                />

                {audioAnalysis.status === 'youtube' && (
                  <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 border border-emerald-400/55 bg-emerald-950/60 text-emerald-200 text-xs font-mono-num">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{audioAnalysis.message}</span>
                  </div>
                )}
                {audioAnalysis.status === 'direct' && (
                  <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#D89B35]/45 bg-[#2B080A]/60 text-[#F5D276] text-xs">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{audioAnalysis.message}</span>
                  </div>
                )}
                {audioAnalysis.status === 'error' && (
                  <div className="mt-2 flex items-start gap-1.5 text-xs text-red-300">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                    <span>{audioAnalysis.message}</span>
                  </div>
                )}
              </div>

              {/* Volume */}
              <div className="border border-[#D89B35]/20 bg-[#0f0b0b] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="loading-volume" className="text-xs font-semibold text-[#f3ede2] flex items-center gap-2">
                    {draft.muted || draft.audioVolume <= 0 ? (
                      <VolumeX className="h-4 w-4 text-[#96877a]" />
                    ) : (
                      <Volume2 className="h-4 w-4 text-[#D89B35]" />
                    )}
                    Volume padrão
                  </label>
                  <span className="font-mono-num text-xs font-bold text-[#F5D276]">
                    {Math.round(Number(draft.audioVolume) * 100)}%
                  </span>
                </div>
                <input
                  id="loading-volume"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={Number(draft.audioVolume)}
                  disabled={!canWrite}
                  onChange={(e) => updateField('audioVolume', Number(e.target.value))}
                  className="accio-range"
                />
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <ToggleRow
                  label="Tela ativa"
                  description="Exibe a tela ao conectar."
                  checked={Boolean(draft.enabled)}
                  disabled={!canWrite}
                  onChange={(v) => updateField('enabled', v)}
                />
                <ToggleRow
                  label="Autoplay"
                  description="Inicia vídeo e áudio automaticamente."
                  checked={Boolean(draft.autoPlay)}
                  disabled={!canWrite}
                  onChange={(v) => updateField('autoPlay', v)}
                />
                <ToggleRow
                  label="Loop"
                  description="Repete a mídia continuamente."
                  checked={Boolean(draft.loop)}
                  disabled={!canWrite}
                  onChange={(v) => updateField('loop', v)}
                />
                <ToggleRow
                  label="Silenciar"
                  description="Começa sem som até o jogador ativar."
                  checked={Boolean(draft.muted)}
                  disabled={!canWrite}
                  onChange={(v) => updateField('muted', v)}
                />
              </div>
            </ArcaneFrame>
          </div>

          {/* Coluna Direita: Textos, Botões e Transição */}
          <div className="xl:col-span-5 space-y-5 min-w-0">
            <ArcaneFrame className="p-5 space-y-3.5">
              <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#F5D276]">
                Textos da Tela
              </h3>

              <div>
                <label htmlFor="loading-title" className={labelClass}>Título principal</label>
                <input
                  id="loading-title"
                  type="text"
                  maxLength={64}
                  value={draft.title}
                  disabled={!canWrite}
                  onChange={(e) => updateField('title', e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="loading-subtitle" className={labelClass}>Subtítulo</label>
                <input
                  id="loading-subtitle"
                  type="text"
                  maxLength={120}
                  value={draft.subtitle}
                  disabled={!canWrite}
                  onChange={(e) => updateField('subtitle', e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="loading-tip" className={labelClass}>Dica (tipText)</label>
                <input
                  id="loading-tip"
                  type="text"
                  maxLength={180}
                  value={draft.tipText}
                  disabled={!canWrite}
                  onChange={(e) => updateField('tipText', e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="loading-notice-title" className={labelClass}>Título do aviso de acesso</label>
                <input
                  id="loading-notice-title"
                  type="text"
                  maxLength={80}
                  value={draft.websiteNoticeTitle}
                  disabled={!canWrite}
                  onChange={(e) => updateField('websiteNoticeTitle', e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="loading-notice-body" className={labelClass}>Texto do aviso de acesso</label>
                <textarea
                  id="loading-notice-body"
                  rows={3}
                  maxLength={240}
                  value={draft.websiteNoticeBody}
                  disabled={!canWrite}
                  onChange={(e) => updateField('websiteNoticeBody', e.target.value)}
                  className={`${inputClass} resize-y`}
                />
              </div>
            </ArcaneFrame>

            <ArcaneFrame className="p-5 space-y-3.5">
              <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#F5D276] flex items-center gap-2">
                <Link2 className="h-4 w-4 text-[#D89B35]" />
                Botões Clicáveis (3)
              </h3>

              {([1, 2, 3] as const).map((idx) => {
                const labelKey = `btn${idx}Label` as 'btn1Label' | 'btn2Label' | 'btn3Label';
                const urlKey = `btn${idx}Url` as 'btn1Url' | 'btn2Url' | 'btn3Url';
                return (
                  <div key={idx} className="border border-[#D89B35]/20 bg-[#0f0b0b] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-display font-bold uppercase tracking-[0.14em] text-[#c2b6aa]">
                        Botão {idx}
                      </span>
                      {draft[urlKey] && /^https?:\/\//i.test(draft[urlKey]) && (
                        <a
                          href={draft[urlKey]}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] text-[#D89B35] hover:text-[#F5D276]"
                        >
                          <ExternalLink className="h-3 w-3" />
                          Abrir
                        </a>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          maxLength={40}
                          value={draft[labelKey]}
                          disabled={!canWrite}
                          onChange={(e) => updateField(labelKey, e.target.value)}
                          placeholder="Rótulo"
                          aria-label={`Botão ${idx} rótulo`}
                          className={inputClass}
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <input
                          type="text"
                          maxLength={512}
                          value={draft[urlKey]}
                          disabled={!canWrite}
                          onChange={(e) => updateField(urlKey, e.target.value)}
                          placeholder="https://..."
                          aria-label={`Botão ${idx} URL`}
                          className={`${inputClass} font-mono-num`}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </ArcaneFrame>

            <ArcaneFrame className="p-5 space-y-3.5">
              <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#F5D276]">
                Tempos de Transição
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="loading-min-display" className={labelClass}>
                    Exibição mínima (ms)
                  </label>
                  <input
                    id="loading-min-display"
                    type="number"
                    min={0}
                    max={15000}
                    step={100}
                    value={draft.minDisplayMs}
                    disabled={!canWrite}
                    onChange={(e) => updateField('minDisplayMs', Number(e.target.value))}
                    className={`${inputClass} font-mono-num`}
                  />
                  <span className="text-[10px] text-[#96877a] mt-1 block">0 a 15000 ms</span>
                </div>
                <div>
                  <label htmlFor="loading-fade-out" className={labelClass}>
                    Fade-out (ms)
                  </label>
                  <input
                    id="loading-fade-out"
                    type="number"
                    min={150}
                    max={2000}
                    step={50}
                    value={draft.fadeOutMs}
                    disabled={!canWrite}
                    onChange={(e) => updateField('fadeOutMs', Number(e.target.value))}
                    className={`${inputClass} font-mono-num`}
                  />
                  <span className="text-[10px] text-[#96877a] mt-1 block">150 a 2000 ms</span>
                </div>
              </div>
            </ArcaneFrame>
          </div>
        </div>
      )}
    </main>
  );
}
