/**
 * Catálogo e Configuração Isolada de Cristais (ACCIO Roleplay)
 *
 * REGRAS DE DOMÍNIO (decisoes-noticias-cristais-launcher.md):
 * - Cristais são moeda premium GLOBAL DA CONTA DISCORD (armazenada no Supabase).
 * - NUNCA podem ser convertidos em Galeões (ouro do roleplay in-game).
 *
 * ITENS EM ABERTO (aguardando definição oficial do Paulo):
 * - Gateway / provedor de pagamento (ex.: Stripe, MercadoPago, Pix/Tebex) -> providerStatus: 'pending_definition'
 * - Preços em BRL e quantidades exatas dos pacotes -> priceLabel: 'A definir'
 */

export const CRYSTAL_RULES = {
  currencyName: 'Cristais',
  accountWide: true,
  convertToGalleonsAllowed: false,
  providerStatus: 'pending_definition' as const,
  checkoutEnabled: false,
  paymentProviderName: 'A definir (Paulo)',
  sourceOfTruth: 'Supabase (crystal_wallets + crystal_ledger com idempotência)',
} as const;

export interface CrystalPackageSlot {
  id: string;
  tierLabel: string;
  crystalsLabel: string;
  bonusLabel: string | null;
  priceLabel: string;
  description: string;
  status: 'pending_pricing';
}

export const CRYSTAL_PACKAGE_SLOTS: CrystalPackageSlot[] = [
  {
    id: 'crystal_pack_initiate',
    tierLabel: 'Pacote Inicial',
    crystalsLabel: 'Quantidade a definir',
    bonusLabel: null,
    priceLabel: 'Valor a definir',
    description: 'Porta de entrada para cosméticos de conta, trilhas visuais e itens exclusivos sem vantagem P2W.',
    status: 'pending_pricing',
  },
  {
    id: 'crystal_pack_scholar',
    tierLabel: 'Pacote Acadêmico',
    crystalsLabel: 'Quantidade a definir',
    bonusLabel: 'Bônus % a definir',
    priceLabel: 'Valor a definir',
    description: 'Pacote intermediário para colecionáveis permanentes da conta Discord em todos os personagens.',
    status: 'pending_pricing',
  },
  {
    id: 'crystal_pack_order',
    tierLabel: 'Pacote da Ordem',
    crystalsLabel: 'Quantidade a definir',
    bonusLabel: 'Bônus % a definir',
    priceLabel: 'Valor a definir',
    description: 'Pacote de apoiador com maior eficiência para apoiadores oficiais do ACCIO Roleplay.',
    status: 'pending_pricing',
  },
];

export function formatCrystalBalance(balance: number | null | undefined): string {
  const safe = Number.isFinite(Number(balance)) ? Math.max(0, Math.floor(Number(balance))) : 0;
  return safe.toLocaleString('pt-BR');
}
