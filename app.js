
import { createEntry, readSolidFiles } from './solid-library.js';
import { createBoxPreview } from './box-3d.js?v=halo-studio-2';
import { families, colorFamily } from './color-family.js';
import { solidColors } from './solid-colors.js';

const byId = id => document.getElementById(id);
const search = byId('search');
const scope = byId('scope');
const stage = byId('stage');
const results = byId('results');
const sizeInputs = ['width', 'length', 'height'].map(byId);
const importFiles = byId('importFiles');
const importStatus = byId('importStatus');
const storageKey = 'solid-catalog-v1';
const normalize = text => text.toLowerCase()
  .replace(/pantone|пантон|[\s.–—-]+/g, '')
  .replace(/grey/g, 'gray').replace(/rhodred/g, 'rhodaminered')
  .replace(/с$/, 'c').replace(/у$/, 'u');
const sources = {
  C: ['Paleton', 'https://www.paleton.net/brand/24-pantone/9-formula-guide-coated/'],
  U: ['Paleton', 'https://www.paleton.net/brand/24-pantone/19-formula-guide-uncoated/'],
  pastelsC: ['Paleton', 'https://www.paleton.net/brand/24-pantone/10-pastels-neons-coated/'],
  pastelsU: ['Paleton', 'https://www.paleton.net/brand/24-pantone/21-pastels-neons-uncoated/'],
  metalsC: ['Paleton', 'https://www.paleton.net/brand/24-pantone/13-metallics-coated/'],
  metalsU: ['Xpresa Labels', 'https://xpresalabels.com/wp-content/uploads/2026/05/PantoneCodes.pdf'],
  '2026': ['PantoneConverter', 'https://pantoneconverter.com/new-pantone-colors-2026/']
};
const colors = new Map(solidColors.map(([code, hex, source = code.slice(-1)]) => {
  const rgb = hex.match(/../g).map(channel => parseInt(channel, 16));
  return [normalize(code), { code, rgb, source }];
}));
const storedColors = new Map();
const libraryButtons = [...document.querySelectorAll('[data-library]')];

let selected = null;
let family = 'all';
let visibleCount = 24;
const artwork = {};
let artVersion = 0;
let activeLibrary = 'C';
let construction = 'flap';
let isOpen = false;
let shape = 'square';
let previousRectangleLength = 110;
let dimensions = [78, 78, 21];
let draw3D;
try {
  draw3D = createBoxPreview(stage);

} catch {
  byId('toggleOpen').disabled = true;

  byId('stageHint').textContent = 'Интерактивное 3D недоступно в этом браузере';
}

try {
  for (const raw of JSON.parse(localStorage.getItem(storageKey) ?? '[]')) {
    const entry = createEntry(raw.code, raw.rgb);
    if (entry) {
      const key = normalize(entry.code);
      storedColors.set(key, entry);
      colors.set(key, entry);
    }
  }
} catch {
  // Palette import remains available if browser storage is disabled.
}

function setLibrary(library) {
  activeLibrary = library;
  for (const button of libraryButtons) button.setAttribute('aria-pressed', String(button.dataset.library === library));
}
function refreshSearch() {
  const raw = search.value.trim();
  const query = normalize(raw);
  const exact = colors.get(query);
  const suffix = raw.match(/(?:\d|\s)([CUСУ])$/i)?.[1];
  if (exact || suffix) setLibrary(exact?.code.slice(-1) ?? normalize(suffix).toUpperCase());
  const entries = [...colors.entries()].filter(([, entry]) => entry.code.endsWith(activeLibrary));
  const filtered = family === 'all' ? entries : entries.filter(([, color]) => colorFamily(color.rgb) === family);
  const matches = query ? filtered.filter(([key]) => key.includes(query)) : filtered;
  const exactMatch = exact ?? colors.get(query + activeLibrary.toLowerCase());
  selected = matches.some(([,color]) => color === exactMatch) ? exactMatch : (matches.length === 1 ? matches[0][1] : null);
  if (!query && !selected) selected = (family === 'all' ? colors.get('476' + activeLibrary.toLowerCase()) : null) ?? matches[0]?.[1] ?? null;
  const visible = [...matches].sort(([a, colorA], [b, colorB]) =>
    Number(colorB === selected) - Number(colorA === selected) ||
    Number(b.startsWith(query)) - Number(a.startsWith(query))
  ).slice(0, visibleCount);
  results.replaceChildren();
  results.hidden = !visible.length;
  for (const [, color] of visible) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'result';
    button.setAttribute('aria-pressed', String(color === selected));
    const chip = document.createElement('span');
    chip.className = 'result-chip';
    chip.style.backgroundColor = 'rgb(' + color.rgb.join(',') + ')';
    const code = document.createElement('strong');
    code.textContent = color.code;
    button.append(chip, code);
    button.addEventListener('click', () => {
      search.value = color.code;
      refreshSearch();
    });
    results.append(button);
  }
  scope.textContent = query && !matches.length
    ? 'В справочнике нет этого номера.'
    : matches.length.toLocaleString('ru') + ' оттенков ' + activeLibrary + ' · экранная имитация';
  const link = byId('colorSource');
  if (query && !matches.length) {
    const url = new URL('https://www.pantone.com/color-finder');
    url.searchParams.set('q', raw);
    link.href = url.href;
    link.textContent = 'Проверить в Pantone Color Finder';
  } else {
    const [source, href] = sources[selected?.source ?? activeLibrary];
    link.href = href;
    link.textContent = selected?.source ? 'Источник · ' + source : 'Справочник · ' + source;
  }
  byId('moreColors').hidden = matches.length <= visibleCount;
  drawBox();
}
byId('moreColors').addEventListener('click', () => { visibleCount += 48; refreshSearch(); });
for (const button of libraryButtons) button.addEventListener('click', () => {
  if (activeLibrary === button.dataset.library) return;
  const currentCode = colors.get(normalize(search.value))?.code ?? search.value;
  search.value = currentCode.replace(/(?<=\d|\s)[CUСУ]$/i, '').trim();
  setLibrary(button.dataset.library);
  refreshSearch();
});
byId('importButton').addEventListener('click', () => importFiles.click());
importFiles.addEventListener('change', async () => {
  const files = [...importFiles.files];
  if (!files.length) return;
  importFiles.value = '';
  byId('importButton').disabled = true;
  importStatus.hidden = false;
  try {
    const entries = await readSolidFiles(files);
    for (const entry of entries) {
      const key = normalize(entry.code);
      storedColors.set(key, entry);
      colors.set(key, entry);
    }
    let stored = true;
    try {
      localStorage.setItem(storageKey, JSON.stringify([...storedColors.values()]));
    } catch {
      stored = false;
    }
    if (![...colors.values()].some(entry => entry.code.endsWith(activeLibrary))) setLibrary(entries[0].code.slice(-1));
    search.value = '';
    importStatus.textContent = stored ? 'Палитра сохранена в этом браузере.' : 'Палитра доступна до перезагрузки страницы.';
    refreshSearch();
  } catch {
    importStatus.textContent = 'Выбери ASE с RGB или Lab либо CSV в формате «код, HEX».';
  } finally {
    byId('importButton').disabled = false;
  }
});
byId('toggleOpen').addEventListener('click', event => {
  isOpen = !isOpen;
  event.currentTarget.setAttribute('aria-expanded', String(isOpen));
  event.currentTarget.textContent = isOpen ? 'Закрыть' : 'Открыть';
  drawBox();
});

function drawBox() {
  byId('colorTitle').textContent = selected ? 'PANTONE ' + selected.code : 'Выбери оттенок';
  byId('boxTitle').textContent = dimensions.join(' × ') + ' мм · глянцевая упаковка';
  draw3D?.(dimensions, 'flap', isOpen, false, selected?.rgb ?? [235,232,227], artwork);
}
function readDimensions() {
  const [width, length, height] = sizeInputs;
  if (shape === 'square') length.value = width.value;
  const valid = sizeInputs.map(field => {
    const usable = field.value !== '' && field.validity.valid;
    field.setAttribute('aria-invalid', String(!usable));
    return usable;
  }).every(Boolean);
  byId('sizeError').hidden = valid;
  if (!valid) return;
  dimensions = [width, length, height].map(field => field.valueAsNumber);
  if (shape === 'rectangle') previousRectangleLength = dimensions[1];
  drawBox();
}
const shapeButtons = [...document.querySelectorAll('[data-shape]')];
for (const button of shapeButtons) button.addEventListener('click', () => {
  if (shape === button.dataset.shape) return;
  shape = button.dataset.shape;
  const length = byId('length');
  length.disabled = shape === 'square';
  if (!length.disabled) length.value = previousRectangleLength;
  for (const item of shapeButtons) item.setAttribute('aria-pressed', String(item === button));
  readDimensions();
});

for (const [value,label] of families) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-pressed', String(value === family));
  button.addEventListener('click', () => {
    family = value;
    visibleCount = 24;
    search.value = '';
    for (const child of byId('families').children) child.setAttribute('aria-pressed', String(child === button));
    refreshSearch();
  });
  byId('families').append(button);
}
function showArtSettings() {
  const art = artwork[byId('artFace').value];
  byId('clearArt').hidden = !art;
  byId('artScale').value = art?.scale ?? 100;
  byId('scaleValue').textContent = (art?.scale ?? 100) + '%';
  byId('artStatus').textContent = art?.name ?? 'PNG, JPG, WebP · до 20 МБ';
}
byId('artFace').addEventListener('change', () => { artVersion++; showArtSettings(); });
byId('uploadArt').addEventListener('click', () => byId('artFile').click());
byId('artFile').addEventListener('change', () => {
  const file = byId('artFile').files[0];
  byId('artFile').value = '';
  if (!file) return;
  if (!['image/png','image/jpeg','image/webp'].includes(file.type) || file.size > 20*1024*1024) {
    byId('artStatus').textContent = 'Выбери PNG, JPG или WebP до 20 МБ.';
    return;
  }
  const version = ++artVersion;
  const face = byId('artFace').value;
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    URL.revokeObjectURL(url);
    if (version !== artVersion) return;
    artwork[face] = { image, scale:100, name:file.name };
    showArtSettings();
    drawBox();
  };
  image.onerror = () => {
    URL.revokeObjectURL(url);
    if (version === artVersion) byId('artStatus').textContent = 'Не удалось открыть изображение.';
  };
  image.src = url;
});
byId('clearArt').addEventListener('click', () => {
  artVersion++;
  delete artwork[byId('artFace').value];
  showArtSettings();
  drawBox();
});
byId('artScale').addEventListener('input', event => {
  const art = artwork[byId('artFace').value];
  byId('scaleValue').textContent = event.target.value + '%';
  if (!art) return;
  art.scale = Number(event.target.value);
  drawBox();
});
search.addEventListener('input', () => { visibleCount = 24; refreshSearch(); });
for (const field of sizeInputs) field.addEventListener('input', readDimensions);
refreshSearch();
