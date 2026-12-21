import { check, Update } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { LauncherUpdateCheck, LauncherUpdateProgress } from '../types/launcher';
import { tauriBridge } from './tauriBridge';

let pendingTauriUpdate: Update | null = null;

function parseNotes(body?: string | null): string[] {
  if (!body) return [];
  return body
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^[-*]\s*/, ''))
    .filter(Boolean)
    .slice(0, 6);
}

const MANDATORY_PATTERN =
  /(\[obrigatori[ao]\]|\[mandatory\]|atualiza[cç][aã]o obrigat[oó]ria|obrigat[oó]ri[ao] para jogar|pr[eé]-1\.19\.0|n[aã]o conectam?)/i;

function detectMandatoryUpdate(notes: string[]): { mandatory: boolean; reason: string | null } {
  const matched = notes.find((line) => MANDATORY_PATTERN.test(line));
  if (!matched) {
    return { mandatory: false, reason: null };
  }
  return {
    mandatory: true,
    reason: matched.replace(/^\[(obrigatori[ao]|mandatory)\]\s*/i, '').trim()
      || 'Atualização obrigatória por compatibilidade para conectar ao servidor.',
  };
}

/**
 * Consulta primeiro o plugin oficial Tauri 2 (`@tauri-apps/plugin-updater`).
 * Em caso de endpoint indisponível ou sem novidade, cai graciosamente no manifesto legado
 * sem nunca travar o boot ou o botão Jogar.
 */
export async function checkUnifiedLauncherUpdate(manifestUrl?: string): Promise<LauncherUpdateCheck> {
  let primaryError: string | null = null;
  try {
    const update = await check({ timeout: 8000 });
    if (update) {
      pendingTauriUpdate = update;
      const notes = parseNotes(update.body);
      const { mandatory, reason } = detectMandatoryUpdate(notes);
      void tauriBridge.logFrontendEvent(
        'INFO',
        'UPDATER',
        `Atualização oficial Tauri disponível: v${update.currentVersion} -> v${update.version}${mandatory ? ' [OBRIGATÓRIA]' : ''}`
      );
      return {
        currentVersion: update.currentVersion,
        latestVersion: update.version,
        updateAvailable: true,
        downloadUrl: 'tauri-updater://signed',
        sha256: '',
        releaseNotes: notes.length > 0 ? notes : [`Atualização assinada v${update.version} disponível.`],
        source: 'tauri-updater',
        officialUpdate: true,
        releaseDate: update.date ?? null,
        mandatory,
        mandatoryReason: reason,
        checkError: null,
      };
    }
    pendingTauriUpdate = null;
  } catch (err) {
    pendingTauriUpdate = null;
    primaryError = err instanceof Error ? err.message : String(err);
    void tauriBridge.logFrontendEvent(
      'WARN',
      'UPDATER',
      `Checagem oficial Tauri Updater indisponível (fallback não-bloqueante): ${primaryError}`
    );
  }

  try {
    const legacy = await tauriBridge.checkLauncherUpdate(manifestUrl);
    const { mandatory, reason } = detectMandatoryUpdate(legacy.releaseNotes || []);
    return {
      ...legacy,
      officialUpdate: false,
      releaseDate: null,
      mandatory,
      mandatoryReason: reason,
      checkError: !legacy.updateAvailable && primaryError ? primaryError : null,
    };
  } catch (fallbackErr) {
    const fallbackMsg = fallbackErr instanceof Error ? fallbackErr.message : String(fallbackErr);
    throw new Error(primaryError || fallbackMsg || 'Não foi possível verificar atualizações.');
  }
}

/**
 * Aplica atualização via Tauri 2 (download com progresso + verificação Minisign + passive + relaunch),
 * mantendo compatibilidade com o fluxo legado caso o fallback tenha sido utilizado.
 */
export async function installUnifiedLauncherUpdate(
  updateInfo: LauncherUpdateCheck,
  onProgress?: (progress: LauncherUpdateProgress) => void
): Promise<void> {
  if (updateInfo.officialUpdate && pendingTauriUpdate) {
    let downloadedBytes = 0;
    let totalBytes: number | null = null;

    await pendingTauriUpdate.downloadAndInstall((event) => {
      if (event.event === 'Started') {
        totalBytes = typeof event.data.contentLength === 'number' ? event.data.contentLength : null;
        downloadedBytes = 0;
        onProgress?.({
          phase: 'downloading',
          downloadedBytes,
          totalBytes,
          percent: totalBytes ? 0 : null,
        });
      } else if (event.event === 'Progress') {
        downloadedBytes += event.data.chunkLength || 0;
        const percent =
          totalBytes && totalBytes > 0
            ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100))
            : null;
        onProgress?.({
          phase: 'downloading',
          downloadedBytes,
          totalBytes,
          percent,
        });
      } else if (event.event === 'Finished') {
        onProgress?.({
          phase: 'installing',
          downloadedBytes,
          totalBytes,
          percent: 100,
        });
      }
    });

    onProgress?.({
      phase: 'restarting',
      downloadedBytes,
      totalBytes,
      percent: 100,
    });
    await relaunch();
    return;
  }

  await tauriBridge.installLauncherUpdate(updateInfo.downloadUrl, updateInfo.sha256);
}

