import { supabase } from './supabase';

export interface LauncherReleaseInfo {
  semver: string;
  displayVersion: string;
  channel: string;
  githubRepo: string | null;
  releaseTag: string | null;
  installerUrl: string | null;
  installerSha256: string | null;
  releaseNotes: string;
  hasValidUrl: boolean;
  hasValidSha256: boolean;
  source: 'supabase' | 'fallback';
  updatedAt: string | null;
}

const CACHE_TTL_MS = 60_000;
const DEFAULT_TIMEOUT_MS = 6_000;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;

const FALLBACK_RELEASE: LauncherReleaseInfo = {
  semver: '0.0.10',
  displayVersion: 'v0.0.10.a',
  channel: 'alpha',
  githubRepo: null,
  releaseTag: null,
  installerUrl: null,
  installerSha256: null,
  releaseNotes: '',
  hasValidUrl: false,
  hasValidSha256: false,
  source: 'fallback',
  updatedAt: null,
};

let cachedRelease: LauncherReleaseInfo | null = null;
let cachedAtMs = 0;

export function isValidInstallerUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\u0000-\u001F\u007F<>]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeSha256(rawHash: unknown): string | null {
  if (typeof rawHash !== 'string') return null;
  const trimmed = rawHash.trim().toLowerCase();
  return SHA256_HEX_RE.test(trimmed) ? trimmed : null;
}

function asCleanString(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.trim();
}

export function parseLauncherManifestValue(
  rawValue: unknown,
  updatedAt: string | null = null,
): LauncherReleaseInfo {
  const root =
    rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)
      ? (rawValue as Record<string, unknown>)
      : {};
  const launcher =
    root.launcher && typeof root.launcher === 'object' && !Array.isArray(root.launcher)
      ? (root.launcher as Record<string, unknown>)
      : null;

  if (!launcher) {
    return { ...FALLBACK_RELEASE, updatedAt };
  }

  const rawUrl = asCleanString(launcher.installerUrl, '');
  const validUrl = isValidInstallerUrl(rawUrl) ? rawUrl : null;
  const validSha = normalizeSha256(launcher.installerSha256);

  const semver = asCleanString(launcher.semver, FALLBACK_RELEASE.semver);
  const displayVersion = asCleanString(
    launcher.displayVersion,
    semver ? `v${semver}` : FALLBACK_RELEASE.displayVersion,
  );

  return {
    semver,
    displayVersion,
    channel: asCleanString(launcher.channel, FALLBACK_RELEASE.channel),
    githubRepo: asCleanString(launcher.githubRepo, '') || null,
    releaseTag: asCleanString(launcher.releaseTag, '') || null,
    installerUrl: validUrl,
    installerSha256: validSha,
    releaseNotes: Array.isArray(launcher.releaseNotes)
      ? launcher.releaseNotes.map((n) => String(n).trim()).filter(Boolean).join('\n')
      : asCleanString(launcher.releaseNotes, ''),
    hasValidUrl: validUrl !== null,
    hasValidSha256: validSha !== null,
    source: 'supabase',
    updatedAt,
  };
}

export function clearLauncherReleaseCache(): void {
  cachedRelease = null;
  cachedAtMs = 0;
}

export async function fetchLauncherRelease(options?: {
  force?: boolean;
  timeoutMs?: number;
}): Promise<LauncherReleaseInfo> {
  const force = Boolean(options?.force);
  const timeoutMs = Math.max(1000, Number(options?.timeoutMs ?? DEFAULT_TIMEOUT_MS));

  if (!force && cachedRelease && Date.now() - cachedAtMs < CACHE_TTL_MS) {
    return cachedRelease;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const queryPromise = supabase
      .from('accio_settings')
      .select('value, updated_at')
      .eq('key', 'launcher_manifest')
      .maybeSingle();

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('launcher_manifest_timeout')), timeoutMs);
    });

    const { data, error } = await Promise.race([queryPromise, timeoutPromise]);
    if (error || !data) {
      return cachedRelease ?? { ...FALLBACK_RELEASE };
    }

    const parsed = parseLauncherManifestValue(
      (data as { value?: unknown }).value,
      (data as { updated_at?: string | null }).updated_at ?? null,
    );
    cachedRelease = parsed;
    cachedAtMs = Date.now();
    return parsed;
  } catch {
    return cachedRelease ?? { ...FALLBACK_RELEASE };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
