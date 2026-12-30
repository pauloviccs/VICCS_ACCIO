import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Layers } from 'lucide-react';
import type { BalanceCollection, BalanceField } from '../types';
import { FieldControl } from './FieldControl';

interface CollectionEditorProps {
  collection: BalanceCollection;
  searchQuery: string;
  onlyChanged: boolean;
  canWrite: boolean;
  canEditCritical: boolean;
  savingPath: string | null;
  onSave: (path: string, value: unknown, reason: string) => Promise<void>;
  onReset: (path: string, reason: string) => Promise<void>;
  onResolveConflict: (
    path: string,
    action: 'keep_override' | 'adopt_default',
    reason: string,
  ) => Promise<void>;
}

function summarizeField(field: BalanceField): string {
  if (field.type === 'boolean') return field.effectiveValue ? 'On' : 'Off';
  return field.unit ? `${String(field.effectiveValue)}${field.unit}` : String(field.effectiveValue ?? '—');
}

export const CollectionEditor: React.FC<CollectionEditorProps> = ({
  collection,
  searchQuery,
  onlyChanged,
  canWrite,
  canEditCritical,
  savingPath,
  onSave,
  onReset,
  onResolveConflict,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const q = searchQuery.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    return collection.items.filter((item) => {
      const hasStatusChange = item.fields.some((f) => f.status !== 'default');
      if (onlyChanged && !hasStatusChange) return false;
      if (!q) return true;
      if (item.label.toLowerCase().includes(q) || item.id.toLowerCase().includes(q)) return true;
      if (item.meta.toLowerCase().includes(q)) return true;
      return item.fields.some(
        (f) => f.label.toLowerCase().includes(q) || f.path.toLowerCase().includes(q),
      );
    });
  }, [collection.items, onlyChanged, q]);

  if (filteredItems.length === 0) return null;

  const previewSpecs = collection.itemFields.slice(0, 4);
  const modifiedItemsCount = collection.items.filter((i) =>
    i.fields.some((f) => f.status !== 'default'),
  ).length;
  const conflictItemsCount = collection.items.filter((i) =>
    i.fields.some((f) => f.conflict),
  ).length;

  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D89B35]/25 pb-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <Layers className="h-4 w-4 text-[#D89B35] shrink-0" />
          <h3 className="font-display text-sm font-bold tracking-[0.12em] uppercase text-[#F5D276] truncate">
            {collection.label}
          </h3>
          <span className="font-mono-num text-[11px] px-2 py-0.5 border border-[#D89B35]/30 bg-[#1D1515] text-[#c2b6aa]">
            {filteredItems.length} / {collection.count}
          </span>
          {modifiedItemsCount > 0 && (
            <span className="font-mono-num text-[10px] px-2 py-0.5 border border-[#D89B35]/50 bg-[#2B080A] text-[#F5D276]">
              {modifiedItemsCount} alt.
            </span>
          )}
          {conflictItemsCount > 0 && (
            <span className="font-mono-num text-[10px] px-2 py-0.5 border border-amber-400/60 bg-amber-950/60 text-amber-200">
              {conflictItemsCount} confl.
            </span>
          )}
        </div>
        {collection.description && (
          <p className="text-xs text-[#96877a]">{collection.description}</p>
        )}
      </div>

      {/* Compact accordion table */}
      <div className="border border-[#D89B35]/25 bg-[#141010] divide-y divide-[#D89B35]/14 overflow-x-auto">
        {filteredItems.map((item) => {
          const isOpen = expandedId === item.id;
          const hasOverride = item.fields.some((f) => f.status === 'override');
          const hasConflict = item.fields.some((f) => f.conflict);

          return (
            <div key={item.id}>
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : item.id)}
                className={`w-full text-left px-3.5 py-2.5 flex items-center gap-3 transition-colors cursor-pointer ${
                  isOpen
                    ? 'bg-[#2B080A]/55'
                    : hasConflict
                      ? 'bg-amber-950/25 hover:bg-amber-950/40'
                      : hasOverride
                        ? 'bg-[#1d1414] hover:bg-[#241919]'
                        : 'hover:bg-[#1D1515]'
                }`}
              >
                <span className="text-[#D89B35] shrink-0">
                  {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </span>

                <div className="min-w-[160px] flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-[#f3ede2] truncate">
                      {item.label}
                    </span>
                    {hasConflict && (
                      <span className="text-[9px] font-display uppercase tracking-[0.12em] px-1.5 py-0.5 border border-amber-400/60 text-amber-200 bg-amber-950/60">
                        Conflito
                      </span>
                    )}
                    {!hasConflict && hasOverride && (
                      <span className="text-[9px] font-display uppercase tracking-[0.12em] px-1.5 py-0.5 border border-[#D89B35]/55 text-[#F5D276] bg-[#2B080A]">
                        Override
                      </span>
                    )}
                  </div>
                  <div className="font-mono-num text-[10px] text-[#96877a] truncate">
                    {item.id}
                    {item.meta ? ` · ${item.meta}` : ''}
                  </div>
                </div>

                {/* Compact preview metrics */}
                <div className="hidden md:flex items-center gap-3 shrink-0">
                  {previewSpecs.map((spec) => {
                    const f = item.fields.find((x) => x.key === spec.key);
                    if (!f) return null;
                    return (
                      <div key={spec.key} className="text-right min-w-[68px]">
                        <div className="text-[9px] uppercase tracking-[0.08em] text-[#96877a] truncate">
                          {spec.label}
                        </div>
                        <div
                          className={`font-mono-num text-xs ${
                            f.conflict
                              ? 'text-amber-300'
                              : f.status === 'override'
                                ? 'text-[#F5D276]'
                                : 'text-[#c2b6aa]'
                          }`}
                        >
                          {summarizeField(f)}
                        </div>
                      </div>
                    );
                  })}
                  {previewSpecs.length === 0 && item.fields[0] && (
                    <div className="text-right min-w-[80px]">
                      <div
                        className={`font-mono-num text-xs ${
                          item.fields[0].conflict
                            ? 'text-amber-300'
                            : item.fields[0].status === 'override'
                              ? 'text-[#F5D276]'
                              : 'text-[#c2b6aa]'
                        }`}
                      >
                        {summarizeField(item.fields[0])}
                      </div>
                    </div>
                  )}
                </div>
              </button>

              {isOpen && (
                <div className="p-3 bg-[#0f0b0b] border-t border-[#D89B35]/20 grid grid-cols-1 xl:grid-cols-2 gap-3">
                  {item.fields.map((field) => (
                    <FieldControl
                      key={field.path}
                      field={field}
                      canWrite={canWrite}
                      canEditCritical={canEditCritical}
                      saving={savingPath === field.path}
                      onSave={onSave}
                      onReset={onReset}
                      onResolveConflict={onResolveConflict}
                      compact
                    />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
