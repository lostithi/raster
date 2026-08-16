import './style.css';
import {
  CHARSETS,
  imageToAscii,
  asciiToPlainText,
  renderAsciiToCanvas,
} from './ascii.js';

const app = document.querySelector('#app');

const state = {
  image: null,
  fileName: '',
  result: null,
  options: {
    cols: 120,
    charsetKey: 'standard',
    invert: false,
    contrast: 1.15,
    brightness: 0,
    colorMode: 'mono',
    monoColor: '#1affb0',
    duotoneDark: '#071412',
    duotoneLight: '#1affb0',
    fontSize: 8,
  },
};

app.innerHTML = `
  <header class="hero">
    <nav class="nav">
      <div class="nav-mark">Raster Lab</div>
      <a href="#workspace">Open converter</a>
    </nav>
    <div class="hero-stage">
      <h1 class="brand">Rast<span>er</span></h1>
      <p class="tagline">Drop any image. Tune density, palette, and glyph style. Export type that still looks like the photo.</p>
      <div class="hero-cta">
        <button type="button" class="btn btn-primary" id="cta-upload">Upload image</button>
        <button type="button" class="btn btn-ghost" id="cta-sample">Try sample</button>
      </div>
    </div>
  </header>

  <main class="workspace" id="workspace">
    <div class="workspace-head">
      <div>
        <h2>Converter</h2>
        <p>All processing stays in your browser. Nothing is uploaded.</p>
      </div>
      <p class="status" id="status" aria-live="polite"></p>
    </div>

    <div class="layout">
      <aside class="panel" aria-label="Controls">
        <h3>Source</h3>
        <div class="dropzone" id="dropzone">
          <input type="file" id="file" accept="image/*" />
          <strong>Drop image here</strong>
          <span>PNG, JPG, WEBP, GIF · max ~8MB</span>
          <img class="thumb" id="thumb" alt="Uploaded preview" />
        </div>

        <div class="controls">
          <div class="field">
            <label for="charset">Glyph style</label>
            <select id="charset">
              ${Object.entries(CHARSETS)
                .map(
                  ([key, { label }]) =>
                    `<option value="${key}" ${key === state.options.charsetKey ? 'selected' : ''}>${label}</option>`
                )
                .join('')}
            </select>
          </div>

          <div class="field">
            <label for="colorMode">Color mode</label>
            <select id="colorMode">
              <option value="mono">Single color</option>
              <option value="original">Original colors</option>
              <option value="duotone">Duotone</option>
            </select>
          </div>

          <div class="field" id="mono-field">
            <label for="monoColor">ASCII color</label>
            <input type="color" id="monoColor" value="${state.options.monoColor}" />
          </div>

          <div class="field" id="duotone-field" hidden>
            <label>Duotone pair</label>
            <div class="color-pair">
              <input type="color" id="duotoneDark" value="${state.options.duotoneDark}" title="Dark" />
              <input type="color" id="duotoneLight" value="${state.options.duotoneLight}" title="Light" />
            </div>
          </div>

          <div class="field">
            <label for="cols">Resolution <em id="cols-val">${state.options.cols}</em></label>
            <input type="range" id="cols" min="40" max="220" step="2" value="${state.options.cols}" />
          </div>

          <div class="field">
            <label for="contrast">Contrast <em id="contrast-val">${state.options.contrast.toFixed(2)}</em></label>
            <input type="range" id="contrast" min="0.5" max="2.5" step="0.05" value="${state.options.contrast}" />
          </div>

          <div class="field">
            <label for="brightness">Brightness <em id="brightness-val">${state.options.brightness.toFixed(2)}</em></label>
            <input type="range" id="brightness" min="-0.4" max="0.4" step="0.02" value="${state.options.brightness}" />
          </div>

          <div class="field">
            <label for="fontSize">Preview size <em id="fontSize-val">${state.options.fontSize}px</em></label>
            <input type="range" id="fontSize" min="4" max="16" step="1" value="${state.options.fontSize}" />
          </div>

          <div class="toggle-row">
            <span>Invert luminance</span>
            <label class="switch">
              <input type="checkbox" id="invert" />
              <i></i>
            </label>
          </div>
        </div>

        <div class="actions">
          <button type="button" class="btn btn-primary" id="copy-btn" disabled>Copy text</button>
          <button type="button" class="btn btn-ghost" id="txt-btn" disabled>Download .txt</button>
          <button type="button" class="btn btn-ghost" id="png-btn" disabled>Download .png</button>
        </div>
      </aside>

      <section class="preview-shell" aria-label="ASCII preview">
        <div class="preview-bar">
          <span>Output · <strong id="meta">waiting</strong></span>
          <span id="dims">—</span>
        </div>
        <div class="preview-scroll">
          <pre class="ascii-out empty" id="output">Upload an image to render ASCII. Adjust style and color on the left — the preview updates live.</pre>
        </div>
      </section>
    </div>
  </main>

  <footer class="footer">
    <span>Raster · local image → ASCII</span>
    <span>Trial build · no server required</span>
  </footer>
`;

const els = {
  file: document.getElementById('file'),
  dropzone: document.getElementById('dropzone'),
  thumb: document.getElementById('thumb'),
  status: document.getElementById('status'),
  output: document.getElementById('output'),
  meta: document.getElementById('meta'),
  dims: document.getElementById('dims'),
  charset: document.getElementById('charset'),
  colorMode: document.getElementById('colorMode'),
  monoColor: document.getElementById('monoColor'),
  duotoneDark: document.getElementById('duotoneDark'),
  duotoneLight: document.getElementById('duotoneLight'),
  monoField: document.getElementById('mono-field'),
  duotoneField: document.getElementById('duotone-field'),
  cols: document.getElementById('cols'),
  colsVal: document.getElementById('cols-val'),
  contrast: document.getElementById('contrast'),
  contrastVal: document.getElementById('contrast-val'),
  brightness: document.getElementById('brightness'),
  brightnessVal: document.getElementById('brightness-val'),
  fontSize: document.getElementById('fontSize'),
  fontSizeVal: document.getElementById('fontSize-val'),
  invert: document.getElementById('invert'),
  copyBtn: document.getElementById('copy-btn'),
  txtBtn: document.getElementById('txt-btn'),
  pngBtn: document.getElementById('png-btn'),
  ctaUpload: document.getElementById('cta-upload'),
  ctaSample: document.getElementById('cta-sample'),
};

let renderTimer = 0;

function setStatus(msg, kind = '') {
  els.status.textContent = msg;
  els.status.className = `status${kind ? ` is-${kind}` : ''}`;
}

function syncColorFields() {
  const mode = state.options.colorMode;
  els.monoField.hidden = mode !== 'mono';
  els.duotoneField.hidden = mode !== 'duotone';
}

function scheduleRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, 40);
}

function render() {
  if (!state.image) return;

  const charset = CHARSETS[state.options.charsetKey]?.chars ?? CHARSETS.standard.chars;
  state.result = imageToAscii(state.image, {
    cols: state.options.cols,
    charset,
    invert: state.options.invert,
    contrast: state.options.contrast,
    brightness: state.options.brightness,
    colorMode: state.options.colorMode,
    monoColor: state.options.monoColor,
    duotoneDark: state.options.duotoneDark,
    duotoneLight: state.options.duotoneLight,
  });

  const { result, options } = state;
  els.output.classList.remove('empty');
  els.output.style.fontSize = `${options.fontSize}px`;

  if (options.colorMode === 'mono') {
    els.output.classList.remove('is-colored');
    els.output.style.color = options.monoColor;
    els.output.textContent = asciiToPlainText(result);
  } else {
    els.output.classList.add('is-colored');
    els.output.style.color = '';
    const frag = document.createDocumentFragment();
    for (let y = 0; y < result.height; y++) {
      for (let x = 0; x < result.width; x++) {
        const cell = result.colored[y][x];
        const span = document.createElement('span');
        span.textContent = cell.ch;
        if (cell.color !== 'transparent') span.style.color = cell.color;
        else span.style.opacity = '0';
        frag.appendChild(span);
      }
      frag.appendChild(document.createTextNode('\n'));
    }
    els.output.replaceChildren(frag);
  }

  els.meta.textContent = state.fileName || 'image';
  els.dims.textContent = `${result.width} × ${result.height} glyphs`;
  els.copyBtn.disabled = false;
  els.txtBtn.disabled = false;
  els.pngBtn.disabled = false;
}

async function loadFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    setStatus('Please choose an image file.', 'err');
    return;
  }
  if (file.size > 8 * 1024 * 1024) {
    setStatus('Image is larger than 8MB — try a smaller one.', 'err');
    return;
  }

  setStatus('Reading image…');
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    state.image = img;
    state.fileName = file.name;
    els.thumb.src = url;
    els.thumb.classList.add('is-visible');
    setStatus(`Loaded ${file.name}`, 'ok');
    scheduleRender();
    document.getElementById('workspace').scrollIntoView({ behavior: 'smooth' });
  } catch {
    setStatus('Could not decode that image.', 'err');
    URL.revokeObjectURL(url);
  }
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function loadSample() {
  setStatus('Building sample…');
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');

  const g = ctx.createLinearGradient(0, 0, 480, 480);
  g.addColorStop(0, '#0a6b5c');
  g.addColorStop(0.45, '#1affb0');
  g.addColorStop(1, '#071412');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 480, 480);

  ctx.fillStyle = 'rgba(7,20,18,0.55)';
  for (let i = 0; i < 18; i++) {
    const x = (i * 37) % 480;
    ctx.beginPath();
    ctx.arc(x, 80 + (i % 5) * 70, 28 + (i % 4) * 10, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#e4eee9';
  ctx.font = 'bold 120px Syne, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('R', 240, 290);

  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  const file = new File([blob], 'raster-sample.png', { type: 'image/png' });
  await loadFile(file);
}

function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

function baseName() {
  return (state.fileName || 'raster').replace(/\.[^.]+$/, '') + '-ascii';
}

// Events
els.file.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) loadFile(file);
});

els.ctaUpload.addEventListener('click', () => els.file.click());
els.ctaSample.addEventListener('click', () => loadSample());

['dragenter', 'dragover'].forEach((type) => {
  els.dropzone.addEventListener(type, (e) => {
    e.preventDefault();
    els.dropzone.classList.add('is-drag');
  });
});

['dragleave', 'drop'].forEach((type) => {
  els.dropzone.addEventListener(type, (e) => {
    e.preventDefault();
    els.dropzone.classList.remove('is-drag');
  });
});

els.dropzone.addEventListener('drop', (e) => {
  const file = e.dataTransfer?.files?.[0];
  if (file) loadFile(file);
});

els.charset.addEventListener('change', () => {
  state.options.charsetKey = els.charset.value;
  scheduleRender();
});

els.colorMode.addEventListener('change', () => {
  state.options.colorMode = els.colorMode.value;
  syncColorFields();
  scheduleRender();
});

els.monoColor.addEventListener('input', () => {
  state.options.monoColor = els.monoColor.value;
  scheduleRender();
});

els.duotoneDark.addEventListener('input', () => {
  state.options.duotoneDark = els.duotoneDark.value;
  scheduleRender();
});

els.duotoneLight.addEventListener('input', () => {
  state.options.duotoneLight = els.duotoneLight.value;
  scheduleRender();
});

els.cols.addEventListener('input', () => {
  state.options.cols = Number(els.cols.value);
  els.colsVal.textContent = String(state.options.cols);
  scheduleRender();
});

els.contrast.addEventListener('input', () => {
  state.options.contrast = Number(els.contrast.value);
  els.contrastVal.textContent = state.options.contrast.toFixed(2);
  scheduleRender();
});

els.brightness.addEventListener('input', () => {
  state.options.brightness = Number(els.brightness.value);
  els.brightnessVal.textContent = state.options.brightness.toFixed(2);
  scheduleRender();
});

els.fontSize.addEventListener('input', () => {
  state.options.fontSize = Number(els.fontSize.value);
  els.fontSizeVal.textContent = `${state.options.fontSize}px`;
  if (state.result) {
    els.output.style.fontSize = `${state.options.fontSize}px`;
  }
});

els.invert.addEventListener('change', () => {
  state.options.invert = els.invert.checked;
  scheduleRender();
});

els.copyBtn.addEventListener('click', async () => {
  if (!state.result) return;
  try {
    await navigator.clipboard.writeText(asciiToPlainText(state.result));
    setStatus('Copied ASCII to clipboard.', 'ok');
  } catch {
    setStatus('Clipboard blocked — download .txt instead.', 'err');
  }
});

els.txtBtn.addEventListener('click', () => {
  if (!state.result) return;
  const blob = new Blob([asciiToPlainText(state.result)], { type: 'text/plain' });
  downloadBlob(blob, `${baseName()}.txt`);
  setStatus('Downloaded .txt', 'ok');
});

els.pngBtn.addEventListener('click', () => {
  if (!state.result) return;
  const canvas = renderAsciiToCanvas(state.result, {
    fontSize: Math.max(8, state.options.fontSize + 2),
    background: '#071412',
  });
  canvas.toBlob((blob) => {
    if (!blob) {
      setStatus('PNG export failed.', 'err');
      return;
    }
    downloadBlob(blob, `${baseName()}.png`);
    setStatus('Downloaded .png', 'ok');
  }, 'image/png');
});

syncColorFields();
