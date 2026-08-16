import './style.css';
import {
  CHARSETS,
  imageToAscii,
  asciiToPlainText,
  renderAsciiToCanvas,
} from './ascii.js';
import {
  imageToDensity,
  createStippleWorker,
  renderStipple,
  renderMeshOverlay,
} from './stipple.js';

const app = document.querySelector('#app');

const state = {
  image: null,
  fileName: '',
  technique: 'stipple', // stipple | ascii
  // Stipple
  density: null,
  colors: null,
  mapWidth: 0,
  mapHeight: 0,
  points: null,
  worker: null,
  running: false,
  stipple: {
    n: 4000,
    iters: 80,
    radius: 1.5,
    invert: false,
    colorMode: 'mono',
    monoColor: '#071412',
    background: '#f4faf7',
    mesh: 'none', // none | voronoi | delaunay
    maxWidth: 560,
  },
  // ASCII
  asciiResult: null,
  ascii: {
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
      <a href="#workspace">Open studio</a>
    </nav>
    <div class="hero-stage">
      <h1 class="brand">Rast<span>er</span></h1>
      <p class="tagline">Weighted Voronoi stippling — the same idea as Bostock’s Observable demo. Drop a photo, watch dots relax into the image.</p>
      <div class="hero-cta">
        <button type="button" class="btn btn-primary" id="cta-upload">Upload image</button>
        <button type="button" class="btn btn-ghost" id="cta-sample">Try sample</button>
      </div>
    </div>
  </header>

  <main class="workspace" id="workspace">
    <div class="workspace-head">
      <div>
        <h2>Studio</h2>
        <p>Stippling runs Lloyd relaxation in a worker. Optional ASCII mode is still here.</p>
      </div>
      <p class="status" id="status" aria-live="polite"></p>
    </div>

    <div class="layout">
      <aside class="panel" aria-label="Controls">
        <h3>Source</h3>
        <div class="dropzone" id="dropzone">
          <input type="file" id="file" accept="image/*" />
          <strong>Drop image here</strong>
          <span>PNG, JPG, WEBP · processing stays local</span>
          <img class="thumb" id="thumb" alt="Uploaded preview" />
        </div>

        <div class="controls">
          <div class="field">
            <label for="technique">Technique</label>
            <select id="technique">
              <option value="stipple" selected>Voronoi stipple</option>
              <option value="ascii">ASCII glyphs</option>
            </select>
          </div>

          <div id="stipple-controls">
            <div class="field">
              <label for="nPoints">Stipple count <em id="n-val">${state.stipple.n}</em></label>
              <input type="range" id="nPoints" min="500" max="12000" step="100" value="${state.stipple.n}" />
            </div>
            <div class="field">
              <label for="iters">Iterations <em id="iters-val">${state.stipple.iters}</em></label>
              <input type="range" id="iters" min="10" max="120" step="1" value="${state.stipple.iters}" />
            </div>
            <div class="field">
              <label for="radius">Dot size <em id="radius-val">${state.stipple.radius.toFixed(1)}</em></label>
              <input type="range" id="radius" min="0.6" max="4" step="0.1" value="${state.stipple.radius}" />
            </div>
            <div class="field">
              <label for="maxWidth">Map size <em id="maxWidth-val">${state.stipple.maxWidth}px</em></label>
              <input type="range" id="maxWidth" min="240" max="800" step="20" value="${state.stipple.maxWidth}" />
            </div>
            <div class="field">
              <label for="stippleColorMode">Color</label>
              <select id="stippleColorMode">
                <option value="mono">Ink on paper</option>
                <option value="original">Sample photo color</option>
              </select>
            </div>
            <div class="field" id="stipple-mono-field">
              <label for="stippleMono">Dot color</label>
              <input type="color" id="stippleMono" value="${state.stipple.monoColor}" />
            </div>
            <div class="field">
              <label for="stippleBg">Background</label>
              <input type="color" id="stippleBg" value="${state.stipple.background}" />
            </div>
            <div class="field">
              <label for="mesh">Overlay</label>
              <select id="mesh">
                <option value="none">Dots only</option>
                <option value="voronoi">Voronoi cells</option>
                <option value="delaunay">Delaunay mesh</option>
              </select>
            </div>
            <div class="toggle-row">
              <span>Invert density</span>
              <label class="switch">
                <input type="checkbox" id="stippleInvert" />
                <i></i>
              </label>
            </div>
          </div>

          <div id="ascii-controls" hidden>
            <div class="field">
              <label for="charset">Glyph style</label>
              <select id="charset">
                ${Object.entries(CHARSETS)
                  .map(
                    ([key, { label }]) =>
                      `<option value="${key}">${label}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="field">
              <label for="asciiColorMode">Color mode</label>
              <select id="asciiColorMode">
                <option value="mono">Single color</option>
                <option value="original">Original colors</option>
                <option value="duotone">Duotone</option>
              </select>
            </div>
            <div class="field" id="ascii-mono-field">
              <label for="asciiMono">ASCII color</label>
              <input type="color" id="asciiMono" value="${state.ascii.monoColor}" />
            </div>
            <div class="field" id="ascii-duotone-field" hidden>
              <label>Duotone pair</label>
              <div class="color-pair">
                <input type="color" id="duotoneDark" value="${state.ascii.duotoneDark}" />
                <input type="color" id="duotoneLight" value="${state.ascii.duotoneLight}" />
              </div>
            </div>
            <div class="field">
              <label for="cols">Resolution <em id="cols-val">${state.ascii.cols}</em></label>
              <input type="range" id="cols" min="40" max="220" step="2" value="${state.ascii.cols}" />
            </div>
            <div class="field">
              <label for="contrast">Contrast <em id="contrast-val">${state.ascii.contrast.toFixed(2)}</em></label>
              <input type="range" id="contrast" min="0.5" max="2.5" step="0.05" value="${state.ascii.contrast}" />
            </div>
            <div class="field">
              <label for="brightness">Brightness <em id="brightness-val">${state.ascii.brightness.toFixed(2)}</em></label>
              <input type="range" id="brightness" min="-0.4" max="0.4" step="0.02" value="${state.ascii.brightness}" />
            </div>
            <div class="field">
              <label for="fontSize">Preview size <em id="fontSize-val">${state.ascii.fontSize}px</em></label>
              <input type="range" id="fontSize" min="4" max="16" step="1" value="${state.ascii.fontSize}" />
            </div>
            <div class="toggle-row">
              <span>Invert luminance</span>
              <label class="switch">
                <input type="checkbox" id="asciiInvert" />
                <i></i>
              </label>
            </div>
          </div>
        </div>

        <div class="actions">
          <button type="button" class="btn btn-primary" id="run-btn" disabled>Run stipple</button>
          <button type="button" class="btn btn-ghost" id="png-btn" disabled>Download .png</button>
          <button type="button" class="btn btn-ghost" id="copy-btn" disabled hidden>Copy text</button>
          <button type="button" class="btn btn-ghost" id="txt-btn" disabled hidden>Download .txt</button>
        </div>
      </aside>

      <section class="preview-shell" aria-label="Preview">
        <div class="preview-bar">
          <span>Output · <strong id="meta">waiting</strong></span>
          <span id="dims">—</span>
        </div>
        <div class="preview-scroll" id="preview-scroll">
          <canvas id="stipple-canvas" class="stipple-canvas" hidden></canvas>
          <pre class="ascii-out empty" id="output">Upload an image, then run stippling. Points start random and relax into the dark regions — like the Observable Voronoi stippling notebook.</pre>
        </div>
        <div class="progress" id="progress" hidden>
          <div class="progress-bar" id="progress-bar"></div>
        </div>
      </section>
    </div>
  </main>

  <footer class="footer">
    <span>Raster · Voronoi stipple + ASCII</span>
    <span>Based on Secord / Bostock weighted Lloyd</span>
  </footer>
`;

const els = {
  file: document.getElementById('file'),
  dropzone: document.getElementById('dropzone'),
  thumb: document.getElementById('thumb'),
  status: document.getElementById('status'),
  output: document.getElementById('output'),
  canvas: document.getElementById('stipple-canvas'),
  meta: document.getElementById('meta'),
  dims: document.getElementById('dims'),
  progress: document.getElementById('progress'),
  progressBar: document.getElementById('progress-bar'),
  technique: document.getElementById('technique'),
  stippleControls: document.getElementById('stipple-controls'),
  asciiControls: document.getElementById('ascii-controls'),
  nPoints: document.getElementById('nPoints'),
  nVal: document.getElementById('n-val'),
  iters: document.getElementById('iters'),
  itersVal: document.getElementById('iters-val'),
  radius: document.getElementById('radius'),
  radiusVal: document.getElementById('radius-val'),
  maxWidth: document.getElementById('maxWidth'),
  maxWidthVal: document.getElementById('maxWidth-val'),
  stippleColorMode: document.getElementById('stippleColorMode'),
  stippleMono: document.getElementById('stippleMono'),
  stippleMonoField: document.getElementById('stipple-mono-field'),
  stippleBg: document.getElementById('stippleBg'),
  mesh: document.getElementById('mesh'),
  stippleInvert: document.getElementById('stippleInvert'),
  charset: document.getElementById('charset'),
  asciiColorMode: document.getElementById('asciiColorMode'),
  asciiMono: document.getElementById('asciiMono'),
  asciiMonoField: document.getElementById('ascii-mono-field'),
  asciiDuotoneField: document.getElementById('ascii-duotone-field'),
  duotoneDark: document.getElementById('duotoneDark'),
  duotoneLight: document.getElementById('duotoneLight'),
  cols: document.getElementById('cols'),
  colsVal: document.getElementById('cols-val'),
  contrast: document.getElementById('contrast'),
  contrastVal: document.getElementById('contrast-val'),
  brightness: document.getElementById('brightness'),
  brightnessVal: document.getElementById('brightness-val'),
  fontSize: document.getElementById('fontSize'),
  fontSizeVal: document.getElementById('fontSize-val'),
  asciiInvert: document.getElementById('asciiInvert'),
  runBtn: document.getElementById('run-btn'),
  copyBtn: document.getElementById('copy-btn'),
  txtBtn: document.getElementById('txt-btn'),
  pngBtn: document.getElementById('png-btn'),
  ctaUpload: document.getElementById('cta-upload'),
  ctaSample: document.getElementById('cta-sample'),
};

let asciiTimer = 0;

function setStatus(msg, kind = '') {
  els.status.textContent = msg;
  els.status.className = `status${kind ? ` is-${kind}` : ''}`;
}

function syncTechniqueUI() {
  const stipple = state.technique === 'stipple';
  els.stippleControls.hidden = !stipple;
  els.asciiControls.hidden = stipple;
  els.runBtn.hidden = !stipple;
  els.runBtn.textContent = state.running ? 'Running…' : 'Run stipple';
  els.copyBtn.hidden = stipple;
  els.txtBtn.hidden = stipple;
  els.canvas.hidden = !stipple || !state.points;
  els.output.hidden = stipple;
  if (stipple && !state.points) {
    els.output.hidden = false;
    els.output.classList.add('empty');
    els.output.textContent =
      'Upload an image, then run stippling. Points start random and relax into the dark regions — like the Observable Voronoi stippling notebook.';
  }
}

function stopWorker() {
  if (state.worker) {
    state.worker.terminate();
    state.worker = null;
  }
  state.running = false;
  els.runBtn.disabled = !state.image;
  els.runBtn.textContent = 'Run stipple';
  els.progress.hidden = true;
}

function paintStipple() {
  if (!state.points) return;
  const { stipple, mapWidth, mapHeight, colors } = state;
  renderStipple(els.canvas, state.points, {
    width: mapWidth,
    height: mapHeight,
    colors,
    colorMode: stipple.colorMode,
    monoColor: stipple.monoColor,
    background: stipple.background,
    radius: stipple.radius,
  });
  if (stipple.mesh !== 'none') {
    renderMeshOverlay(els.canvas, state.points, mapWidth, mapHeight, stipple.mesh);
  }
  els.canvas.hidden = false;
  els.output.hidden = true;
  els.pngBtn.disabled = false;
}

function startStipple() {
  if (!state.image) return;
  stopWorker();

  const map = imageToDensity(
    state.image,
    state.stipple.maxWidth,
    state.stipple.invert
  );
  state.density = map.density;
  state.colors = map.colors;
  state.mapWidth = map.width;
  state.mapHeight = map.height;

  // Sensible default density of points if user left mid range
  const n = state.stipple.n;
  const iters = state.stipple.iters;

  state.running = true;
  els.runBtn.disabled = true;
  els.runBtn.textContent = 'Running…';
  els.progress.hidden = false;
  els.progressBar.style.width = '0%';
  setStatus(`Relaxing ${n.toLocaleString()} points…`);
  els.meta.textContent = state.fileName || 'image';
  els.dims.textContent = `${map.width}×${map.height} · ${n} dots`;

  const worker = createStippleWorker();
  state.worker = worker;

  worker.onmessage = ({ data }) => {
    state.points = data.points;
    const pct = (data.iter / data.itersTotal) * 100;
    els.progressBar.style.width = `${pct}%`;
    els.dims.textContent = `${map.width}×${map.height} · iter ${data.iter}/${data.itersTotal}`;
    paintStipple();

    if (data.iter >= data.itersTotal) {
      state.running = false;
      els.runBtn.disabled = false;
      els.runBtn.textContent = 'Run stipple';
      els.progress.hidden = true;
      setStatus(`Done — ${n.toLocaleString()} stipples after ${iters} iterations.`, 'ok');
      state.worker = null;
    }
  };

  worker.onerror = (err) => {
    console.error(err);
    stopWorker();
    setStatus('Stipple worker failed.', 'err');
  };

  worker.postMessage({
    density: map.density,
    width: map.width,
    height: map.height,
    n,
    iters,
  });
}

function renderAscii() {
  if (!state.image || state.technique !== 'ascii') return;
  const o = state.ascii;
  const charset = CHARSETS[o.charsetKey]?.chars ?? CHARSETS.standard.chars;
  state.asciiResult = imageToAscii(state.image, {
    cols: o.cols,
    charset,
    invert: o.invert,
    contrast: o.contrast,
    brightness: o.brightness,
    colorMode: o.colorMode,
    monoColor: o.monoColor,
    duotoneDark: o.duotoneDark,
    duotoneLight: o.duotoneLight,
  });

  const result = state.asciiResult;
  els.canvas.hidden = true;
  els.output.hidden = false;
  els.output.classList.remove('empty');
  els.output.style.fontSize = `${o.fontSize}px`;

  if (o.colorMode === 'mono') {
    els.output.classList.remove('is-colored');
    els.output.style.color = o.monoColor;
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

function scheduleAscii() {
  clearTimeout(asciiTimer);
  asciiTimer = setTimeout(renderAscii, 40);
}

async function loadFile(file) {
  if (!file || !file.type.startsWith('image/')) {
    setStatus('Please choose an image file.', 'err');
    return;
  }
  if (file.size > 12 * 1024 * 1024) {
    setStatus('Image is larger than 12MB — try a smaller one.', 'err');
    return;
  }

  stopWorker();
  setStatus('Reading image…');
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    state.image = img;
    state.fileName = file.name;
    state.points = null;
    els.thumb.src = url;
    els.thumb.classList.add('is-visible');
    els.runBtn.disabled = false;
    els.pngBtn.disabled = true;
    setStatus(`Loaded ${file.name}`, 'ok');
    syncTechniqueUI();
    if (state.technique === 'ascii') scheduleAscii();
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

  const g = ctx.createRadialGradient(240, 200, 40, 240, 240, 280);
  g.addColorStop(0, '#e4eee9');
  g.addColorStop(0.35, '#7aa89a');
  g.addColorStop(0.7, '#0a6b5c');
  g.addColorStop(1, '#071412');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 480, 480);

  ctx.fillStyle = 'rgba(7,20,18,0.75)';
  ctx.beginPath();
  ctx.ellipse(240, 250, 110, 140, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(240, 140, 70, 0, Math.PI * 2);
  ctx.fill();

  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  const file = new File([blob], 'raster-sample.png', { type: 'image/png' });
  await loadFile(file);
  if (state.technique === 'stipple') startStipple();
}

function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

function baseName() {
  return (state.fileName || 'raster').replace(/\.[^.]+$/, '') + '-raster';
}

// —— Events ——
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

els.technique.addEventListener('change', () => {
  state.technique = els.technique.value;
  stopWorker();
  syncTechniqueUI();
  if (state.technique === 'ascii' && state.image) scheduleAscii();
  if (state.technique === 'stipple' && state.points) paintStipple();
});

els.runBtn.addEventListener('click', () => startStipple());

els.nPoints.addEventListener('input', () => {
  state.stipple.n = Number(els.nPoints.value);
  els.nVal.textContent = String(state.stipple.n);
});
els.iters.addEventListener('input', () => {
  state.stipple.iters = Number(els.iters.value);
  els.itersVal.textContent = String(state.stipple.iters);
});
els.radius.addEventListener('input', () => {
  state.stipple.radius = Number(els.radius.value);
  els.radiusVal.textContent = state.stipple.radius.toFixed(1);
  if (state.points) paintStipple();
});
els.maxWidth.addEventListener('input', () => {
  state.stipple.maxWidth = Number(els.maxWidth.value);
  els.maxWidthVal.textContent = `${state.stipple.maxWidth}px`;
});
els.stippleColorMode.addEventListener('change', () => {
  state.stipple.colorMode = els.stippleColorMode.value;
  els.stippleMonoField.hidden = state.stipple.colorMode !== 'mono';
  if (state.points) paintStipple();
});
els.stippleMono.addEventListener('input', () => {
  state.stipple.monoColor = els.stippleMono.value;
  if (state.points) paintStipple();
});
els.stippleBg.addEventListener('input', () => {
  state.stipple.background = els.stippleBg.value;
  if (state.points) paintStipple();
});
els.mesh.addEventListener('change', () => {
  state.stipple.mesh = els.mesh.value;
  if (state.points) paintStipple();
});
els.stippleInvert.addEventListener('change', () => {
  state.stipple.invert = els.stippleInvert.checked;
});

els.charset.addEventListener('change', () => {
  state.ascii.charsetKey = els.charset.value;
  scheduleAscii();
});
els.asciiColorMode.addEventListener('change', () => {
  state.ascii.colorMode = els.asciiColorMode.value;
  els.asciiMonoField.hidden = state.ascii.colorMode !== 'mono';
  els.asciiDuotoneField.hidden = state.ascii.colorMode !== 'duotone';
  scheduleAscii();
});
els.asciiMono.addEventListener('input', () => {
  state.ascii.monoColor = els.asciiMono.value;
  scheduleAscii();
});
els.duotoneDark.addEventListener('input', () => {
  state.ascii.duotoneDark = els.duotoneDark.value;
  scheduleAscii();
});
els.duotoneLight.addEventListener('input', () => {
  state.ascii.duotoneLight = els.duotoneLight.value;
  scheduleAscii();
});
els.cols.addEventListener('input', () => {
  state.ascii.cols = Number(els.cols.value);
  els.colsVal.textContent = String(state.ascii.cols);
  scheduleAscii();
});
els.contrast.addEventListener('input', () => {
  state.ascii.contrast = Number(els.contrast.value);
  els.contrastVal.textContent = state.ascii.contrast.toFixed(2);
  scheduleAscii();
});
els.brightness.addEventListener('input', () => {
  state.ascii.brightness = Number(els.brightness.value);
  els.brightnessVal.textContent = state.ascii.brightness.toFixed(2);
  scheduleAscii();
});
els.fontSize.addEventListener('input', () => {
  state.ascii.fontSize = Number(els.fontSize.value);
  els.fontSizeVal.textContent = `${state.ascii.fontSize}px`;
  if (state.asciiResult) els.output.style.fontSize = `${state.ascii.fontSize}px`;
});
els.asciiInvert.addEventListener('change', () => {
  state.ascii.invert = els.asciiInvert.checked;
  scheduleAscii();
});

els.copyBtn.addEventListener('click', async () => {
  if (!state.asciiResult) return;
  try {
    await navigator.clipboard.writeText(asciiToPlainText(state.asciiResult));
    setStatus('Copied ASCII to clipboard.', 'ok');
  } catch {
    setStatus('Clipboard blocked — download .txt instead.', 'err');
  }
});

els.txtBtn.addEventListener('click', () => {
  if (!state.asciiResult) return;
  downloadBlob(
    new Blob([asciiToPlainText(state.asciiResult)], { type: 'text/plain' }),
    `${baseName()}.txt`
  );
  setStatus('Downloaded .txt', 'ok');
});

els.pngBtn.addEventListener('click', () => {
  if (state.technique === 'stipple' && state.points) {
    els.canvas.toBlob((blob) => {
      if (!blob) return setStatus('PNG export failed.', 'err');
      downloadBlob(blob, `${baseName()}-stipple.png`);
      setStatus('Downloaded .png', 'ok');
    });
    return;
  }
  if (state.asciiResult) {
    const canvas = renderAsciiToCanvas(state.asciiResult, {
      fontSize: Math.max(8, state.ascii.fontSize + 2),
      background: '#071412',
    });
    canvas.toBlob((blob) => {
      if (!blob) return setStatus('PNG export failed.', 'err');
      downloadBlob(blob, `${baseName()}-ascii.png`);
      setStatus('Downloaded .png', 'ok');
    });
  }
});

syncTechniqueUI();
