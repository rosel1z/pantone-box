import { createWebGLBox } from './box-webgl.js?v=pantone-wheel-2';
import { createBoxPreview as createCanvasBox } from './box-canvas.js';

export function createBoxPreview(host) {
  try {
    const update = createWebGLBox(host);
    host.dataset.renderer = 'webgl';
    return update;
  } catch {
    for (const canvas of host.querySelectorAll('canvas')) canvas.remove();
    host.dataset.renderer = 'canvas';
    return createCanvasBox(host);
  }
}
