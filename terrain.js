// Höhen aus Geländekacheln: In jedem Bildpunkt steckt eine Höhe (Terrarium: R*256 + G + B/256 - 32768).
// Das PNG wird selbst entpackt statt über ein Canvas gelesen, weil manche Browser Canvas-Werte zum Schutz vor Tracking verfälschen.
(G => {
  const SOURCES = [
    { name: 'AWS Terrain Tiles', z: 9, url: (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png` },
    { name: 'OpenZenith', z: 8, url: (z, x, y) => `https://openzenith.cyopsys.com/api/dem-tile/${z}/${x}/${y}.png` }
  ];
  async function decode(buf) {
    const b = new Uint8Array(buf), v = new DataView(buf); if (b.length < 45 || v.getUint32(0) !== 0x89504e47) throw Error('kein PNG');
    const w = v.getUint32(16), h = v.getUint32(20), ch = { 2: 3, 6: 4 }[b[25]]; if (b[24] !== 8 || !ch || b[28] || w > 2048 || h > 2048 || w !== h) throw Error('PNG-Format unbekannt');
    const parts = []; for (let i = 8; i + 8 <= b.length;) { const n = v.getUint32(i), t = String.fromCharCode(...b.subarray(i + 4, i + 8)); if (t === 'IDAT') parts.push(b.subarray(i + 8, i + 8 + n)); if (t === 'IEND') break; i += n + 12; }
    const raw = new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), row = w * ch; if (raw.length < (row + 1) * h) throw Error('PNG unvollständig');
    const px = new Uint8Array(row * h), out = new Float32Array(w * h);
    for (let y = 0, s = 0; y < h; y++) {
      const f = raw[s++], o = y * row;
      for (let x = 0; x < row; x++) {
        const l = x >= ch ? px[o + x - ch] : 0, u = y ? px[o + x - row] : 0, c = x >= ch && y ? px[o + x - row - ch] : 0; let p = 0;
        if (f === 1) p = l; else if (f === 2) p = u; else if (f === 3) p = (l + u) >> 1; else if (f === 4) { const q = l + u - c, a = Math.abs(q - l), d = Math.abs(q - u), e = Math.abs(q - c); p = a <= d && a <= e ? l : d <= e ? u : c; } else if (f) throw Error('PNG-Filter');
        px[o + x] = raw[s++] + p;
      }
    }
    for (let i = 0; i < out.length; i++) out[i] = px[i * ch] * 256 + px[i * ch + 1] + px[i * ch + 2] / 256 - 32768;
    return { w, z: out };
  }
  // Kacheln bleiben nur im Arbeitsspeicher, solange die Seite offen ist (höchstens etwa 16 MB), nicht auf dem Gerät
  const memo = new Map();
  function keep(u, t) { memo.set(u, t); let n = 0; for (const x of memo.values()) n += x.z.length; for (const [k, x] of memo) { if (n <= 4e6) break; memo.delete(k); n -= x.z.length; } return t; }
  const world = (p, z) => { const n = 2 ** z, r = p.a * Math.PI / 180; return [(p.o + 180) / 360 * n, (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n]; };
  async function from(src, pts) {
    const at = pts.map(p => world(p, src.z)), need = [...new Set(at.map(([x, y]) => Math.floor(x) + '/' + Math.floor(y)))], tiles = new Map(), stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20000);
    try {
      let i = 0; const one = async () => { while (i < need.length) { const k = need[i++], [x, y] = k.split('/'), u = src.url(src.z, x, y); if (memo.has(u)) { tiles.set(k, memo.get(u)); continue; } const r = await fetch(u, { signal: stop.signal, cache: 'no-store' }); if (!r.ok) throw Error(`${src.name}: ${r.status}`); tiles.set(k, keep(u, await decode(await r.arrayBuffer()))); } };
      await Promise.all(Array.from({ length: Math.min(6, need.length) }, one));
    } catch (e) { stop.abort(); throw e; } finally { clearTimeout(timer); }
    // zwischen vier Bildpunkten mitteln, am Kachelrand den Randpunkt nehmen
    return at.map(([x, y]) => {
      const t = tiles.get(Math.floor(x) + '/' + Math.floor(y)), lim = v => Math.max(0, Math.min(t.w - 1, v)), fx = lim((x % 1) * t.w - .5), fy = lim((y % 1) * t.w - .5), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = lim(x0 + 1), y1 = lim(y0 + 1), g = (a, b) => t.z[b * t.w + a], u = fx - x0, v = fy - y0;
      const m = (g(x0, y0) * (1 - u) + g(x1, y0) * u) * (1 - v) + (g(x0, y1) * (1 - u) + g(x1, y1) * u) * v; if (!(m > -12000 && m < 5000)) throw Error(`${src.name}: unplausible Höhe`); return Math.max(0, m);   // Meer = 0
    });
  }
  // pts = [{a, o}]; liefert { z, name } aus der ersten Quelle, die antwortet
  async function heights(pts) { let err; for (const s of SOURCES) try { return { z: await from(s, pts), name: s.name }; } catch (e) { err = e; console.warn(e.message); } throw err; }
  G.Terrain = { heights, from, decode, SOURCES };
})(globalThis);
