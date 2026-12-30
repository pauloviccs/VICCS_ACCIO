import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Edit3,
  Eye,
  Filter,
  History,
  Image as ImageIcon,
  Layers,
  Package,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ApiError, dashboardApi } from '../lib/api';
import type {
  CatalogItem,
  HistoryEntry,
  ItemKind,
  ItemQuality,
  ItemRarity,
  ItemStage,
  ItemsCatalogResponse,
  StaffUser,
} from '../types';
import { ArcaneFrame } from './ArcaneOrnaments';
import { HistoryDrawer } from './HistoryDrawer';

interface ItemsSectionProps {
  token: string;
  user: StaffUser;
  onNotify: (type: 'ok' | 'error', message: string) => void;
}

const STAGE_LABELS: Record<ItemStage, string> = {
  none: 'Nenhum',
  raw: 'Bruto',
  refined: 'Refinado',
  final: 'Final',
};

const QUALITY_LABELS: Record<ItemQuality, string> = {
  common: 'Comum',
  fine: 'Fina',
  superior: 'Superior',
  masterwork: 'Obra-Prima',
};

const RARITY_LABELS: Record<ItemRarity, string> = {
  common: 'Comum',
  uncommon: 'Incomum',
  rare: 'Raro',
  arcane: 'Arcano',
  legendary: 'Lendário',
};

const KIND_LABELS: Record<ItemKind, string> = {
  item: 'Item',
  gear: 'Equipamento',
  tool: 'Ferramenta',
  mount: 'Montaria',
  consumable: 'Consumível',
};

const RARITY_STYLE: Record<ItemRarity, string> = {
  common: 'border-[#96877a]/40 text-[#c2b6aa] bg-[#1a1616]',
  uncommon: 'border-emerald-500/45 text-emerald-300 bg-emerald-950/40',
  rare: 'border-sky-400/50 text-sky-300 bg-sky-950/40',
  arcane: 'border-purple-400/55 text-purple-300 bg-purple-950/45',
  legendary: 'border-[#F5D276]/70 text-[#F5D276] bg-[#2B080A]',
};

const RARITY_LEFT_BORDER: Record<ItemRarity, string> = {
  common: 'border-l-[#96877a]/50',
  uncommon: 'border-l-emerald-400/75',
  rare: 'border-l-sky-400/80',
  arcane: 'border-l-purple-400/85',
  legendary: 'border-l-[#F5D276]',
};

const STAGE_STYLE: Record<ItemStage, string> = {
  none: 'border-[#96877a]/25 text-[#96877a] bg-[#120e0e]',
  raw: 'border-amber-600/45 text-amber-300 bg-amber-950/40',
  refined: 'border-sky-500/40 text-sky-200 bg-sky-950/35',
  final: 'border-[#D89B35]/60 text-[#F5D276] bg-[#2B080A]',
};

const ITEM_ID_CLIENT_RE = /^[a-z0-9][a-z0-9:_-]{0,63}$/;
const UNSAFE_PROTO_RE = /^(?:javascript|data|vbscript|file|blob|https?|ftp):/i;
const WINDOWS_DRIVE_RE = /^[a-zA-Z]:/;

function validateClientAssetPath(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.includes('\\') || trimmed.includes('..') || /[<>]/.test(trimmed)) {
    return 'Caminho inválido (sem "..", "\\" ou HTML).';
  }
  if (trimmed.startsWith('fw://')) {
    const rest = trimmed.slice(5);
    if (!rest || rest.startsWith('/') || rest.includes('?') || rest.includes('#')) {
      return 'Caminho fw:// inválido.';
    }
    return null;
  }
  if (UNSAFE_PROTO_RE.test(trimmed) || WINDOWS_DRIVE_RE.test(trimmed)) {
    return 'Protocolo proibido. Use fw://..., /assets/... ou caminho relativo seguro.';
  }
  if (trimmed.startsWith('/assets/')) {
    if (trimmed.length <= 8 || trimmed.includes('?') || trimmed.includes('#')) {
      return 'Caminho /assets/... inválido.';
    }
    return null;
  }
  if (trimmed.startsWith('/') || trimmed.includes(':')) {
    return 'Use apenas fw://..., /assets/... ou caminho relativo seguro.';
  }
  return null;
}

interface ItemFormState {
  id: string;
  label: string;
  description: string;
  category: string;
  stage: ItemStage;
  tier: string;
  quality: ItemQuality;
  rarity: ItemRarity;
  kind: ItemKind;
  icon: string;
  image: string;
  w: string;
  h: string;
  rotatable: boolean;
  weightKg: string;
  maxStack: string;
  buyPrice: string;
  sellPrice: string;
  equipable: boolean;
  equipSlot: string;
  nativeGearId: string;
  consumable: boolean;
  effectJson: string;
  recipeMaterial: boolean;
  durabilityMax: string;
  repairMaterial: string;
  aliasesText: string;
  reason: string;
}

const EMPTY_FORM: ItemFormState = {
  id: '',
  label: '',
  description: '',
  category: 'Ingredientes & Outros',
  stage: 'raw',
  tier: '1',
  quality: 'common',
  rarity: 'common',
  kind: 'item',
  icon: '',
  image: '',
  w: '1',
  h: '1',
  rotatable: true,
  weightKg: '0.2',
  maxStack: '99',
  buyPrice: '10',
  sellPrice: '4',
  equipable: false,
  equipSlot: '',
  nativeGearId: '',
  consumable: false,
  effectJson: '',
  recipeMaterial: false,
  durabilityMax: '',
  repairMaterial: '',
  aliasesText: '',
  reason: '',
};

function itemToForm(item: CatalogItem): ItemFormState {
  return {
    id: item.id,
    label: item.label,
    description: item.description || '',
    category: item.category || 'Ingredientes & Outros',
    stage: item.stage || 'none',
    tier: String(item.tier ?? 1),
    quality: item.quality || 'common',
    rarity: item.rarity || 'common',
    kind: item.kind || 'item',
    icon: item.icon || '',
    image: item.image || '',
    w: String(item.w ?? 1),
    h: String(item.h ?? 1),
    rotatable: item.rotatable !== false,
    weightKg: String(item.weightKg ?? 0),
    maxStack: String(item.maxStack ?? 99),
    buyPrice: String(item.buyPrice ?? 0),
    sellPrice: String(item.sellPrice ?? 0),
    equipable: Boolean(item.equipable),
    equipSlot: item.equipSlot || '',
    nativeGearId: item.nativeGearId || '',
    consumable: Boolean(item.consumable),
    effectJson: item.effect ? JSON.stringify(item.effect, null, 2) : '',
    recipeMaterial: Boolean(item.recipeMaterial),
    durabilityMax: item.durabilityMax ? String(item.durabilityMax) : '',
    repairMaterial: item.repairMaterial || '',
    aliasesText: (item.aliases || []).join(', '),
    reason: '',
  };
}

function resolvePreviewUrl(raw: string): string | null {
  const clean = (raw || '').trim();
  if (!clean) return null;
  if (clean.startsWith('/assets/')) return clean;
  const fwMatch = clean.match(/^fw:\/\/resources\/((?:viccs|hmp)-[a-z0-9-]+\/(?:ui\/assets|dist\/icons)\/.+)$/i);
  if (fwMatch) {
    return `/api/item-assets/${fwMatch[1]}`;
  }
  return null;
}

function AssetPreview({
  src,
  label,
  itemId,
  size = 'md',
}: {
  src: string;
  label: string;
  itemId?: string;
  size?: 'sm' | 'md';
}) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [src]);

  const clean = (src || '').trim();
  const dim = size === 'sm' ? 'h-10 w-10' : 'h-20 w-20';
  const validationErr = clean ? validateClientAssetPath(clean) : null;

  if (!clean || validationErr) {
    return (
      <div
        className={`${dim} shrink-0 border border-[#D89B35]/25 bg-[#0A0808] flex items-center justify-center text-[#96877a]`}
        title={validationErr || 'Sem imagem definida'}
      >
        <Package className={size === 'sm' ? 'h-4 w-4' : 'h-6 w-6'} />
      </div>
    );
  }

  const previewUrl = resolvePreviewUrl(clean);
  if (previewUrl && !broken) {
    return (
      <img
        src={previewUrl}
        alt={label}
        title={clean}
        loading="lazy"
        onError={() => {
          console.warn('[items-panel] thumbnail falhou:', {
            itemId: itemId || undefined,
            label,
            rawUrl: clean,
            resolvedUrl: previewUrl,
          });
          setBroken(true);
        }}
        className={`${dim} shrink-0 border border-[#D89B35]/35 bg-[#0A0808] object-contain p-0.5`}
      />
    );
  }

  if (previewUrl && broken) {
    const errorTitle = [
      `Thumbnail falhou ao carregar (${itemId || label}).`,
      `URL original: ${clean}`,
      `URL resolvida: ${previewUrl}`,
      'Verifique se o asset existe no build dist/ ou em /api/item-assets.',
    ].join('\n');
    return (
      <div
        role="img"
        aria-label={`Thumbnail falhou: ${label}`}
        className={`${dim} shrink-0 border border-amber-500/60 bg-amber-950/45 flex flex-col items-center justify-center px-0.5 text-center gap-0.5`}
        title={errorTitle}
      >
        <AlertTriangle className={size === 'sm' ? 'h-3.5 w-3.5 text-amber-300' : 'h-5 w-5 text-amber-300'} />
        <span className="font-mono-num text-[8px] leading-none uppercase text-amber-200 font-semibold">
          falhou
        </span>
        {size === 'md' && (
          <span className="font-mono-num text-[8px] leading-tight text-amber-300/90">
            dist / api
          </span>
        )}
      </div>
    );
  }

  if (clean.startsWith('fw://')) {
    const fileName = clean.split('/').pop() || clean;
    return (
      <div
        className={`${dim} shrink-0 border border-[#D89B35]/40 bg-[#1a1212] flex flex-col items-center justify-center px-1 text-center`}
        title={`Caminho fw:// fora do proxy /api/item-assets (use ui/assets ou dist/icons): ${clean}`}
      >
        <ImageIcon className={size === 'sm' ? 'h-3.5 w-3.5 text-[#D89B35]' : 'h-5 w-5 text-[#D89B35] mb-1'} />
        {size === 'md' && (
          <span className="font-mono-num text-[9px] leading-tight text-[#F5D276] truncate w-full">
            {fileName}
          </span>
        )}
        <span className="font-mono-num text-[8px] uppercase text-[#96877a]">fw://</span>
      </div>
    );
  }

  return (
    <div
      className={`${dim} shrink-0 border border-[#D89B35]/25 bg-[#0A0808] flex flex-col items-center justify-center px-1 text-center`}
      title={clean}
    >
      <ImageIcon className="h-4 w-4 text-[#96877a]" />
      {size === 'md' && (
        <span className="font-mono-num text-[8px] text-[#96877a] truncate w-full mt-0.5">
          {clean.split('/').pop()}
        </span>
      )}
    </div>
  );
}

export const ItemsSection: React.FC<ItemsSectionProps> = ({ token, user, onNotify }) => {
  const [catalog, setCatalog] = useState<ItemsCatalogResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [tierFilter, setTierFilter] = useState('');
  const [rarityFilter, setRarityFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CatalogItem | null>(null);
  const [form, setForm] = useState<ItemFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<HistoryEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<CatalogItem | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleting, setDeleting] = useState(false);

  const isSuperAdmin = user.role === 'super_admin';

  const loadItems = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await dashboardApi.listItems(token, {
        q: searchQuery.trim() || undefined,
        category: categoryFilter || undefined,
        stage: stageFilter || undefined,
        tier: tierFilter || undefined,
        rarity: rarityFilter || undefined,
        owner: ownerFilter || undefined,
      });
      setCatalog(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao carregar catálogo de itens.';
      setLoadError(msg);
      onNotify('error', msg);
    } finally {
      setLoading(false);
    }
  }, [token, searchQuery, categoryFilter, stageFilter, tierFilter, rarityFilter, ownerFilter, onNotify]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadItems();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [loadItems]);

  useEffect(() => {
    if (!editorOpen && !deleteTarget) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (deleteTarget) setDeleteTarget(null);
        else if (editorOpen) setEditorOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editorOpen, deleteTarget]);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await dashboardApi.listItemsHistory(token, 100);
      setHistoryEntries(res.history);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao carregar histórico de itens.');
    } finally {
      setLoadingHistory(false);
    }
  }, [token, onNotify]);

  const openCreate = () => {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setEditorOpen(true);
  };

  const openEdit = (item: CatalogItem) => {
    setEditingItem(item);
    setForm(itemToForm(item));
    setFormError(null);
    setEditorOpen(true);
  };

  const openHistory = () => {
    setHistoryOpen(true);
    void loadHistory();
  };

  const handleUndo = async (entry: HistoryEntry) => {
    setUndoingId(entry.id);
    try {
      await dashboardApi.undoItemHistory(token, entry.id);
      await Promise.all([loadItems(), loadHistory()]);
      onNotify('ok', `Alteração desfeita (${entry.path}) — watcher do servidor aplica em até 5s.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao desfazer alteração.');
    } finally {
      setUndoingId(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user.canWrite) return;
    setFormError(null);

    const id = form.id.trim();
    if (!ITEM_ID_CLIENT_RE.test(id)) {
      setFormError('ID inválido. Use letras minúsculas, números, ":", "_" ou "-" (1–64 chars).');
      return;
    }
    const label = form.label.trim();
    if (!label) {
      setFormError('Informe o nome do item em PT-BR.');
      return;
    }
    if (/[<>]/.test(label) || /[<>]/.test(form.description) || /[<>]/.test(form.category)) {
      setFormError('HTML não é permitido em nome, descrição ou categoria.');
      return;
    }
    const iconErr = validateClientAssetPath(form.icon);
    if (iconErr) {
      setFormError(`Ícone: ${iconErr}`);
      return;
    }
    const imageErr = validateClientAssetPath(form.image);
    if (imageErr) {
      setFormError(`Imagem: ${imageErr}`);
      return;
    }

    const w = Number(form.w);
    const h = Number(form.h);
    const tier = Number(form.tier);
    const weightKg = Number(form.weightKg);
    const maxStack = Number(form.maxStack);
    const buyPrice = Number(form.buyPrice);
    const sellPrice = Number(form.sellPrice);

    if (!Number.isInteger(tier) || tier < 1 || tier > 5) {
      setFormError('Tier deve ser um inteiro entre 1 e 5.');
      return;
    }
    if (!Number.isInteger(w) || w < 1 || w > 6 || !Number.isInteger(h) || h < 1 || h > 6) {
      setFormError('Tamanho W×H deve usar inteiros entre 1 e 6.');
      return;
    }
    if (!Number.isFinite(weightKg) || weightKg < 0 || weightKg > 1000) {
      setFormError('Peso deve estar entre 0 e 1000 kg.');
      return;
    }
    if (!Number.isInteger(maxStack) || maxStack < 1 || maxStack > 10000) {
      setFormError('Empilhamento máximo deve ser um inteiro entre 1 e 10000.');
      return;
    }
    if (!Number.isInteger(buyPrice) || buyPrice < 0 || !Number.isInteger(sellPrice) || sellPrice < 0) {
      setFormError('Preços de compra e venda devem ser inteiros >= 0 em Galeões.');
      return;
    }

    let effect: Record<string, unknown> | null = null;
    if (form.effectJson.trim()) {
      try {
        const parsed = JSON.parse(form.effectJson);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          setFormError('O campo Efeito JSON deve ser um objeto (ex.: { "healthDelta": 25 }).');
          return;
        }
        effect = parsed as Record<string, unknown>;
      } catch {
        setFormError('JSON inválido no campo Efeito.');
        return;
      }
    }

    const durabilityMax = form.durabilityMax.trim() ? Number(form.durabilityMax) : null;
    if (durabilityMax !== null && (!Number.isInteger(durabilityMax) || durabilityMax < 1 || durabilityMax > 100000)) {
      setFormError('Durabilidade máxima deve ser um inteiro entre 1 e 100000.');
      return;
    }

    const repairMaterial = form.repairMaterial.trim() || null;
    if (repairMaterial && !ITEM_ID_CLIENT_RE.test(repairMaterial)) {
      setFormError('ID do material de reparo inválido.');
      return;
    }

    const aliases = form.aliasesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: Partial<CatalogItem> = {
      id,
      label,
      description: form.description.trim(),
      category: form.category.trim(),
      stage: form.stage,
      tier,
      quality: form.quality,
      rarity: form.rarity,
      kind: form.kind,
      icon: form.icon.trim(),
      image: form.image.trim(),
      w,
      h,
      rotatable: form.rotatable,
      weightKg,
      maxStack,
      buyPrice,
      sellPrice,
      equipable: form.equipable,
      equipSlot: form.equipable ? (form.equipSlot.trim() || null) : null,
      nativeGearId: form.nativeGearId.trim() || null,
      consumable: form.consumable,
      effect,
      recipeMaterial: form.recipeMaterial,
      durabilityMax,
      repairMaterial,
      aliases,
      crystalAllowed: false,
    };

    setSaving(true);
    try {
      if (editingItem) {
        const res = await dashboardApi.updateItem(token, editingItem.id, payload, form.reason.trim());
        onNotify(
          'ok',
          res.unchanged
            ? 'Nenhuma mudança detectada.'
            : 'Alteração gravada — watcher do servidor aplica em até 5s',
        );
      } else {
        await dashboardApi.createItem(token, payload, form.reason.trim());
        onNotify('ok', 'Alteração gravada — watcher do servidor aplica em até 5s');
      }
      setEditorOpen(false);
      await loadItems();
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Falha ao salvar item.';
      setFormError(msg);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !isSuperAdmin) return;
    setDeleting(true);
    try {
      const res = await dashboardApi.deleteItem(token, deleteTarget.id, deleteReason.trim());
      onNotify(
        'ok',
        res.mode === 'override_reverted'
          ? `Override revertido (${deleteTarget.id}) — watcher aplica em até 5s`
          : `Item removido (${deleteTarget.id}) — watcher aplica em até 5s`,
      );
      setDeleteTarget(null);
      setDeleteReason('');
      await loadItems();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Falha ao remover item.');
    } finally {
      setDeleting(false);
    }
  };

  const items = catalog?.items || [];

  const groupedByCategory = useMemo(() => {
    const groups = new Map<string, CatalogItem[]>();
    for (const item of items) {
      const cat = item.category || 'Sem categoria';
      const list = groups.get(cat);
      if (list) list.push(item);
      else groups.set(cat, [item]);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
  }, [items]);

  const kpis = useMemo(() => {
    let raw = 0;
    let refined = 0;
    let final = 0;
    for (const item of items) {
      if (item.stage === 'raw') raw += 1;
      else if (item.stage === 'refined') refined += 1;
      else if (item.stage === 'final') final += 1;
    }
    return { raw, refined, final };
  }, [items]);

  const clearFilters = () => {
    setSearchQuery('');
    setCategoryFilter('');
    setStageFilter('');
    setTierFilter('');
    setRarityFilter('');
    setOwnerFilter('');
  };

  const hasActiveFilters = Boolean(
    searchQuery || categoryFilter || stageFilter || tierFilter || rarityFilter || ownerFilter,
  );

  const iconPreviewErr = form.icon.trim() ? validateClientAssetPath(form.icon) : null;
  const imagePreviewErr = form.image.trim() ? validateClientAssetPath(form.image) : null;

  return (
    <div className="flex-1 min-w-0 p-4 sm:p-6 space-y-5 max-w-[1520px] w-full mx-auto">
      {/* Header */}
      <ArcaneFrame className="p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="eyebrow text-[10px]">Registro Único · viccs-items</span>
              <span className="text-[#96877a]">·</span>
              <span className="font-mono-num text-[11px] text-[#c2b6aa]">
                viccs-items-catalog.json
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-display uppercase tracking-[0.1em] border border-red-400/50 bg-[#2B080A] text-red-200">
                <Ban className="h-3 w-3" />
                Cristais Proibidos
              </span>
            </div>
            <h2 className="font-display text-2xl font-bold text-[#F5D276] tracking-[0.06em]">
              Catálogo de Itens
            </h2>
            <p className="font-serif-editorial text-base text-[#c2b6aa] mt-1">
              Fonte única de itens, materiais, ferramentas e consumíveis. Alterações são gravadas atomicamente e aplicadas pelo watcher do servidor em até 5s.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadItems()}
              disabled={loading}
              className="btn-secondary text-[10px] py-2 px-3"
              title="Recarregar catálogo"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
            <button
              type="button"
              onClick={openHistory}
              className="btn-secondary text-[10px] py-2 px-3"
            >
              <History className="h-3.5 w-3.5" />
              Histórico & Desfazer
            </button>
            {user.canWrite && (
              <button
                type="button"
                onClick={openCreate}
                className="btn-primary text-[10px] py-2 px-4"
              >
                <Plus className="h-3.5 w-3.5" />
                Novo Item
              </button>
            )}
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
          <div className="border border-[#D89B35]/20 bg-[#0f0b0b] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-[#96877a]">Catálogo Total</div>
            <div className="font-mono-num text-lg font-bold text-[#f3ede2]">
              {catalog?.total ?? 0}
            </div>
          </div>
          <div className="border border-[#D89B35]/30 bg-[#1a1212] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-[#D89B35]">Overrides / Custom</div>
            <div className="font-mono-num text-lg font-bold text-[#F5D276]">
              {catalog?.overrideCount ?? 0}
            </div>
          </div>
          <div className="border border-amber-500/30 bg-[#1a130b] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-amber-300">Brutos</div>
            <div className="font-mono-num text-lg font-bold text-amber-200">{kpis.raw}</div>
          </div>
          <div className="border border-sky-400/30 bg-[#0f161b] px-3 py-2">
            <div className="text-[10px] uppercase tracking-[0.1em] text-sky-300">Refinados</div>
            <div className="font-mono-num text-lg font-bold text-sky-200">{kpis.refined}</div>
          </div>
          <div className="border border-[#D89B35]/40 bg-[#210d0f] px-3 py-2 col-span-2 sm:col-span-1">
            <div className="text-[10px] uppercase tracking-[0.1em] text-[#F5D276]">Finais</div>
            <div className="font-mono-num text-lg font-bold text-[#F5D276]">{kpis.final}</div>
          </div>
        </div>

        {catalog && !catalog.seedAvailable && (
          <div className="border border-amber-400/45 bg-amber-950/35 px-3 py-2 text-xs text-amber-100 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />
            <span>
              Seed base <code className="font-mono-num">catalog.default.json</code> ainda não encontrado — exibindo apenas itens salvos em{' '}
              <code className="font-mono-num">server/data/overrides/viccs-items-catalog.json</code>.
            </span>
          </div>
        )}
      </ArcaneFrame>

      {/* Filters */}
      <div className="bg-[#141010] border border-[#D89B35]/22 p-3 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-3.5 w-3.5 text-[#96877a] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por ID, nome PT-BR, descrição ou alias…"
              className="w-full bg-[#0A0808] border border-[#D89B35]/30 pl-8 pr-3 py-1.5 text-xs text-[#f3ede2] placeholder-[#96877a] focus:border-[#F5D276]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Filter className="h-3.5 w-3.5 text-[#D89B35] shrink-0" />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-[#0A0808] border border-[#D89B35]/30 px-2.5 py-1.5 text-xs text-[#f3ede2]"
              aria-label="Filtrar por categoria"
            >
              <option value="">Todas categorias</option>
              {(catalog?.categories || []).map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>

            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="bg-[#0A0808] border border-[#D89B35]/30 px-2.5 py-1.5 text-xs text-[#f3ede2]"
              aria-label="Filtrar por estágio"
            >
              <option value="">Todos estágios</option>
              <option value="raw">Bruto</option>
              <option value="refined">Refinado</option>
              <option value="final">Final</option>
              <option value="none">Nenhum</option>
            </select>

            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value)}
              className="bg-[#0A0808] border border-[#D89B35]/30 px-2.5 py-1.5 text-xs text-[#f3ede2]"
              aria-label="Filtrar por tier"
            >
              <option value="">Todos tiers</option>
              {[1, 2, 3, 4, 5].map((t) => (
                <option key={t} value={String(t)}>T{t}</option>
              ))}
            </select>

            <select
              value={rarityFilter}
              onChange={(e) => setRarityFilter(e.target.value)}
              className="bg-[#0A0808] border border-[#D89B35]/30 px-2.5 py-1.5 text-xs text-[#f3ede2]"
              aria-label="Filtrar por raridade"
            >
              <option value="">Todas raridades</option>
              {(Object.keys(RARITY_LABELS) as ItemRarity[]).map((r) => (
                <option key={r} value={r}>{RARITY_LABELS[r]}</option>
              ))}
            </select>

            <select
              value={ownerFilter}
              onChange={(e) => setOwnerFilter(e.target.value)}
              className="bg-[#0A0808] border border-[#D89B35]/30 px-2.5 py-1.5 text-xs text-[#f3ede2]"
              aria-label="Filtrar por owner"
            >
              <option value="">Todos owners</option>
              {(catalog?.owners || []).map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="btn-secondary py-1.5 px-2.5 text-[10px]"
              >
                Limpar
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      {loadError && (
        <div className="border border-red-500/55 bg-red-950/60 px-4 py-3 text-xs text-red-100 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-red-300 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {loading && !catalog ? (
        <div className="border border-[#D89B35]/20 bg-[#141010] p-8 text-center text-sm text-[#96877a]">
          Carregando catálogo de itens…
        </div>
      ) : groupedByCategory.length === 0 ? (
        <ArcaneFrame className="p-8 text-center space-y-3">
          <Layers className="h-8 w-8 text-[#D89B35] mx-auto opacity-80" />
          <h3 className="font-display text-lg font-bold text-[#F5D276]">
            {hasActiveFilters ? 'Nenhum item corresponde aos filtros' : 'Catálogo ainda vazio'}
          </h3>
          <p className="text-sm text-[#c2b6aa] max-w-lg mx-auto">
            {hasActiveFilters
              ? 'Ajuste a busca ou limpe os filtros para visualizar outros itens.'
              : 'Crie o primeiro item customizado clicando em "+ Novo Item".'}
          </p>
          {user.canWrite && !hasActiveFilters && (
            <button type="button" onClick={openCreate} className="btn-primary mt-2">
              <Plus className="h-4 w-4" />
              Novo Item
            </button>
          )}
        </ArcaneFrame>
      ) : (
        <div className="space-y-6">
          {groupedByCategory.map(([categoryName, categoryItems]) => (
            <section key={categoryName} className="space-y-2.5">
              <h3 className="font-display text-sm font-bold tracking-[0.12em] uppercase text-[#F5D276] border-b border-[#D89B35]/25 pb-2 flex items-center justify-between gap-2">
                <span>{categoryName}</span>
                <span className="font-mono-num text-[11px] text-[#96877a] font-normal">
                  {categoryItems.length} item(ns)
                </span>
              </h3>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                {categoryItems.map((item) => {
                  const canRemove = isSuperAdmin && (item.source === 'custom' || item.hasOverride);
                  return (
                    <article
                      key={item.id}
                      className={`border border-[#D89B35]/22 border-l-4 ${RARITY_LEFT_BORDER[item.rarity]} bg-[#141010] hover:bg-[#191313] transition-colors p-3.5 flex items-start gap-3`}
                    >
                      <AssetPreview src={item.image || item.icon} label={item.label} itemId={item.id} size="sm" />

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-sm font-semibold text-[#f3ede2] truncate">
                              {item.label}
                            </h4>
                            <p className="font-mono-num text-[11px] text-[#96877a] truncate">
                              {item.id} · {KIND_LABELS[item.kind]} · {item.owner}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="btn-secondary py-1 px-2 text-[10px]"
                              title={user.canWrite ? 'Editar item' : 'Visualizar detalhes'}
                            >
                              {user.canWrite ? (
                                <>
                                  <Edit3 className="h-3 w-3" />
                                  Editar
                                </>
                              ) : (
                                <>
                                  <Eye className="h-3 w-3" />
                                  Ver
                                </>
                              )}
                            </button>
                            {canRemove && (
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteTarget(item);
                                  setDeleteReason('');
                                }}
                                className="btn-secondary py-1 px-2 text-[10px] border-red-500/45 text-red-200 hover:border-red-400 hover:bg-red-950/60"
                                title={item.isBase ? 'Reverter override ao padrão' : 'Remover item custom'}
                              >
                                {item.isBase ? (
                                  <RotateCcw className="h-3 w-3" />
                                ) : (
                                  <Trash2 className="h-3 w-3" />
                                )}
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono-num text-[10px] px-1.5 py-0.5 border border-[#D89B35]/35 bg-[#1a1212] text-[#F5D276]">
                            T{item.tier}
                          </span>
                          <span className={`font-display text-[9px] uppercase tracking-[0.1em] px-1.5 py-0.5 border ${STAGE_STYLE[item.stage]}`}>
                            {STAGE_LABELS[item.stage]}
                          </span>
                          <span className={`font-display text-[9px] uppercase tracking-[0.1em] px-1.5 py-0.5 border ${RARITY_STYLE[item.rarity]}`}>
                            {RARITY_LABELS[item.rarity]}
                          </span>
                          <span className="font-mono-num text-[10px] px-1.5 py-0.5 border border-[#D89B35]/20 bg-[#0A0808] text-[#c2b6aa]">
                            {QUALITY_LABELS[item.quality]}
                          </span>
                          {item.source === 'custom' && (
                            <span className="font-mono-num text-[10px] px-1.5 py-0.5 border border-[#D89B35]/55 bg-[#2B080A] text-[#F5D276]">
                              custom
                            </span>
                          )}
                          {item.source === 'override' && (
                            <span className="font-mono-num text-[10px] px-1.5 py-0.5 border border-amber-400/50 bg-amber-950/50 text-amber-200">
                              override
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num text-[11px] text-[#c2b6aa]">
                          <span>{item.w}×{item.h}</span>
                          <span>{item.weightKg} kg</span>
                          <span>Stack {item.maxStack}</span>
                          <span className="text-[#F5D276]">
                            Compra {item.buyPrice}G / Venda {item.sellPrice}G
                          </span>
                          {item.durabilityMax ? (
                            <span>Durab. {item.durabilityMax}</span>
                          ) : null}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Create / Edit Drawer */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/75">
          <div className="w-full max-w-2xl bg-[#141010] border-l border-[#D89B35]/45 h-full flex flex-col panel-enter">
            <header className="px-5 py-4 border-b border-[#D89B35]/30 flex items-center justify-between gap-3 bg-[#2B080A]">
              <div className="min-w-0">
                <p className="eyebrow text-[10px] text-[#F5D276]">
                  {editingItem ? (user.canWrite ? 'Editar Item' : 'Detalhes do Item') : 'Novo Item Custom'}
                </p>
                <h2 className="font-display text-lg font-bold text-[#F5D276] truncate">
                  {editingItem ? `${editingItem.label} (${editingItem.id})` : 'Cadastrar no Registro Único'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="btn-secondary p-2"
                aria-label="Fechar formulário"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <form onSubmit={handleSave} className="flex-1 overflow-y-auto custom-scrollbar p-5 space-y-5">
              {/* Crystal Ban Banner */}
              <div className="border border-red-500/45 bg-[#2B080A]/80 px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-red-100">
                  <Ban className="h-4 w-4 text-red-300 shrink-0" />
                  <span>
                    <strong className="text-[#F5D276]">Cristais proibidos.</strong>{' '}
                    Preços operam exclusivamente em Galeões (<code className="font-mono-num">crystalAllowed: false</code> travado no servidor e na UI).
                  </span>
                </div>
                <span className="font-mono-num text-[10px] px-2 py-0.5 border border-red-400/50 text-red-200 shrink-0">
                  LOCKED
                </span>
              </div>

              {formError && (
                <div className="border border-red-500/60 bg-red-950/75 px-3.5 py-2.5 text-xs text-red-100 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-red-300 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Identidade */}
              <div className="space-y-3">
                <h3 className="font-display text-xs uppercase tracking-[0.14em] text-[#D89B35] border-b border-[#D89B35]/20 pb-1">
                  Identidade
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-id">
                      ID Único *
                    </label>
                    <input
                      id="item-id"
                      type="text"
                      value={form.id}
                      disabled={Boolean(editingItem) || !user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, id: e.target.value.toLowerCase() }))}
                      placeholder="ex.: oak_log_t1"
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 font-mono-num text-xs text-[#F5D276] disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-label">
                      Nome PT-BR *
                    </label>
                    <input
                      id="item-label"
                      type="text"
                      value={form.label}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))}
                      placeholder="ex.: Tora de Carvalho"
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-xs text-[#f3ede2] disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-desc">
                    Descrição
                  </label>
                  <textarea
                    id="item-desc"
                    rows={2}
                    value={form.description}
                    disabled={!user.canWrite}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="Descrição exibida na inspeção do inventário e nas lojas."
                    className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-xs text-[#f3ede2] disabled:opacity-60"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-category">
                      Categoria *
                    </label>
                    <input
                      id="item-category"
                      list="accio-item-categories"
                      type="text"
                      value={form.category}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-xs text-[#f3ede2] disabled:opacity-60"
                    />
                    <datalist id="accio-item-categories">
                      {(catalog?.categories || []).map((cat) => (
                        <option key={cat} value={cat} />
                      ))}
                    </datalist>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-kind">
                      Tipo (kind)
                    </label>
                    <select
                      id="item-kind"
                      value={form.kind}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as ItemKind }))}
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-xs text-[#f3ede2] disabled:opacity-60"
                    >
                      {(Object.keys(KIND_LABELS) as ItemKind[]).map((k) => (
                        <option key={k} value={k}>{KIND_LABELS[k]} ({k})</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Classificação */}
              <div className="space-y-3">
                <h3 className="font-display text-xs uppercase tracking-[0.14em] text-[#D89B35] border-b border-[#D89B35]/20 pb-1">
                  Classificação & Progressão
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-stage">
                      Estágio
                    </label>
                    <select
                      id="item-stage"
                      value={form.stage}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, stage: e.target.value as ItemStage }))}
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-2 text-xs text-[#f3ede2] disabled:opacity-60"
                    >
                      {(Object.keys(STAGE_LABELS) as ItemStage[]).map((s) => (
                        <option key={s} value={s}>{STAGE_LABELS[s]}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-tier">
                      Tier (1–5)
                    </label>
                    <select
                      id="item-tier"
                      value={form.tier}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, tier: e.target.value }))}
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-2 font-mono-num text-xs text-[#F5D276] disabled:opacity-60"
                    >
                      {[1, 2, 3, 4, 5].map((t) => (
                        <option key={t} value={String(t)}>T{t}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-quality">
                      Qualidade
                    </label>
                    <select
                      id="item-quality"
                      value={form.quality}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, quality: e.target.value as ItemQuality }))}
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-2 text-xs text-[#f3ede2] disabled:opacity-60"
                    >
                      {(Object.keys(QUALITY_LABELS) as ItemQuality[]).map((q) => (
                        <option key={q} value={q}>{QUALITY_LABELS[q]}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-rarity">
                      Raridade
                    </label>
                    <select
                      id="item-rarity"
                      value={form.rarity}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, rarity: e.target.value as ItemRarity }))}
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-2.5 py-2 text-xs text-[#f3ede2] disabled:opacity-60"
                    >
                      {(Object.keys(RARITY_LABELS) as ItemRarity[]).map((r) => (
                        <option key={r} value={r}>{RARITY_LABELS[r]}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Ícone & Imagem com preview */}
              <div className="space-y-3">
                <h3 className="font-display text-xs uppercase tracking-[0.14em] text-[#D89B35] border-b border-[#D89B35]/20 pb-1">
                  Ícone & Imagem (fw://, /assets/ ou relativo seguro)
                </h3>
                <div className="flex items-start gap-4">
                  <AssetPreview src={form.image || form.icon} label={form.label || 'Preview'} itemId={form.id || undefined} size="md" />
                  <div className="flex-1 space-y-2.5">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-icon">
                        Ícone
                      </label>
                      <input
                        id="item-icon"
                        type="text"
                        value={form.icon}
                        disabled={!user.canWrite}
                        onChange={(e) => setForm((f) => ({ ...f, icon: e.target.value }))}
                        placeholder="fw://resources/viccs-ui/ui/assets/hl/..."
                        className={`w-full bg-[#0A0808] border px-3 py-1.5 font-mono-num text-[11px] text-[#f3ede2] disabled:opacity-60 ${
                          iconPreviewErr ? 'border-red-500/70' : 'border-[#D89B35]/35'
                        }`}
                      />
                      {iconPreviewErr && <p className="text-[11px] text-red-300">{iconPreviewErr}</p>}
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-image">
                        Imagem
                      </label>
                      <input
                        id="item-image"
                        type="text"
                        value={form.image}
                        disabled={!user.canWrite}
                        onChange={(e) => setForm((f) => ({ ...f, image: e.target.value }))}
                        placeholder="/assets/items/... ou fw://..."
                        className={`w-full bg-[#0A0808] border px-3 py-1.5 font-mono-num text-[11px] text-[#f3ede2] disabled:opacity-60 ${
                          imagePreviewErr ? 'border-red-500/70' : 'border-[#D89B35]/35'
                        }`}
                      />
                      {imagePreviewErr && <p className="text-[11px] text-red-300">{imagePreviewErr}</p>}
                    </div>
                  </div>
                </div>
              </div>

              {/* Grid, Peso & Economia */}
              <div className="space-y-3">
                <h3 className="font-display text-xs uppercase tracking-[0.14em] text-[#D89B35] border-b border-[#D89B35]/20 pb-1">
                  Grade, Peso & Economia (Galeões)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-w">
                      Largura (W 1–6)
                    </label>
                    <input
                      id="item-w"
                      type="number"
                      min={1}
                      max={6}
                      step={1}
                      value={form.w}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, w: e.target.value }))}
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-h">
                      Altura (H 1–6)
                    </label>
                    <input
                      id="item-h"
                      type="number"
                      min={1}
                      max={6}
                      step={1}
                      value={form.h}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, h: e.target.value }))}
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-weight">
                      Peso (kg)
                    </label>
                    <input
                      id="item-weight"
                      type="number"
                      min={0}
                      max={1000}
                      step="0.05"
                      value={form.weightKg}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, weightKg: e.target.value }))}
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-stack">
                      Stack Máx
                    </label>
                    <input
                      id="item-stack"
                      type="number"
                      min={1}
                      max={10000}
                      step={1}
                      value={form.maxStack}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, maxStack: e.target.value }))}
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-buy">
                      Preço Compra (Galeões)
                    </label>
                    <input
                      id="item-buy"
                      type="number"
                      min={0}
                      step={1}
                      value={form.buyPrice}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, buyPrice: e.target.value }))}
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 font-mono-num text-xs text-[#F5D276] disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-sell">
                      Preço Venda (Galeões)
                    </label>
                    <input
                      id="item-sell"
                      type="number"
                      min={0}
                      step={1}
                      value={form.sellPrice}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, sellPrice: e.target.value }))}
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 font-mono-num text-xs text-[#F5D276] disabled:opacity-60"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 border border-[#D89B35]/25 bg-[#0A0808] px-3 py-2 text-xs text-[#f3ede2] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.rotatable}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, rotatable: e.target.checked }))}
                      className="accent-[#D89B35]"
                    />
                    Rotacionável na grade
                  </label>
                </div>
              </div>

              {/* Comportamento: Equipável, Consumível, Material, Durabilidade */}
              <div className="space-y-3">
                <h3 className="font-display text-xs uppercase tracking-[0.14em] text-[#D89B35] border-b border-[#D89B35]/20 pb-1">
                  Comportamento, Ferramenta & Receita
                </h3>

                <div className="flex flex-wrap gap-3">
                  <label className="inline-flex items-center gap-2 border border-[#D89B35]/25 bg-[#0A0808] px-3 py-2 text-xs text-[#f3ede2] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.equipable}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, equipable: e.target.checked }))}
                      className="accent-[#D89B35]"
                    />
                    Equipável
                  </label>
                  <label className="inline-flex items-center gap-2 border border-[#D89B35]/25 bg-[#0A0808] px-3 py-2 text-xs text-[#f3ede2] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.consumable}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, consumable: e.target.checked }))}
                      className="accent-[#D89B35]"
                    />
                    Consumível
                  </label>
                  <label className="inline-flex items-center gap-2 border border-[#D89B35]/25 bg-[#0A0808] px-3 py-2 text-xs text-[#f3ede2] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.recipeMaterial}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, recipeMaterial: e.target.checked }))}
                      className="accent-[#D89B35]"
                    />
                    Material de Receita
                  </label>
                </div>

                {form.equipable && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-slot">
                        Slot (equipSlot)
                      </label>
                      <input
                        id="item-slot"
                        type="text"
                        value={form.equipSlot}
                        disabled={!user.canWrite}
                        onChange={(e) => setForm((f) => ({ ...f, equipSlot: e.target.value }))}
                        placeholder="ex.: Head, Back, main_tool"
                        className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-xs text-[#f3ede2] disabled:opacity-60"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-native-gear">
                        nativeGearId
                      </label>
                      <input
                        id="item-native-gear"
                        type="text"
                        value={form.nativeGearId}
                        disabled={!user.canWrite}
                        onChange={(e) => setForm((f) => ({ ...f, nativeGearId: e.target.value }))}
                        placeholder="opcional"
                        className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-60"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-durability">
                      Durabilidade Máx (opcional)
                    </label>
                    <input
                      id="item-durability"
                      type="number"
                      min={1}
                      max={100000}
                      step={1}
                      value={form.durabilityMax}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, durabilityMax: e.target.value }))}
                      placeholder="vazio = sem desgaste"
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-60"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-repair">
                      Material de Reparo (ID)
                    </label>
                    <input
                      id="item-repair"
                      type="text"
                      value={form.repairMaterial}
                      disabled={!user.canWrite}
                      onChange={(e) => setForm((f) => ({ ...f, repairMaterial: e.target.value.toLowerCase() }))}
                      placeholder="ex.: iron_ingot"
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-effect">
                    Efeito (JSON opcional)
                  </label>
                  <textarea
                    id="item-effect"
                    rows={3}
                    value={form.effectJson}
                    disabled={!user.canWrite}
                    onChange={(e) => setForm((f) => ({ ...f, effectJson: e.target.value }))}
                    placeholder='{ "healthDelta": 25, "hungerDelta": 15 }'
                    className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 font-mono-num text-[11px] text-[#f3ede2] disabled:opacity-60"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-aliases">
                    Aliases (separados por vírgula)
                  </label>
                  <input
                    id="item-aliases"
                    type="text"
                    value={form.aliasesText}
                    disabled={!user.canWrite}
                    onChange={(e) => setForm((f) => ({ ...f, aliasesText: e.target.value }))}
                    placeholder="ex.: diagon_cauldron, cauldron_old"
                    className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 font-mono-num text-xs text-[#f3ede2] disabled:opacity-60"
                  />
                </div>

                {user.canWrite && (
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#f3ede2]" htmlFor="item-reason">
                      Motivo / Nota de auditoria
                    </label>
                    <input
                      id="item-reason"
                      type="text"
                      maxLength={200}
                      value={form.reason}
                      onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                      placeholder="Ex.: Ajuste de preço para pré-update Life Skill"
                      className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-xs text-[#f3ede2]"
                    />
                  </div>
                )}
              </div>

              <footer className="pt-3 border-t border-[#D89B35]/25 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="btn-secondary"
                >
                  Fechar
                </button>
                {user.canWrite && (
                  <button type="submit" disabled={saving} className="btn-primary">
                    <Save className="h-3.5 w-3.5" />
                    {saving ? 'Salvando…' : editingItem ? 'Salvar Alterações' : 'Criar Item'}
                  </button>
                )}
              </footer>
            </form>
          </div>
        </div>
      )}

      {/* Delete / Revert confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <div className="w-full max-w-md panel-enter">
            <ArcaneFrame className="border-red-500/50 overflow-hidden">
              <header className="px-5 py-3.5 border-b border-red-500/35 bg-[#2B080A] flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold uppercase tracking-[0.12em] text-[#F5D276]">
                  {deleteTarget.isBase ? 'Reverter Override' : 'Remover Item Custom'}
                </h3>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="text-[#c2b6aa] hover:text-[#F5D276] p-1 cursor-pointer"
                  aria-label="Cancelar"
                >
                  <X className="h-4 w-4" />
                </button>
              </header>
              <div className="p-5 space-y-3 bg-[#141010]">
                <p className="text-xs text-[#f3ede2] leading-relaxed">
                  {deleteTarget.isBase
                    ? `O override de "${deleteTarget.label}" (${deleteTarget.id}) será removido e o item voltará aos valores originais de catalog.default.json.`
                    : `O item customizado "${deleteTarget.label}" (${deleteTarget.id}) será removido do arquivo viccs-items-catalog.json. Esta ação fica registrada no histórico e pode ser desfeita.`}
                </p>
                <input
                  type="text"
                  maxLength={200}
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Motivo da remoção (auditoria)"
                  className="w-full bg-[#0A0808] border border-[#D89B35]/35 px-3 py-2 text-xs text-[#f3ede2]"
                />
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(null)}
                    className="btn-secondary"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={deleting}
                    onClick={confirmDelete}
                    className="inline-flex items-center gap-1.5 px-4 py-2 border border-red-400/70 bg-red-950/80 text-red-100 font-display text-[11px] font-bold uppercase tracking-[0.12em] hover:bg-red-900/80 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {deleteTarget.isBase ? <RotateCcw className="h-3.5 w-3.5" /> : <Trash2 className="h-3.5 w-3.5" />}
                    {deleting ? 'Processando…' : deleteTarget.isBase ? 'Reverter' : 'Confirmar Remoção'}
                  </button>
                </div>
              </div>
            </ArcaneFrame>
          </div>
        </div>
      )}

      {/* History Drawer */}
      <HistoryDrawer
        open={historyOpen}
        resourceLabel="Itens (viccs-items)"
        entries={historyEntries}
        loading={loadingHistory}
        canWrite={user.canWrite}
        undoingId={undoingId}
        onClose={() => setHistoryOpen(false)}
        onUndo={handleUndo}
      />
    </div>
  );
};
