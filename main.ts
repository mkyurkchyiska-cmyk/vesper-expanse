// The hand-in program: stage game/ and screenshots/ beside this file into the output directory the
// grader mounts (or MAKEFUN_OUTPUT_DIR when run by hand), then let the kit's own library write
// dossier.json from what was copied. COPY-ONLY: nothing here invents a file, so the gate's rebuild
// from the repository matches this dossier byte for byte.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DossierError, type DossierCaps, buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const target = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The same caps the gate applies. A file over one is refused instead of trimmed.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function stage(name: string): void {
  const source = join(root, name);
  if (!existsSync(source)) return;
  cpSync(source, join(target, name), { recursive: true });
}

mkdirSync(target, { recursive: true });
stage('game');
stage('screenshots');

try {
  const dossier = buildDossier(target, caps);
  writeFileSync(join(target, 'dossier.json'), dossier);
  console.log('wrote ' + join(target, 'dossier.json'));
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error('dossier refused: ' + error.message);
  process.exitCode = 1;
}
