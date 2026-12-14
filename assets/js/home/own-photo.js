// Own photo in the paint picker. Everything happens in this browser tab: the photo is drawn on a canvas and never sent or stored.
window.bfOwn = async file => {
  const lab = function hexToLab(hex) {
    var n = parseInt(hex.slice(1), 16);
    var r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    function lin(c) {
      c /= 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    var rl = lin(r), gl = lin(g), bl = lin(b);
    var X = rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375;
    var Y = rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750;
    var Z = rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041;
    function f(t) {
      return t > 0.008856451679 ? Math.cbrt(t) : t / (3 * 0.042806183202) + 4 / 29;
    }
    var fx = f(X / 0.95047), fy = f(Y), fz = f(Z / 1.08883);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  };
  const de00 = function de2000(l1, l2) {
    var L1 = l1[0], a1 = l1[1], b1 = l1[2], L2 = l2[0], a2 = l2[1], b2 = l2[2];
    var C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2);
    var Cbar = (C1 + C2) / 2;
    var C7 = Math.pow(Cbar, 7);
    var G = 0.5 * (1 - Math.sqrt(C7 / (C7 + Math.pow(25, 7))));
    var a1p = (1 + G) * a1, a2p = (1 + G) * a2;
    var C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
    function hp(a, b) {
      if (a === 0 && b === 0) return 0;
      var h = Math.atan2(b, a) * 180 / Math.PI;
      return h < 0 ? h + 360 : h;
    }
    var h1p = hp(a1p, b1), h2p = hp(a2p, b2);
    var dLp = L2 - L1, dCp = C2p - C1p, dhp;
    if (C1p * C2p === 0) dhp = 0;
    else if (Math.abs(h2p - h1p) <= 180) dhp = h2p - h1p;
    else if (h2p - h1p > 180) dhp = h2p - h1p - 360;
    else dhp = h2p - h1p + 360;
    var dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin(dhp * Math.PI / 360);
    var Lbp = (L1 + L2) / 2, Cbp = (C1p + C2p) / 2, hbp;
    if (C1p * C2p === 0) hbp = h1p + h2p;
    else if (Math.abs(h1p - h2p) <= 180) hbp = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) hbp = (h1p + h2p + 360) / 2;
    else hbp = (h1p + h2p - 360) / 2;
    var rad = Math.PI / 180;
    var T = 1 - 0.17 * Math.cos((hbp - 30) * rad) + 0.24 * Math.cos(2 * hbp * rad)
        + 0.32 * Math.cos((3 * hbp + 6) * rad) - 0.20 * Math.cos((4 * hbp - 63) * rad);
    var dTheta = 30 * Math.exp(-Math.pow((hbp - 275) / 25, 2));
    var Cbp7 = Math.pow(Cbp, 7);
    var RC = 2 * Math.sqrt(Cbp7 / (Cbp7 + Math.pow(25, 7)));
    var SL = 1 + 0.015 * Math.pow(Lbp - 50, 2) / Math.sqrt(20 + Math.pow(Lbp - 50, 2));
    var SC = 1 + 0.045 * Cbp;
    var SH = 1 + 0.015 * Cbp * T;
    var RT = -Math.sin(2 * dTheta * rad) * RC;
    return Math.sqrt(Math.pow(dLp / SL, 2) + Math.pow(dCp / SC, 2) + Math.pow(dHp / SH, 2)
        + RT * (dCp / SC) * (dHp / SH));
  };
  if (file.size > 60e6) throw Error('This photo is very large. Try one under 60 MB.');
  let pic; try { pic = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw Error('This browser cannot open that file. Try a JPG or PNG photo.'); }
  const k = Math.min(1, 1200 / Math.max(pic.width, pic.height)), w = Math.max(1, Math.round(pic.width * k)), h = Math.max(1, Math.round(pic.height * k));
  if (w < 40 || h < 40) { pic.close(); throw Error('This photo is too small. Try a larger one.'); }
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(pic, 0, 0, w, h); pic.close();
  const paints = window.BF_SMALL.map(p => [p, lab(p[3])]);
  // Average around the tap without the brightest and darkest 20 percent, as in the app
  const color = (x, y) => { const r = 4, a = Math.max(0, Math.min(w - 2 * r - 1, Math.round(x * w) - r)), b = Math.max(0, Math.min(h - 2 * r - 1, Math.round(y * h) - r)), d = g.getImageData(a, b, 2 * r + 1, 2 * r + 1).data, c = []; for (let i = 0; i < d.length; i += 4) c.push([d[i], d[i + 1], d[i + 2]]); c.sort((p, q) => Math.max(...p) - Math.max(...q)); const cut = Math.round(c.length * .2), m = c.slice(cut, c.length - cut); return '#' + [0, 1, 2].map(i => Math.round(m.reduce((s, v) => s + v[i], 0) / m.length).toString(16).padStart(2, '0')).join(''); };
  const match = c => { const l = lab(c); let best, d = Infinity; for (const [p, q] of paints) { const e = de00(l, q); if (e < d) { d = e; best = p; } } return [best, d]; };
  return { canvas: cv, ratio: w / h, color, match };
};
