export type HouseId = 'gryffindor' | 'slytherin' | 'ravenclaw' | 'hufflepuff';

export type BloodStatus = 'pure-blood' | 'half-blood' | 'muggle-born';

export type DormitoryType = 'witch' | 'wizard';

export type ApplicationStatus = 'pending' | 'approved' | 'rejected' | 'revision_requested' | 'deleted';

export interface CharacterApplication {
  id?: string;
  user_id?: string;
  discord_id: string;
  discord_username: string;
  discord_avatar?: string;
  registration_number?: number;
  first_name: string;
  last_name: string;
  birth_date: string;
  birth_place: string;
  blood_status: BloodStatus;
  dormitory?: DormitoryType;
  preferred_house: HouseId;
  wand_wood: string;
  wand_core: string;
  wand_length: string;
  wand_flexibility: string;
  wand_handle?: string;
  pdf_url?: string;
  patronus?: string;
  character_backstory: string;
  word_count: number;
  rp_experience?: string;
  rules_accepted: boolean;
  status?: ApplicationStatus;
  reviewer_notes?: string;
  reviewed_by?: string;
  sorted_house?: string | null;
  secondary_house?: string | null;
  is_hatstall?: boolean;
  sorted_at?: string | null;
  game_character_id?: number | null;
  last_game_character_id?: number | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  deleted_reason?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface DiscordUser {
  id: string;
  username: string;
  avatar: string | null;
  global_name?: string;
  email?: string;
}

export type UserRole = 'user' | 'student' | 'mod' | 'admin' | 'super_admin';

export interface UserRoleRecord {
  id?: string;
  discord_id: string;
  discord_username: string;
  discord_avatar?: string | null;
  role: UserRole;
  assigned_by?: string;
  created_at?: string;
  updated_at?: string;
}

export interface WandHandleOption {
  id: string;
  name: string;
  family: string;
  colorName: string;
  iconImg: string;
  handleImg: string;
  sketchImg: string;
  description: string;
}

export type NewsCategory = 'atualizacao' | 'evento' | 'loja' | 'comunicado' | 'manutencao';

export interface AccioNewsPost {
  id: string;
  created_at?: string;
  updated_at?: string;
  published_at: string;
  slug?: string | null;
  title: string;
  category: NewsCategory;
  summary: string;
  body: string;
  image_url?: string | null;
  cta_label?: string | null;
  cta_url?: string | null;
  is_pinned: boolean;
  is_published: boolean;
  author_discord_id?: string | null;
  author_name: string;
}

export interface CrystalLedgerEntry {
  id: string;
  created_at: string;
  entry_type: 'purchase' | 'bonus' | 'spend' | 'refund' | 'admin_adjustment';
  amount: number;
  balance_after: number;
  package_id?: string | null;
  character_id?: number | null;
  item_sku?: string | null;
  reason: string;
}

export interface CrystalWalletSummary {
  discord_id: string;
  balance: number;
  lifetime_purchased: number;
  lifetime_bonus: number;
  lifetime_spent: number;
  updated_at?: string | null;
  recent_ledger: CrystalLedgerEntry[];
  schemaReady?: boolean;
}

