const codePattern = /^([a-z0-9]+(?:[ .-][a-z0-9]+)*)\s+([cu])$/i;

export function createEntry(label, rgb) {
  const short = String(label).trim().replace(/^pantone(?:®|™)?\s*/i, '').replace(/\s+/g, ' ');
  const code = short.replace(/^(\d{3,4})([cu])$/i, '$1 $2');
  const match = code.match(codePattern);
  if (!match || /^\d{2}-\d{4}/.test(match[1]) || !Array.isArray(rgb) || rgb.length !== 3 ||
      rgb.some(value => !Number.isFinite(value) || value < 0 || value > 255)) return null;
  const base = match[1].replace(/\b\w+/g, word => word.charAt(0).toUpperCase() + word.slice(1));
  return { code: base + ' ' + match[2].toUpperCase(), rgb: rgb.map(Math.round) };
}

function fromLab(l, a, b) {
  // Adobe ASE stores normalized L* and CIELAB coordinates under D50.
  const f = value => value ** 3 > .008856 ? value ** 3 : (116 * value - 16) / 903.3;
  const y = (l * 100 + 16) / 116;
  const x50 = .96422 * f(y + a / 500);
  const y50 = f(y);
  const z50 = .82521 * f(y - b / 200);
  const x = .9555766 * x50 - .0230393 * y50 + .0631636 * z50;
  const adaptedY = -.0282895 * x50 + 1.0099416 * y50 + .0210077 * z50;
  const z = .0122982 * x50 - .020483 * y50 + 1.3299098 * z50;
  return [
    3.2404542 * x - 1.5371385 * adaptedY - .4985314 * z,
    -.969266 * x + 1.8760108 * adaptedY + .041556 * z,
    .0556434 * x - .2040259 * adaptedY + 1.0572252 * z
  ].map(value => Math.max(0, Math.min(1, value <= .0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - .055)) * 255);
}

function parseAse(buffer) {
  const view = new DataView(buffer);
  if (view.byteLength < 12 || view.getUint32(0) !== 0x41534546 || view.getUint16(4) !== 1) throw new Error('Invalid ASE');
  const decoder = new TextDecoder('utf-16be');
  const result = [];
  const blocks = view.getUint32(8);
  let position = 12;
  for (let block = 0; block < blocks; block++) {
    if (position + 6 > view.byteLength) throw new Error('Truncated ASE');
    const type = view.getUint16(position);
    const length = view.getUint32(position + 2);
    const start = position + 6;
    position = start + length;
    if (position > view.byteLength) throw new Error('Truncated ASE');
    if (type !== 1 || length < 8) continue;
    const characters = view.getUint16(start);
    const modeAt = start + 2 + characters * 2;
    if (characters < 1 || modeAt + 18 > position) continue;
    const label = decoder.decode(new Uint8Array(buffer, start + 2, (characters - 1) * 2));
    const mode = view.getUint32(modeAt);
    const channels = [0, 1, 2].map((_, index) => view.getFloat32(modeAt + 4 + index * 4));
    let rgb;
    if (mode === 0x52474220) rgb = channels.map(value => value * 255);
    if (mode === 0x4c414220 && channels.every(Number.isFinite)) rgb = fromLab(...channels);
    const entry = createEntry(label, rgb);
    if (entry) result.push(entry);
  }
  return result;
}

function parseCsv(text) {
  const result = [];
  for (const row of text.split(/\r?\n/)) {
    const [label, hex] = row.split(/[,;\t]/).map(cell => cell.trim().replace(/^"|"$/g, ''));
    const digits = hex?.match(/^#?([a-f0-9]{6})$/i)?.[1];
    if (!digits) continue;
    const rgb = digits.match(/../g).map(channel => parseInt(channel, 16));
    const entry = createEntry(label, rgb);
    if (entry) result.push(entry);
  }
  return result;
}

export async function readSolidFiles(files) {
  const entries = [];
  for (const file of files) {
    if (file.size > 5 * 1024 * 1024) throw new Error('File too large');
    const data = /\.ase$/i.test(file.name) ? parseAse(await file.arrayBuffer()) : parseCsv(await file.text());
    if (!data.length) throw new Error('No Solid swatches');
    entries.push(...data);
  }
  return entries;
}
