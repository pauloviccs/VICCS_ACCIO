import React, { useState, useEffect, useRef } from 'react';
import { DiscordUser, HouseId } from '../types';
import { ChevronDown } from 'lucide-react';
import { soundManager } from '../lib/audio';
import { DISCORD_INVITE_URL, HOUSES } from '../lib/constants';
import { resolveDiscordAvatarUrl } from '../lib/supabase';
import { formatCrystalBalance } from '../lib/crystalsCatalog';
import { AccioIcon, AccioIconName } from './AccioIcon';
import { AccioEmblem } from './ArcaneOrnaments';
import { LauncherDownloadButton } from './LauncherDownloadButton';

interface NavbarProps {
  user: DiscordUser | null;
  userRole?: string | null;
  canAccessAdmin?: boolean;
  activeHouseTheme?: HouseId;
  onSelectHouseTheme?: (house: HouseId) => void;
  onLogin: () => void;
  onLogout: () => void;
  onOpenForm: () => void;
  hasApplication: boolean;
  onViewTicket: () => void;
  onOpenLetter: () => void;
  onOpenValidation: () => void;
  onOpenAdmin: () => void;
  onOpenCrystals?: () => void;
  crystalBalance?: number | null;
}

type ActiveSectionId = 'top' | 'castle-exploration' | 'news-section' | 'features';

const HOUSE_THEME_INFO: Record<HouseId, { name: string; emblemImg: string; color: string }> = {
  gryffindor: { name: 'Grifinória', emblemImg: HOUSES.gryffindor.emblemImg, color: '#b5675e' },
  slytherin: { name: 'Sonserina', emblemImg: HOUSES.slytherin.emblemImg, color: '#6e9e81' },
  ravenclaw: { name: 'Corvinal', emblemImg: HOUSES.ravenclaw.emblemImg, color: '#7e98bd' },
  hufflepuff: { name: 'Lufa-Lufa', emblemImg: HOUSES.hufflepuff.emblemImg, color: '#c7ac63' },
};

const OBSERVED_SECTIONS: ActiveSectionId[] = [
  'top',
  'castle-exploration',
  'news-section',
  'features',
];

interface NavItemConfig {
  id: string;
  label: string;
  shortLabel?: string;
  icon: AccioIconName;
  onClick: () => void;
  isActive?: boolean;
  isAccent?: boolean;
  ariaLabel?: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  user,
  userRole,
  canAccessAdmin = false,
  activeHouseTheme = 'gryffindor',
  onSelectHouseTheme,
  onLogin,
  onLogout,
  onOpenForm,
  hasApplication,
  onViewTicket,
  onOpenLetter,
  onOpenValidation,
  onOpenAdmin,
  onOpenCrystals,
  crystalBalance = null,
}) => {
  const [isMuted, setIsMuted] = useState(soundManager.isMuted());
  const [isHouseDropdownOpen, setIsHouseDropdownOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [activeSection, setActiveSection] = useState<ActiveSectionId>('top');

  const navRef = useRef<HTMLElement>(null);
  const houseDropdownRef = useRef<HTMLDivElement>(null);

  const userAvatarUrl = user ? resolveDiscordAvatarUrl(user.id, user.avatar) : null;

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.id, user?.avatar]);

  useEffect(() => {
    return soundManager.subscribe((muted) => setIsMuted(muted));
  }, []);

  // Detecta seção ativa durante o scroll para destacar o item atual no menu
  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return;

    const handleScrollTop = () => {
      if (window.scrollY < 140) setActiveSection('top');
    };

    const ratios = new Map<ActiveSectionId, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          ratios.set(entry.target.id as ActiveSectionId, entry.isIntersecting ? entry.intersectionRatio : 0);
        }
        if (window.scrollY < 140) {
          setActiveSection('top');
          return;
        }
        let bestId: ActiveSectionId | null = null;
        let bestRatio = 0;
        for (const id of OBSERVED_SECTIONS) {
          const r = ratios.get(id) ?? 0;
          if (r > bestRatio) {
            bestRatio = r;
            bestId = id;
          }
        }
        if (bestId) setActiveSection(bestId);
      },
      {
        rootMargin: '-22% 0px -55% 0px',
        threshold: [0, 0.15, 0.35, 0.6],
      },
    );

    for (const id of OBSERVED_SECTIONS) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }

    window.addEventListener('scroll', handleScrollTop, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', handleScrollTop);
    };
  }, []);

  // Fecha dropdown de casa ao clicar fora ou pressionar Escape
  useEffect(() => {
    if (!isHouseDropdownOpen) return;
    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      if (houseDropdownRef.current && !houseDropdownRef.current.contains(event.target as Node)) {
        setIsHouseDropdownOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsHouseDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick, { passive: true });
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isHouseDropdownOpen]);

  // Fecha menu mobile ao clicar fora, pressionar Escape ou voltar para desktop
  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setIsMobileMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileMenuOpen(false);
    };
    const handleResize = () => {
      if (window.innerWidth >= 1024) setIsMobileMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick, { passive: true });
    document.addEventListener('keydown', handleEscape);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
      window.removeEventListener('resize', handleResize);
    };
  }, [isMobileMenuOpen]);

  const closeMobileMenu = () => setIsMobileMenuOpen(false);

  const handleToggleSound = () => soundManager.toggleMute();

  const handleHouseChange = (hId: HouseId) => {
    soundManager.playSparkle();
    onSelectHouseTheme?.(hId);
    setIsHouseDropdownOpen(false);
  };

  const currentTheme = HOUSE_THEME_INFO[activeHouseTheme] || HOUSE_THEME_INFO.gryffindor;

  const scrollToTop = () => {
    closeMobileMenu();
    setActiveSection('top');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToSection = (id: ActiveSectionId) => {
    closeMobileMenu();
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Navegação principal sem duplicação (Validação aparece apenas aqui quando há ficha)
  const navItems: NavItemConfig[] = [
    {
      id: 'inicio',
      label: 'Início',
      icon: 'inicio',
      onClick: scrollToTop,
      isActive: activeSection === 'top',
    },
    {
      id: 'estandartes',
      label: 'Estandartes',
      icon: 'estandartes',
      onClick: () => scrollToSection('castle-exploration'),
      isActive: activeSection === 'castle-exploration',
    },
    {
      id: 'noticias',
      label: 'Notícias',
      icon: 'noticias',
      onClick: () => scrollToSection('news-section'),
      isActive: activeSection === 'news-section',
    },
    {
      id: 'sistemas',
      label: 'Sistemas',
      icon: 'sistemas',
      onClick: () => scrollToSection('features'),
      isActive: activeSection === 'features',
    },
    {
      id: 'carta',
      label: 'Carta',
      icon: 'carta',
      onClick: () => {
        closeMobileMenu();
        onOpenLetter();
      },
      ariaLabel: 'Abrir Carta de Hogwarts',
    },
    {
      id: 'validacao',
      label: hasApplication ? 'Validação' : 'Pré-Registro',
      shortLabel: hasApplication ? 'Validação' : 'Registro',
      icon: hasApplication ? 'validacao' : 'ficha',
      onClick: () => {
        closeMobileMenu();
        if (hasApplication) onOpenValidation();
        else onOpenForm();
      },
      ariaLabel: hasApplication ? 'Abrir Validação de Pré-Registro' : 'Abrir Ficha de Pré-Registro',
    },
  ];

  if (canAccessAdmin) {
    navItems.push({
      id: 'painel-adm',
      label: 'Painel ADM',
      shortLabel: 'ADM',
      icon: 'painel-adm',
      onClick: () => {
        closeMobileMenu();
        onOpenAdmin();
      },
      isAccent: true,
      ariaLabel: 'Abrir Painel Administrativo',
    });
  }

  return (
    <nav ref={navRef} aria-label="Navegação principal" className="site-nav">
      <div className="relative flex h-14 sm:h-16 items-center justify-between gap-1.5 sm:gap-3 px-2.5 sm:px-4 xl:h-[70px] xl:px-5">
        {/* Marca Oficial (emblema compacto <420px, logo horizontal >=420px, sempre shrink-0) */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            scrollToTop();
          }}
          className="accio-icon-trigger flex shrink-0 items-center gap-2 text-white focus-visible:outline-2"
          aria-label="Início ACCIO Roleplay"
        >
          <AccioEmblem className="size-8 shrink-0 min-[420px]:hidden" />
          <img
            src="/assets/accio-roleplay-horizontal.svg"
            alt="ACCIO Roleplay"
            draggable={false}
            className="hidden min-[420px]:block h-8 sm:h-9 w-auto shrink-0 object-contain select-none"
          />
        </a>

        {/* Navegação Principal (Desktop) */}
        <div
          className="hidden lg:flex items-center gap-0.5 xl:gap-1 min-w-0 shrink-0"
          aria-label="Seções do portal"
        >
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-current={item.isActive ? 'page' : undefined}
              aria-label={item.ariaLabel || item.label}
              data-tooltip={item.label}
              className={`nav-chapter accio-icon-trigger accio-tooltip-host accio-tooltip-lg-only shrink-0${
                item.isActive ? ' is-active' : ''
              }${item.isAccent ? ' !text-[var(--house-accent)] hover:!border-[var(--house-border-strong)]' : ''}`}
            >
              <AccioIcon name={item.icon} size={16} active={item.isActive} />
              <span className="hidden xl:inline whitespace-nowrap">
                {item.shortLabel ? (
                  <>
                    <span className="2xl:hidden">{item.shortLabel}</span>
                    <span className="hidden 2xl:inline">{item.label}</span>
                  </>
                ) : (
                  item.label
                )}
              </span>
            </button>
          ))}
        </div>

        {/* Separador Hairline entre Navegação e Ações da Conta */}
        <span className="hidden lg:block h-6 w-px bg-[var(--hair)] shrink-0" aria-hidden="true" />

        {/* Ações da Conta & Utilitários (Direita) */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <LauncherDownloadButton variant="navbar" className="hidden md:block" />
          {/* Seletor de Casa Dinâmico */}
          <div className="relative" ref={houseDropdownRef}>
            <button
              type="button"
              onClick={() => setIsHouseDropdownOpen((prev) => !prev)}
              data-tooltip={`Casa: ${currentTheme.name}`}
              className="accio-icon-trigger accio-tooltip-host accio-tooltip-xl-only flex items-center gap-1.5 min-h-[2.25rem] px-2 sm:px-2.5 bg-[#141010] border border-[var(--house-border)] text-xs text-[#ece7da] hover:border-[var(--house-accent)] transition cursor-pointer"
              aria-expanded={isHouseDropdownOpen}
              aria-haspopup="menu"
              aria-label={`Tema atual: ${currentTheme.name}. Trocar casa`}
            >
              <img
                src={currentTheme.emblemImg}
                alt={currentTheme.name}
                draggable={false}
                className="w-4 h-4 object-contain shrink-0 select-none pointer-events-none"
              />
              <span className="font-display text-[10.5px] uppercase tracking-wider hidden 2xl:inline text-[var(--house-accent)] whitespace-nowrap">
                {currentTheme.name}
              </span>
              <ChevronDown
                className={`w-3 h-3 text-[var(--house-accent)] opacity-75 shrink-0 transition-transform duration-200 ${
                  isHouseDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isHouseDropdownOpen && (
              <div
                role="menu"
                aria-label="Selecionar tema da Casa"
                className="absolute top-full right-0 mt-2 w-48 bg-[#0A0808] border border-[var(--house-border)] p-1.5 shadow-2xl z-50 animate-apple-modal"
              >
                <span className="eyebrow text-[9px] px-2.5 py-1 flex items-center gap-1.5 border-b border-white/10 mb-1">
                  <AccioIcon name="casa" size={13} active />
                  <span>Tema da Casa</span>
                </span>
                {(Object.keys(HOUSE_THEME_INFO) as HouseId[]).map((hId) => {
                  const h = HOUSE_THEME_INFO[hId];
                  const isCur = activeHouseTheme === hId;
                  return (
                    <button
                      key={hId}
                      type="button"
                      role="menuitem"
                      onClick={() => handleHouseChange(hId)}
                      className={`w-full text-left px-2.5 py-2 text-xs font-display tracking-wide flex items-center gap-2 transition cursor-pointer ${
                        isCur
                          ? 'bg-[var(--house-secondary)] text-[var(--house-accent)] border border-[var(--house-border)]'
                          : 'text-[#c2b6aa] hover:bg-white/5 hover:text-[#f3ede2]'
                      }`}
                    >
                      <img
                        src={h.emblemImg}
                        alt={h.name}
                        draggable={false}
                        className="w-4 h-4 object-contain flex-shrink-0 select-none pointer-events-none"
                      />
                      <span>{h.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Controle Global de Áudio (só-ícone com tooltip) */}
          <button
            type="button"
            onClick={handleToggleSound}
            data-tooltip={isMuted ? 'Ativar áudio' : 'Silenciar áudio'}
            className={`accio-icon-trigger accio-tooltip-host nav-icon-btn ${
              isMuted
                ? '!border-[#b5675e]/50 !text-[#e0938a] hover:!bg-[#b5675e]/15'
                : '!border-[#6e9e81]/45 !text-[#7fd29a] hover:!bg-[#6e9e81]/15'
            }`}
            aria-label={isMuted ? 'Ativar sons mágicos' : 'Silenciar sons mágicos'}
            aria-pressed={isMuted}
          >
            <AccioIcon name={isMuted ? 'mudo' : 'som'} size={16} />
          </button>

          {/* Saldo de Cristais (somente logado) */}
          {user && onOpenCrystals && (
            <button
              type="button"
              onClick={() => {
                soundManager.playClick();
                onOpenCrystals();
              }}
              data-tooltip="Cofre de Cristais"
              className="accio-icon-trigger accio-tooltip-host hidden sm:inline-flex items-center gap-1.5 min-h-[2.25rem] px-2.5 bg-[#141010] border border-[#D89B35]/45 text-xs font-mono font-semibold text-[#F5D276] hover:border-[#F5D276] hover:bg-[#2B080A]/60 transition cursor-pointer whitespace-nowrap"
              aria-label={`Cofre de Cristais: ${formatCrystalBalance(crystalBalance)}`}
            >
              <AccioIcon name="cristais" size={15} className="text-[#D89B35]" />
              <span className="tabular-nums">{formatCrystalBalance(crystalBalance)}</span>
            </button>
          )}

          {user ? (
            <div className="flex items-center gap-1.5 shrink-0">
              {hasApplication ? (
                <>
                  <button
                    type="button"
                    onClick={onViewTicket}
                    data-tooltip="Meu Bilhete"
                    className="accio-icon-trigger accio-tooltip-host accio-tooltip-xl-only hidden lg:inline-flex nav-icon-btn"
                    aria-label="Abrir Meu Bilhete"
                  >
                    <AccioIcon name="bilhete" size={16} className="text-[var(--house-accent)]" />
                    <span className="hidden 2xl:inline">Bilhete</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenForm}
                    data-tooltip="Nova Ficha"
                    className="accio-icon-trigger accio-tooltip-host accio-tooltip-xl-only hidden lg:inline-flex nav-icon-btn !text-[var(--house-accent)]"
                    aria-label="Criar nova ficha de personagem"
                  >
                    <AccioIcon name="ficha" size={16} />
                    <span className="hidden 2xl:inline">Nova Ficha</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onOpenForm}
                  className="accio-icon-trigger hidden sm:inline-flex btn-primary btn-sm shrink-0"
                >
                  <AccioIcon name="ficha" size={15} />
                  <span>Ficha</span>
                </button>
              )}

              {/* Bloco de Perfil */}
              <div
                className="flex items-center gap-2 bg-[#141010] border border-[var(--house-border)] min-h-[2.25rem] px-1.5 sm:px-2"
                title={`${user.global_name || user.username} (${userRole ? userRole.toUpperCase() : 'BRUXO'})`}
              >
                {userAvatarUrl && !avatarFailed ? (
                  <img
                    src={userAvatarUrl}
                    alt={user.username}
                    onError={() => setAvatarFailed(true)}
                    className="w-6 h-6 rounded-full border border-[var(--house-accent)] object-cover shrink-0 select-none pointer-events-none"
                    draggable={false}
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-[var(--house-secondary)] flex items-center justify-center text-[var(--house-accent)] shrink-0">
                    <AccioIcon name="perfil" size={14} />
                  </span>
                )}
                <div className="hidden md:block text-left leading-none">
                  <span className="text-[11px] font-semibold text-[#f3ede2] block leading-tight truncate max-w-[88px]">
                    {user.global_name || user.username}
                  </span>
                  <span className="text-[9px] text-[var(--house-accent)] font-mono block leading-none mt-0.5 uppercase">
                    {userRole || 'bruxo'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={onLogout}
                data-tooltip="Sair"
                className="accio-icon-trigger accio-tooltip-host hidden lg:inline-flex nav-icon-btn !text-[#c2b6aa] hover:!text-[#f3ede2] hover:!bg-[#281B1B]"
                aria-label="Desconectar da conta"
              >
                <AccioIcon name="sair" size={16} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <a
                href={DISCORD_INVITE_URL}
                target="_blank"
                rel="noopener noreferrer"
                data-tooltip="Discord Oficial"
                aria-label="Entrar no Discord Oficial"
                className="accio-icon-trigger accio-tooltip-host accio-tooltip-xl-only hidden sm:inline-flex nav-icon-btn 2xl:!px-3.5"
              >
                <AccioIcon name="discord" size={16} className="text-[var(--house-accent)]" />
                <span className="hidden 2xl:inline text-[#f3ede2]">Discord</span>
              </a>
              <button
                type="button"
                onClick={onLogin}
                className="accio-icon-trigger btn-primary btn-sm shrink-0 max-sm:!px-2.5 max-sm:!min-h-[2.125rem] max-sm:!gap-1.5"
                aria-label="Entrar com Discord"
              >
                <AccioIcon name="entrar" size={15} />
                <span className="max-[339px]:hidden">Entrar</span>
              </button>
            </div>
          )}

          {/* Botão Hambúrguer Animado (Mobile / Tablet) */}
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
            className="accio-icon-trigger lg:hidden nav-icon-btn"
            aria-expanded={isMobileMenuOpen}
            aria-controls="accio-mobile-drawer"
            aria-label={isMobileMenuOpen ? 'Fechar menu' : 'Abrir menu de navegação'}
          >
            <AccioIcon name="menu" size={18} active={isMobileMenuOpen} className="text-[var(--house-accent)]" />
          </button>
        </div>
      </div>

      {/* Menu Mobile Colapsável */}
      {isMobileMenuOpen && (
        <div id="accio-mobile-drawer" className="mobile-drawer lg:hidden" role="region" aria-label="Menu do portal">
          <div className="mobile-drawer-grid">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onClick}
                aria-current={item.isActive ? 'page' : undefined}
                className={`mobile-drawer-item accio-icon-trigger${item.isActive ? ' is-active' : ''}${
                  item.isAccent ? ' !text-[var(--house-accent)]' : ''
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <AccioIcon name={item.icon} size={17} active={item.isActive} className="text-[var(--house-accent)]" />
                  <span className="truncate">{item.label}</span>
                </span>
              </button>
            ))}

            {onOpenCrystals && (
              <button
                type="button"
                onClick={() => {
                  closeMobileMenu();
                  onOpenCrystals();
                }}
                className="mobile-drawer-item accio-icon-trigger"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <AccioIcon name="cristais" size={17} className="text-[#D89B35]" />
                  <span className="truncate">
                    Cristais{user ? ` (${formatCrystalBalance(crystalBalance)})` : ''}
                  </span>
                </span>
              </button>
            )}

            {user && hasApplication && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    closeMobileMenu();
                    onViewTicket();
                  }}
                  className="mobile-drawer-item accio-icon-trigger"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <AccioIcon name="bilhete" size={17} className="text-[var(--house-accent)]" />
                    <span className="truncate">Meu Bilhete</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    closeMobileMenu();
                    onOpenForm();
                  }}
                  className="mobile-drawer-item accio-icon-trigger"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <AccioIcon name="ficha" size={17} className="text-[var(--house-accent)]" />
                    <span className="truncate">Nova Ficha</span>
                  </span>
                </button>
              </>
            )}

            <a
              href={DISCORD_INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={closeMobileMenu}
              className="mobile-drawer-item accio-icon-trigger"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <AccioIcon name="discord" size={17} className="text-[var(--house-accent)]" />
                <span className="truncate">Discord Oficial</span>
              </span>
            </a>

            {user && (
              <button
                type="button"
                onClick={() => {
                  closeMobileMenu();
                  onLogout();
                }}
                className="mobile-drawer-item accio-icon-trigger !text-[#e0938a]"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <AccioIcon name="sair" size={17} />
                  <span className="truncate">Sair da Conta</span>
                </span>
              </button>
            )}
          </div>
        </div>
      )}
    </nav>
  );
};
