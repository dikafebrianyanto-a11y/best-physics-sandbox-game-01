// main.ts — Senja Yard's entrypoint (program/v1).
//
// Copies the game and its screenshots into the output directory and writes
// the dossier buildDossier produces from them, so the gate can compare the
// dossier byte for byte. It runs twice on the grader and must write the
// same bytes both times: the copy is a plain sorted file copy, the dossier
// is a pure function of those files, and nothing here reads the clock,
// the network or the environment beyond the output directory.
//
// It never deletes the output directory itself — the grader mounts it as a
// volume — only the files inside it.
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

/** The bounty gate's caps, as RULES.txt states them. */
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

/** Empty a directory's contents without removing the directory itself. */
function emptyDirectoryContents(dir: string): void {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    return;
  }
  for (const child of readdirSync(dir)) {
    rmSync(join(dir, child), { recursive: true, force: true });
  }
}

/** Copy one tree of regular files, sorted, skipping symlinks. */
function copyTree(sourceDir: string, targetDir: string): number {
  let copied = 0;
  const entries = readdirSync(sourceDir, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  );
  for (const entry of entries) {
    const source = join(sourceDir, entry.name);
    const target = join(targetDir, entry.name);
    const stat = lstatSync(source);
    if (stat.isSymbolicLink()) continue;
    if (stat.isDirectory()) {
      mkdirSync(target, { recursive: true });
      copied += copyTree(source, target);
    } else if (stat.isFile()) {
      copyFileSync(source, target);
      copied++;
    }
  }
  return copied;
}

/** The screenshots, in name order — the first is the cover. */
function screenshotNames(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => !name.startsWith('.'))
    .sort();
}

function main(): void {
  const gameDir = join(REPO_ROOT, 'game');
  const shotsDir = join(REPO_ROOT, 'screenshots');
  if (!existsSync(gameDir)) throw new Error('main.ts: game/ is missing from the repository');
  if (!existsSync(shotsDir)) throw new Error('main.ts: screenshots/ is missing from the repository');

  emptyDirectoryContents(OUTPUT_DIR);
  const gameOut = join(OUTPUT_DIR, 'game');
  const shotsOut = join(OUTPUT_DIR, 'screenshots');
  mkdirSync(gameOut, { recursive: true });
  mkdirSync(shotsOut, { recursive: true });

  const gameFiles = copyTree(gameDir, gameOut);
  const shotFiles = copyTree(shotsDir, shotsOut);
  const shots = screenshotNames(shotsDir);
  if (shots.length < 3 || shots.length > 4) {
    throw new Error(`main.ts: screenshots/ must hold 3 or 4 images, found ${shots.length}`);
  }

  const dossier = buildDossier(OUTPUT_DIR, DOSSIER_CAPS);
  writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier);

  // A small integrity note for the local run: the dossier lists every file.
  const manifest = JSON.parse(readFileSync(join(OUTPUT_DIR, 'dossier.json'), 'utf8')) as {
    game?: { totals?: string };
  };
  console.log(`senja-yard: copied ${gameFiles} game files and ${shotFiles} screenshots to ${OUTPUT_DIR}`);
  console.log(`senja-yard: cover screenshot is ${shots[0]}`);
  if (manifest.game?.totals) console.log(`senja-yard: ${manifest.game.totals}`);
}

main();
