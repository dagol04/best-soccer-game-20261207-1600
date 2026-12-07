// Sunday League Showdown — the program that hands the game in (Node 22, stdlib only).
// It copies this repository's game/ and screenshots/ into the output directory and
// writes /output/dossier.json with buildDossier from the vendored make.fun library.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Serve the game locally first with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: only text_max_bytes shapes the dossier bytes; the rest refuse
// an entry the scorer would refuse (more than 4 screenshots or one over 256 KiB; more
// than 993 files in game/ or 48 MiB of game files in all, or a path under game/ over
// 1000 bytes; game/ counts beside /output's own 1000-entry cap, its screenshots/ and
// dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier written to ${join(out, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(listRefusals(out, caps, err));
  process.exitCode = 1;
}

// ---- refusal reporting (my own listing of what buildDossier would refuse) ----

/** One human-readable line per problem found in `dir`, or an empty list. */
function findRefusals(dir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const fmt = (n: number): string => n.toLocaleString('en-US');

  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir) || !lstatSync(gameDir).isDirectory()) {
    problems.push('game/ is missing or not a directory');
  } else {
    let entries = 0;
    let bytes = 0;
    let indexBytes: number | null = null;
    const walk = (rel: string): void => {
      const full = rel === '' ? gameDir : join(gameDir, rel);
      for (const entry of readdirSync(full, { withFileTypes: true })) {
        const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
        if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
          problems.push(`game/${path}: path is ${fmt(Buffer.byteLength(path))} bytes (max ${fmt(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
        }
        entries++;
        const st = lstatSync(join(gameDir, path));
        if (st.isDirectory()) walk(path);
        else if (st.isFile()) {
          bytes += st.size;
          if (path === 'index.html') indexBytes = st.size;
        } else {
          problems.push(`game/${path}: not a plain file (game/ holds plain files and directories only)`);
        }
      }
    };
    walk('');
    if (entries > (caps.game_max_files ?? 993)) {
      problems.push(`game/ has ${fmt(entries)} files and directories (max ${fmt(caps.game_max_files ?? 993)})`);
    }
    if (bytes > (caps.game_max_bytes ?? 50331648)) {
      problems.push(`game/ totals ${fmt(bytes)} bytes (max ${fmt(caps.game_max_bytes ?? 50331648)})`);
    }
    if (indexBytes === null) problems.push('game/index.html is missing');
    else if (indexBytes > INDEX_HTML_MAX_BYTES) problems.push(`game/index.html is ${fmt(indexBytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
  }

  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!existsSync(shotsDir) || !lstatSync(shotsDir).isDirectory()) {
    problems.push('screenshots/ is missing or not a directory');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) problems.push('screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) problems.push(`screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)})`);
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      const size = lstatSync(path).size;
      if (size > maxShotBytes) problems.push(`screenshots/${name} is ${fmt(size)} bytes (max ${fmt(maxShotBytes)})`);
      const head = readFileSync(path).subarray(0, 8);
      const isPng = head.equals(pngMagic);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  return problems;
}

/** What main.ts prints on stderr when buildDossier refuses: every refusal found, then buildDossier's own words. */
function listRefusals(dir: string, caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = findRefusals(dir, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name it.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} ${found.length === 1 ? 'reason' : 'reasons'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
