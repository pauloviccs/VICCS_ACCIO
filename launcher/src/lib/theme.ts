import { CharacterApplication, HouseId, UserRole } from '../types/launcher';

export const HOUSE_META: Record<
  HouseId,
  {
    name: string;
    emblem: string;
    motto: string;
    accent: string;
  }
> = {
  gryffindor: {
    name: 'Grifinória',
    emblem: '/assets/emblemas/gryffindor.png',
    motto: 'Onde habitam os corações indômitos',
    accent: '#ead6a6',
  },
  slytherin: {
    name: 'Sonserina',
    emblem: '/assets/emblemas/slytherin.png',
    motto: 'Aqueles de grande ambição e astúcia',
    accent: '#9fd3b4',
  },
  ravenclaw: {
    name: 'Corvinal',
    emblem: '/assets/emblemas/ravenclaw.png',
    motto: 'O espírito sem limites é o maior tesouro',
    accent: '#b6cbe8',
  },
  hufflepuff: {
    name: 'Lufa-Lufa',
    emblem: '/assets/emblemas/hufflepuff.png',
    motto: 'Onde a lealdade e o esforço imperam',
    accent: '#ead6a6',
  },
};

export function normalizeHouse(raw?: string | null): HouseId | null {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'gryffindor' || clean === 'slytherin' || clean === 'ravenclaw' || clean === 'hufflepuff') {
    return clean;
  }
  return null;
}

export function resolveApplicationHouse(app: CharacterApplication | null): {
  houseKey: HouseId;
  isSorted: boolean;
  meta: (typeof HOUSE_META)[HouseId];
} {
  const sorted = normalizeHouse(app?.sorted_house);
  const preferred = normalizeHouse(app?.preferred_house);
  const houseKey = sorted || preferred || 'gryffindor';
  return {
    houseKey,
    isSorted: Boolean(sorted),
    meta: HOUSE_META[houseKey],
  };
}

export function isStaffRole(role: UserRole | null): boolean {
  return role === 'mod' || role === 'admin' || role === 'super_admin';
}

export function formatTicketCode(app: CharacterApplication | null): string {
  const num = Number(app?.registration_number || 0);
  if (num > 0) return `#ACCIO-${String(num).padStart(4, '0')}`;
  return '#ACCIO-PIONEIRO';
}

export function formatStatusBadge(status?: string): { label: string; toneClass: string } {
  switch (status) {
    case 'approved':
      return {
        label: 'Aprovada · Ministério',
        toneClass: 'border-[#6e9e81]/60 bg-[#123524]/45 text-[#9fd3b4]',
      };
    case 'rejected':
      return {
        label: 'Indeferida',
        toneClass: 'border-[#b5675e]/60 bg-[#5b1009]/45 text-[#f2b8b1]',
      };
    case 'revision_requested':
      return {
        label: 'Revisão Solicitada',
        toneClass: 'border-[#c9b07a]/60 bg-[#2e2410]/45 text-[#ead6a6]',
      };
    case 'deleted':
      return {
        label: 'Deletado',
        toneClass: 'border-[#b5675e]/70 bg-[#5b1009]/60 text-[#f2b8b1]',
      };
    default:
      return {
        label: 'Em Análise',
        toneClass: 'border-[#c9b07a]/40 bg-[#0d1422]/80 text-[#c9b07a]',
      };
  }
}

