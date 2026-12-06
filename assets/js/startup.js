/* Responsive inspector, wallpaper reveal, and boot sequence. Loaded last. */

const inspector = document.getElementById('resizeInspector');
const openInspector = document.getElementById('openInspector');
const closeInspector = document.getElementById('closeInspector');
const drawerBackdrop = document.getElementById('drawerBackdrop');
const narrowLayout = matchMedia('(max-width: 1023px)');

function positionUnitPill() {
  const pill = document.getElementById('unitPill');
  const tabs = [...document.querySelectorAll('.unit-btn')];
  const selected = tabs.find(tab => tab.dataset.unit === state.unit);
  tabs.forEach(tab => tab.setAttribute('aria-pressed', String(tab === selected)));
  pill.style.width = selected.offsetWidth + 'px';
  pill.style.transform = 'translateX(' + selected.offsetLeft + 'px)';
  requestAnimationFrame(() => pill.classList.add('positioned'));
}

function toggleInspector(open, restoreFocus = true) {
  inspector.classList.toggle('is-open', open);
  drawerBackdrop.classList.toggle('is-open', open);
  document.body.classList.toggle('drawer-open', open);
  openInspector.setAttribute('aria-expanded', String(open));
  for (const region of [document.getElementById('topBar'), document.getElementById('pagesPanel'), document.getElementById('previewPanel')]) {
    region.inert = open;
  }
  if (open) {
    inspector.setAttribute('role', 'dialog');
    inspector.setAttribute('aria-modal', 'true');
    positionUnitPill();
    closeInspector.focus();
  } else {
    inspector.removeAttribute('role');
    inspector.removeAttribute('aria-modal');
    if (restoreFocus) openInspector.focus();
    positionUnitPill();
  }
}

function nextPaint() {
  return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

async function revealWallpaper() {
  const image = new Image();
  image.decoding = 'async';
  image.src = new URL('./assets/images/crimson-wallpaper.webp', document.baseURI).href;
  try {
    await image.decode();
    const backdrop = document.getElementById('wallpaper');
    backdrop.style.setProperty('--art', 'url("' + image.src + '")');
    backdrop.classList.add('art-ready');
  } catch (error) {
    console.warn('Wallpaper could not be decoded:', error);
  }
}

// Load the same bundled libraries after the first paint, using paths relative to index.html.
function useBundledScript(filename) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('./assets/vendor/' + filename, document.baseURI).href;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`Could not load ${filename}.`));
    document.head.append(script);
  });
}

async function bootStudio() {
  try {
    initEvents();
    openInspector.addEventListener('click', () => toggleInspector(true));
    closeInspector.addEventListener('click', () => toggleInspector(false));
    drawerBackdrop.addEventListener('click', () => toggleInspector(false));
    narrowLayout.addEventListener('change', () => toggleInspector(false, false));
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !document.getElementById('helpDialog').open && inspector.classList.contains('is-open')) toggleInspector(false);
    });
    document.querySelectorAll('label[for="pdfFileInput"]').forEach(label => {
      label.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        els.pdfFileInput.click();
      });
    });
    new ResizeObserver(positionUnitPill).observe(document.getElementById('unitSwitcher'));
    positionUnitPill();

    const shell = document.getElementById('startupShell');
    shell.classList.add('is-leaving');
    setTimeout(() => shell.remove(), 180);
    showLoading('Preparing PDF tools…', 'You can explore the workspace while the tools load.');
    const firstPaint = nextPaint();
    pdfToolsReady = firstPaint.then(async () => {
      void revealWallpaper();
      await useBundledScript('lucide.min.js');
      refreshIcons();
      await useBundledScript('pdf-lib.min.js');
      await useBundledScript('pdf.min.js');
    });
    await pdfToolsReady;
    if (!busy) hideLoading();
  } catch (err) {
    console.error('Boot error:', err);
    showError('Startup Error', err.message);
  }
}

document.addEventListener('DOMContentLoaded', bootStudio, { once: true });
