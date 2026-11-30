import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const publicFiles = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png'];

export default function offline() {
  return {
    name: 'calendar-offline',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = ['index.html', ...Object.keys(bundle), ...publicFiles];
      const hash = createHash('sha256').update(files.join('\n'));
      hash.update(readFileSync(new URL('../index.html', import.meta.url)));
      for (const file of publicFiles) hash.update(readFileSync(new URL('../public/' + file, import.meta.url)));
      const version = hash.digest('hex').slice(0, 20);
      const source = readFileSync(new URL('./service-worker.js', import.meta.url), 'utf8')
        .replace('BUILD_VERSION', JSON.stringify(version))
        .replace('BUILD_FILES', JSON.stringify([...new Set(files)]));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}
