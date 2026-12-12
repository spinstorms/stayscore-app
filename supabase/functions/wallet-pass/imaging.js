/**
 * Small, dependency-light image tools for the Wallet pass service (plain JavaScript so the same file runs in the
 * Supabase Edge Function (Deno) and in Node for the self-test). fflate (zlib) and jpeg-js are passed in, so this
 * file has no imports of its own.
 *
 *   decodeImage(bytes)       PNG or JPEG -> { width, height, data: RGBA Uint8Array } (null when it can't)
 *   encodePNG(img)           RGBA or RGB -> PNG bytes
 *   stripImage(img, w, h, focusY, wash)  cover-crop a photo to w x h, shaded so white text over it stays readable,
 *                            or (with wash [r,g,b]) melting into that colour at the bottom left for dark text
 *   logoMask(img)            any logo -> a white logo (alpha only), trimmed, or null
 *   fitLogo(mask, maxW, maxH, ink) logo in one colour (white unless ink [r,g,b]) scaled to fit a box
 */

export function createImaging({ fflate, jpeg }) {
  // ---------- PNG ----------
  const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes, start, end) {
    let c = 0xffffffff;
    for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  const u32 = (b, p) => ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0;

  function paeth(a, b, c) {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  }

  function isPNG(b) {
    return b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  }
  function isJPEG(b) {
    return b.length > 3 && b[0] === 0xff && b[1] === 0xd8;
  }

  function decodePNG(b) {
    let pos = 8;
    let width = 0;
    let height = 0;
    let depth = 8;
    let ctype = 6;
    let interlace = 0;
    let plte = null;
    let trns = null;
    const idat = [];
    while (pos + 8 <= b.length) {
      const len = u32(b, pos);
      const type = String.fromCharCode(b[pos + 4], b[pos + 5], b[pos + 6], b[pos + 7]);
      const data = b.subarray(pos + 8, pos + 8 + len);
      pos += 12 + len;
      if (type === 'IHDR') {
        width = u32(data, 0);
        height = u32(data, 4);
        depth = data[8];
        ctype = data[9];
        interlace = data[12];
      } else if (type === 'PLTE') plte = data;
      else if (type === 'tRNS') trns = data;
      else if (type === 'IDAT') idat.push(data);
      else if (type === 'IEND') break;
    }
    if (!width || !height || interlace) return null;
    if (width * height > 40_000_000) return null;
    const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ctype];
    if (!channels) return null;
    let total = 0;
    for (const d of idat) total += d.length;
    const z = new Uint8Array(total);
    let o = 0;
    for (const d of idat) {
      z.set(d, o);
      o += d.length;
    }
    const raw = fflate.unzlibSync(z);
    const bitsPP = channels * depth;
    const bpp = Math.max(1, bitsPP >> 3);
    const stride = Math.ceil((width * bitsPP) / 8);
    if (raw.length < height * (stride + 1)) return null;
    const px = new Uint8Array(height * stride);
    for (let y = 0; y < height; y++) {
      const f = raw[y * (stride + 1)];
      const src = y * (stride + 1) + 1;
      const row = y * stride;
      const prev = row - stride;
      for (let x = 0; x < stride; x++) {
        const v = raw[src + x];
        const a = x >= bpp ? px[row + x - bpp] : 0;
        const up = y > 0 ? px[prev + x] : 0;
        const c = x >= bpp && y > 0 ? px[prev + x - bpp] : 0;
        let r;
        switch (f) {
          case 0: r = v; break;
          case 1: r = v + a; break;
          case 2: r = v + up; break;
          case 3: r = v + ((a + up) >> 1); break;
          case 4: r = v + paeth(a, up, c); break;
          default: return null;
        }
        px[row + x] = r & 0xff;
      }
    }
    const out = new Uint8Array(width * height * 4);
    const max = (1 << depth) - 1;
    const sample = (row, i) => {
      // i-th sample in the row, scaled to 0..255 (palette indices are returned as they are)
      if (depth === 8) return px[row + i];
      if (depth === 16) return px[row + i * 2];
      const bit = i * depth;
      return (px[row + (bit >> 3)] >> (8 - depth - (bit & 7))) & max;
    };
    const scale = (v) => (depth >= 8 ? v : Math.round((v * 255) / max));
    for (let y = 0; y < height; y++) {
      const row = y * stride;
      for (let x = 0; x < width; x++) {
        const d = (y * width + x) * 4;
        if (ctype === 3) {
          const idx = sample(row, x);
          out[d] = plte ? plte[idx * 3] : 0;
          out[d + 1] = plte ? plte[idx * 3 + 1] : 0;
          out[d + 2] = plte ? plte[idx * 3 + 2] : 0;
          out[d + 3] = trns && idx < trns.length ? trns[idx] : 255;
        } else if (ctype === 0) {
          const raw0 = sample(row, x);
          const g = scale(raw0);
          out[d] = out[d + 1] = out[d + 2] = g;
          out[d + 3] = trns && depth <= 8 && raw0 === ((trns[0] << 8) | trns[1]) ? 0 : 255;
        } else if (ctype === 4) {
          out[d] = out[d + 1] = out[d + 2] = sample(row, x * 2);
          out[d + 3] = sample(row, x * 2 + 1);
        } else if (ctype === 2) {
          const r = sample(row, x * 3);
          const g = sample(row, x * 3 + 1);
          const bl = sample(row, x * 3 + 2);
          out[d] = r;
          out[d + 1] = g;
          out[d + 2] = bl;
          out[d + 3] = trns && depth === 8 && r === trns[1] && g === trns[3] && bl === trns[5] ? 0 : 255;
        } else {
          out[d] = sample(row, x * 4);
          out[d + 1] = sample(row, x * 4 + 1);
          out[d + 2] = sample(row, x * 4 + 2);
          out[d + 3] = sample(row, x * 4 + 3);
        }
      }
    }
    return { width, height, data: out };
  }

  function chunk(type, data) {
    const out = new Uint8Array(12 + data.length);
    const len = data.length;
    out[0] = len >>> 24;
    out[1] = (len >>> 16) & 0xff;
    out[2] = (len >>> 8) & 0xff;
    out[3] = len & 0xff;
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    const c = crc32(out, 4, 8 + len);
    out[8 + len] = c >>> 24;
    out[9 + len] = (c >>> 16) & 0xff;
    out[10 + len] = (c >>> 8) & 0xff;
    out[11 + len] = c & 0xff;
    return out;
  }

  /** img: { width, height, data, channels? (4 = RGBA, 3 = RGB) } */
  function encodePNG(img) {
    const { width, height, data } = img;
    const ch = img.channels || 4;
    const stride = width * ch;
    const raw = new Uint8Array(height * (stride + 1));
    const cand = [0, 1, 2, 3, 4].map(() => new Uint8Array(stride));
    for (let y = 0; y < height; y++) {
      const row = y * stride;
      let best = 0;
      let bestSum = Infinity;
      for (let f = 0; f < 5; f++) {
        const buf = cand[f];
        let sum = 0;
        for (let x = 0; x < stride; x++) {
          const v = data[row + x];
          const a = x >= ch ? data[row + x - ch] : 0;
          const up = y > 0 ? data[row - stride + x] : 0;
          const c = x >= ch && y > 0 ? data[row - stride + x - ch] : 0;
          let r;
          switch (f) {
            case 0: r = v; break;
            case 1: r = v - a; break;
            case 2: r = v - up; break;
            case 3: r = v - ((a + up) >> 1); break;
            default: r = v - paeth(a, up, c);
          }
          r &= 0xff;
          buf[x] = r;
          sum += r < 128 ? r : 256 - r;
        }
        if (sum < bestSum) {
          bestSum = sum;
          best = f;
        }
      }
      raw[y * (stride + 1)] = best;
      raw.set(cand[best], y * (stride + 1) + 1);
    }
    const ihdr = new Uint8Array(13);
    ihdr[0] = width >>> 24;
    ihdr[1] = (width >>> 16) & 0xff;
    ihdr[2] = (width >>> 8) & 0xff;
    ihdr[3] = width & 0xff;
    ihdr[4] = height >>> 24;
    ihdr[5] = (height >>> 16) & 0xff;
    ihdr[6] = (height >>> 8) & 0xff;
    ihdr[7] = height & 0xff;
    ihdr[8] = 8;
    ihdr[9] = ch === 4 ? 6 : 2;
    const parts = [
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', ihdr),
      chunk('IDAT', fflate.zlibSync(raw, { level: 7 })),
      chunk('IEND', new Uint8Array(0)),
    ];
    let len = 0;
    for (const p of parts) len += p.length;
    const out = new Uint8Array(len);
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  }

  function decodeImage(bytes) {
    try {
      if (isPNG(bytes)) return decodePNG(bytes);
      if (isJPEG(bytes)) {
        const j = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true, maxResolutionInMP: 40, maxMemoryUsageInMB: 400 });
        return { width: j.width, height: j.height, data: j.data };
      }
    } catch {
      return null;
    }
    return null;
  }

  // ---------- resampling ----------
  // Weights for one axis: each output pixel averages the source span it covers (a box filter, which is what you
  // want when shrinking a photo); when enlarging it falls back to blending the two nearest pixels.
  function axisWeights(dstN, srcStart, srcLen, srcN) {
    const scale = srcLen / dstN;
    const span = Math.max(scale, 1);
    const out = [];
    for (let i = 0; i < dstN; i++) {
      const c = srcStart + (i + 0.5) * scale;
      let lo = c - span / 2;
      let hi = c + span / 2;
      if (lo < 0) {
        hi -= lo;
        lo = 0;
      }
      if (hi > srcN) {
        lo -= hi - srcN;
        hi = srcN;
      }
      lo = Math.max(0, lo);
      const s = Math.floor(lo);
      const e = Math.min(srcN, Math.ceil(hi));
      const w = [];
      let tot = 0;
      for (let p = s; p < e; p++) {
        const v = Math.min(hi, p + 1) - Math.max(lo, p);
        w.push(v > 0 ? v : 0);
        tot += v > 0 ? v : 0;
      }
      for (let k = 0; k < w.length; k++) w[k] /= tot || 1;
      out.push({ s, w });
    }
    return out;
  }

  /**
   * Resample a crop (cx, cy, cw, ch in source pixels) of an n-channel image to dw x dh.
   * src: { width, height, data, channels }
   */
  function resample(src, cx, cy, cw, chh, dw, dh) {
    const n = src.channels || 4;
    const sw = src.width;
    const xs = axisWeights(dw, cx, cw, sw);
    const ys = axisWeights(dh, cy, chh, src.height);
    const y0 = ys[0].s;
    const y1 = ys[ys.length - 1].s + ys[ys.length - 1].w.length;
    const rows = y1 - y0;
    const tmp = new Float32Array(rows * dw * n);
    for (let r = 0; r < rows; r++) {
      const srow = (y0 + r) * sw * n;
      for (let x = 0; x < dw; x++) {
        const { s, w } = xs[x];
        const t = (r * dw + x) * n;
        for (let k = 0; k < w.length; k++) {
          const p = srow + (s + k) * n;
          const wk = w[k];
          for (let c = 0; c < n; c++) tmp[t + c] += src.data[p + c] * wk;
        }
      }
    }
    const out = new Uint8Array(dw * dh * n);
    for (let y = 0; y < dh; y++) {
      const { s, w } = ys[y];
      for (let x = 0; x < dw; x++) {
        const o = (y * dw + x) * n;
        for (let c = 0; c < n; c++) {
          let v = 0;
          for (let k = 0; k < w.length; k++) v += tmp[((s - y0 + k) * dw + x) * n + c] * w[k];
          out[o + c] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
        }
      }
    }
    return { width: dw, height: dh, data: out, channels: n };
  }

  /**
   * The strip behind the hotel name: the photo cover-cropped to w x h (focus a little above the middle, where a
   * hotel's building usually sits), with a soft shade towards the bottom left so white text stays readable.
   */
  function stripImage(img, w, h, focusY = 0.45, wash = null) {
    // RGBA -> RGB (photos have no transparency that matters; anything transparent goes on black)
    const rgb = new Uint8Array(img.width * img.height * 3);
    for (let i = 0, j = 0; i < img.data.length; i += 4, j += 3) {
      const a = img.data[i + 3] / 255;
      rgb[j] = img.data[i] * a;
      rgb[j + 1] = img.data[i + 1] * a;
      rgb[j + 2] = img.data[i + 2] * a;
    }
    const src = { width: img.width, height: img.height, data: rgb, channels: 3 };
    const want = w / h;
    let cw = img.width;
    let chh = img.width / want;
    if (chh > img.height) {
      chh = img.height;
      cw = img.height * want;
    }
    const cx = (img.width - cw) / 2;
    const cy = Math.min(img.height - chh, Math.max(0, img.height * focusY - chh / 2));
    const out = resample(src, cx, cy, cw, chh, w, h);
    const d = out.data;
    if (wash) {
      // light pass (QA 12 Dec 2026): Wallet writes the place and the hotel name in white over the strip, so the
      // photo stays whole and gets a soft dark shade where the name sits (top two thirds, a little more on the
      // left), never white on pale; only the last few rows melt into the pass colour
      const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
      for (let y = 0; y < h; y++) {
        const fy = y / (h - 1 || 1);
        const fade = 0.9 * smooth((fy - 0.86) / 0.14);
        for (let x = 0; x < w; x++) {
          const fx = x / (w - 1 || 1);
          const shade = (0.2 + 0.32 * (1 - smooth((fy - 0.15) / 0.6))) * (1 - 0.35 * fx);
          const k = 1 - shade;
          const o = (y * w + x) * 3;
          for (let c = 0; c < 3; c++) {
            const v = d[o + c] * k;
            d[o + c] = v + (wash[c] - v) * fade;
          }
        }
      }
      return out;
    }
    for (let y = 0; y < h; y++) {
      const fy = y / (h - 1 || 1);
      for (let x = 0; x < w; x++) {
        const fx = x / (w - 1 || 1);
        const shade = (0.1 + 0.42 * Math.pow(fy, 1.6)) * (1 - 0.45 * fx);
        const k = 1 - shade;
        const o = (y * w + x) * 3;
        d[o] = d[o] * k;
        d[o + 1] = d[o + 1] * k;
        d[o + 2] = d[o + 2] * k;
      }
    }
    return out;
  }

  const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

  /**
   * Turns any logo into a white one for a dark or coral pass: a logo on a transparent background keeps its shape;
   * a logo on a solid background (white or dark) becomes the ink that differs from that background. Trimmed to the
   * ink. Returns { width, height, data: alpha, channels: 1 } or null when there is nothing to show.
   */
  function logoMask(img) {
    const { width, height, data } = img;
    const N = width * height;
    let clear = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 24) clear++;
    const alpha = new Uint8Array(N);
    if (clear / N > 0.06) {
      for (let i = 0; i < N; i++) alpha[i] = data[i * 4 + 3];
    } else {
      // solid background: its colour from the border
      let s = 0;
      let c = 0;
      const add = (x, y) => {
        const o = (y * width + x) * 4;
        s += lum(data[o], data[o + 1], data[o + 2]);
        c++;
      };
      for (let x = 0; x < width; x++) {
        add(x, 0);
        add(x, height - 1);
      }
      for (let y = 0; y < height; y++) {
        add(0, y);
        add(width - 1, y);
      }
      const bg = s / c;
      let far = 0;
      for (let i = 0; i < N; i++) far = Math.max(far, Math.abs(lum(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) - bg));
      if (far < 40) return null;
      for (let i = 0; i < N; i++) {
        const d = Math.abs(lum(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]) - bg);
        const v = Math.max(0, Math.min(1, (d - 12) / (far * 0.75 - 12)));
        alpha[i] = Math.round(v * data[i * 4 + 3]);
      }
    }
    let x0 = width;
    let y0 = height;
    let x1 = -1;
    let y1 = -1;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        if (alpha[y * width + x] > 16) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
    if (x1 < 0) return null;
    const tw = x1 - x0 + 1;
    const th = y1 - y0 + 1;
    const out = new Uint8Array(tw * th);
    for (let y = 0; y < th; y++) out.set(alpha.subarray((y + y0) * width + x0, (y + y0) * width + x0 + tw), y * tw);
    return { width: tw, height: th, data: out, channels: 1 };
  }

  /** One-colour RGBA logo (white unless ink [r,g,b]) that fits maxW x maxH (keeps its shape). */
  function fitLogo(mask, maxW, maxH, ink = [255, 255, 255]) {
    const k = Math.min(maxW / mask.width, maxH / mask.height);
    const w = Math.max(1, Math.round(mask.width * k));
    const h = Math.max(1, Math.round(mask.height * k));
    const a = resample(mask, 0, 0, mask.width, mask.height, w, h);
    const out = new Uint8Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      out[i * 4] = ink[0];
      out[i * 4 + 1] = ink[1];
      out[i * 4 + 2] = ink[2];
      out[i * 4 + 3] = a.data[i];
    }
    return { width: w, height: h, data: out, channels: 4 };
  }

  return { decodeImage, decodePNG, encodePNG, stripImage, logoMask, fitLogo, resample };
}
