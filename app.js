
import { createEntry, readSolidFiles } from './solid-library.js';
import { createBoxPreview } from './box-3d.js?v=pantone-wheel-2';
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
const pageSize = 12;
let page = 0;
let mode = 'catalog';
let wheelSlot = 0;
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
function selectColor(color) {
  selected = color;
  for (const button of document.querySelectorAll('button[data-color]')) {
    button.setAttribute('aria-pressed', String(button.dataset.color === color.code));
  }
  const [source, href] = sources[color.source ?? activeLibrary];
  byId('colorSource').href = href;
  byId('colorSource').textContent = 'Источник · ' + source;
  drawBox();
}

function swatchButton(color) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'result';
  button.dataset.color = color.code;
  const chip = document.createElement('span');
  chip.className = 'result-chip';
  chip.style.backgroundColor = 'rgb(' + color.rgb.join(',') + ')';
  const code = document.createElement('strong');
  code.textContent = color.code;
  button.append(chip, code);
  button.addEventListener('click', () => selectColor(color));
  return button;
}

function refreshSearch({ applySearch = false, resetScroll = false } = {}) {
  const raw = search.value.trim();
  const query = normalize(raw);
  const exact = colors.get(query);
  const suffix = raw.match(/(?:\d|\s)([CUСУ])$/i)?.[1];
  if (exact || suffix) setLibrary(exact?.code.slice(-1) ?? normalize(suffix).toUpperCase());
  const entries = [...colors.entries()].filter(([, entry]) => entry.code.endsWith(activeLibrary));
  const exactMatch = exact ?? colors.get(query + activeLibrary.toLowerCase());
  const matches = entries.filter(([key, color]) =>
    (family === 'all' || color === exactMatch || colorFamily(color.rgb) === family) && (!query || key.includes(query)));
  if (query) matches.sort(([a, colorA], [b, colorB]) =>
    Number(colorB === exactMatch) - Number(colorA === exactMatch) || Number(b.startsWith(query)) - Number(a.startsWith(query)));
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  page = Math.min(page, pages - 1);
  results.replaceChildren(...matches.slice(page * pageSize, (page + 1) * pageSize).map(([, color]) => swatchButton(color)));
  results.hidden = !matches.length;
  if (resetScroll) results.scrollTop = 0;
  byId('pagination').hidden = pages <= 1;
  byId('pageNumber').textContent = (page + 1) + ' / ' + pages;
  byId('prevColors').disabled = page === 0;
  byId('nextColors').disabled = page + 1 === pages;
  scope.textContent = matches.length ? matches.length.toLocaleString('ru') + ' оттенков ' + activeLibrary + ' · экранная имитация' : 'Подходящих оттенков нет.';

  const replacement = (applySearch && (exactMatch ?? (matches.length === 1 ? matches[0][1] : null))) ||
    (selected && colors.get(normalize(selected.code.slice(0, -1) + activeLibrary))) ||
    entries.find(([, color]) => color.code === '476 ' + activeLibrary)?.[1] || entries[0]?.[1];
  if (replacement) selectColor(replacement);
}
for (const [id, step] of [['prevColors', -1], ['nextColors', 1]]) {
  byId(id).addEventListener('click', () => {
    page += step;
    refreshSearch({resetScroll: true});
  });
}

const wheelTargets = [
  [216,24,46],[234,77,30],[243,138,31],[245,205,28],
  [163,196,45],[72,157,70],[0,132,100],[0,155,169],
  [23,108,182],[52,61,154],[122,60,159],[188,46,134],
  [99,60,42],[144,140,134],[230,225,221]
];

function perceptualColor(rgb) {
  const [r,g,b] = rgb.map(channel => {
    const value = channel / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(.412221*r + .536333*g + .051446*b);
  const m = Math.cbrt(.211903*r + .680700*g + .107397*b);
  const s = Math.cbrt(.088302*r + .281719*g + .629979*b);
  return [.210454*l + .793618*m - .004072*s, 1.977998*l - 2.428592*m + .450594*s, .025904*l + .782772*m - .808676*s];
}
const wheelLibrary = solidColors.map(([code, hex, source = code.slice(-1)]) => {
  const rgb = hex.match(/../g).map(channel => parseInt(channel, 16));
  return {code, rgb, source, lab: perceptualColor(rgb)};
});

function refreshWheel(apply = false) {
  const palette = wheelLibrary.filter(color => color.code.endsWith(activeLibrary));
  const nearest = (lab, count) => palette.map(color => ({
    color, distance: color.lab.reduce((sum, channel, i) => sum + (channel - lab[i]) ** 2, 0)
  })).sort((a, b) => a.distance - b.distance).slice(0, count).map(item => item.color);
  const anchors = wheelTargets.map(rgb => nearest(perceptualColor(rgb), 1)[0]);
  const holder = byId('pantoneWheel');
  if (apply) selectColor(anchors[wheelSlot]);
  holder.replaceChildren(...anchors.map((color, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.color = color.code;
    button.title = 'Pantone ' + color.code;
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', String(selected?.code === color.code));
    const angle = index * Math.PI / 6 - Math.PI / 2;
    button.style.setProperty('--x', (index < 12 ? 50 + 39 * Math.cos(angle) : 33 + (index - 12) * 17) + '%');
    button.style.setProperty('--y', (index < 12 ? 50 + 39 * Math.sin(angle) : 50) + '%');
    button.style.setProperty('--swatch', 'rgb(' + color.rgb.join(',') + ')');
    button.addEventListener('click', () => {
      wheelSlot = index;
      selectColor(color);
      showNearby(color);
    });
    return button;
  }));
  const current = palette.find(color => color.code === selected?.code) ?? anchors[wheelSlot];
  showNearby(current);

  function showNearby(color) {
    byId('nearColors').replaceChildren(...nearest(color.lab, 9).map(swatchButton));
    selectColor(color);
  }
  scope.textContent = 'Pantone Solid ' + activeLibrary + ' · экранная имитация';
}

const tabs = [...document.querySelectorAll('[data-palette]')];
for (const tab of tabs) tab.addEventListener('click', () => {
  mode = tab.dataset.palette;
  const wheel = mode === 'wheel';
  byId('catalogPanel').hidden = wheel;
  byId('wheelPanel').hidden = !wheel;
  for (const item of tabs) item.setAttribute('aria-pressed', String(item === tab));
  if (wheel) refreshWheel();
  else {
    search.value = '';
    page = 0;
    refreshSearch({resetScroll: true});
  }
});
for (const button of libraryButtons) button.addEventListener('click', () => {
  if (activeLibrary === button.dataset.library) return;
  setLibrary(button.dataset.library);
  if (mode === 'wheel') {
    const counterpart = wheelLibrary.find(color => color.code === selected?.code.slice(0, -1) + activeLibrary);
    if (counterpart) selectColor(counterpart);
    refreshWheel(!counterpart);
    return;
  }
  search.value = search.value.replace(/(?<=\d|\s)[CUСУ]$/i, '').trim();
  page = 0;
  refreshSearch({applySearch: true, resetScroll: true});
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
    page = 0;
    search.value = '';
    for (const child of byId('families').children) child.setAttribute('aria-pressed', String(child === button));
    refreshSearch({resetScroll: true});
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
search.addEventListener('input', () => { page = 0; refreshSearch({applySearch: true, resetScroll: true}); });
for (const field of sizeInputs) field.addEventListener('input', readDimensions);
refreshSearch();
