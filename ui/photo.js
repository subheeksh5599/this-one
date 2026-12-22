import { SIDE } from '../engine/rules.js';
import { h } from './dom.js';

/** Any image source, drawn at the size the engine expects. */
export function toCanvas(source, width = source.videoWidth || source.width, height = source.videoHeight || source.height) {
  const canvas = h('canvas');
  const scale = SIDE / Math.max(width, height);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext('2d', { willReadFrequently: true }).drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function fromFile(file) {
  try {
    return toCanvas(await createImageBitmap(file, { imageOrientation: 'from-image' }));
  } catch {
    throw new Error('That file could not be read as a photo. Try a JPG or PNG.');
  }
}

export const toBlob = (canvas) =>
  new Promise((done, fail) => {
    canvas.toBlob((b) => (b ? done(b) : fail(new Error('The photo could not be saved.'))), 'image/jpeg', 0.88);
  });

/** Paint-marker ring: two loose passes that do not quite meet, like one drawn on steel. */
export function ring(ctx, { x, y, r }, color) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const [stroke, width] of [['rgba(0,0,0,.55)', 13], [color, 8]]) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.04, r * 0.97, -0.3, -1.9, 4.15);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.1, r * 1.04, 0.2, -2.3, -0.6);
    ctx.stroke();
  }
  ctx.restore();
}

/** Where the worker is pointing. */
export function cross(ctx, { x, y }, color) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const [stroke, width] of [['rgba(0,0,0,.6)', 11], [color, 5]]) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(x + dx * 14, y + dy * 14);
      ctx.lineTo(x + dx * 42, y + dy * 42);
    }
    ctx.stroke();
  }
  ctx.restore();
}

export const MARKER = '#ffc400';
export const WRONG = '#ff5a4f';
export const RIGHT = '#3ddc84';

/** Redraws a photo with its markings. */
export function paint(canvas, source, { spot, spotColor = MARKER, aim, aimColor = '#ffffff' } = {}) {
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0);
  if (spot) ring(ctx, spot, spotColor);
  if (aim) cross(ctx, aim, aimColor);
}

export function pointIn(canvas, event) {
  const box = canvas.getBoundingClientRect();
  return {
    x: Math.min(canvas.width, Math.max(0, ((event.clientX - box.left) * canvas.width) / box.width)),
    y: Math.min(canvas.height, Math.max(0, ((event.clientY - box.top) * canvas.height) / box.height)),
  };
}

/** Camera with a file picker beside it, so a blocked camera never stops the job. */
export function capture({ label, onPhoto, onError }) {
  let stream;
  const video = h('video', { playsinline: true, muted: true, 'aria-label': 'Live camera' });
  video.muted = true;
  const stop = () => {
    stream?.getTracks().forEach((t) => t.stop());
    stream = undefined;
  };
  const file = h('input', {
    type: 'file', accept: 'image/*', class: 'visually-hidden', id: 'photo-file',
    onchange: async () => {
      if (!file.files[0]) return;
      try {
        const canvas = await fromFile(file.files[0]);
        stop();
        onPhoto(canvas);
      } catch (error) {
        onError(error);
      }
    },
  });
  const start = h('button', {
    type: 'button', class: 'primary',
    onclick: async () => {
      start.disabled = true;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false,
        });
        if (!root.isConnected) return stop();
        video.srcObject = stream;
        await video.play();
        root.replaceChildren(
          h('div', { class: 'frame' }, video, h('span', { class: 'reticle', 'aria-hidden': 'true' })),
          h('div', { class: 'actions' },
            h('button', { type: 'button', class: 'primary', onclick: () => { const c = toCanvas(video); stop(); onPhoto(c); } }, 'Take photo'),
            h('button', { type: 'button', onclick: () => { stop(); root.replaceChildren(...idle); } }, 'Cancel')),
        );
      } catch {
        stop();
        onError(new Error('The camera is not available here. Choose a photo instead.'));
      } finally {
        start.disabled = false;
      }
    },
  }, label);
  const idle = [h('div', { class: 'actions' }, start, h('label', { class: 'button', for: 'photo-file' }, 'Choose a photo'), file)];
  const root = h('div', { class: 'capture' }, ...idle);
  return { root, stop };
}
