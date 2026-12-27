/* =============================================================================
   SENTINAL — on-device image analysis
   The photo never leaves the browser: it is drawn to a canvas, downscaled and
   measured. The metrics feed the risk engine and the report detail page.
   ============================================================================= */

const Vision = (function () {
  const MAX_EDGE = 480;
  const THUMB_EDGE = 320;

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('That file could not be read as an image.')); };
      img.src = url;
    });
  }

  function scale(img, maxEdge) {
    const ratio = Math.min(1, maxEdge / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * ratio));
    const h = Math.max(1, Math.round(img.height * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    return { canvas: canvas, ctx: ctx, w: w, h: h };
  }

  function hueName(r, g, b) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const d = max - min;
    if (max < 40) return 'near-black';
    if (d < 18) return max > 190 ? 'white/grey' : 'grey';
    let h;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
    if (h < 20 || h >= 340) return 'red';
    if (h < 45) return 'orange';
    if (h < 70) return 'yellow';
    if (h < 165) return 'green';
    if (h < 200) return 'cyan';
    if (h < 255) return 'blue';
    if (h < 290) return 'violet';
    return 'magenta';
  }

  /**
   * @param {File} file
   * @returns {Promise<Object>} metrics + a small thumbnail data URL
   */
  async function analyse(file) {
    if (!file) throw new Error('No image supplied.');
    if (!/^image\//.test(file.type)) throw new Error('That file is not an image. Use a JPEG, PNG or WebP photo.');
    if (file.size > 8 * 1024 * 1024) throw new Error('That photo is larger than 8 MB. Please use a smaller one.');

    const img = await loadImage(file);
    const s = scale(img, MAX_EDGE);
    const data = s.ctx.getImageData(0, 0, s.w, s.h).data;

    let sum = 0, sumSq = 0, n = 0;
    const grey = new Float32Array(s.w * s.h);
    const buckets = {};
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      grey[p] = lum;
      sum += lum; sumSq += lum * lum; n++;
      const key = [Math.round(r / 48) * 48, Math.round(g / 48) * 48, Math.round(b / 48) * 48].join(',');
      buckets[key] = (buckets[key] || 0) + 1;
    }
    const mean = sum / n;
    const variance = Math.max(0, sumSq / n - mean * mean);
    const contrast = Math.sqrt(variance);

    // Sobel-lite edge density: count strong horizontal/vertical gradients.
    let edges = 0;
    for (let y = 1; y < s.h - 1; y += 2) {
      for (let x = 1; x < s.w - 1; x += 2) {
        const i = y * s.w + x;
        const gx = grey[i + 1] - grey[i - 1];
        const gy = grey[i + s.w] - grey[i - s.w];
        if (Math.abs(gx) + Math.abs(gy) > 46) edges++;
      }
    }
    const samples = Math.max(1, Math.floor((s.w - 2) / 2) * Math.floor((s.h - 2) / 2));
    const edgeDensity = Math.round((edges / samples) * 100);

    let topKey = null, topCount = 0;
    Object.keys(buckets).forEach(function (k) {
      if (buckets[k] > topCount) { topCount = buckets[k]; topKey = k; }
    });
    const rgb = (topKey || '0,0,0').split(',').map(Number);
    const dominant = {
      hex: '#' + rgb.map(function (v) { return Math.min(255, v).toString(16).padStart(2, '0'); }).join(''),
      name: hueName(rgb[0], rgb[1], rgb[2]),
      pct: Math.round((topCount / n) * 100)
    };

    const t = scale(img, THUMB_EDGE);
    const thumb = t.canvas.toDataURL('image/jpeg', 0.62);

    const dark = mean < 62;
    const lowContrast = contrast < 34;
    const busyScene = edgeDensity > 22;

    const flags = [];
    if (dark) flags.push('Low light: the frame averages ' + Math.round(mean) + '/255 luminance.');
    if (lowContrast) flags.push('Low contrast: tonal spread of ' + Math.round(contrast) + '.');
    if (busyScene) flags.push('Busy scene: ' + edgeDensity + '% of sampled pixels sit on an edge.');
    if (!flags.length) flags.push('Even lighting and clear separation between the hazard and its surroundings.');

    return {
      width: img.width,
      height: img.height,
      kb: Math.round(file.size / 1024),
      meanLum: Math.round(mean),
      contrast: Math.round(contrast),
      edgeDensity: edgeDensity,
      dominant: dominant,
      dark: dark,
      lowContrast: lowContrast,
      busyScene: busyScene,
      flags: flags,
      thumb: thumb,
      fileName: file.name
    };
  }

  return { analyse: analyse };
})();

window.Vision = Vision;
