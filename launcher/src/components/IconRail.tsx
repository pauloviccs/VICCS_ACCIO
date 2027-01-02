import React from 'react';
import {
  Home,
  Newspaper,
  Gem,
  Layers,
  Settings,
  FileText,
  type LucideIcon,
} from 'lucide-react';
import { soundFx } from '../lib/sound';

export type RailSectionId = 'home' | 'news' | 'crystals' | 'mods' | 'settings' | 'logs';

export interface IconRailProps {
  activeId: RailSectionId;
  onSelect: (id: RailSectionId) => void;
  modsPendingCount?: number;
  hasUnreadNews?: boolean;
  hasUpdate?: boolean;
  onGoHome?: () => void;
}

interface RailItemDef {
  id: RailSectionId;
  label: string;
  Icon: LucideIcon;
}

const PRIMARY_ITEMS: RailItemDef[] = [
  { id: 'home', label: 'Início', Icon: Home },
  { id: 'news', label: 'Notícias', Icon: Newspaper },
  { id: 'crystals', label: 'Cristais', Icon: Gem },
  { id: 'mods', label: 'Mods & Sincronia', Icon: Layers },
];

const UTILITY_ITEMS: RailItemDef[] = [
  { id: 'settings', label: 'Configurações', Icon: Settings },
  { id: 'logs', label: 'Enviar log de diagnóstico', Icon: FileText },
];

export const IconRail: React.FC<IconRailProps> = ({
  activeId,
  onSelect,
  modsPendingCount = 0,
  hasUnreadNews = false,
  hasUpdate = false,
  onGoHome,
}) => {
  const handleHomeClick = () => {
    soundFx.playClick();
    if (onGoHome) {
      onGoHome();
    } else {
      onSelect('home');
    }
  };

  const renderItem = ({ id, label, Icon }: RailItemDef) => {
    const isActive = activeId === id;
    const showModsBadge = id === 'mods' && modsPendingCount > 0;
    const showNewsDot = id === 'news' && hasUnreadNews;
    const showUpdateDot = id === 'settings' && hasUpdate;

    const ariaLabel = showModsBadge
      ? `${label} (${modsPendingCount} pendente${modsPendingCount === 1 ? '' : 's'})`
      : showNewsDot
        ? `${label} (novas publicações)`
        : showUpdateDot
          ? `${label} (atualização disponível)`
          : label;

    const formattedBadge = modsPendingCount > 99 ? '99+' : String(modsPendingCount);

    return (
      <div key={id} className="group relative flex w-full items-center justify-center">
        {isActive && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-[#D89B35]"
          />
        )}

        <button
          type="button"
          title={label}
          aria-label={ariaLabel}
          aria-current={isActive ? 'page' : undefined}
          onMouseEnter={() => soundFx.playHover()}
          onClick={() => {
            soundFx.playClick();
            onSelect(id);
          }}
          className={`relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D89B35]/75 focus-visible:ring-offset-1 focus-visible:ring-offset-[#110708] motion-reduce:transition-none ${
            isActive
              ? 'border-[#D89B35]/35 bg-[#2B080A]/80 text-[#F5D276]'
              : 'border-transparent bg-transparent text-[#96877A] hover:border-[#D89B35]/20 hover:bg-[#1A0507]/80 hover:text-[#F3EDE2]'
          }`}
        >
          <Icon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2 : 1.75} aria-hidden="true" />

          {showModsBadge && (
            <span
              aria-hidden="true"
              className="absolute -right-1 -top-1 flex min-w-[16px] items-center justify-center rounded-full border border-[#110708] bg-[#D89B35] px-1 font-mono text-[9px] font-bold leading-[14px] text-[#0F0607]"
            >
              {formattedBadge}
            </span>
          )}

          {showNewsDot && (
            <span
              aria-hidden="true"
              className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border border-[#110708] bg-[#F5D276]"
            />
          )}

          {showUpdateDot && (
            <span
              aria-hidden="true"
              className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border border-[#110708] bg-[#D89B35]"
            />
          )}
        </button>

        <span
          role="tooltip"
          className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-50 -translate-x-1 -translate-y-1/2 whitespace-nowrap rounded-md border border-[#D89B35]/35 bg-[#1A0507] px-2.5 py-1 text-xs font-medium tracking-wide text-[#F3EDE2] opacity-0 shadow-[0_8px_24px_rgba(0,0,0,0.55)] transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-within:translate-x-0 group-focus-within:opacity-100 motion-reduce:transition-none"
        >
          {label}
          {showModsBadge && (
            <span className="ml-1.5 font-mono text-[10px] text-[#F5D276]">
              {formattedBadge}
            </span>
          )}
        </span>
      </div>
    );
  };

  return (
    <nav
      aria-label="Navegação principal"
      className="relative z-40 flex h-full w-16 shrink-0 flex-col items-center border-r border-[var(--hair-soft)] bg-[#110708] py-3"
    >
      {/* Topo: Logo Accio em moldura dourada sutil */}
      <div className="group relative flex w-full items-center justify-center pb-4">
        <button
          type="button"
          title="Accio RP — Início"
          aria-label="Accio RP — Ir para Início"
          onMouseEnter={() => soundFx.playHover()}
          onClick={handleHomeClick}
          className="relative flex h-9 w-9 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[#D89B35]/35 bg-[#1A0507] p-0.5 shadow-[0_0_14px_rgba(216,155,53,0.16)] transition-all duration-200 hover:border-[#F5D276]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D89B35]/75 focus-visible:ring-offset-1 focus-visible:ring-offset-[#110708] motion-reduce:transition-none"
        >
          <img
            src="/assets/logo/accio-roleplay-icon-solid-4.svg"
            alt="Accio RP"
            draggable={false}
            className="h-full w-full object-contain"
          />
        </button>

        <span
          role="tooltip"
          className="pointer-events-none absolute left-[calc(100%+10px)] top-1/2 z-50 -translate-x-1 -translate-y-1/2 whitespace-nowrap rounded-md border border-[#D89B35]/35 bg-[#1A0507] px-2.5 py-1 text-xs font-medium tracking-wide text-[#F3EDE2] opacity-0 shadow-[0_8px_24px_rgba(0,0,0,0.55)] transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-within:translate-x-0 group-focus-within:opacity-100 motion-reduce:transition-none"
        >
          Accio RP
        </span>
      </div>

      <div aria-hidden="true" className="mb-3 h-px w-8 bg-[var(--hair-soft)]" />

      {/* Navegação principal */}
      <div className="flex w-full flex-col items-center gap-1.5">
        {PRIMARY_ITEMS.map(renderItem)}
      </div>

      {/* Espaçador */}
      <div className="flex-1" />

      <div aria-hidden="true" className="my-3 h-px w-8 bg-[var(--hair-soft)]" />

      {/* Utilitários */}
      <div className="flex w-full flex-col items-center gap-1.5">
        {UTILITY_ITEMS.map(renderItem)}
      </div>
    </nav>
  );
};
