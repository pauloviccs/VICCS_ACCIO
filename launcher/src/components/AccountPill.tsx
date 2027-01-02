import React, { useEffect, useState } from 'react';
import { LogIn } from 'lucide-react';
import { DiscordUser } from '../types/launcher';
import { soundFx } from '../lib/sound';

export interface AccountPillProps {
  user: DiscordUser | null;
  serverOnline: boolean;
  hasNotification?: boolean;
  isOpen: boolean;
  onClick: () => void;
}

function getDisplayInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'A';
  return trimmed.charAt(0).toUpperCase();
}

export const AccountPill: React.FC<AccountPillProps> = ({
  user,
  serverOnline,
  hasNotification = false,
  isOpen,
  onClick,
}) => {
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.avatar]);

  const displayName = user ? user.global_name || user.username : 'Entrar';
  const showAvatar = Boolean(user?.avatar && !avatarFailed);
  const initial = user ? getDisplayInitial(displayName) : '';
  const presenceLabel = serverOnline ? 'Servidor online' : 'Servidor offline';

  return (
    <button
      type="button"
      onClick={() => {
        soundFx.playClick();
        onClick();
      }}
      onMouseEnter={() => soundFx.playHover()}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      aria-label={
        user
          ? `Conta ${displayName} (${presenceLabel})${hasNotification ? ' — há atualização ou pendência' : ''}`
          : `Entrar com Discord${hasNotification ? ' — há atualização ou pendência' : ''}`
      }
      className={[
        'group relative inline-flex max-w-[220px] shrink-0 cursor-pointer items-center gap-2 rounded-full border border-[var(--hair)] bg-[#1B0B0D]/90 px-2.5 py-1.5 text-xs text-[#F3EDE2]',
        'transition-colors duration-200 hover:border-[#D89B35]/70 hover:bg-[#2B080A]/90',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5D276] focus-visible:ring-offset-2 focus-visible:ring-offset-[#140A0B]',
        'motion-reduce:transition-none',
        isOpen ? 'border-[#F5D276]/75 bg-[#2B080A]/95 shadow-[0_0_18px_rgba(216,155,53,0.22)]' : '',
      ].join(' ')}
    >
      {user ? (
        <>
          <span className="relative h-6 w-6 shrink-0">
            {showAvatar ? (
              <img
                src={user.avatar || undefined}
                alt={displayName}
                onError={() => setAvatarFailed(true)}
                className="h-6 w-6 rounded-full border border-[#D89B35]/55 object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="font-display flex h-6 w-6 items-center justify-center rounded-full border border-[#D89B35]/55 bg-[#2B080A] text-[11px] font-bold leading-none text-[#F5D276]"
              >
                {initial}
              </span>
            )}
            <span
              aria-hidden="true"
              title={presenceLabel}
              className={[
                'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#1B0B0D]',
                serverOnline
                  ? 'bg-[#6e9e81] shadow-[0_0_6px_rgba(110,158,129,0.75)]'
                  : 'bg-[#b5675e]',
              ].join(' ')}
            />
          </span>

          <span className="truncate font-semibold tracking-tight text-[#F3EDE2] group-hover:text-[#F5D276]">
            {displayName}
          </span>
        </>
      ) : (
        <>
          <LogIn
            aria-hidden="true"
            className="h-3.5 w-3.5 shrink-0 text-[#D89B35] transition-colors group-hover:text-[#F5D276] motion-reduce:transition-none"
          />
          <span className="font-semibold tracking-wide text-[#F3EDE2] group-hover:text-[#F5D276]">
            Entrar
          </span>
        </>
      )}

      {hasNotification && (
        <span
          aria-hidden="true"
          title="Há uma atualização ou pendência na conta"
          className="h-2 w-2 shrink-0 rounded-full bg-[#F5D276] shadow-[0_0_8px_rgba(245,210,118,0.8)] motion-safe:animate-pulse"
        />
      )}
    </button>
  );
};
