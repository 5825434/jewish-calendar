const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const { createWriteStream } = require('node:fs');
const { mkdir, mkdtemp, rm, rename } = require('node:fs/promises');
const { join } = require('node:path');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const repository = '5825434/jewish-calendar';
const installerName = 'JewishCalendarSetup-x64.exe';
const checksumName = installerName + '.sha256';
const maximumSize = 250 * 1024 * 1024;
const headers = { 'User-Agent': 'JewishCalendar-Desktop', Accept: 'application/vnd.github+json' };

function versionParts(version) {
  if (!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version)) throw new Error('Invalid version');
  return version.split('.').map(Number);
}

function isNewer(candidate, installed) {
  const current = versionParts(installed);
  for (const [index, part] of versionParts(candidate).entries()) {
    if (part !== current[index]) return part > current[index];
  }
  return false;
}

function updateFromRelease(release, installed) {
  if (release.draft || release.prerelease) return null;
  if (typeof release.tag_name !== 'string' || !release.tag_name.startsWith('v')) throw new Error('Invalid release tag');
  const version = release.tag_name.slice(1);
  if (!isNewer(version, installed)) return null;
  const base = 'https://github.com/' + repository + '/releases/download/' + release.tag_name + '/';
  const installer = release.assets?.find(asset => asset.name === installerName && asset.browser_download_url === base + installerName);
  const checksum = release.assets?.find(asset => asset.name === checksumName && asset.browser_download_url === base + checksumName);
  if (!installer || !checksum || !Number.isInteger(installer.size) || installer.size < 1 || installer.size > maximumSize || checksum.size > 128) {
    throw new Error('Release does not contain a valid installer');
  }
  return { version, url: base + installerName, checksumUrl: base + checksumName, size: installer.size };
}

async function checkUpdate(fetcher, installed) {
  const response = await fetcher('https://api.github.com/repos/' + repository + '/releases/latest', {
    headers, signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error('Could not check GitHub');
  return updateFromRelease(await response.json(), installed);
}

async function downloadUpdate(fetcher, update, directory) {
  const checksumResponse = await fetcher(update.checksumUrl, { signal: AbortSignal.timeout(15_000) });
  if (!checksumResponse.ok) throw new Error('Checksum unavailable');
  const checksum = (await checksumResponse.text()).trim();
  if (!/^[a-f0-9]{64}$/.test(checksum)) throw new Error('Invalid checksum');

  await mkdir(directory, { recursive: true });
  const temporary = await mkdtemp(join(directory, 'download-'));
  const partial = join(temporary, installerName);
  try {
    const signal = AbortSignal.timeout(300_000);
    const response = await fetcher(update.url, { signal });
    if (!response.ok || !response.body) throw new Error('Installer unavailable');
    const hasher = createHash('sha256');
    let bytes = 0;
    const verify = new Transform({
      transform(chunk, _encoding, callback) {
        bytes += chunk.length;
        if (bytes > update.size) return callback(new Error('Installer exceeds expected size'));
        hasher.update(chunk);
        callback(null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(response.body), verify, createWriteStream(partial, { flags: 'wx' }), { signal });
    if (bytes !== update.size || hasher.digest('hex') !== checksum) throw new Error('Installer verification failed');
    const target = join(directory, installerName);
    await rename(partial, target);
    return target;
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

async function openInstaller(file) {
  const child = spawn(file, [], { detached: true, stdio: 'ignore' });
  await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('spawn', resolve);
  });
  child.unref();
}

module.exports = { checkUpdate, downloadUpdate, openInstaller, updateFromRelease };
