import React from 'react';

/**
 * AccioIcon — Sistema de ícones animados SVG da identidade visual ACCIO Roleplay.
 *
 * Diretrizes:
 * - Grade única 24x24, traço fino (~1.5px), pontas e junções arredondadas.
 * - Cor herdada via `currentColor` (#f3ede2 em repouso, #D89B35 / #F5D276 ou --house-accent no hover/ativo).
 * - Sem fonte de ícones, sem raster, sem emoji.
 * - Cada variante possui microanimação própria (180–320ms, easing --ease-arcane),
 *   disparada por hover/foco do elemento pai (`.accio-icon-trigger`) ou estado ativo (`.is-active` / `active={true}`).
 * - Sem loop infinito em repouso; respeita `prefers-reduced-motion: reduce`.
 * - Somente `transform`, `opacity` e `stroke-dashoffset` (zero layout shift).
 *
 * Para adicionar um novo ícone:
 * 1. Inclua o literal em `AccioIconName`.
 * 2. Adicione o `<g>` SVG em `renderIconPaths(name)` com classes `accio-part-*`.
 * 3. Declare as transições CSS correspondentes em `website/src/index.css` (seção `AccioIcon`).
 */
export type AccioIconName =
  | 'inicio'
  | 'estandartes'
  | 'noticias'
  | 'sistemas'
  | 'carta'
  | 'validacao'
  | 'painel-adm'
  | 'bilhete'
  | 'cristais'
  | 'casa'
  | 'perfil'
  | 'discord'
  | 'entrar'
  | 'sair'
  | 'som'
  | 'mudo'
  | 'menu'
  | 'ficha';

export interface AccioIconProps {
  name: AccioIconName;
  size?: number;
  className?: string;
  active?: boolean;
  strokeWidth?: number;
}

function renderIconPaths(name: AccioIconName): React.ReactNode {
  switch (name) {
    case 'inicio':
      // Castelo / portal com porta que se entreabre e janela que acende
      return (
        <>
          <path d="M4 20h16" />
          <path d="M6 20V10l6-5 6 5v10" />
          <path d="M9 5.5V4h1.5M15 5.5V4h-1.5" />
          <path className="accio-part-door" d="M10 20v-4.5a2 2 0 0 1 4 0V20" />
          <circle className="accio-part-glow" cx="12" cy="10.2" r="1.25" fill="currentColor" stroke="none" />
        </>
      );

    case 'estandartes':
      // Haste e bandeira cujo tecido ondula sutilmente
      return (
        <>
          <path d="M5 3v18" />
          <path d="M3.5 3h3" />
          <g className="accio-part-banner">
            <path d="M5 5h12l-2 4 2 4H5" />
            <path d="M9 7.5v3" opacity="0.6" />
          </g>
        </>
      );

    case 'noticias':
      // Pergaminho / Profeta Diário com linhas que se desenham
      return (
        <>
          <path d="M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
          <path className="accio-part-scroll-top" d="M4 6a2 2 0 0 1 2-2h1v4H5.5" />
          <path className="accio-part-line accio-line-1" d="M9 9h6" pathLength={1} />
          <path className="accio-part-line accio-line-2" d="M9 12.5h6" pathLength={1} />
          <path className="accio-part-line accio-line-3" d="M9 16h3.5" pathLength={1} />
        </>
      );

    case 'sistemas':
      // Astrolábio / engrenagem arcana com rotação precisa
      return (
        <>
          <g className="accio-part-orbit">
            <circle cx="12" cy="12" r="7.5" strokeDasharray="3.2 2.4" />
            <circle cx="12" cy="4.5" r="1" fill="currentColor" stroke="none" />
            <circle cx="19.5" cy="12" r="1" fill="currentColor" stroke="none" />
            <circle cx="12" cy="19.5" r="1" fill="currentColor" stroke="none" />
            <circle cx="4.5" cy="12" r="1" fill="currentColor" stroke="none" />
          </g>
          <path
            className="accio-part-star"
            d="M12 8.2l1.05 2.75L15.8 12l-2.75 1.05L12 15.8l-1.05-2.75L8.2 12l2.75-1.05L12 8.2z"
          />
        </>
      );

    case 'carta':
      // Envelope lacrado: aba abre e selo de cera pulsa
      return (
        <>
          <rect x="3" y="6.5" width="18" height="12" rx="1.8" />
          <path className="accio-part-flap" d="M3.5 7.5 12 13.5l8.5-6" />
          <circle className="accio-part-seal" cx="12" cy="13.5" r="1.5" fill="currentColor" stroke="none" />
        </>
      );

    case 'validacao':
      // Escudo ministerial com check desenhado via stroke-dashoffset
      return (
        <>
          <path d="M12 3.2 5.2 6v5.7c0 4.2 2.8 7.5 6.8 9.1 4-1.6 6.8-4.9 6.8-9.1V6L12 3.2z" />
          <path className="accio-part-check" d="m8.7 12.2 2.2 2.2 4.4-4.7" pathLength={1} />
        </>
      );

    case 'painel-adm':
      // Varinha / chave de comando com giro curto e centelha na ponta
      return (
        <>
          <g className="accio-part-wand">
            <path d="M5 19 15.2 8.8" />
            <path d="M7.2 16.8 5 19" strokeWidth={2.2} />
            <path d="M14.2 7.8l2 2" />
          </g>
          <g className="accio-part-spark">
            <path d="M18 3.6v2.8M16.6 5h2.8" />
            <circle cx="19.5" cy="9.2" r="0.8" fill="currentColor" stroke="none" />
            <circle cx="13.5" cy="4.2" r="0.7" fill="currentColor" stroke="none" />
          </g>
        </>
      );

    case 'bilhete':
      // Ticket do Expresso: leve inclinação e perfuração que desliza
      return (
        <g className="accio-part-ticket">
          <path d="M3.5 8.5A1.5 1.5 0 0 1 5 7h14a1.5 1.5 0 0 1 1.5 1.5v1.6a1.9 1.9 0 0 0 0 3.8v1.6A1.5 1.5 0 0 1 19 17H5a1.5 1.5 0 0 1-1.5-1.5v-1.6a1.9 1.9 0 0 0 0-3.8V8.5z" />
          <path className="accio-part-perf" d="M14.5 7.5v9" strokeDasharray="1.6 1.8" />
          <path d="M7.5 10.7h4M7.5 13.3h2.5" opacity="0.8" />
        </g>
      );

    case 'cristais':
      // Cristal lapidado: facetas internas acendem em sequência
      return (
        <g className="accio-part-crystal">
          <path d="M12 3 5.5 10.2 12 21l6.5-10.8L12 3z" />
          <path className="accio-part-facet accio-facet-1" d="M5.5 10.2h13" />
          <path className="accio-part-facet accio-facet-2" d="M12 3l-2.6 7.2L12 21l2.6-10.8L12 3z" />
          <path
            className="accio-part-crystal-fill"
            d="M12 3 9.4 10.2h5.2L12 3z"
            fill="currentColor"
            stroke="none"
          />
        </g>
      );

    case 'casa':
      // Brasão / escudo da Casa com preenchimento suave da cor do tema
      return (
        <>
          <path
            className="accio-part-house-fill"
            d="M12 3.5 5.5 6.1v5.6c0 4.1 2.7 7.3 6.5 8.8 3.8-1.5 6.5-4.7 6.5-8.8V6.1L12 3.5z"
            fill="var(--house-primary)"
            stroke="none"
          />
          <path
            className="accio-part-house-outline"
            d="M12 3.5 5.5 6.1v5.6c0 4.1 2.7 7.3 6.5 8.8 3.8-1.5 6.5-4.7 6.5-8.8V6.1L12 3.5z"
            pathLength={1}
          />
          <path d="M12 3.5v17" opacity="0.55" />
          <path d="M5.7 11h12.6" opacity="0.55" />
        </>
      );

    case 'perfil':
      // Emblema circular com busto minimalista
      return (
        <>
          <circle className="accio-part-ring" cx="12" cy="12" r="8.8" pathLength={1} />
          <circle cx="12" cy="9.6" r="2.7" />
          <path d="M7.2 17.6a5.5 5.5 0 0 1 9.6 0" />
        </>
      );

    case 'discord':
      // Balão de conversa com dois olhos/pontos discretos
      return (
        <g className="accio-part-chat">
          <path d="M5 7.5A2.5 2.5 0 0 1 7.5 5h9A2.5 2.5 0 0 1 19 7.5v6.5a2.5 2.5 0 0 1-2.5 2.5H11l-4 3v-3H7.5A2.5 2.5 0 0 1 5 14V7.5z" />
          <circle className="accio-part-dot accio-dot-1" cx="9.8" cy="10.8" r="0.9" fill="currentColor" stroke="none" />
          <circle className="accio-part-dot accio-dot-2" cx="14.2" cy="10.8" r="0.9" fill="currentColor" stroke="none" />
        </g>
      );

    case 'entrar':
      // Portal com seta entrando
      return (
        <>
          <path d="M14 4.5h3.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H14" />
          <g className="accio-part-arrow-in">
            <path d="M4.5 12h9.5" />
            <path d="m10.5 8.5 3.5 3.5-3.5 3.5" />
          </g>
        </>
      );

    case 'sair':
      // Portal com seta saindo
      return (
        <>
          <path d="M10 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2H10" />
          <g className="accio-part-arrow-out">
            <path d="M9.5 12h10" />
            <path d="m16 8.5 3.5 3.5-3.5 3.5" />
          </g>
        </>
      );

    case 'som':
      // Alto-falante com ondas sonoras
      return (
        <>
          <path d="M11 5.5 6.8 9H4a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h2.8L11 18.5V5.5z" />
          <path className="accio-part-wave accio-wave-1" d="M15 9.2a4 4 0 0 1 0 5.6" pathLength={1} />
          <path className="accio-part-wave accio-wave-2" d="M17.8 6.8a7.4 7.4 0 0 1 0 10.4" pathLength={1} />
        </>
      );

    case 'mudo':
      // Alto-falante com traço de corte
      return (
        <>
          <path d="M11 5.5 6.8 9H4a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h2.8L11 18.5V5.5z" />
          <path className="accio-part-slash" d="m15.5 9.5 5 5M20.5 9.5l-5 5" pathLength={1} />
        </>
      );

    case 'menu':
      // Hambúrguer que transita suavemente em X quando ativo
      return (
        <g className="accio-part-menu">
          <path className="accio-menu-top" d="M4.5 7h15" />
          <path className="accio-menu-mid" d="M4.5 12h15" />
          <path className="accio-menu-bot" d="M4.5 17h15" />
        </g>
      );

    case 'ficha':
      // Pena escrevendo linha sobre pergaminho
      return (
        <>
          <path className="accio-part-quill" d="M18.6 4.8c-4.2.5-7.8 3.2-9.8 7.5l-1.5 3.4 3.4-1.5c4.3-2 7-5.6 7.9-9.4z" />
          <path className="accio-part-quill" d="M13.2 10.8 7.3 15.7" />
          <path className="accio-part-ink" d="M4.5 19.2h12" pathLength={1} />
        </>
      );
  }
}

export const AccioIcon: React.FC<AccioIconProps> = ({
  name,
  size = 18,
  className = '',
  active = false,
  strokeWidth = 1.5,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={`accio-icon accio-icon--${name}${active ? ' is-active' : ''}${className ? ` ${className}` : ''}`}
    >
      {renderIconPaths(name)}
    </svg>
  );
};

