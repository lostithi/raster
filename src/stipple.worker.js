import { Delaunay } from 'd3-delaunay';

/**
 * Weighted Voronoi stippling (Lloyd relaxation), adapted from
 * Mike Bostock’s Observable notebook / Adrian Secord.
 */
onmessage = (event) => {
  const { density, width, height, n, iters } = event.data;

  const points = new Float64Array(n * 2);
  const c = new Float64Array(n * 2);
  const s = new Float64Array(n);

  // Rejection sampling biased by image density (darker → more points)
  for (let i = 0; i < n; ++i) {
    for (let j = 0; j < 30; ++j) {
      const x = Math.floor(Math.random() * width);
      const y = Math.floor(Math.random() * height);
      points[i * 2] = x;
      points[i * 2 + 1] = y;
      if (Math.random() < density[y * width + x]) break;
    }
  }

  const delaunay = new Delaunay(points);
  const voronoi = delaunay.voronoi([0, 0, width, height]);

  for (let k = 0; k < iters; ++k) {
    c.fill(0);
    s.fill(0);

    // Accumulate weighted centroids per Voronoi cell
    for (let y = 0, i = 0; y < height; ++y) {
      for (let x = 0; x < width; ++x) {
        const w = density[y * width + x];
        i = delaunay.find(x + 0.5, y + 0.5, i);
        s[i] += w;
        c[i * 2] += w * (x + 0.5);
        c[i * 2 + 1] += w * (y + 0.5);
      }
    }

    // Move toward centroids with over-relaxation + decaying wiggle
    const wiggle = Math.pow(k + 1, -0.8) * 10;
    for (let i = 0; i < n; ++i) {
      const x0 = points[i * 2];
      const y0 = points[i * 2 + 1];
      const x1 = s[i] ? c[i * 2] / s[i] : x0;
      const y1 = s[i] ? c[i * 2 + 1] / s[i] : y0;
      let nx = x0 + (x1 - x0) * 1.8 + (Math.random() - 0.5) * wiggle;
      let ny = y0 + (y1 - y0) * 1.8 + (Math.random() - 0.5) * wiggle;
      points[i * 2] = Math.max(0, Math.min(width - 1e-6, nx));
      points[i * 2 + 1] = Math.max(0, Math.min(height - 1e-6, ny));
    }

    voronoi.update();
    postMessage({ points, iter: k + 1, itersTotal: iters });
  }

  close();
};
