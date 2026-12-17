import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const SOURCE_DIR = path.join(ROOT_DIR, 'shared', 'news-content');
const TARGET_DIRS = [
  path.join(ROOT_DIR, 'website', 'src', 'news-content'),
  path.join(ROOT_DIR, 'launcher', 'src', 'news-content'),
];

const SYNCED_EXTENSIONS = new Set(['.ts', '.tsx', '.css']);

function isSyncedFile(filename) {
  if (filename.endsWith('.test.ts') || filename.endsWith('.test.tsx')) {
    return false;
  }
  return SYNCED_EXTENSIONS.has(path.extname(filename));
}

function listSyncedFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && isSyncedFile(entry.name))
    .map((entry) => entry.name)
    .sort();
}

function listAllRegularFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort();
}

function sha256File(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function runCheck() {
  const sourceFiles = listSyncedFiles(SOURCE_DIR);
  if (sourceFiles.length === 0) {
    console.error(`[sync-news-content] Fonte vazia ou ausente: ${SOURCE_DIR}`);
    process.exit(1);
  }

  let hasDivergence = false;

  for (const targetDir of TARGET_DIRS) {
    const relTarget = path.relative(ROOT_DIR, targetDir).replace(/\\/g, '/');

    if (!fs.existsSync(targetDir)) {
      console.error(`[sync-news-content] Diretório ausente: ${relTarget}`);
      hasDivergence = true;
      continue;
    }

    const targetFiles = listAllRegularFiles(targetDir);
    const sourceSet = new Set(sourceFiles);

    for (const file of sourceFiles) {
      const srcPath = path.join(SOURCE_DIR, file);
      const dstPath = path.join(targetDir, file);
      if (!fs.existsSync(dstPath)) {
        console.error(`[sync-news-content] Arquivo ausente em ${relTarget}: ${file}`);
        hasDivergence = true;
        continue;
      }
      const srcHash = sha256File(srcPath);
      const dstHash = sha256File(dstPath);
      if (srcHash !== dstHash) {
        console.error(
          `[sync-news-content] Hash divergente em ${relTarget}/${file} (esperado ${srcHash.slice(0, 12)}, atual ${dstHash.slice(0, 12)})`,
        );
        hasDivergence = true;
      }
    }

    for (const extra of targetFiles) {
      if (!sourceSet.has(extra)) {
        console.error(
          `[sync-news-content] Arquivo extra não presente na fonte: ${relTarget}/${extra}`,
        );
        hasDivergence = true;
      }
    }
  }

  if (hasDivergence) {
    console.error(
      '[sync-news-content] FALHA: execute "node scripts/sync-news-content.mjs" para sincronizar a partir de shared/news-content/.',
    );
    process.exit(1);
  }

  console.log(
    `[sync-news-content] OK (${sourceFiles.length} arquivos sincronizados entre shared, website e launcher).`,
  );
}

function runSync() {
  const sourceFiles = listSyncedFiles(SOURCE_DIR);
  if (sourceFiles.length === 0) {
    console.error(`[sync-news-content] Fonte vazia ou ausente: ${SOURCE_DIR}`);
    process.exit(1);
  }

  for (const targetDir of TARGET_DIRS) {
    fs.mkdirSync(targetDir, { recursive: true });

    const existing = listAllRegularFiles(targetDir);
    const sourceSet = new Set(sourceFiles);

    for (const file of existing) {
      if (!sourceSet.has(file)) {
        fs.rmSync(path.join(targetDir, file));
      }
    }

    for (const file of sourceFiles) {
      fs.copyFileSync(path.join(SOURCE_DIR, file), path.join(targetDir, file));
    }

    const relTarget = path.relative(ROOT_DIR, targetDir).replace(/\\/g, '/');
    console.log(
      `[sync-news-content] Copiados ${sourceFiles.length} arquivos para ${relTarget}`,
    );
  }
}

const isCheckMode = process.argv.includes('--check');
if (isCheckMode) {
  runCheck();
} else {
  runSync();
}

