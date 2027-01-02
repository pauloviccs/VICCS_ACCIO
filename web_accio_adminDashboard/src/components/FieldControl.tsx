import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Lock,
  RefreshCw,
  RotateCcw,
  Save,
} from 'lucide-react';
import type { BalanceField } from '../types';
import { FilePickerField, detectFileAcceptForField } from './FilePickerField';

interface FieldControlProps {
  field: BalanceField;
  canWrite: boolean;
  canEditCritical: boolean;
  saving: boolean;
  onSave: (path: string, value: unknown, reason: string) => Promise<void>;
  onReset: (path: string, reason: string) => Promise<void>;
  onResolveConflict: (
    path: string,
    action: 'keep_override' | 'adopt_default',
    reason: string,
  ) => Promise<void>;
  compact?: boolean;
  token?: string;
}

function formatVal(val: unknown, unit?: string): string {
  if (typeof val === 'boolean') return val ? 'Ativo' : 'Desativado';
  if (val === null || val === undefined) return '—';
  return unit ? `${String(val)} ${unit}` : String(val);
}

function isSame(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) <= 1e-9;
  }
  return JSON.stringify(a) === JSON.stringify(b);
}

export const StatusBadge: React.FC<{ field: BalanceField }> = ({ field }) => {
  if (field.conflict) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-display tracking-[0.12em] uppercase border border-amber-400/60 bg-amber-950/60 text-amber-200 whitespace-nowrap">
        <AlertTriangle className="h-3 w-3" />
        Conflito
      </span>
    );
  }
  if (field.status === 'override') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-display tracking-[0.12em] uppercase border border-[#D89B35]/60 bg-[#2B080A]/80 text-[#F5D276] whitespace-nowrap">
        Override
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-display tracking-[0.12em] uppercase border border-[#96877a]/30 bg-[#1D1515] text-[#c2b6aa] whitespace-nowrap">
      Padrão
    </span>
  );
};

export const FieldControl: React.FC<FieldControlProps> = ({
  field,
  canWrite,
  canEditCritical,
  saving,
  onSave,
  onReset,
  onResolveConflict,
  compact = false,
  token,
}) => {
  const [draft, setDraft] = useState<unknown>(field.effectiveValue);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(field.effectiveValue);
    setError(null);
  }, [field.effectiveValue, field.path, field.status]);

  const lockedByRole = !canWrite || Boolean(field.locked) || (field.critical && !canEditCritical);
  const dirty = !isSame(draft, field.effectiveValue);
  const isNumeric = field.type === 'number' || field.type === 'integer';
  const hasRange = isNumeric && typeof field.min === 'number' && typeof field.max === 'number';
  const numericVal = typeof draft === 'number' ? draft : Number(field.defaultValue ?? 0);
  const fileAccept =
    !isNumeric && field.type !== 'boolean' && field.type !== 'enum'
      ? detectFileAcceptForField(field.path, field.label)
      : null;

  const handleSave = async () => {
    setError(null);
    if (isNumeric && (typeof draft !== 'number' || !Number.isFinite(draft))) {
      setError('Informe um número válido.');
      return;
    }
    try {
      await onSave(field.path, draft, reason);
      setReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar.');
    }
  };

  const handleReset = async () => {
    setError(null);
    try {
      await onReset(field.path, reason || 'Restaurado ao padrão');
      setReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao restaurar.');
    }
  };

  const handleConflict = async (action: 'keep_override' | 'adopt_default') => {
    setError(null);
    try {
      await onResolveConflict(
        field.path,
        action,
        reason || (action === 'keep_override' ? 'Manter ajuste da equipe' : 'Adotar novo padrão'),
      );
      setReason('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao resolver conflito.');
    }
  };

  return (
    <div
      className={`border transition-colors ${
        field.conflict
          ? 'border-amber-400/55 bg-[#24160d]'
          : field.status === 'override'
            ? 'border-[#D89B35]/45 bg-[#1a1212]'
            : 'border-[#D89B35]/18 bg-[#141010]'
      } ${compact ? 'p-3' : 'p-4'} space-y-3`}
    >
      {/* Header row */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-semibold text-[#f3ede2] leading-snug">
              {field.label}
            </h4>
            <StatusBadge field={field} />
            {field.requiresRestart && field.status !== 'default' && field.modifiedSinceBoot && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-display tracking-[0.1em] uppercase border border-orange-400/45 bg-orange-950/50 text-orange-200 whitespace-nowrap">
                <RefreshCw className="h-3 w-3" />
                Restart pendente
              </span>
            )}
            {field.locked && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-display tracking-[0.1em] uppercase border border-purple-400/45 bg-purple-950/50 text-purple-200 whitespace-nowrap">
                <Lock className="h-3 w-3" />
                Travado
              </span>
            )}
            {field.critical && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-display tracking-[0.1em] uppercase border border-red-400/45 bg-red-950/50 text-red-200 whitespace-nowrap">
                <Lock className="h-3 w-3" />
                Crítico
              </span>
            )}
          </div>
          <p className="font-mono-num text-[11px] text-[#96877a] mt-0.5 truncate" title={field.path}>
            {field.path}
          </p>
          {!compact && field.description && (
            <p className="text-xs text-[#c2b6aa] mt-1 leading-relaxed">{field.description}</p>
          )}
        </div>

        <div className="text-right text-[11px] shrink-0">
          <div className="text-[#96877a]">Padrão</div>
          <div className="font-mono-num text-[#c2b6aa]">{formatVal(field.defaultValue, field.unit)}</div>
        </div>
      </div>

      {/* Conflict banner */}
      {field.conflict && (
        <div className="border border-amber-400/40 bg-amber-950/35 p-3 space-y-2">
          <p className="text-xs text-amber-100 leading-relaxed">
            O padrão deste parâmetro mudou de{' '}
            <strong className="font-mono-num">{formatVal(field.defaultSnapshot, field.unit)}</strong> para{' '}
            <strong className="font-mono-num">{formatVal(field.defaultValue, field.unit)}</strong> enquanto há
            um ajuste da equipe ativo (
            <strong className="font-mono-num">{formatVal(field.overrideValue, field.unit)}</strong>).
          </p>
          {!lockedByRole && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleConflict('keep_override')}
                className="btn-secondary text-[10px] py-1.5 px-3 border-amber-400/50 text-amber-100"
              >
                <Check className="h-3.5 w-3.5" />
                Manter ajuste da equipe
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleConflict('adopt_default')}
                className="btn-secondary text-[10px] py-1.5 px-3"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Adotar novo padrão
              </button>
            </div>
          )}
        </div>
      )}

      {/* Control input row */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        {field.type === 'boolean' ? (
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(draft)}
            disabled={lockedByRole || saving}
            onClick={() => setDraft(!draft)}
            className={`inline-flex items-center gap-3 px-3 py-2 border transition-colors min-w-[160px] ${
              draft
                ? 'border-[#D89B35] bg-[#2B080A] text-[#F5D276]'
                : 'border-[#96877a]/35 bg-[#0A0808] text-[#c2b6aa]'
            } ${lockedByRole ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border transition-colors ${
                draft ? 'bg-[#D89B35] border-[#F5D276]' : 'bg-[#1D1515] border-[#96877a]/50'
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 rounded-full bg-[#0A0808] mt-0.5 transition-transform ${
                  draft ? 'translate-x-4' : 'translate-x-0.5'
                }`}
              />
            </span>
            <span className="text-xs font-semibold uppercase tracking-[0.1em]">
              {draft ? 'Ativo' : 'Desativado'}
            </span>
          </button>
        ) : field.type === 'enum' ? (
          <select
            value={String(draft ?? '')}
            disabled={lockedByRole || saving}
            onChange={(e) => {
              const found = (field.options || []).find((o) => String(o.value) === e.target.value);
              setDraft(found ? found.value : e.target.value);
            }}
            className="flex-1 bg-[#0A0808] border border-[#D89B35]/35 text-[#f3ede2] text-sm px-3 py-2 focus:border-[#F5D276]"
          >
            {(field.options || []).map((opt) => (
              <option key={String(opt.value)} value={String(opt.value)}>
                {opt.label}
              </option>
            ))}
          </select>
        ) : isNumeric ? (
          <div className="flex-1 flex items-center gap-3 min-w-0">
            {hasRange && (
              <div className="flex-1 min-w-[120px] flex flex-col gap-1">
                <input
                  type="range"
                  className="accio-range"
                  min={field.min}
                  max={field.max}
                  step={field.sliderStep ?? field.step ?? (field.type === 'integer' ? 1 : 0.05)}
                  value={numericVal}
                  disabled={lockedByRole || saving}
                  onChange={(e) => setDraft(Number(e.target.value))}
                  aria-label={field.label}
                />
                <div className="flex justify-between font-mono-num text-[10px] text-[#96877a]">
                  <span>
                    {field.min}
                    {field.unit ? ` ${field.unit}` : ''}
                  </span>
                  {(field.sliderStep ?? field.step) !== undefined && (
                    <span>slider {field.sliderStep ?? field.step}</span>
                  )}
                  <span>
                    {field.max}
                    {field.unit ? ` ${field.unit}` : ''}
                  </span>
                </div>
              </div>
            )}
            <div className="flex items-center border border-[#D89B35]/35 bg-[#0A0808] shrink-0">
              <input
                type="number"
                min={field.min}
                max={field.max}
                step={field.type === 'integer' ? 1 : 'any'}
                value={Number.isFinite(numericVal) ? numericVal : ''}
                disabled={lockedByRole || saving}
                onChange={(e) => {
                  const raw = e.target.value;
                  setDraft(raw === '' ? NaN : Number(raw));
                }}
                className="w-24 bg-transparent px-2.5 py-1.5 font-mono-num text-sm text-[#F5D276] text-right focus:outline-none"
                aria-label={`${field.label} valor numérico`}
              />
              {field.unit && (
                <span className="px-2 py-1.5 text-[11px] font-mono-num text-[#96877a] border-l border-[#D89B35]/20 bg-[#141010]">
                  {field.unit}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 min-w-0 space-y-2">
            {fileAccept && token && !lockedByRole && (
              <FilePickerField
                token={token}
                accept={fileAccept}
                label="Selecionar arquivo e aplicar"
                hint="Clique para abrir a pasta — salva e aplica automaticamente"
                value={String(draft ?? '')}
                disabled={saving}
                onUploaded={async (res) => {
                  setDraft(res.url);
                  setError(null);
                  await onSave(field.path, res.url, `Arquivo selecionado: ${res.filename}`);
                }}
                onError={(msg) => setError(msg)}
              />
            )}
            <input
              type="text"
              value={String(draft ?? '')}
              disabled={lockedByRole || saving}
              onChange={(e) => setDraft(e.target.value)}
              className="w-full bg-[#0A0808] border border-[#D89B35]/35 text-[#f3ede2] text-sm px-3 py-2 focus:border-[#F5D276]"
            />
          </div>
        )}

        {/* Save / Reset controls */}
        {!lockedByRole && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            {dirty && (
              <input
                type="text"
                placeholder="Motivo (opcional)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSave();
                }}
                className="w-36 bg-[#0A0808] border border-[#D89B35]/30 px-2.5 py-1.5 text-xs text-[#f3ede2] placeholder-[#96877a]"
              />
            )}
            <button
              type="button"
              disabled={!dirty || saving}
              onClick={handleSave}
              className="btn-primary py-1.5 px-3 text-[10px]"
            >
              <Save className="h-3.5 w-3.5" />
              Salvar
            </button>
            {field.status !== 'default' && (
              <button
                type="button"
                disabled={saving}
                onClick={handleReset}
                title="Restaurar para o valor padrão"
                className="btn-secondary py-1.5 px-2.5 text-[10px]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {lockedByRole && field.critical && canWrite && (
        <p className="text-[11px] text-red-200/80 flex items-center gap-1.5">
          <Lock className="h-3 w-3" />
          Somente <strong className="font-mono-num">super_admin</strong> pode editar este parâmetro crítico.
        </p>
      )}

      {field.updatedAt && (
        <p className="text-[11px] text-[#96877a]">
          Último ajuste por{' '}
          <span className="text-[#c2b6aa]">{field.updatedBy?.username || field.updatedBy?.discordId}</span>{' '}
          em <span className="font-mono-num">{new Date(field.updatedAt).toLocaleString('pt-BR')}</span>
          {field.reason ? ` — “${field.reason}”` : ''}
        </p>
      )}

      {error && <p className="text-xs text-red-300">{error}</p>}
    </div>
  );
};
