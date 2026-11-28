export const families = [
  ['all','Все'],['red','Красные'],['pink','Розовые'],['orange','Оранжевые'],
  ['yellow','Жёлтые'],['green','Зелёные'],['turquoise','Бирюзовые'],
  ['blue','Синие'],['purple','Фиолетовые'],['brown','Коричневые'],['neutral','Нейтральные']
];
export function colorFamily(rgb) {
  const [r,g,b] = rgb.map(value => value/255);
  const max = Math.max(r,g,b), min = Math.min(r,g,b), delta = max-min;
  const light = (max+min)/2;
  const saturation = delta === 0 ? 0 : delta/(1-Math.abs(2*light-1));
  if (saturation < .13 || light < .07 || light > .94) return 'neutral';
  let hue = delta === 0 ? 0 : max === r ? ((g-b)/delta)%6 : max === g ? (b-r)/delta+2 : (r-g)/delta+4;
  hue = (hue*60+360)%360;
  if (hue >= 15 && hue < 65 && light < .52) return 'brown';
  if (hue >= 335 || hue < 15) return light > .66 ? 'pink' : 'red';
  if (hue < 45) return 'orange';
  if (hue < 70) return 'yellow';
  if (hue < 163) return 'green';
  if (hue < 195) return 'turquoise';
  if (hue < 258) return 'blue';
  if (hue < 292) return 'purple';
  return 'pink';
}
