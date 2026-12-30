import React, { useState } from 'react';
import { AlertTriangle, LogIn, ShieldCheck } from 'lucide-react';
import { AccioEmblem, ArcaneDivider, ArcaneFrame } from './ArcaneOrnaments';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface LoginScreenProps {
  authError: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ authError }) => {
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleDiscordLogin = async () => {
    if (!supabase) return;
    setLoading(true);
    setLocalError(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'discord',
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (error) {
      setLocalError(error.message);
      setLoading(false);
    }
  };

  const displayError = localError || authError;

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md panel-enter">
        <ArcaneFrame className="p-8 sm:p-10 text-center shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
          <div className="flex justify-center mb-4">
            <AccioEmblem className="h-14 w-14" />
          </div>
          <p className="eyebrow mb-2">Ministério Técnico · Equipe ACCIO</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[0.08em] text-[#F5D276] uppercase">
            Painel de Balanceamento
          </h1>
          <ArcaneDivider className="mx-auto my-5 opacity-80" />
          <p className="font-serif-editorial text-lg leading-relaxed text-[#c2b6aa] mb-6">
            Ajuste parâmetros declarados nos manifestos dos recursos com histórico completo,
            detecção de conflitos e validação server-side.
          </p>

          {!isSupabaseConfigured ? (
            <div className="text-left border border-[#D89B35]/40 bg-[#2B080A]/60 p-4 rounded-sm space-y-2">
              <div className="flex items-center gap-2 text-[#F5D276] font-display text-xs tracking-[0.14em] uppercase">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Variáveis de ambiente ausentes</span>
              </div>
              <p className="text-xs leading-relaxed text-[#c2b6aa]">
                Configure <code className="font-mono-num text-[#F5D276]">VITE_SUPABASE_URL</code> e{' '}
                <code className="font-mono-num text-[#F5D276]">VITE_SUPABASE_ANON_KEY</code> no arquivo{' '}
                <code className="font-mono-num text-[#F5D276]">.env</code> (veja{' '}
                <code className="font-mono-num text-[#F5D276]">.env.example</code>) e reinicie o painel.
              </p>
              <p className="text-[11px] leading-relaxed text-[#96877a]">
                O backend exige também <code className="font-mono-num">VICCS_SUPABASE_URL</code> e{' '}
                <code className="font-mono-num">VICCS_SUPABASE_SERVICE_KEY</code> apenas no ambiente do servidor.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {displayError && (
                <div className="text-left border border-red-500/45 bg-red-950/40 px-4 py-3 text-xs text-red-200 flex items-start gap-2.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-red-300" />
                  <span>{displayError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleDiscordLogin}
                disabled={loading}
                className="btn-primary w-full py-3 text-xs"
              >
                <LogIn className="h-4 w-4" />
                <span>{loading ? 'Redirecionando…' : 'Entrar com Discord'}</span>
              </button>

              <div className="flex items-center justify-center gap-2 text-[11px] text-[#96877a] pt-1">
                <ShieldCheck className="h-3.5 w-3.5 text-[#D89B35]" />
                <span>Permissões verificadas em public.user_roles no servidor</span>
              </div>
            </div>
          )}
        </ArcaneFrame>
      </div>
    </div>
  );
};
