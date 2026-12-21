/**
 * Write the Tauri updater manifest (latest.json) for a release from its
 * uploaded assets and their .sig files, once every build has finished.
 *
 *   bun scripts/release/updater-manifest.ts <tag> <assets-dir> > latest.json
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { classify, platformKeys } from './assets';

const [tag, dir] = process.argv.slice(2);
if (!tag || !dir) {
  console.error('usage: updater-manifest.ts <tag> <assets-dir>');
  process.exit(2);
}
const repo = process.env.GITHUB_REPOSITORY ?? 'joeypaak/sokgi';
const files = new Set(readdirSync(dir));

const platforms: Record<string, { signature: string; url: string }> = {};
for (const name of [...files].sort()) {
  const asset = classify(name);
  if (!asset) continue;
  if (!files.has(`${name}.sig`)) {
    console.error(`missing signature for ${name}`);
    process.exit(1);
  }
  const entry = {
    signature: readFileSync(join(dir, `${name}.sig`), 'utf8').trim(),
    url: `https://github.com/${repo}/releases/download/${tag}/${encodeURIComponent(name)}`,
  };
  for (const key of platformKeys(asset)) platforms[key] = entry;
}

const expected = ['darwin-aarch64', 'darwin-x86_64', 'linux-x86_64', 'linux-aarch64', 'windows-x86_64', 'windows-aarch64'];
const missing = expected.filter((key) => !platforms[key]);
if (missing.length) {
  console.error(`no update for: ${missing.join(', ')}`);
  process.exit(1);
}

console.log(
  JSON.stringify(
    {
      version: tag.replace(/^v/, ''),
      notes: `See https://github.com/${repo}/releases/tag/${tag}`,
      pub_date: new Date().toISOString(),
      platforms,
    },
    null,
    2,
  ),
);
