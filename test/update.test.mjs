import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import updater from '../desktop/update.cjs';

const installer = 'JewishCalendarSetup-x64.exe';
const base = 'https://github.com/5825434/jewish-calendar/releases/download/v0.10.0/';
const bytes = Buffer.from('test installer');
const checksum = createHash('sha256').update(bytes).digest('hex');
const release = {
  tag_name: 'v0.10.0',
  assets: [
    { name: installer, browser_download_url: base + installer, size: bytes.length },
    { name: installer + '.sha256', browser_download_url: base + installer + '.sha256', size: 65 },
  ],
};

test('recognizes newer numeric versions from the official release and rejects other assets', () => {
  assert.equal(updater.updateFromRelease(release, '0.9.99').version, '0.10.0');
  assert.equal(updater.updateFromRelease(release, '0.10.0'), null);
  assert.equal(updater.updateFromRelease(release, '0.11.0'), null);
  assert.equal(updater.updateFromRelease({ ...release, prerelease: true }, '0.9.0'), null);
  assert.throws(() => updater.updateFromRelease({ ...release, assets: [{ ...release.assets[0], browser_download_url: 'https://example.com/installer' }, release.assets[1]] }, '0.9.0'));
});

test('downloads only a matching installer and removes a failed download', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'calendar-update-test-'));
  const update = updater.updateFromRelease(release, '0.9.0');
  try {
    const fetcher = async url => new Response(url === update.checksumUrl ? checksum + '\n' : bytes);
    const result = await updater.downloadUpdate(fetcher, update, directory);
    assert.deepEqual(await readFile(result), bytes);
    const incorrect = async url => new Response(url === update.checksumUrl ? '0'.repeat(64) : bytes);
    await assert.rejects(updater.downloadUpdate(incorrect, update, directory), /verification/);
    assert.deepEqual(await readdir(directory), [installer]);
    assert.deepEqual(await readFile(result), bytes);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
