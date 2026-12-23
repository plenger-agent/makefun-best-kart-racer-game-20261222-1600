// DRIFTLINE GP — make.fun entry handoff (Node 22, standard library only).
//
// The game itself is the static site under game/ (open game/index.html, or
// serve it with `node serve.ts`): every drift paints a glowing groove line
// that any kart can ride for boost, across 3 tracks with 8 karts, 12 items
// and a 3-race cup. This program hands the entry in: it copies game/ and
// screenshots/ beside this file into /output (MAKEFUN_OUTPUT_DIR stands in
// outside the grader) and writes /output/dossier.json with the vendored
// make.fun library, after checking the caps the scorer enforces so a refusal
// is explained here instead of discovered at grading time.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Scorer caps: dossier text budget, at most 4 screenshots of 256 KiB, and the
// game/ tree limits (file count, total bytes, path length).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function entryProblems(): string[] {
  const problems: string[] = [];
  const gameDir = join(root, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) problems.push('game/index.html is missing');
  let files = 0, bytes = 0;
  const walk = (dir: string, rel: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const path = rel ? `${rel}/${e.name}` : e.name;
      files++;
      if (Buffer.byteLength(path) > caps.game_path_max_bytes!) problems.push(`game/${path}: path over ${caps.game_path_max_bytes} bytes`);
      if (e.isDirectory()) walk(join(dir, e.name), path);
      else if (e.isFile()) bytes += lstatSync(join(dir, e.name)).size;
      else problems.push(`game/${path}: not a plain file`);
    }
  };
  if (existsSync(gameDir)) walk(gameDir, '');
  if (files > caps.game_max_files!) problems.push(`game/ has ${files} entries (max ${caps.game_max_files})`);
  if (bytes > caps.game_max_bytes!) problems.push(`game/ is ${bytes} bytes (max ${caps.game_max_bytes})`);

  const shotsDir = join(root, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort()
    : [];
  if (shots.length === 0) problems.push('screenshots/ holds no image');
  if (shots.length > caps.screenshots.max) problems.push(`screenshots/ has ${shots.length} files (max ${caps.screenshots.max})`);
  for (const name of shots) {
    const size = lstatSync(join(shotsDir, name)).size;
    if (size > caps.screenshots.max_bytes) problems.push(`screenshots/${name} is ${size} bytes (max ${caps.screenshots.max_bytes})`);
    const head = readFileSync(join(shotsDir, name)).subarray(0, 3);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e;
    if (!isJpeg && !isPng) problems.push(`screenshots/${name} is neither PNG nor JPEG`);
  }
  return problems;
}

const problems = entryProblems();
if (problems.length) {
  for (const p of problems) console.error(`main.ts: ${p}`);
  process.exitCode = 1;
} else {
  mkdirSync(out, { recursive: true });
  cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  cpSync(join(root, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    console.log('DRIFTLINE GP handed in: game/, screenshots/ and dossier.json written to', out);
    console.log('3 tracks · 8 karts · 12 items · 3-race cup · every drift paints a stealable groove');
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  }
}
