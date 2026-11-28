const faces = [
  { vertices: [4, 6, 7, 5], normal: [1, 0, 0] },
  { vertices: [0, 1, 3, 2], normal: [-1, 0, 0] },
  { vertices: [2, 3, 7, 6], normal: [0, 1, 0] },
  { vertices: [0, 4, 5, 1], normal: [0, -1, 0] },
  { vertices: [1, 5, 7, 3], normal: [0, 0, 1] },
  { vertices: [0, 2, 6, 4], normal: [0, 0, -1] }
];

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function createBoxPreview(host) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');
  canvas.setAttribute('aria-hidden', 'true');
  host.append(canvas);
  let size = [78, 78, 21];
  let artwork = {};
  let boxType = 'flap';
  let color = [183, 172, 162];
  let lamp = false;
  let yaw = .67;
  let pitch = .51;
  let opening = 0;
  let targetOpening = 0;
  let previousTime = 0;
  let frame;
  let drag;
  const grain = new Image();
  grain.src = './grain.png';
  grain.onload = schedule;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function draw(time) {
    frame = null;
    const elapsed = Math.min(45, previousTime ? time - previousTime : 16);
    previousTime = time;
    opening += (targetOpening - opening) * (reduced.matches ? 1 : 1 - Math.exp(-elapsed / 82));
    if (Math.abs(opening - targetOpening) < .003) opening = targetOpening;
    const viewWidth = canvas.width;
    const viewHeight = canvas.height;
    if (!viewWidth || !viewHeight) return;
    context.clearRect(0, 0, viewWidth, viewHeight);

    const [width, depth, height] = size.map(value => value / Math.max(...size));
    const t = Math.min(.0045, width / 24, depth / 24, height / 16);
    const halfW = width / 2;
    const halfD = depth / 2;
    const camera = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
    const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const up = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)];
    const separation = height * .56 + .23;
    const angle = -1.79 * opening;
    const tilt = boxType === 'lid' ? -.26 * opening : angle;
    const rotateLid = ([x, y, z], vector = false) => {
      const rotated = [x, y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)];
      if (!vector) {
        rotated[1] += height + (boxType === 'lid' ? separation * opening : 0);
        if (boxType === 'lid') {
          rotated[0] += (halfW + .15) * .68 * opening;
          rotated[2] -= (halfD + .22) * .58 * opening;
        } else {
          rotated[2] -= halfD;
        }
      }
      return rotated;
    };
    const visible = [];
    function slab(x, y, z, w, h, d, outside, inside, lid = false) {
      const points = [];
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
        const point = [x + w * sx / 2, y + h * sy / 2, z + d * sz / 2];
        points.push(lid ? rotateLid(point) : point);
      }
      for (const [index, face] of faces.entries()) {
        const normal = lid ? rotateLid(face.normal, true) : face.normal;
        if (dot(normal, camera) <= .0001) continue;
        const corners = face.vertices.map(i => points[i]);
        const middle = [0, 1, 2].map(i => corners.reduce((sum, p) => sum + p[i], 0) / 4);
        visible.push({ corners, normal, depth: dot(middle, camera), finish: index === outside ? 'gloss' : index === inside ? 'inside' : 'edge',
          artFace: index !== outside || lid ? null : outside === 1 ? 'left' : outside === 0 ? 'right' : outside === 4 ? 'front' : outside === 5 ? 'back' : null });
      }
    }

    function sheet(points, transform, exterior, interior, normal) {
      const upper = points.map(point => transform(point));
      const upperNormal = transform(normal, true);
      const lower = points.map(point => transform([point[0], point[1] - t, point[2]]));
      const add = (corners, faceNormal, finish) => {
        if (dot(faceNormal, camera) <= .0001) return;
        const middle = [0, 1, 2].map(i => corners.reduce((sum, p) => sum + p[i], 0) / corners.length);
        visible.push({corners, normal: faceNormal, depth: dot(middle, camera), finish, artFace: finish === 'gloss' && transform === rotateLid && points.length === 4 ? 'top' : null});
      };
      add(upper, upperNormal, exterior);
      add(lower.slice().reverse(), upperNormal.map(value => -value), interior);
      for (let i = 0; i < points.length; i++) {
        const next = (i + 1) % points.length;
        const a = upper[i], b = upper[next];
        const vector = [b[0]-a[0], b[1]-a[1], b[2]-a[2]];
        const edgeNormal = [
          vector[1]*upperNormal[2]-vector[2]*upperNormal[1],
          vector[2]*upperNormal[0]-vector[0]*upperNormal[2],
          vector[0]*upperNormal[1]-vector[1]*upperNormal[0]
        ];
        add([a,b,lower[next],lower[i]],edgeNormal,'edge');
      }
    }

    const separate = boxType === 'lid';
    const wallTop = separate ? height - t : height;
    const wallHeight = wallTop - t;
    slab(0, t / 2, 0, width, t, depth, 3, 2);
    slab(-halfW + t / 2, t + wallHeight / 2, 0, t, wallHeight, depth, 1, 0);
    slab(halfW - t / 2, t + wallHeight / 2, 0, t, wallHeight, depth, 0, 1);
    slab(0, t + wallHeight / 2, halfD - t / 2, width - 2 * t, wallHeight, t, 4, 5);
    slab(0, t + wallHeight / 2, -halfD + t / 2, width - 2 * t, wallHeight, t, 5, 4);
    if (separate) {
      const skirt = Math.min(height * .38, .17);
      slab(0, t / 2, 0, width + 2.3 * t, t, depth + 2.3 * t, 2, 3, true);
      slab(-halfW - t / 2, -skirt / 2, 0, t, skirt, depth + 2 * t, 1, 0, true);
      slab(halfW + t / 2, -skirt / 2, 0, t, skirt, depth + 2 * t, 0, 1, true);
      slab(0, -skirt / 2, -halfD - t / 2, width, skirt, t, 5, 4, true);
      slab(0, -skirt / 2, halfD + t / 2, width, skirt, t, 4, 5, true);
    } else {
      // Main lid is hinged to the rear wall. Its tapered tongue tucks behind the front wall.
      sheet([[-halfW,t,0],[-halfW,t,depth],[halfW,t,depth],[halfW,t,0]], rotateLid, 'gloss', 'inside', [0,1,0]);
      const tongue = Math.min(height * .66, depth * .32, width * .26);
      const tongueAngle = -Math.PI / 2 + opening * 1.25;
      const tongueTransform = ([x,y,z], vector = false) => {
        const rotated = [x, y*Math.cos(tongueAngle)+z*Math.sin(tongueAngle), -y*Math.sin(tongueAngle)+z*Math.cos(tongueAngle)];
        if (!vector) rotated[2] += depth - 1.5*t;
        return rotateLid(rotated, vector);
      };
      const inset = width * .06;
      if (opening > .08) sheet([
        [-halfW+inset,0,0],[-halfW+inset,0,tongue*.69],
        [-halfW+inset+width*.045,0,tongue],
        [halfW-inset-width*.045,0,tongue],
        [halfW-inset,0,tongue*.69],[halfW-inset,0,0]
      ], tongueTransform, 'gloss', 'inside', [0,1,0]);

      // Two independently folded dust flaps sit under the main lid.
      const flapDepth = Math.min(width*.43, depth*.62);
      const flapAngle = opening * 1.15;
      for (const side of opening > .06 ? [-1,1] : []) {
        const transform = ([x,y,z], vector = false) => {
          const rotated = [side*x*Math.cos(flapAngle) - side*y*Math.sin(flapAngle),
            x*Math.sin(flapAngle)+y*Math.cos(flapAngle), z];
          if (!vector) {
            rotated[0] += -side*(halfW-t);
            rotated[1] += height - 2*t;
          }
          return rotated;
        };
        sheet([[0,0,-halfD+t],[0,0,halfD-t],[flapDepth*.73,0,halfD-depth*.09],
          [flapDepth,0,halfD-depth*.23],[flapDepth,0,-halfD+depth*.15]],
          transform, 'gloss', 'inside', [0,1,0]);
      }

    }

    const flat = point => [dot(point, right), -dot(point, up)];
    const projected = visible.flatMap(face => face.corners.map(flat));
    const left = Math.min(...projected.map(p => p[0]));
    const rightEdge = Math.max(...projected.map(p => p[0]));
    const top = Math.min(...projected.map(p => p[1]));
    const bottom = Math.max(...projected.map(p => p[1]));
    const scale = Math.min(viewWidth * .78 / Math.max(.77, rightEdge - left), viewHeight * .69 / Math.max(.84, bottom - top));
    const x0 = viewWidth / 2 - (left + rightEdge) * scale / 2;
    const y0 = viewHeight * .47 - (top + bottom) * scale / 2;
    const project = point => {
      const [x, y] = flat(point);
      return [x0 + x * scale, y0 + y * scale];
    };

    const light = [-.48, .77, .41];
    const warmth = lamp ? [1.05, 1.008, .927] : [1, 1, 1];
    visible.sort((a, b) => a.depth - b.depth);
    for (const { corners, normal, finish, artFace } of visible) {
      const pixels = corners.map(project);
      const gloss = finish === 'gloss';
      const base = gloss ? color : finish === 'inside' ? [246, 242, 234] : [216, 206, 188];
      const diffuse = clamp(.83 + dot(normal, light) * .17, .64, 1);
      const rgb = base.map((channel, index) => Math.round(clamp(channel * diffuse * warmth[index], 0, 255)));
      context.beginPath();
      pixels.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
      context.closePath();
      context.fillStyle = 'rgb(' + rgb.join(',') + ')';
      context.fill();
      context.lineWidth = Math.max(.65, devicePixelRatio * .65);
      context.strokeStyle = context.fillStyle;
      context.stroke();

      const art = artwork[artFace];
      if (art && pixels.length === 4) {
        let origin, across, down;
        if (artFace === 'top') [origin,across,down] = [pixels[0],pixels[3],pixels[1]];
        else if (artFace === 'right' || artFace === 'back') [origin,across,down] = [pixels[2],pixels[1],pixels[3]];
        else [origin,across,down] = [pixels[3],pixels[2],pixels[0]];
        const faceWidth = artFace === 'left' || artFace === 'right' ? depth : width;
        const faceHeight = artFace === 'top' ? depth : height;
        const fit = Math.min(faceWidth/art.image.naturalWidth, faceHeight/art.image.naturalHeight)*art.scale/100;
        const w = art.image.naturalWidth*fit/faceWidth, h = art.image.naturalHeight*fit/faceHeight;
        context.save();
        context.clip();
        context.transform(across[0]-origin[0],across[1]-origin[1],down[0]-origin[0],down[1]-origin[1],origin[0],origin[1]);
        context.drawImage(art.image,(1-w)/2,(1-h)/2,w,h);
        context.restore();
      }
      // Fine paper structure is clipped to each face, including the uncoated interior.
      context.save();
      context.clip();
      if (grain.complete && grain.naturalWidth) {
        context.globalAlpha = finish === 'inside' ? .10 : .045;
        context.globalCompositeOperation = 'soft-light';
        context.fillStyle = context.createPattern(grain, 'repeat');
        context.fillRect(0, 0, viewWidth, viewHeight);
      }
      context.restore();
      context.save();
      context.clip();
      const edgeLight = context.createLinearGradient(pixels[0][0],pixels[0][1],pixels[2][0],pixels[2][1]);
      edgeLight.addColorStop(0, 'rgba(255,255,255,.10)');
      edgeLight.addColorStop(.12, 'rgba(255,255,255,0)');
      edgeLight.addColorStop(.93, 'rgba(30,20,10,0)');
      edgeLight.addColorStop(1, 'rgba(30,20,10,.08)');
      context.fillStyle = edgeLight;
      context.fill();
      context.restore();
      if (gloss) {
        const facing = dot(camera, normal);
        const reflected = normal.map((component, i) => 2 * facing * component - camera[i]);
        const alignment = dot(reflected, light);
        const sheen = .18 + Math.max(0, (alignment + .5) / 1.5) ** 3 * .65;
        const xs = pixels.map(p => p[0]);
        const ys = pixels.map(p => p[1]);
        const minX = Math.min(...xs), maxX = Math.max(...xs);
        const minY = Math.min(...ys), maxY = Math.max(...ys);
        const lightPosition = clamp(.45 + Math.sin(yaw) * .43 + normal[0] * .17, .02, .98);
        const start = clamp(lightPosition - .16, 0, 1);
        const end = clamp(lightPosition + .22, 0, 1);
        if (maxX - minX < 1 || maxY - minY < 1) continue;
        const gradient = context.createLinearGradient(minX, maxY, maxX, minY + (maxY - minY) * .30);
        const tint = lamp ? '255,239,216' : '248,251,255';
        gradient.addColorStop(start, 'rgba(' + tint + ',0)');
        gradient.addColorStop(clamp(lightPosition-.015,start,end), 'rgba(' + tint + ',' + sheen + ')');
        gradient.addColorStop(clamp(lightPosition+.055,start,end), 'rgba(' + tint + ',' + sheen*.88 + ')');
        gradient.addColorStop(end, 'rgba(' + tint + ',0)');
        context.fillStyle = gradient;
        context.fill();
      }
    }
    if (opening !== targetOpening) schedule();
  }

  function resize() {
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(host.clientWidth * ratio);
    canvas.height = Math.round(host.clientHeight * ratio);
    schedule();
  }
  new ResizeObserver(resize).observe(host);
  resize();

  canvas.addEventListener('pointerdown', event => {
    if (drag || (event.pointerType === 'mouse' && event.button !== 0)) return;
    canvas.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    yaw -= (event.clientX - drag.x) * .012;
    pitch = clamp(pitch + (event.clientY - drag.y) * .009, -.3, 1.28);
    drag.x = event.clientX;
    drag.y = event.clientY;
    schedule();
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  host.addEventListener('keydown', event => {
    const steps = { ArrowLeft: [.16, 0], ArrowRight: [-.16, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] };
    if (!Object.hasOwn(steps, event.key)) return;
    const [stepYaw, stepPitch] = steps[event.key];
    event.preventDefault();
    yaw += stepYaw;
    pitch = clamp(pitch + stepPitch, -.3, 1.28);
    schedule();
  });

  return function update(dimensions, construction, isOpen, warmLamp, rgb, art = {}) {
    artwork = art;
    size = dimensions;
    boxType = construction;
    targetOpening = Number(isOpen);
    lamp = warmLamp;
    color = rgb;
    schedule();
  };
}
