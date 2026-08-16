/**
 * Build a density map from an image (darker pixels = higher density).
 * Matches Bostock’s Observable notebook: density ∈ [0, 1].
 */
export function imageToDensity(image, maxWidth = 640, invert = false) {
  const scale = Math.min(1, maxWidth / image.width);
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, width, height);
  const { data: rgba } = ctx.getImageData(0, 0, width, height);

  const density = new Float64Array(width * height);
  const colors = new Uint8ClampedArray(width * height * 3);

  for (let i = 0, n = width * height; i < n; ++i) {
    const o = i * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const a = rgba[o + 3] / 255;
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    // Transparent → treat as white (no ink)
    const ink = (1 - lum) * a;
    density[i] = Math.max(0, invert ? 1 - ink : ink);
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
  }

  return { density, colors, width, height };
}

export function createStippleWorker() {
  return new Worker(new URL('./stipple.worker.js', import.meta.url), {
    type: 'module',
  });
}

/**
 * Draw stipple points (and optional mesh) onto a canvas.
 */
export function renderStipple(canvas, points, options = {}) {
  const {
    width,
    height,
    colors = null,
    colorMode = 'mono', // mono | original
    monoColor = '#071412',
    background = '#f4faf7',
    radius = 1.5,
    showVoronoi = false,
    showDelaunay = false,
  } = options;

  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);

  if ((showVoronoi || showDelaunay) && points.length >= 6) {
    // Lazy import avoided in hot path — mesh drawn via d3 on main only when toggled
  }

  const n = points.length / 2;

  if (colorMode === 'original' && colors) {
    for (let i = 0; i < n; ++i) {
      const x = points[i * 2];
      const y = points[i * 2 + 1];
      const px = Math.min(width - 1, Math.max(0, Math.floor(x)));
      const py = Math.min(height - 1, Math.max(0, Math.floor(y)));
      const ci = (py * width + px) * 3;
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgb(${colors[ci]},${colors[ci + 1]},${colors[ci + 2]})`;
      ctx.fill();
    }
    return;
  }

  ctx.beginPath();
  for (let i = 0; i < n; ++i) {
    const x = points[i * 2];
    const y = points[i * 2 + 1];
    ctx.moveTo(x + radius, y);
    ctx.arc(x, y, radius, 0, Math.PI * 2);
  }
  ctx.fillStyle = monoColor;
  ctx.fill();
}

export async function renderMeshOverlay(canvas, points, width, height, mode) {
  const { Delaunay } = await import('d3-delaunay');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const delaunay = new Delaunay(points);
  ctx.strokeStyle = 'rgba(10, 107, 92, 0.35)';
  ctx.lineWidth = 0.5;

  if (mode === 'delaunay') {
    ctx.beginPath();
    delaunay.render(ctx);
    ctx.stroke();
  } else if (mode === 'voronoi') {
    const voronoi = delaunay.voronoi([0, 0, width, height]);
    ctx.beginPath();
    voronoi.render(ctx);
    ctx.stroke();
  }
}
