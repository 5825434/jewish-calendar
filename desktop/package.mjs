import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { packager } from '@electron/packager';

const stage = await mkdtemp(join(tmpdir(), 'jewish-calendar-'));
try {
  await mkdir(join(stage, 'desktop'));
  await cp('desktop/main.cjs', join(stage, 'desktop/main.cjs'));
  await cp('desktop/preload.cjs', join(stage, 'desktop/preload.cjs'));
  await cp('desktop/update.cjs', join(stage, 'desktop/update.cjs'));
  await cp('desktop/tray.png', join(stage, 'desktop/tray.png'));
  await cp('dist-desktop', join(stage, 'dist-desktop'), { recursive: true });
  const { version: electronVersion } = JSON.parse(await readFile('node_modules/electron/package.json', 'utf8'));
  const { version } = JSON.parse(await readFile('package.json', 'utf8'));
  await writeFile(join(stage, 'package.json'), JSON.stringify({
    name: 'jewish-calendar', productName: 'Jewish Calendar', version, main: 'desktop/main.cjs',
  }));
  const paths = await packager({
    dir: stage, download: { cacheRoot: process.env.JC_ELECTRON_CACHE }, platform: 'win32', arch: 'x64', electronVersion, asar: true, out: 'release', prune: false, overwrite: true,
  });
  console.log(paths.join('\n'));
} finally {
  await rm(stage, { recursive: true, force: true });
}
