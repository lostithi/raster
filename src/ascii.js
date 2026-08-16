/** Character sets ordered dark → light */
export const CHARSETS = {
  standard: { label: 'Standard', chars: '@%#*+=-:. ' },
  dense: { label: 'Dense', chars: '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,"^`\'. ' },
  blocks: { label: 'Blocks', chars: '█▓▒░ ' },
  binary: { label: 'Binary', chars: '10 ' },
  dots: { label: 'Dots', chars: '●◉○∘· ' },
  minimal: { label: 'Minimal', chars: '#+. ' },
  edges: { label: 'Edges', chars: '█▇▆▅▄▃▂▁ ' },
};

/**
 * Convert an ImageBitmap / HTMLImageElement to ASCII.
 * @returns {{ lines: string[], colored: { ch: string, color: string }[][], width: number, height: number }}
 */
export function imageToAscii(image, options = {}) {
  const {
    cols = 100,
    charset = CHARSETS.standard.chars,
    invert = false,
    contrast = 1,
    brightness = 0,
    colorMode = 'mono', // mono | original | duotone
    monoColor = '#7CFFB2',
    duotoneDark = '#0B2E2B',
    duotoneLight = '#7CFFB2',
  } = options;

  const aspect = image.height / image.width;
  // Mono glyphs are taller than wide — compress vertically
  const rows = Math.max(1, Math.round(cols * aspect * 0.45));

  const canvas = document.createElement('canvas');
  canvas.width = cols;
  canvas.height = rows;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(image, 0, 0, cols, rows);

  const { data } = ctx.getImageData(0, 0, cols, rows);
  const chars = invert ? [...charset].reverse().join('') : charset;
  const last = chars.length - 1;

  const lines = [];
  const colored = [];

  for (let y = 0; y < rows; y++) {
    let line = '';
    const row = [];
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];
      const a = data[i + 3] / 255;

      // Luminance
      let lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      lum = (lum - 0.5) * contrast + 0.5 + brightness;
      lum = Math.min(1, Math.max(0, lum));
      // Treat transparency as light background
      lum = lum * a + (1 - a);

      const idx = Math.min(last, Math.floor(lum * chars.length));
      const ch = chars[idx] ?? ' ';
      line += ch;

      let color = monoColor;
      if (colorMode === 'original') {
        color = a < 0.08 ? 'transparent' : rgbToHex(r, g, b);
      } else if (colorMode === 'duotone') {
        color = mixHex(duotoneDark, duotoneLight, lum);
      } else if (invert && colorMode === 'mono') {
        // keep monoColor as-is; glyph density already inverted
      }

      row.push({ ch, color, lum });
    }
    lines.push(line);
    colored.push(row);
  }

  return { lines, colored, width: cols, height: rows };
}

export function asciiToPlainText(result) {
  return result.lines.join('\n');
}

/** Render colored ASCII onto a canvas for PNG export / high-quality preview */
export function renderAsciiToCanvas(result, options = {}) {
  const {
    fontSize = 10,
    fontFamily = '"JetBrains Mono", ui-monospace, monospace',
    background = '#0A1210',
    letterSpacing = 0,
    lineHeight = 1.05,
  } = options;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = `${fontSize}px ${fontFamily}`;
  const metrics = ctx.measureText('M');
  const cellW = metrics.width + letterSpacing;
  const cellH = fontSize * lineHeight;

  canvas.width = Math.ceil(result.width * cellW) + 24;
  canvas.height = Math.ceil(result.height * cellH) + 24;

  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = `${fontSize}px ${fontFamily}`;
  ctx.textBaseline = 'top';

  const ox = 12;
  const oy = 12;

  for (let y = 0; y < result.height; y++) {
    for (let x = 0; x < result.width; x++) {
      const cell = result.colored[y][x];
      if (!cell || cell.ch === ' ' || cell.color === 'transparent') continue;
      ctx.fillStyle = cell.color;
      ctx.fillText(cell.ch, ox + x * cellW, oy + y * cellH);
    }
  }

  return canvas;
}

function rgbToHex(r, g, b) {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.round(v).toString(16).padStart(2, '0'))
      .join('')
  );
}

function mixHex(a, b, t) {
  const pa = hexToRgb(a);
  const pb = hexToRgb(b);
  return rgbToHex(
    pa.r + (pb.r - pa.r) * t,
    pa.g + (pb.g - pa.g) * t,
    pa.b + (pb.b - pa.b) * t
  );
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}
