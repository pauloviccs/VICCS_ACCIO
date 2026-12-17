#!/usr/bin/env node
/**
 * Gera `launcher/manifest.json` a partir dos arquivos reais de `server/`, `client/`,
 * mods instalados em `Documents/Hogwarts Legacy/Mods/87986/` e versao de `launcher/package.json`.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..', '..');
const LAUNCHER_DIR = path.resolve(__dirname, '..');

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function readJsonSafe(filePath, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function listResources() {
  const resourcesDir = path.join(ROOT, 'server', 'resources');
  if (!fs.existsSync(resourcesDir)) return [];
  return fs
    .readdirSync(resourcesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const pkg = readJsonSafe(path.join(resourcesDir, entry.name, 'package.json'), {});
      return {
        name: entry.name,
        version: pkg?.version || '0.12.0',
        kind: entry.name.startsWith('viccs-') ? 'viccs' : 'hmp',
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function inspectClientFiles() {
  const clientDir = path.join(ROOT, 'client');
  const targets = [
    'ArcaneMPLauncher.exe',
    'ArcaneMPClient.dll',
    'files/paks/RemoteAvatar_P.pak',
    'files/paks/RemoteAvatar_P.ucas',
    'files/paks/RemoteAvatar_P.utoc',
  ];

  return targets
    .map((rel) => {
      const full = path.join(clientDir, rel);
      if (!fs.existsSync(full)) return null;
      const stat = fs.statSync(full);
      return {
        path: rel,
        sha256: sha256File(full),
        size: stat.size,
      };
    })
    .filter(Boolean);
}

function inspectCurseforgeMods(modIds) {
  const docsModsDir = path.join(os.homedir(), 'Documents', 'Hogwarts Legacy', 'Mods', '87986');
  const baseUrl = process.env.ACCIO_CDN_BASE || 'http://45.146.81.41:27080';

  return modIds.map((rawId) => {
    const modId = String(rawId);
    let folderName = `${modId}_9012969`;
    let fileId = '9012969';
    let pluginName = modId === '1520949' ? 'Sil_LondonDungeon' : `Mod_${modId}`;
    let displayName = modId === '1520949' ? 'Diagon Alley London & Knockturn Alley' : `CurseForge Mod #${modId}`;
    let requiredFile = `${pluginName}.uplugin`;
    let size = 0;

    if (fs.existsSync(docsModsDir)) {
      const match = fs
        .readdirSync(docsModsDir, { withFileTypes: true })
        .find((d) => d.isDirectory() && d.name.startsWith(`${modId}_`));
      if (match) {
        folderName = match.name;
        fileId = match.name.split('_')[1] || fileId;
        const modPath = path.join(docsModsDir, folderName);
        const uplugin = fs.readdirSync(modPath).find((f) => f.endsWith('.uplugin'));
        if (uplugin) {
          requiredFile = uplugin;
          pluginName = uplugin.replace(/\.uplugin$/i, '');
          const parsedPlugin = readJsonSafe(path.join(modPath, uplugin), null);
          if (parsedPlugin?.FriendlyName) pluginName = parsedPlugin.FriendlyName;
        }
        const walkSize = (dir) => {
          let total = 0;
          for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
            const p = path.join(dir, item.name);
            total += item.isDirectory() ? walkSize(p) : fs.statSync(p).size;
          }
          return total;
        };
        size = walkSize(modPath);
      }
    }

    const zipCandidate = path.join(LAUNCHER_DIR, 'dist-assets', 'mods', `${folderName}.zip`);
    const sha256 = fs.existsSync(zipCandidate) ? sha256File(zipCandidate) : '';

    return {
      modId,
      fileId,
      name: displayName,
      slug: modId === '1520949' ? 'diagon-alley-london' : modId,
      pluginName,
      folderName,
      requiredFile,
      downloadUrl: `${baseUrl}/mods/${folderName}.zip`,
      fallbackUrl: '',
      sha256,
      size,
    };
  });
}

function inspectBuiltUpdaterArtifacts(pkg, example) {
  const semver = pkg.version || example?.launcher?.semver || '0.0.5';
  const nsisDir = path.join(LAUNCHER_DIR, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
  const expectedExeName = `Accio RP Launcher_${semver}_x64-setup.exe`;
  const exePath = path.join(nsisDir, expectedExeName);
  const sigPath = `${exePath}.sig`;
  const uploadExeName = `Accio_RP_Launcher_${semver}_x64-setup.exe`;

  const installerSha256 = fs.existsSync(exePath)
    ? sha256File(exePath)
    : String(example?.launcher?.installerSha256 || '');

  const signature = fs.existsSync(sigPath)
    ? fs.readFileSync(sigPath, 'utf8').trim()
    : '';

  return {
    semver,
    exePath: fs.existsSync(exePath) ? exePath : null,
    sigPath: fs.existsSync(sigPath) ? sigPath : null,
    uploadExeName,
    installerSha256,
    signature,
  };
}

function main() {
  const pkg = readJsonSafe(path.join(LAUNCHER_DIR, 'package.json'), {});
  const serverCfg = readJsonSafe(path.join(ROOT, 'server', 'server.json'), {});
  const example = readJsonSafe(path.join(LAUNCHER_DIR, 'manifest.example.json'), {});
  const updaterInfo = inspectBuiltUpdaterArtifacts(pkg, example);
  const modIds = Array.isArray(serverCfg?.mod?.curseforge?.mods)
    ? serverCfg.mod.curseforge.mods.map(String)
    : ['1520949'];

  const resources = listResources();
  const runtimeVersion = String(example?.clientRuntime?.arcanempVersion || '').trim();
  const runtimeZipName = path.basename(String(example?.clientRuntime?.archiveUrl || `arcanemp-client-${runtimeVersion}.zip`));
  const localRuntimeZip = path.join(LAUNCHER_DIR, 'dist-assets', 'client', runtimeZipName);
  const archiveSha256 = fs.existsSync(localRuntimeZip)
    ? sha256File(localRuntimeZip)
    : String(example?.clientRuntime?.archiveSha256 || '');

  const manifest = {
    ...example,
    generatedAt: new Date().toISOString(),
    launcher: {
      ...example.launcher,
      displayVersion: pkg.displayVersion || '0.0.5.a',
      semver: updaterInfo.semver,
      installerSha256: updaterInfo.installerSha256,
    },
    clientRuntime: {
      ...example.clientRuntime,
      archiveSha256,
      requiredFiles: inspectClientFiles(),
    },
    curseforgeMods: inspectCurseforgeMods(modIds),
    resources: {
      serverVersion: example?.resources?.serverVersion || '0.5.0',
      count: resources.length,
      items: resources,
    },
  };

  const outPath = path.join(LAUNCHER_DIR, 'manifest.json');
  fs.writeFileSync(outPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`Manifesto gerado em ${outPath} (${resources.length} resources, ${manifest.curseforgeMods.length} mod(s)).`);

  if (updaterInfo.signature) {
    const supabaseUpdatesBase =
      process.env.ACCIO_UPDATER_BASE_URL ||
      'https://siwjyavftankitbdagzo.supabase.co/storage/v1/object/public/launcher-updates';
    const latestJson = {
      version: updaterInfo.semver,
      notes: (manifest.launcher.releaseNotes || []).join('\n'),
      pub_date: new Date().toISOString(),
      platforms: {
        'windows-x86_64': {
          signature: updaterInfo.signature,
          url: `${supabaseUpdatesBase.replace(/\/+$/, '')}/${updaterInfo.uploadExeName}`,
        },
      },
    };
    const latestPath = path.join(LAUNCHER_DIR, 'latest.json');
    fs.writeFileSync(latestPath, `${JSON.stringify(latestJson, null, 2)}\n`, 'utf8');
    console.log(`Updater latest.json gerado em ${latestPath} (v${updaterInfo.semver}, assinatura carregada).`);
  }
}

main();

