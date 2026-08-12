(() => {
  'use strict';

  const presets = {
    icons: {
      title: 'Chrome Extension Icons',
      description: 'Generate standard manifest icon sizes.',
      items: [
        { w: 16, h: 16, label: '16×16 icon', suffix: 'icon-16' },
        { w: 32, h: 32, label: '32×32 icon', suffix: 'icon-32' },
        { w: 48, h: 48, label: '48×48 icon', suffix: 'icon-48' },
        { w: 128, h: 128, label: '128×128 icon', suffix: 'icon-128' }
      ]
    },
    screenshots: {
      title: 'Chrome Web Store Screenshots',
      description: 'Create Web Store screenshot dimensions from one source image.',
      items: [
        { w: 1280, h: 800, label: '1280×800 screenshot', suffix: 'screenshot-1280x800' },
        { w: 640, h: 400, label: '640×400 screenshot', suffix: 'screenshot-640x400' }
      ]
    },
    promo: {
      title: 'Chrome Web Store Promo Graphics',
      description: 'Prepare small-tile and marquee promotional artwork.',
      items: [
        { w: 440, h: 280, label: '440×280 small tile', suffix: 'promo-440x280' },
        { w: 1400, h: 560, label: '1400×560 marquee', suffix: 'promo-1400x560' }
      ]
    },
    custom: {
      title: 'Custom Image Resizer',
      description: 'Create any exact PNG dimension up to 8192 px.',
      items: []
    }
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  const els = {
    html: document.documentElement,
    themeToggle: $('#themeToggle'),
    themeColor: $('#themeColor'),
    dropZone: $('#dropZone'),
    fileInput: $('#fileInput'),
    sourceMeta: $('#sourceMeta'),
    clearBtn: $('#clearBtn'),
    filename: $('#filename'),
    fitMode: $('#fitMode'),
    backgroundMode: $('#backgroundMode'),
    backgroundColor: $('#backgroundColor'),
    tabButtons: $$('.tab-button'),
    panelTitle: $('#panelTitle'),
    panelDescription: $('#panelDescription'),
    emptyState: $('#emptyState'),
    assetGrid: $('#assetGrid'),
    customPanel: $('#customPanel'),
    manifestBox: $('#manifestBox'),
    manifestSnippet: $('#manifestSnippet'),
    copyManifestBtn: $('#copyManifestBtn'),
    downloadAllBtn: $('#downloadAllBtn'),
    customWidth: $('#customWidth'),
    customHeight: $('#customHeight'),
    generateCustomBtn: $('#generateCustomBtn'),
    customPresets: $$('.custom-preset'),
    toast: $('#toast')
  };

  let sourceImage = null;
  let sourceObjectUrl = null;
  let activeTab = 'icons';
  let generatedAssets = [];
  let toastTimer = null;

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { els.toast.hidden = true; }, 2200);
  }

  function safeName(value) {
    return (value || 'extension')
      .trim()
      .replace(/[^a-z0-9_-]+/gi, '-')
      .replace(/^-+|-+$/g, '') || 'extension';
  }

  function applyTheme(theme, persist = true) {
    const nextTheme = theme === 'dark' ? 'dark' : 'light';
    els.html.dataset.theme = nextTheme;
    els.themeToggle.setAttribute('aria-pressed', String(nextTheme === 'dark'));
    els.themeToggle.setAttribute('aria-label', nextTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    els.themeColor.setAttribute('content', nextTheme === 'dark' ? '#0b0f17' : '#f7f8fb');
    if (persist) {
      try { localStorage.setItem('extension-asset-studio-theme', nextTheme); } catch (_) {}
    }
  }

  function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem('extension-asset-studio-theme'); } catch (_) {}
    if (saved === 'light' || saved === 'dark') {
      applyTheme(saved, false);
      return;
    }
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(prefersDark ? 'dark' : 'light', false);
  }

  function getBackground() {
    if (els.backgroundMode.value === 'transparent') return null;
    if (els.backgroundMode.value === 'white') return '#ffffff';
    return els.backgroundColor.value;
  }

  function drawToCanvas(img, width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('Canvas is not supported in this browser.');

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const background = getBackground();
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.clearRect(0, 0, width, height);
    }

    const mode = els.fitMode.value;
    const sourceW = img.naturalWidth || img.width;
    const sourceH = img.naturalHeight || img.height;

    if (!sourceW || !sourceH) throw new Error('The image has invalid dimensions.');

    if (mode === 'stretch') {
      ctx.drawImage(img, 0, 0, width, height);
      return canvas;
    }

    const scale = mode === 'cover'
      ? Math.max(width / sourceW, height / sourceH)
      : Math.min(width / sourceW, height / sourceH);

    const drawW = sourceW * scale;
    const drawH = sourceH * scale;
    ctx.drawImage(img, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);
    return canvas;
  }

  function canvasBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not create PNG output.'));
      }, 'image/png');
    });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function createPreviewCanvas(canvas, item) {
    const clone = document.createElement('canvas');
    clone.width = canvas.width;
    clone.height = canvas.height;
    const ctx = clone.getContext('2d');
    if (ctx) ctx.drawImage(canvas, 0, 0);
    clone.setAttribute('role', 'img');
    clone.setAttribute('aria-label', `Preview of ${item.label}`);
    return clone;
  }

  function assetCard(asset, index) {
    const card = document.createElement('article');
    card.className = 'asset-card';

    const preview = document.createElement('div');
    preview.className = 'asset-preview';
    preview.appendChild(createPreviewCanvas(asset.canvas, asset.item));

    const footer = document.createElement('div');
    footer.className = 'asset-footer';

    const copy = document.createElement('div');
    copy.className = 'asset-copy';
    const title = document.createElement('strong');
    title.textContent = asset.item.label;
    const meta = document.createElement('span');
    meta.textContent = `PNG · ${asset.item.w}×${asset.item.h}`;
    copy.append(title, meta);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button button-secondary button-small';
    button.textContent = 'Download';
    button.setAttribute('aria-label', `Download ${asset.item.label} PNG`);
    button.addEventListener('click', async () => {
      try {
        const currentAsset = generatedAssets[index];
        if (!currentAsset) return;
        downloadBlob(await canvasBlob(currentAsset.canvas), currentAsset.filename);
        showToast(`${currentAsset.filename} downloaded`);
      } catch (error) {
        showToast(error.message || 'Download failed');
      }
    });

    footer.append(copy, button);
    card.append(preview, footer);
    return card;
  }

  function buildManifest() {
    const base = safeName(els.filename.value);
    els.manifestSnippet.textContent = JSON.stringify({
      icons: {
        '16': `${base}-icon-16.png`,
        '32': `${base}-icon-32.png`,
        '48': `${base}-icon-48.png`,
        '128': `${base}-icon-128.png`
      }
    }, null, 2);
  }

  function renderAssets(items) {
    generatedAssets = [];
    els.assetGrid.innerHTML = '';
    const base = safeName(els.filename.value);

    items.forEach((item, index) => {
      const canvas = drawToCanvas(sourceImage, item.w, item.h);
      const asset = { item, canvas, filename: `${base}-${item.suffix}.png` };
      generatedAssets.push(asset);
      els.assetGrid.appendChild(assetCard(asset, index));
    });
  }

  function renderActiveTab() {
    const config = presets[activeTab];
    els.panelTitle.textContent = config.title;
    els.panelDescription.textContent = config.description;
    els.customPanel.hidden = activeTab !== 'custom';
    els.manifestBox.hidden = !(activeTab === 'icons' && sourceImage);
    els.assetGrid.innerHTML = '';
    generatedAssets = [];

    if (!sourceImage) {
      els.emptyState.hidden = false;
      els.assetGrid.hidden = true;
      els.downloadAllBtn.disabled = true;
      els.generateCustomBtn.disabled = true;
      return;
    }

    els.generateCustomBtn.disabled = false;

    if (activeTab === 'custom') {
      els.emptyState.hidden = true;
      els.assetGrid.hidden = true;
      els.downloadAllBtn.disabled = true;
      return;
    }

    try {
      els.emptyState.hidden = true;
      els.assetGrid.hidden = false;
      renderAssets(config.items);
      els.downloadAllBtn.disabled = generatedAssets.length === 0;
      if (activeTab === 'icons') buildManifest();
    } catch (error) {
      els.emptyState.hidden = false;
      els.assetGrid.hidden = true;
      els.downloadAllBtn.disabled = true;
      showToast(error.message || 'Could not generate the assets');
    }
  }

  function setTab(tab, moveFocus = false) {
    if (!presets[tab]) return;
    activeTab = tab;
    els.tabButtons.forEach((button) => {
      const selected = button.dataset.tab === tab;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
      if (selected && moveFocus) button.focus();
    });
    renderActiveTab();
  }

  function loadFile(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Choose an image file (PNG, JPG, WebP, or GIF).');
      return;
    }

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (sourceObjectUrl) URL.revokeObjectURL(sourceObjectUrl);
      sourceObjectUrl = url;
      sourceImage = img;
      const kb = Math.max(1, Math.round(file.size / 1024));
      els.sourceMeta.textContent = `${file.name} · ${img.naturalWidth}×${img.naturalHeight} · ${kb.toLocaleString()} KB`;
      els.sourceMeta.hidden = false;
      els.clearBtn.hidden = false;
      renderActiveTab();
      showToast('Image loaded');
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast('That image could not be opened. Try PNG, JPG, or WebP.');
    };
    img.src = url;
  }

  function clearImage() {
    if (sourceObjectUrl) URL.revokeObjectURL(sourceObjectUrl);
    sourceObjectUrl = null;
    sourceImage = null;
    els.fileInput.value = '';
    els.sourceMeta.hidden = true;
    els.clearBtn.hidden = true;
    renderActiveTab();
    showToast('Image removed');
  }

  // Minimal ZIP writer (store/no compression) keeps ZIP export working without JSZip/CDNs.
  const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  }

  function u16(value) {
    return new Uint8Array([value & 0xff, (value >>> 8) & 0xff]);
  }

  function u32(value) {
    return new Uint8Array([value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff]);
  }

  function concatArrays(parts) {
    const length = parts.reduce((sum, part) => sum + part.length, 0);
    const output = new Uint8Array(length);
    let offset = 0;
    parts.forEach((part) => { output.set(part, offset); offset += part.length; });
    return output;
  }

  function dosDateTime(date = new Date()) {
    const year = Math.max(1980, date.getFullYear());
    const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
    const day = (year - 1980) << 9 | ((date.getMonth() + 1) << 5) | date.getDate();
    return { time, day };
  }

  async function createZip(files) {
    const encoder = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    const stamp = dosDateTime();

    for (const file of files) {
      const name = encoder.encode(file.name);
      const data = file.data instanceof Uint8Array ? file.data : new Uint8Array(file.data);
      const crc = crc32(data);
      const localHeader = concatArrays([
        u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(stamp.time), u16(stamp.day),
        u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), name
      ]);
      localParts.push(localHeader, data);

      const centralHeader = concatArrays([
        u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(stamp.time), u16(stamp.day),
        u32(crc), u32(data.length), u32(data.length), u16(name.length), u16(0), u16(0), u16(0),
        u16(0), u32(0), u32(offset), name
      ]);
      centralParts.push(centralHeader);
      offset += localHeader.length + data.length;
    }

    const central = concatArrays(centralParts);
    const local = concatArrays(localParts);
    const end = concatArrays([
      u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length),
      u32(central.length), u32(local.length), u16(0)
    ]);
    return new Blob([local, central, end], { type: 'application/zip' });
  }

  async function downloadZip() {
    if (!generatedAssets.length) return;
    els.downloadAllBtn.disabled = true;
    const originalLabel = els.downloadAllBtn.lastChild.nodeType === Node.TEXT_NODE ? els.downloadAllBtn.lastChild.nodeValue : null;

    try {
      const files = [];
      for (const asset of generatedAssets) {
        const blob = await canvasBlob(asset.canvas);
        files.push({ name: asset.filename, data: new Uint8Array(await blob.arrayBuffer()) });
      }
      if (activeTab === 'icons') {
        files.push({ name: 'manifest-icons-snippet.json', data: new TextEncoder().encode(els.manifestSnippet.textContent) });
      }
      const zip = await createZip(files);
      downloadBlob(zip, `${safeName(els.filename.value)}-${activeTab}-assets.zip`);
      showToast('ZIP downloaded');
    } catch (error) {
      showToast(error.message || 'ZIP export failed');
    } finally {
      els.downloadAllBtn.disabled = generatedAssets.length === 0;
      if (originalLabel) els.downloadAllBtn.lastChild.nodeValue = originalLabel;
    }
  }

  async function copyManifest() {
    const text = els.manifestSnippet.textContent;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand('copy');
        textarea.remove();
        if (!copied) throw new Error('Copy command was blocked.');
      }
      showToast('Manifest snippet copied');
    } catch (_) {
      showToast('Copy was blocked. Select the snippet and copy it manually.');
    }
  }

  els.themeToggle.addEventListener('click', () => applyTheme(els.html.dataset.theme === 'dark' ? 'light' : 'dark'));

  els.fileInput.addEventListener('change', (event) => loadFile(event.target.files && event.target.files[0]));
  els.dropZone.addEventListener('click', (event) => {
    if (event.target === els.fileInput) return;
    els.fileInput.click();
  });
  els.dropZone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      els.fileInput.click();
    }
  });

  ['dragenter', 'dragover'].forEach((type) => {
    els.dropZone.addEventListener(type, (event) => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
      els.dropZone.classList.add('is-dragging');
    });
  });
  ['dragleave', 'dragend'].forEach((type) => {
    els.dropZone.addEventListener(type, () => els.dropZone.classList.remove('is-dragging'));
  });
  els.dropZone.addEventListener('drop', (event) => {
    event.preventDefault();
    els.dropZone.classList.remove('is-dragging');
    loadFile(event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0]);
  });

  els.clearBtn.addEventListener('click', clearImage);

  els.tabButtons.forEach((button, index) => {
    button.addEventListener('click', () => setTab(button.dataset.tab));
    button.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      let nextIndex = index;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % els.tabButtons.length;
      if (event.key === 'ArrowLeft') nextIndex = (index - 1 + els.tabButtons.length) % els.tabButtons.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = els.tabButtons.length - 1;
      setTab(els.tabButtons[nextIndex].dataset.tab, true);
    });
  });

  [els.fitMode, els.backgroundMode, els.backgroundColor].forEach((element) => element.addEventListener('change', renderActiveTab));
  els.filename.addEventListener('input', renderActiveTab);
  els.backgroundMode.addEventListener('change', () => {
    els.backgroundColor.disabled = els.backgroundMode.value !== 'custom';
  });

  els.downloadAllBtn.addEventListener('click', downloadZip);
  els.copyManifestBtn.addEventListener('click', copyManifest);

  els.customPresets.forEach((button) => {
    button.addEventListener('click', () => {
      const [w, h] = button.dataset.custom.split('x');
      els.customWidth.value = w;
      els.customHeight.value = h;
      els.customWidth.focus();
    });
  });

  els.generateCustomBtn.addEventListener('click', () => {
    if (!sourceImage) return;
    const w = Math.min(8192, Math.max(1, Math.round(Number(els.customWidth.value) || 1)));
    const h = Math.min(8192, Math.max(1, Math.round(Number(els.customHeight.value) || 1)));
    els.customWidth.value = w;
    els.customHeight.value = h;

    try {
      const item = { w, h, label: `${w}×${h} custom`, suffix: `custom-${w}x${h}` };
      const canvas = drawToCanvas(sourceImage, w, h);
      const asset = { item, canvas, filename: `${safeName(els.filename.value)}-${item.suffix}.png` };
      generatedAssets = [asset];
      els.assetGrid.innerHTML = '';
      els.assetGrid.appendChild(assetCard(asset, 0));
      els.assetGrid.hidden = false;
      els.downloadAllBtn.disabled = false;
      showToast(`${w}×${h} asset generated`);
    } catch (error) {
      showToast(error.message || 'Could not generate that size');
    }
  });

  window.addEventListener('beforeunload', () => {
    if (sourceObjectUrl) URL.revokeObjectURL(sourceObjectUrl);
  });

  initTheme();
  setTab('icons');
})();
