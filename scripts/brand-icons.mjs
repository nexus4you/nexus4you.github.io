import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const imageVersion = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 16);

// Pages CMS can replace or remove individual images in the original NEXUS set.
async function optionalImage(root, file) {
  const path = '/assets/images/' + file;
  try {
    const bytes = await readFile(new URL('.' + path, root));
    return `${path}?v=${imageVersion(bytes)}`;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

export async function brandIcons(root, logo) {
  const source = fileURLToPath(new URL('.' + logo, root));
  const bytes = await readFile(source);
  const version = imageVersion(bytes);
  const directory = new URL('assets/icons/', root);
  await mkdir(directory, { recursive: true });
  let footer = logo;
  let darkIcon, wordmark, footerWordmark;
  let favicon = logo;
  if (logo === '/assets/images/Symbol_og.png') {
    darkIcon = await optionalImage(root, 'Symbol_white.png');
    wordmark = await optionalImage(root, 'Logo_og.png');
    footerWordmark = await optionalImage(root, 'Logo_white.png');
  } else if (logo.endsWith('.svg') && bytes.includes('class="symbol-ink"')) {
    const svg = bytes.toString('utf8');
    footer = '/assets/icons/nexus-footer.svg';
    favicon = '/assets/icons/nexus-tab.svg';
    await writeFile(new URL('.' + footer, root), svg.replaceAll('class="symbol-ink" stroke="#0C1627"', 'class="symbol-ink" stroke="#FFFFFF"'));
    await writeFile(new URL('.' + favicon, root), svg.replace('</title>', '</title><style>@media (prefers-color-scheme: dark) { .symbol-ink { stroke: white; } }</style>'));
  }
  const tags = [];
  for (const size of [16, 32, 48, 180]) {
    const name = `nexus-${size}.png`;
    const output = fileURLToPath(new URL(name, directory));
    const dimension = String(size);
    if (process.platform === 'darwin') {
      execFileSync('sips', ['-s', 'format', 'png', '-Z', dimension, '--padToHeightWidth', dimension, dimension, source, '--out', output]);
    } else {
      execFileSync('convert', ['-background', 'none', source, '-resize', `${size}x${size}`, '-gravity', 'center', '-extent', `${size}x${size}`, output]);
    }
    const media = darkIcon && size !== 180 ? ' media="(prefers-color-scheme: light)"' : '';
    tags.push(`<link rel="${size === 180 ? 'apple-touch-icon' : 'icon'}" type="image/png" sizes="${size}x${size}"${media} href="/assets/icons/${name}?v=${version}">`);
  }
  if (logo.toLowerCase().endsWith('.svg')) {
    tags.push(`<link rel="icon" type="image/svg+xml" sizes="any" href="${favicon}?v=${version}">`);
  } else if (darkIcon) {
    tags.push(`<link rel="icon" type="image/png" media="(prefers-color-scheme: dark)" href="${darkIcon}">`);
  }
  return { tags: tags.join('\n'), source: `${logo}?v=${version}`, footer: darkIcon ?? `${footer}?v=${version}`, wordmark, footerWordmark };
}
