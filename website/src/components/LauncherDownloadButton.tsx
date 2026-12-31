import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, Download, ShieldCheck, X } from 'lucide-react';
import { fetchLauncherRelease, LauncherReleaseInfo } from '../lib/launcher';

interface LauncherDownloadButtonProps {
  variant?: 'hero' | 'navbar';
  className?: string;
}

function formatChannelLabel(channel: string): string {
  switch (channel.toLowerCase()) {
    case 'stable':
      return 'Estável';
    case 'beta':
      return 'Beta';
    case 'rc':
      return 'Candidata';
    default:
      return 'Alfa';
  }
}

export const LauncherDownloadButton: React.FC<LauncherDownloadButtonProps> = ({
  variant = 'hero',
  className = '',
}) => {
  const [release, setRelease] = useState<LauncherReleaseInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOpen, setIsOpen] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    let mounted = true;
    fetchLauncherRelease()
      .then((info) => {
        if (mounted) setRelease(info);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const handleCopySha256 = async () => {
    if (!release?.installerSha256) return;
    try {
      await navigator.clipboard.writeText(release.installerSha256);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = release.installerSha256;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedHash(true);
      window.setTimeout(() => setCopiedHash(false), 2000);
    }
  };

  const versionLabel = release?.displayVersion || 'v0.0.10.a';
  const canDownload = Boolean(release?.hasValidUrl && release?.installerUrl);
  const channelLabel = formatChannelLabel(release?.channel || 'alpha');

  const detailsPanel = isOpen ? (
    <div
      id={panelId}
      role="dialog"
      aria-label="Detalhes do Launcher ACCIO"
      className={`z-50 border border-[#D89B35]/55 bg-[#0F0B0B] text-left shadow-[0_24px_60px_rgba(0,0,0,0.85)] ${
        variant === 'navbar'
          ? 'fixed sm:absolute right-3 sm:right-0 top-16 sm:top-full sm:mt-2 w-[min(22rem,calc(100vw-1.5rem))]'
          : 'absolute left-1/2 -translate-x-1/2 top-full mt-3 w-[min(24rem,calc(100vw-2rem))]'
      }`}
    >
      {/* Topo bordô diegético */}
      <div className="flex items-start justify-between gap-3 border-b border-[#D89B35]/30 bg-[#2B080A] px-4 py-3">
        <div>
          <p className="font-display text-[10px] uppercase tracking-[0.2em] text-[#D89B35]">
            Instalador Oficial
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="font-display text-sm font-bold text-[#F5D276]">
              ACCIO Launcher
            </span>
            <span className="border border-[#D89B35]/50 bg-[#0A0808] px-1.5 py-0.5 font-mono text-[10px] text-[#F5D276]">
              {versionLabel}
            </span>
            <span className="border border-white/15 bg-[#141010] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#c2b6aa]">
              {channelLabel}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="p-1 text-[#c2b6aa] hover:text-[#F5D276] transition cursor-pointer"
          aria-label="Fechar detalhes do launcher"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Corpo com progressive disclosure */}
      <div className="space-y-3.5 p-4">
        {release?.releaseNotes ? (
          <div>
            <p className="font-display text-[10px] uppercase tracking-[0.16em] text-[#D89B35] mb-1.5">
              Notas da Versão
            </p>
            <p className="text-xs leading-relaxed text-[#d7cec3] whitespace-pre-line break-words max-h-36 overflow-y-auto pr-1 border border-[#D89B35]/20 bg-[#141010] p-2.5">
              {release.releaseNotes}
            </p>
          </div>
        ) : (
          <p className="text-xs leading-relaxed text-[#c2b6aa]">
            Cliente oficial para Windows com sincronização automática de pacotes e verificação de integridade.
          </p>
        )}

        {release?.hasValidSha256 && release.installerSha256 && (
          <div className="border border-[#D89B35]/25 bg-[#141010] p-2.5">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-[0.14em] text-[#D89B35]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#7fd29a]" />
                Integridade SHA-256
              </span>
              <button
                type="button"
                onClick={handleCopySha256}
                className="inline-flex items-center gap-1 border border-[#D89B35]/40 bg-[#1D1515] px-2 py-0.5 font-mono text-[10px] text-[#F5D276] hover:border-[#F5D276] transition cursor-pointer"
                aria-label="Copiar hash SHA-256"
              >
                {copiedHash ? (
                  <>
                    <Check className="h-3 w-3 text-[#7fd29a]" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>
            <code className="block font-mono text-[10px] leading-snug text-[#c2b6aa] break-all select-all">
              {release.installerSha256}
            </code>
          </div>
        )}

        <div className="pt-0.5 flex flex-wrap items-center justify-between gap-2">
          {canDownload && release?.installerUrl ? (
            <a
              href={release.installerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary w-full text-center"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span>Baixar Instalador ({versionLabel})</span>
            </a>
          ) : (
            <span className="w-full border border-[#D89B35]/25 bg-[#141010] px-3 py-2 text-center font-display text-[11px] uppercase tracking-[0.12em] text-[#96877a]">
              {loading ? 'Consultando versão…' : 'Download disponível em breve'}
            </span>
          )}
        </div>
      </div>
    </div>
  ) : null;

  if (variant === 'navbar') {
    return (
      <div ref={containerRef} className={`relative shrink-0 ${className}`}>
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          aria-controls={panelId}
          aria-label={`Launcher ${versionLabel}`}
          className="inline-flex items-center gap-1.5 min-h-[2.25rem] px-2.5 border border-[#D89B35]/55 bg-[#2B080A] hover:border-[#F5D276] hover:bg-[#3A0C0F] text-[#F5D276] font-display text-[10.5px] font-semibold uppercase tracking-[0.12em] transition cursor-pointer whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5 text-[#D89B35] shrink-0" />
          <span>Launcher</span>
          <span
            className={`hidden 2xl:inline border border-[#D89B35]/40 bg-[#0A0808] px-1 py-0.5 font-mono text-[9px] text-[#F5D276] ${
              canDownload ? 'opacity-100' : 'opacity-65'
            }`}
          >
            {versionLabel}
          </span>
        </button>
        {detailsPanel}
      </div>
    );
  }

  return (
    <div ref={containerRef} className={`relative inline-flex items-stretch ${className}`}>
      {canDownload && release?.installerUrl ? (
        <a
          href={release.installerUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 border border-[#D89B35]/70 bg-[#2B080A] hover:bg-[#3E0D10] hover:border-[#F5D276] px-4 py-2.5 font-display text-xs font-semibold uppercase tracking-[0.14em] text-[#F5D276] transition whitespace-nowrap"
        >
          <Download className="h-4 w-4 text-[#D89B35] shrink-0" />
          <span>Baixar Launcher</span>
          <span className="border border-[#D89B35]/50 bg-[#0A0808] px-1.5 py-0.5 font-mono text-[10px] text-[#F5D276]">
            {versionLabel}
          </span>
        </a>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="inline-flex items-center justify-center gap-2 border border-[#D89B35]/45 bg-[#2B080A]/80 hover:border-[#F5D276] px-4 py-2.5 font-display text-xs font-semibold uppercase tracking-[0.14em] text-[#e7dccb] transition cursor-pointer whitespace-nowrap"
        >
          <Download className="h-4 w-4 text-[#D89B35] shrink-0" />
          <span>{loading ? 'Launcher…' : 'Baixar Launcher'}</span>
          <span className="border border-[#D89B35]/40 bg-[#0A0808] px-1.5 py-0.5 font-mono text-[10px] text-[#F5D276]">
            {versionLabel}
          </span>
        </button>
      )}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label="Ver notas da versão e SHA-256 do launcher"
        title="Notas da versão e verificação SHA-256"
        className="inline-flex items-center justify-center border border-l-0 border-[#D89B35]/55 bg-[#141010] hover:bg-[#2B080A] hover:border-[#F5D276] px-2.5 text-[#D89B35] hover:text-[#F5D276] transition cursor-pointer"
      >
        <ChevronDown
          className={`h-4 w-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>
      {detailsPanel}
    </div>
  );
};
