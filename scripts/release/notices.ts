/**
 * Prints THIRD_PARTY_NOTICES.txt: the licenses of everything that is inside the
 * app. Most of them ask for that. Run it after adding or updating a dependency,
 * from the top folder, with the speech engine's source in third_party/:
 *
 *   bun scripts/release/notices.ts > THIRD_PARTY_NOTICES.txt
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const notices = new Map<string, string>(); // Name → license text.

/** Adds the license files of a folder. */
function addFolder(name: string, folder: string) {
  const files = readdirSync(folder).filter((f) => /^(licen[sc]e|copying|notice)/i.test(f) && !/\.(go|js)$/.test(f));
  if (files.length === 0) throw new Error(`${name} has no license file in ${folder}`);
  notices.set(name, files.map((f) => readFileSync(join(folder, f), 'utf8').trim()).join('\n\n'));
}

const run = (command: string[], env = {}) =>
  Bun.spawnSync(command, { env: { ...process.env, ...env }, stderr: 'ignore' }).stdout.toString().trim();

// Go: what is really compiled in, on both systems.
for (const GOOS of ['darwin', 'windows']) {
  const format = '{{with .Module}}{{if not .Main}}{{.Path}}\t{{.Dir}}{{end}}{{end}}';
  const list = run(['go', 'list', '-deps', '-f', format, '.'], { GOOS, GOARCH: GOOS === 'darwin' ? 'arm64' : 'amd64', CGO_ENABLED: '1' });
  if (!list) throw new Error(`go list found nothing for ${GOOS}`);
  for (const line of new Set(list.split('\n').filter(Boolean))) {
    const [path, folder] = line.split('\t');
    addFolder(path!, folder!);
  }
}
addFolder('Go', run(['go', 'env', 'GOROOT']));

notices.set('TinyASR (separate program, GPL-3.0-or-later)',
  'https://github.com/dkaraush/tinyasr\nThe source, build instructions and license are in tinyasr-source.tar.gz beside the program on Windows or in Contents/Resources on macOS.');

// The frontend's packages, and the packages that those need.
function addPackage(name: string, from: string) {
  let folder = join(from, 'node_modules', name);
  if (!existsSync(folder)) folder = join('frontend/node_modules', name);
  if (!existsSync(folder) || notices.has(name)) return; // Optional, or already added.
  const info = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
  if (name.startsWith('@types/')) return; // Only for the type checker.
  try {
    addFolder(name, folder);
  } catch {
    const author = typeof info.author === 'string' ? info.author : (info.author?.name ?? 'its authors');
    notices.set(name, `${info.license} License. Copyright (c) ${author}`);
  }
  for (const dep of Object.keys(info.dependencies ?? {})) addPackage(dep, folder);
}
const { dependencies } = JSON.parse(readFileSync('frontend/package.json', 'utf8'));
for (const name of Object.keys(dependencies)) addPackage(name, 'frontend');
notices.set('pretendard', readFileSync('frontend/src/assets/fonts/LICENSE-Pretendard.txt', 'utf8').trim());

// The speech engine, and what is in it.
const engine = readdirSync('third_party').find((f) => f.startsWith('transcribe.cpp-'));
if (!engine) throw new Error('run scripts/build-native.sh first');
addFolder('transcribe.cpp', join('third_party', engine));
addFolder('ggml', join('third_party', engine, 'ggml'));
addFolder('miniz', join('third_party', engine, 'src/third_party/miniz'));
addFolder('Silero VAD', join('third_party', engine, 'src/third_party/silero_vad'));

// On Windows, the C++ runtime comes along as DLLs.
notices.set(
  'GCC runtime libraries (Windows: libstdc++-6.dll, libgcc_s_seh-1.dll)',
  `Copyright (c) Free Software Foundation, Inc. Used unchanged, except that debug symbols
were removed. GNU General Public License version 3 with the GCC Runtime Library
Exception version 3.1:
https://www.gnu.org/licenses/gpl-3.0.html
https://www.gnu.org/licenses/gcc-exception-3.1.html
Source code: https://gcc.gnu.org/`,
);
notices.set(
  'winpthreads (Windows: libwinpthread-1.dll)',
  `Copyright (c) 2011 mingw-w64 project. MIT License, and parts under the BSD License
of the pthreads-w32 authors:
https://sourceforge.net/p/mingw-w64/mingw-w64/ci/master/tree/mingw-w64-libraries/winpthreads/COPYING`,
);

const line = '='.repeat(80);
const names = [...notices.keys()].sort((a, b) => a.localeCompare(b, 'en'));
console.log(`Sokgi is under the MIT License (see LICENSE). It contains work by many others, whose
licenses follow. Thank you!

${names.map((n) => `- ${n}`).join('\n')}

Speech models are not part of Sokgi. You download them from Hugging Face, and
Settings > Models shows the license of each.
`);
for (const name of names) console.log(`${line}\n${name}\n${line}\n\n${notices.get(name)!.replace(/\r/g, '')}\n`);
