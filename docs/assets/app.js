/* Tablero de contratación de la ILV 2025–2026 */
(() => {
  'use strict';
  const D = window.DATOS;
  const $ = (s) => document.querySelector(s);
  if (!D) { $('#corte').textContent = 'No se pudieron cargar los datos. Recargue la página.'; return; }

  // ---------- Catálogos ----------
  const ANIOS = ['2025', '2026'];
  // El color sigue al grupo, nunca a su posición: un filtro no cambia los colores.
  const GRUPOS = {
    ins: { n: 'Insumos para producir licor', c: 'var(--s1)' },
    fla: { n: 'Alcohol para revender', c: 'var(--s2)' },
    mer: { n: 'Mercadeo y patrocinios', c: 'var(--s3)' },
    pla: { n: 'Maquinaria y mantenimiento', c: 'var(--s4)' },
    adm: { n: 'Administración y personal', c: 'var(--s5)' },
    fin: { n: 'No es gasto', c: 'var(--s0)' }
  };
  const GK = ['ins', 'fla', 'mer', 'pla', 'adm'];
  const SIN = '__sin';
  const VALORES = { '': ['Todos', () => true], a: ['Menos de $50 millones', (v) => v < 5e7], b: ['$50 a $200 millones', (v) => v >= 5e7 && v < 2e8], c: ['$200 a $1.000 millones', (v) => v >= 2e8 && v < 1e9], d: ['Más de $1.000 millones', (v) => v >= 1e9] };
  const MODS = { '': ['Todos', () => true], si: ['Con modificación o adición', (r) => r.tieneMod], dinero: ['Con adición en dinero conocida', (r) => r.adicion > 0], no: ['Sin modificación publicada', (r) => !r.tieneMod] };
  const FUENTE = { secop: 'SECOP II', web: 'Web de la ILV', registro: 'Registro presupuestal u orden firmada (PDF en SECOP II)', adjunto: 'Nombre de los documentos adjuntos en SECOP II', manual: 'Lectura del contrato en PDF' };
  const DEF = { anio: 'todos', q: '', cat: '', con: '', tipo: '', estado: '', mod: '', valor: '', desde: '', hasta: '' };

  // ---------- Formato ----------
  const nf = new Intl.NumberFormat('es-CO');
  const f1 = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const cop = (v) => (v < 0 ? '-$' : '$') + nf.format(Math.abs(Math.round(v)));
  const partes = (v) => (v >= 1e9 ? ['$' + (v < 1e11 ? f1.format(v / 1e9) : nf.format(Math.round(v / 1e9))), 'mil millones'] : v >= 1e6 ? ['$' + nf.format(Math.round(v / 1e6)), 'millones'] : [cop(v), 'pesos']);
  const copLargo = (v) => { const [n, u] = partes(v); return u === 'pesos' ? n : `${n} ${u}`; };
  const copCorto = (v) => (v >= 1e9 ? `$${f1.format(v / 1e9)} mil M` : v >= 1e6 ? `$${nf.format(Math.round(v / 1e6))} M` : cop(v));
  const pct = (x) => (x > 0 && x < 0.01 ? '<1 %' : `${nf.format(Math.round(x * 100))} %`);
  const fecha = (s) => (s ? `${+s.slice(8, 10)} ${MESES[+s.slice(5, 7) - 1]} ${s.slice(0, 4)}` : '—');
  const plural = (n, s, p) => `${nf.format(n)} ${n === 1 ? s : p}`;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const suma = (a) => a.reduce((s, r) => s + (r.cuenta ? r.valor : 0), 0);

  // ---------- Datos ----------
  const HOY = new Date(Date.now() - 5 * 36e5).toISOString().slice(0, 10);
  const estadoDe = (r) => {
    if (r.cierre) return r.cierre;
    if (r.inicio && r.inicio > HOY) return 'Por iniciar';
    if (!r.fin || (r.inicio && r.fin < r.inicio)) return 'Sin fechas publicadas';
    return r.fin < HOY ? 'Plazo vencido' : 'En ejecución';
  };
  const ROWS = D.contratos.map((r) => ({
    ...r, estado: estadoDe(r), fecha: r.firma || r.pub || '', tieneMod: r.mods.length > 0 || !!r.adicion || r.dias > 0,
    _t: norm([r.num, r.ref, r.obj, r.con, r.cat].join(' '))
  }));
  const POR = new Map(ROWS.map((r) => [r.num, r]));
  const docUrl = (id) => `https://community.secop.gov.co/Public/Archive/RetrieveFile/Index?DocumentId=${encodeURIComponent(id)}&InCommunity=False&InPaymentGateway=False&DocUniqueIdentifier=`;
  const txtAdicion = (r) => (r.adicion !== null ? cop(r.adicion) : r.esAdicionDe ? `Es la adición de ${r.esAdicionDe}` : r.mods.length ? 'Con modificación; valor no publicado' : r.dias !== null ? '$0' : 'No reporta');
  const txtTiempo = (r) => (r.dias > 0 ? `+${plural(r.dias, 'día', 'días')}` : r.dias === 0 ? '0 días' : r.mods.length ? 'Con modificación; plazo no publicado' : 'No reporta');

  // ---------- Estado, sincronizado con la dirección ----------
  const S = { ...DEF };
  const orden = { k: 'valor', dir: -1 };
  let limite = 30, topCon = 12;
  const ORDENES = ['num', 'con', 'valor', 'inicio', 'fin', 'adicion', 'dias', 'estado'];
  (() => {
    const p = new URLSearchParams(location.search);
    for (const k of Object.keys(DEF)) if (p.get(k)) S[k] = p.get(k);
    if (!ANIOS.includes(S.anio)) S.anio = 'todos';
    if (!VALORES[S.valor]) S.valor = '';
    if (!MODS[S.mod]) S.mod = '';
    for (const k of ['desde', 'hasta']) if (!/^\d{4}-\d{2}-\d{2}$/.test(S[k])) S[k] = '';
  })();
  const escribirURL = () => {
    const p = new URLSearchParams();
    for (const k of Object.keys(DEF)) if (S[k] !== DEF[k]) p.set(k, S[k]);
    history.replaceState(null, '', p.toString() ? `?${p}` : location.pathname);
  };

  const PRUEBA = {
    anio: (r) => S.anio === 'todos' || String(r.vig) === S.anio,
    q: (r) => { const t = norm(S.q).trim(); return !t || t.split(/\s+/).every((w) => r._t.includes(w)); },
    cat: (r) => !S.cat || (S.cat.startsWith('g:') ? r.grupo === S.cat.slice(2) : r.cat === S.cat),
    con: (r) => !S.con || (S.con === SIN ? !r.con : r.con === S.con),
    tipo: (r) => !S.tipo || r.tipo === S.tipo,
    estado: (r) => !S.estado || r.estado === S.estado,
    mod: (r) => MODS[S.mod][1](r),
    valor: (r) => VALORES[S.valor][1](r.valor),
    desde: (r) => !S.desde || r.fecha >= S.desde,
    hasta: (r) => !S.hasta || r.fecha <= S.hasta
  };
  const filtrar = (...salvo) => ROWS.filter((r) => Object.keys(PRUEBA).every((k) => salvo.includes(k) || PRUEBA[k](r)));
  const cambiar = (o) => { Object.assign(S, o); limite = 30; topCon = 12; render(); };
  const alternar = (k, v) => cambiar({ [k]: S[k] === v ? '' : v });

  // ---------- SVG y tooltip ----------
  const svgEl = (tag, at, padre) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(at || {})) e.setAttribute(k, v); if (padre) padre.appendChild(e); return e; };
  const ctx = document.createElement('canvas').getContext('2d');
  const ancho = (t, s = 11, p = 400) => { ctx.font = `${p} ${s}px system-ui, -apple-system, "Segoe UI", sans-serif`; return ctx.measureText(t).width; };
  const marcas = (max, n) => {
    if (!(max > 0)) return [0, 1];
    const c = max / n, p = 10 ** Math.floor(Math.log10(c)), m = c / p, paso = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p, out = [];
    for (let v = 0; v < max + paso * 0.999; v += paso) out.push(v);
    return out;
  };
  const arriba = (x, y, w, h, r) => { r = Math.max(0, Math.min(r, w / 2, h)); return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`; };

  const tip = $('#tip');
  const tipVer = (html, x, y) => {
    tip.innerHTML = html; tip.hidden = false;
    const b = tip.getBoundingClientRect();
    let l = x + 14, t = y + 14;
    if (l + b.width > innerWidth - 8) l = Math.max(8, x - b.width - 14);
    if (t + b.height > innerHeight - 8) t = Math.max(8, y - b.height - 14);
    tip.style.left = `${l}px`; tip.style.top = `${t}px`;
  };
  const tipNo = () => { tip.hidden = true; };
  function conTip(n, html, clic) {
    n.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') tipVer(html(), e.clientX, e.clientY); });
    n.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') tipNo(); });
    n.addEventListener('focus', () => { const b = n.getBoundingClientRect(); tipVer(html(), b.left + b.width / 2, b.top + b.height / 2); });
    n.addEventListener('blur', tipNo);
    n.addEventListener('click', (e) => { e.stopPropagation(); tipNo(); clic(); });
    n.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tipNo(); clic(); } });
  }
  addEventListener('scroll', tipNo, { passive: true });
  const tipGrupos = (t, rows) => `<div class="tip-t">${esc(t)}</div>${GK.map((g) => { const a = rows.filter((r) => r.grupo === g); return a.length ? `<div class="tip-r"><i style="background:${GRUPOS[g].c}"></i><span>${GRUPOS[g].n} <span class="tip-s">(${a.length})</span></span><span>${copCorto(suma(a))}</span></div>` : ''; }).join('')}<div class="tip-tot"><span>${plural(rows.length, 'registro', 'registros')}</span><span>${copCorto(suma(rows))}</span></div>`;

  // ---------- Filtros ----------
  const contar = (rows, f) => { const m = new Map(); for (const r of rows) { const k = f(r); m.set(k, (m.get(k) || 0) + 1); } return m; };
  const op = (v, l, sel) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(l)}</option>`;
  function pintarFiltros() {
    const ya = contar(filtrar('anio'), (r) => String(r.vig)), tot = [...ya.values()].reduce((a, b) => a + b, 0);
    $('#f-anio').innerHTML = [...ANIOS, 'todos'].map((a) => `<button type="button" data-a="${a}" aria-pressed="${S.anio === a}">${a === 'todos' ? '2025–2026' : a}<small>${nf.format(a === 'todos' ? tot : ya.get(a) || 0)} registros</small></button>`).join('');

    const rc = filtrar('cat'), nc = contar(rc, (r) => r.cat), ng = contar(rc, (r) => r.grupo);
    $('#f-cat').innerHTML = op('', `Todo (${rc.length})`, S.cat) + [...GK, 'fin'].map((g) => {
      const cs = [...new Set(ROWS.filter((r) => r.grupo === g).map((r) => r.cat))].sort((a, b) => a.localeCompare(b, 'es'));
      return `<optgroup label="${GRUPOS[g].n}">${op(`g:${g}`, `Todo: ${GRUPOS[g].n} (${ng.get(g) || 0})`, S.cat)}${cs.map((c) => op(c, `${c} (${nc.get(c) || 0})`, S.cat)).join('')}</optgroup>`;
    }).join('');

    const rn = filtrar('con'), nn = contar(rn, (r) => r.con);
    if (S.con && S.con !== SIN && !nn.has(S.con)) nn.set(S.con, 0);
    $('#f-con').innerHTML = op('', `Todos (${[...nn.keys()].filter(Boolean).length})`, S.con) + op(SIN, `Sin contratista visible (${nn.get(null) || 0})`, S.con) + [...nn].filter(([k]) => k).sort((a, b) => a[0].localeCompare(b[0], 'es')).map(([k, n]) => op(k, `${k} (${n})`, S.con)).join('');

    for (const [k, id] of [['tipo', '#f-tipo'], ['estado', '#f-estado']]) {
      const n = contar(filtrar(k), (r) => r[k]);
      $(id).innerHTML = op('', 'Todos', S[k]) + [...new Set(ROWS.map((r) => r[k]))].sort((a, b) => a.localeCompare(b, 'es')).map((v) => op(v, `${v} (${n.get(v) || 0})`, S[k])).join('');
    }
    const rm = filtrar('mod'), rv = filtrar('valor');
    $('#f-mod').innerHTML = Object.entries(MODS).map(([v, [l, t]]) => op(v, v ? `${l} (${rm.filter(t).length})` : l, S.mod)).join('');
    $('#f-valor').innerHTML = Object.entries(VALORES).map(([v, [l, t]]) => op(v, v ? `${l} (${rv.filter((r) => t(r.valor)).length})` : l, S.valor)).join('');
    if (document.activeElement !== $('#f-q')) $('#f-q').value = S.q;
    $('#f-desde').value = S.desde; $('#f-hasta').value = S.hasta;

    $('#chips').innerHTML = activos().filter(([k]) => k !== 'anio').map(([k, l, v]) => `<button type="button" class="chip" data-k="${k}" aria-label="Quitar filtro ${esc(l)}: ${esc(v)}">${esc(l)}: <b>${esc(v)}</b><span class="x" aria-hidden="true">×</span></button>`).join('');
  }
  // [clave, etiqueta, valor legible]: lo usan los chips, el Excel y el PDF
  function activos() {
    const a = [];
    if (S.anio !== 'todos') a.push(['anio', 'Vigencia', S.anio]);
    if (S.q.trim()) a.push(['q', 'Búsqueda', S.q.trim()]);
    if (S.cat) a.push(['cat', 'En qué se gasta', S.cat.startsWith('g:') ? GRUPOS[S.cat.slice(2)]?.n || S.cat : S.cat]);
    if (S.con) a.push(['con', 'Contratista', S.con === SIN ? 'Sin contratista visible' : S.con]);
    if (S.tipo) a.push(['tipo', 'Tipo', S.tipo]);
    if (S.estado) a.push(['estado', 'Estado', S.estado]);
    if (S.mod) a.push(['mod', 'Modificaciones', MODS[S.mod][0]]);
    if (S.valor) a.push(['valor', 'Valor', VALORES[S.valor][0]]);
    if (S.desde) a.push(['desde', 'Desde', fecha(S.desde)]);
    if (S.hasta) a.push(['hasta', 'Hasta', fecha(S.hasta)]);
    return a;
  }

  // ---------- Indicadores ----------
  const poner = (id, v) => { const [n, u] = partes(v); $(id).innerHTML = `${n}${u === 'pesos' ? '' : `<span class="kpi-unit">${u}</span>`}`; };
  let mayor = null;
  function pintarKPI(rows) {
    const g = rows.filter((r) => r.cuenta), t = suma(g), no = rows.length - g.length;
    poner('#k-valor', t);
    $('#k-valor-sub').textContent = no ? `sin ${plural(no, 'registro que no es gasto', 'registros que no son gasto')}` : 'suma de lo filtrado';
    $('#k-n').textContent = nf.format(rows.length);
    const ct = rows.filter((r) => r.tipo === 'Contrato').length;
    $('#k-n-sub').textContent = `${plural(ct, 'contrato', 'contratos')} y ${plural(rows.length - ct, 'orden', 'órdenes')}`;
    mayor = g.reduce((m, r) => (!m || r.valor > m.valor ? r : m), null);
    poner('#k-mayor', mayor?.valor || 0);
    $('#k-mayor-sub').textContent = mayor ? `${mayor.num} · ${mayor.con || mayor.cat}` : '—';
    const me = g.filter((r) => r.grupo === 'mer');
    poner('#k-mer', suma(me));
    $('#k-mer-sub').textContent = `${t ? pct(suma(me) / t) : '0 %'} del valor, en ${plural(me.length, 'registro', 'registros')}`;
    const ad = rows.reduce((s, r) => s + (r.adicion || 0), 0), cm = rows.filter((r) => r.tieneMod).length;
    poner('#k-adi', ad);
    $('#k-adi-sub').textContent = `conocidas; ${plural(cm, 'registro', 'registros')} con modificación`;
    const si = g.filter((r) => !r.con);
    poner('#k-sin', suma(si));
    $('#k-sin-sub').textContent = `${t ? pct(suma(si) / t) : '0 %'} del valor, en ${plural(si.length, 'registro', 'registros')}`;

    const donde = S.anio === 'todos' ? 'en 2025 y 2026' : `en ${S.anio}`;
    const gr = GK.map((k) => [k, suma(g.filter((r) => r.grupo === k))]).sort((a, b) => b[1] - a[1])[0];
    $('#resumen').innerHTML = !rows.length ? 'No hay contratos con estos filtros.' : `La ILV contrató <b>${copLargo(t)}</b> ${donde} en <b>${plural(g.length, 'contrato u orden', 'contratos y órdenes')}</b>${activos().some(([k]) => k !== 'anio') ? ' con estos filtros' : ''}.${gr[1] > 0 && !S.cat ? ` Lo que más pesa: <b>${GRUPOS[gr[0]].n.toLowerCase()}</b> (${pct(gr[1] / t)}).` : ''}`;
  }

  // ---------- Gráficas ----------
  function grafGrupos() {
    const rows = filtrar('cat').filter((r) => r.cuenta), t = suma(rows), cont = $('.chart-share');
    const gs = GK.map((k) => { const a = rows.filter((r) => r.grupo === k); return { k, n: a.length, v: suma(a) }; });
    const sel = S.cat.startsWith('g:') ? S.cat.slice(2) : S.cat ? ROWS.find((r) => r.cat === S.cat)?.grupo : '';
    cont.innerHTML = '';
    if (t > 0) {
      const W = cont.clientWidth, H = 44, vis = gs.filter((g) => g.v > 0), hueco = 2 * (vis.length - 1);
      const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Participación por grupo de gasto' }, cont);
      let x = 0;
      for (const g of vis) {
        const w = Math.max(3, (g.v / t) * (W - hueco));
        const r = svgEl('rect', { x, y: 0, width: w, height: H, rx: 4, fill: GRUPOS[g.k].c, class: 'hit', tabindex: 0, role: 'button', opacity: sel && sel !== g.k ? 0.35 : 1, 'aria-label': `${GRUPOS[g.k].n}: ${pct(g.v / t)}` }, svg);
        conTip(r, () => `<div class="tip-t">${GRUPOS[g.k].n}</div><div class="tip-tot"><span>${pct(g.v / t)} · ${g.n}</span><span>${copCorto(g.v)}</span></div>`, () => alternar('cat', `g:${g.k}`));
        x += w + 2;
      }
    } else cont.innerHTML = '<p class="vacio">Sin gasto con estos filtros.</p>';
    $('#share-list').innerHTML = gs.map((g) => `<li><button type="button" class="share-item${sel && sel !== g.k ? ' atenuado' : ''}" data-g="${g.k}" aria-pressed="${S.cat === `g:${g.k}`}"><i style="background:${GRUPOS[g.k].c}"></i><span class="share-name">${GRUPOS[g.k].n}<span class="share-n">${plural(g.n, 'registro', 'registros')}</span></span><span class="share-val">${copCorto(g.v)}<span class="share-pct">${t ? pct(g.v / t) : '0 %'}</span></span></button></li>`).join('');
  }

  function grafTiempo(todas) {
    const cont = $('.chart-tiempo'); cont.innerHTML = '';
    const rows = todas.filter((r) => r.cuenta && r.fecha), porMes = S.anio !== 'todos';
    const sinFirma = rows.filter((r) => !r.firma).length;
    $('#g-tiempo-titulo').textContent = porMes ? `Valor por mes · vigencia ${S.anio}` : 'Valor por trimestre · 2025–2026';
    $('#tiempo-nota').textContent = sinFirma ? `Por fecha de firma. En ${plural(sinFirma, 'registro', 'registros')} sin esa fecha se usa la de publicación en SECOP.` : 'Por fecha de firma.';
    if (!rows.length) { cont.innerHTML = '<p class="vacio">Sin gasto con estos filtros.</p>'; return; }
    const cub = [];
    const fs = rows.map((r) => r.fecha).sort(), y0 = +fs[0].slice(0, 4), y1 = +fs[fs.length - 1].slice(0, 4);
    for (let y = y0; y <= y1; y++) for (let i = 0; i < (porMes ? 12 : 4); i++) {
      const m0 = porMes ? i : i * 3, m1 = porMes ? i : i * 3 + 2, dd = (n) => String(n).padStart(2, '0');
      const d = `${y}-${dd(m0 + 1)}-01`, h = `${y}-${dd(m1 + 1)}-${dd(new Date(y, m1 + 1, 0).getDate())}`;
      cub.push({ y, d, h, l: porMes ? MESES[i] : `T${i + 1}`, t: porMes ? `${MESES[i]} ${y}` : `Trimestre ${i + 1} de ${y}`, rows: rows.filter((r) => r.fecha >= d && r.fecha <= h) });
    }
    while (cub.length && !cub[0].rows.length) cub.shift();
    while (cub.length && !cub[cub.length - 1].rows.length) cub.pop();
    const W = cont.clientWidth, H = W < 480 ? 250 : 300, max = Math.max(...cub.map((c) => suma(c.rows)));
    const ticks = marcas(max, W < 480 ? 3 : 4), top = ticks[ticks.length - 1];
    const ml = Math.ceil(Math.max(...ticks.map((t) => ancho(copCorto(t))))) + 10, mt = 22, mb = 40, iw = W - ml - 4, ih = H - mt - mb;
    const Y = (v) => mt + ih - (v / top) * ih, banda = iw / cub.length, bw = Math.max(6, Math.min(banda * 0.66, 44));
    const svg = svgEl('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Valor en el tiempo por grupo de gasto' }, cont);
    for (const t of ticks) {
      svgEl('line', { x1: ml, x2: W - 4, y1: Y(t), y2: Y(t), stroke: t ? 'var(--grid)' : 'var(--axis)' }, svg);
      svgEl('text', { x: ml - 8, y: Y(t) + 4, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--ink-2)' }, svg).textContent = copCorto(t);
    }
    cub.forEach((c, i) => {
      const x = ml + banda * i + (banda - bw) / 2, seg = GK.map((g) => [g, suma(c.rows.filter((r) => r.grupo === g))]).filter(([, v]) => v > 0);
      let ac = 0;
      seg.forEach(([g, v], j) => {
        const h = Math.max(1, Y(ac) - Y(ac + v) - (j ? 2 : 0)), y = Y(ac) - (j ? 2 : 0) - h;
        if (j === seg.length - 1) svgEl('path', { d: arriba(x, y, bw, h, 4), fill: GRUPOS[g].c }, svg); else svgEl('rect', { x, y, width: bw, height: h, fill: GRUPOS[g].c }, svg);
        ac += v;
      });
      svgEl('text', { x: ml + banda * (i + 0.5), y: H - 24, 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--ink-2)' }, svg).textContent = banda < 26 ? c.l[0].toUpperCase() : c.l;
      if (i === 0 || cub[i - 1].y !== c.y) svgEl('text', { x: ml + banda * i + 2, y: H - 6, 'font-size': 11.5, 'font-weight': 700, fill: 'var(--ink)' }, svg).textContent = c.y;
      if (ac === max) { const t = copCorto(max), w = ancho(t, 11, 650); svgEl('text', { x: Math.min(Math.max(x + bw / 2, ml + w / 2), W - w / 2), y: Y(max) - 7, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 650, fill: 'var(--ink)' }, svg).textContent = t; }
      if (c.rows.length) conTip(svgEl('rect', { x: ml + banda * i, y: mt - 12, width: banda, height: ih + 34, fill: 'transparent', class: 'hit', tabindex: 0, role: 'button', 'aria-label': `${c.t}: ${copLargo(ac)}. Filtrar` }, svg), () => tipGrupos(c.t, c.rows), () => (S.desde === c.d && S.hasta === c.h ? cambiar({ desde: '', hasta: '' }) : cambiar({ desde: c.d, hasta: c.h })));
    });
  }

  const barra = (k, nom, n, v, max, color, sel) => `<li><button type="button" class="barra${sel && sel !== k ? ' atenuado' : ''}" data-v="${esc(k)}" aria-pressed="${sel === k}"><span class="b-nom">${esc(nom)} <small>${plural(n, 'registro', 'registros')}</small></span><span class="b-val">${copCorto(v)}</span><span class="b-pista"><i style="--c:${color};width:${max ? (v / max) * 100 : 0}%"></i></span></button></li>`;
  const agrupar = (rows, f) => { const m = new Map(); for (const r of rows) { const k = f(r), o = m.get(k) || { k, n: 0, v: 0, r }; o.n++; o.v += r.valor; m.set(k, o); } return [...m.values()].sort((a, b) => b.v - a.v); };
  const NADA = '<li class="vacio">Sin gasto con estos filtros.</li>';
  function grafCategorias() {
    const g = S.cat.startsWith('g:') ? S.cat.slice(2) : '';
    const a = agrupar(filtrar('cat').filter((r) => r.cuenta && (!g || r.grupo === g)), (r) => r.cat);
    $('#b-cat').innerHTML = a.map((o) => barra(o.k, o.k, o.n, o.v, a[0].v, GRUPOS[o.r.grupo].c, g ? '' : S.cat)).join('') || NADA;
  }
  function grafContratistas() {
    const rows = filtrar('con').filter((r) => r.cuenta), a = agrupar(rows.filter((r) => r.con), (r) => r.con), s = rows.filter((r) => !r.con);
    let ver = a.slice(0, topCon);
    if (S.con && S.con !== SIN && !ver.some((o) => o.k === S.con)) ver = [...ver, ...a.filter((o) => o.k === S.con)];
    const vs = suma(s), max = Math.max(a[0]?.v || 0, vs);
    $('#con-sub').textContent = `${plural(a.length, 'contratista identificado', 'contratistas identificados')}. Toque uno para filtrar.`;
    $('#b-con').innerHTML = ver.map((o) => barra(o.k, o.k, o.n, o.v, max, 'var(--s1)', S.con)).join('') + (s.length ? barra(SIN, 'Sin contratista visible', s.length, vs, max, 'var(--s0)', S.con) : '') || NADA;
    const f = a.length - topCon;
    $('#con-mas').hidden = f <= 0; $('#con-mas').textContent = `Mostrar ${Math.min(20, f)} más`;
  }
  function grafAnual() {
    const rows = filtrar('anio', 'desde', 'hasta').filter((r) => r.cuenta), v = (g, y) => suma(rows.filter((r) => r.grupo === g && String(r.vig) === y));
    const max = Math.max(1, ...GK.flatMap((g) => ANIOS.map((y) => v(g, y))));
    $('#comp').innerHTML = GK.filter((g) => ANIOS.some((y) => v(g, y))).map((g) => {
      const [a, b] = ANIOS.map((y) => v(g, y)), d = a ? (b - a) / a : null;
      return `<div class="comp-g"><div class="comp-t">${GRUPOS[g].n}<span>${d === null ? 'sin gasto en 2025' : `${d >= 0 ? '▲' : '▼'} ${nf.format(Math.abs(Math.round(d * 100)))} % en 2026`}</span></div>${ANIOS.map((y, i) => `<div class="comp-f${i ? '' : ' antes'}">${y}<div class="comp-b"><i style="--c:${GRUPOS[g].c};--p:${([a, b][i] / max).toFixed(4)}"></i><b>${copCorto([a, b][i])}</b></div></div>`).join('')}</div>`;
    }).join('') || '<p class="vacio">Sin gasto con estos filtros.</p>';
  }

  // ---------- Tabla ----------
  function ordenar(rows) {
    const { k, dir } = orden, nulo = (v) => v === null || v === undefined || v === '';
    return [...rows].sort((a, b) => {
      const x = a[k], y = b[k];
      if (nulo(x) || nulo(y)) return nulo(x) && nulo(y) ? b.valor - a.valor : nulo(x) ? 1 : -1; // sin dato siempre al final
      return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'es')) * dir || b.valor - a.valor;
    });
  }
  const celdaAdi = (r) => (r.adicion ? `<b>${cop(r.adicion)}</b>` : r.adicion === 0 ? '<span class="nr">$0</span>' : r.esAdicionDe ? `<span class="nr">Adición de ${r.esAdicionDe}</span>` : r.mods.length ? '<span class="etq etq-mod">Con modificación</span>' : `<span class="nr">${r.dias !== null ? '$0' : 'No reporta'}</span>`);
  const celdaTie = (r) => (r.dias > 0 ? `<b>${txtTiempo(r)}</b>` : r.dias === 0 ? '<span class="nr">0 días</span>' : r.mods.length ? '<span class="etq etq-mod">Con modificación</span>' : '<span class="nr">No reporta</span>');
  const botones = (r) => `<span class="enlaces">${r.url ? `<a class="btn-ver" href="${esc(r.url)}" target="_blank" rel="noopener" aria-label="Ver ${r.num} en SECOP">Ver en SECOP</a>` : ''}${r.pdf ? `<a class="btn-ver alt" href="${docUrl(r.pdf)}" target="_blank" rel="noopener" aria-label="PDF del contrato ${r.num}">PDF</a>` : ''}${!r.url && !r.pdf ? '<span class="nr">Sin enlace</span>' : ''}</span>`;
  const valorDe = (r) => (r.cat.startsWith('Distribución') ? 'Sin cuantía' : cop(r.valor));
  const conDe = (r) => (r.con ? esc(r.con) : '<span class="nr">No publicado</span>');
  function pintarTabla(rows) {
    const o = ordenar(rows), v = o.slice(0, limite);
    $('#t-count').textContent = `${plural(rows.length, 'registro', 'registros')} por ${copLargo(suma(rows))}`;
    $('#t-vacio').hidden = rows.length > 0;
    $('.tabla-wrap').hidden = !rows.length;
    $('#t-body').innerHTML = v.map((r) => `<tr data-n="${esc(r.num)}"><td class="fec"><button type="button" class="btn-link" style="padding:0;min-height:24px">${esc(r.num)}</button><span class="ref">${esc(r.tipo)}</span></td><td class="con">${conDe(r)}</td><td class="obj"><span>${esc(r.obj)}</span></td><td class="num">${valorDe(r)}</td><td class="fec">${fecha(r.inicio)}</td><td class="fec">${fecha(r.fin)}</td><td>${celdaAdi(r)}</td><td>${celdaTie(r)}</td><td><span class="etq">${r.estado}</span></td><td>${botones(r)}</td></tr>`).join('');
    $('#t-tarjetas').innerHTML = v.map((r) => `<li class="tarjeta" style="--c:${GRUPOS[r.grupo].c}"><button type="button" class="t-abrir" data-n="${esc(r.num)}"><span class="t-top"><span>${esc(r.num)}</span><span class="etq">${r.estado}</span></span><span class="t-valor">${valorDe(r)}</span><span class="t-ent">${conDe(r)}</span><span class="t-obj">${esc(r.obj)}</span></button><dl class="t-datos"><div><dt>Inicio</dt><dd>${fecha(r.inicio)}</dd></div><div><dt>Fin</dt><dd>${fecha(r.fin)}</dd></div><div><dt>Adiciones en dinero</dt><dd>${celdaAdi(r)}</dd></div><div><dt>Modif. de tiempo</dt><dd>${celdaTie(r)}</dd></div></dl>${botones(r)}</li>`).join('');
    $('#t-mas').hidden = o.length <= limite;
    $('#t-mas').textContent = `Mostrar más (faltan ${nf.format(o.length - limite)})`;
    document.querySelectorAll('.tabla th[data-sort]').forEach((th) => { if (th.dataset.sort === orden.k) th.setAttribute('aria-sort', orden.dir > 0 ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort'); });
    const so = `${orden.k}:${orden.dir}`;
    if ([...$('#t-orden').options].some((x) => x.value === so)) $('#t-orden').value = so;
  }

  // ---------- Detalle ----------
  let docs = null;
  const cargarDocs = () => (docs ||= fetch('data/documentos.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { docs = null; throw e; }));
  const dlg = $('#detalle');
  function abrir(num) {
    const r = POR.get(num);
    if (!r) return;
    tipNo();
    $('#d-titulo').textContent = `${r.tipo} ${r.num}`;
    const di = (t, v) => `<div><dt>${t}</dt><dd>${v}</dd></div>`;
    $('#d-cuerpo').innerHTML = `<div><div class="d-valor">${valorDe(r)}</div><span class="pill" style="--c:${GRUPOS[r.grupo].c}">${esc(r.cat)}</span></div>
      <p class="d-obj">${esc(r.obj)}</p>
      <dl class="d-grid">${di('Contratista', conDe(r))}${di('De dónde sale el contratista', r.fuente ? FUENTE[r.fuente] : '—')}${di('Estado', r.estado)}${di('Firma', fecha(r.firma))}${di('Inicio', fecha(r.inicio))}${di('Fin', fecha(r.fin))}${di('Adiciones en dinero', esc(txtAdicion(r)))}${di('Modificación de tiempo', esc(txtTiempo(r)))}${di('Publicado en SECOP', fecha(r.pub))}${r.ref ? di('Referencia en SECOP', esc(r.ref)) : ''}</dl>
      ${r.notas.map((n) => `<p class="d-nota">${esc(n)}</p>`).join('')}
      ${r.mods.length ? `<div><h3 class="d-h">Documentos de modificación</h3><ul class="d-docs">${r.mods.map(([n, f, id]) => `<li><a href="${docUrl(id)}" target="_blank" rel="noopener">${esc(n)}<span>${fecha(f)}</span></a></li>`).join('')}</ul></div>` : ''}
      ${botones(r)}
      <div id="d-docs">${r.ndocs ? `<h3 class="d-h">Documentos en SECOP (${r.ndocs})</h3><p class="sub">Cargando…</p>` : '<p class="sub">No hay documentos adjuntos en los datos abiertos.</p>'}</div>`;
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
    dlg.dataset.n = num;
    if (r.ndocs) cargarDocs().then((d) => {
      if (dlg.dataset.n === num) $('#d-docs').innerHTML = `<h3 class="d-h">Documentos en SECOP (${r.ndocs})</h3><ul class="d-docs">${d[num].map(([n, f, id]) => `<li><a href="${docUrl(id)}" target="_blank" rel="noopener">${esc(n)}<span>${fecha(f)}</span></a></li>`).join('')}</ul>`;
    }).catch(() => { if (dlg.dataset.n === num) $('#d-docs').innerHTML = '<p class="sub">No se pudo cargar la lista de documentos. Ábralos desde «Ver en SECOP».</p>'; });
  }

  // ---------- Textos fijos ----------
  function fijos() {
    const g = ROWS.filter((r) => r.cuenta), s = g.filter((r) => !r.con), m = ROWS.filter((r) => r.mods.length), sf = ROWS.filter((r) => !r.inicio || !r.fin);
    $('#corte').textContent = `Datos descargados el ${fecha(D.meta.descargado.slice(0, 10))} · ${nf.format(ROWS.length)} registros de las vigencias 2025 y 2026`;
    $('#v-1').innerHTML = `<b>Contratistas:</b> en ${nf.format(ROWS.filter((r) => r.fuente === 'registro').length)} registros la ILV no puso el contratista ni en SECOP ni en su web: se leyó uno por uno en los PDF adjuntos (registro presupuestal u orden firmada). En ${nf.format(s.length)}, por ${copLargo(suma(s))}, no hay documento que diga quién fue.`;
    $('#v-2').innerHTML = `<b>Adiciones y prórrogas:</b> la ILV no las reporta como dato, solo como archivos. Se leyeron los de los ${nf.format(m.length)} registros que tienen un documento de modificación. Las adiciones no están sumadas en el valor contratado, salvo la de Peldar, que tiene orden propia (OB26000050). Puede haber más sin publicar. «No reporta» no significa que no haya habido adición.`;
    $('#v-3').innerHTML = `<b>Fechas:</b> ${nf.format(sf.length)} registros no tienen fecha de inicio o de fin publicada.`;
    $('#leyenda').innerHTML = GK.map((k) => `<li><i style="background:${GRUPOS[k].c}"></i>${GRUPOS[k].n}</li>`).join('');
    $('#dep-titulo').textContent = `Ver los ${D.excluidos.length} registros excluidos`;
    $('#dep-lista').innerHTML = D.excluidos.map((e) => `<li><span class="dep-mot">${esc(e.motivo)}</span><b>${esc(e.ref)} · ${cop(e.valor)}</b><span>${esc(e.objeto)}</span></li>`).join('');
  }

  // ---------- Pintar ----------
  let actuales = [];
  const graficas = () => { grafGrupos(); grafTiempo(actuales); };
  function render() {
    actuales = filtrar();
    escribirURL(); pintarFiltros(); pintarKPI(actuales); graficas(); grafCategorias(); grafContratistas(); grafAnual(); pintarTabla(actuales);
  }

  // ---------- Eventos ----------
  $('#f-anio').addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) { cambiar({ anio: b.dataset.a }); $(`#f-anio [data-a="${b.dataset.a}"]`).focus(); } });
  for (const k of ['cat', 'con', 'tipo', 'estado', 'mod', 'valor', 'desde', 'hasta']) $(`#f-${k}`).addEventListener('change', (e) => cambiar({ [k]: e.target.value }));
  let espera;
  $('#f-q').addEventListener('input', (e) => { clearTimeout(espera); espera = setTimeout(() => cambiar({ q: e.target.value }), 180); });
  $('#limpiar').addEventListener('click', () => { clearTimeout(espera); $('#f-q').value = ''; cambiar({ ...DEF }); });
  $('#chips').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; if (b.dataset.k === 'q') $('#f-q').value = ''; cambiar({ [b.dataset.k]: '' }); });
  $('#share-list').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) alternar('cat', `g:${b.dataset.g}`); });
  $('#b-cat').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) alternar('cat', b.dataset.v); });
  $('#b-con').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) alternar('con', b.dataset.v); });
  $('#con-mas').addEventListener('click', () => { topCon += 20; grafContratistas(); });
  $('#k-mayor-card').addEventListener('click', () => mayor && abrir(mayor.num));
  $('#k-mer-card').addEventListener('click', () => alternar('cat', 'g:mer'));
  $('#k-adi-card').addEventListener('click', () => alternar('mod', 'si'));
  $('#k-sin-card').addEventListener('click', () => alternar('con', SIN));
  $('#v-mods').addEventListener('click', () => { cambiar({ ...DEF, mod: 'si' }); $('#contratos').scrollIntoView({ block: 'start' }); });
  const clicFila = (e) => { if (e.target.closest('a')) return; const f = e.target.closest('[data-n]'); if (f) abrir(f.dataset.n); };
  $('#t-body').addEventListener('click', clicFila);
  $('#t-tarjetas').addEventListener('click', clicFila);
  $('#t-mas').addEventListener('click', () => { limite += 60; pintarTabla(actuales); });
  $('#t-orden').addEventListener('change', (e) => { const [k, d] = e.target.value.split(':'); orden.k = k; orden.dir = +d; pintarTabla(actuales); });
  document.querySelectorAll('.tabla th[data-sort]').forEach((th) => {
    const f = () => { const k = th.dataset.sort; if (!ORDENES.includes(k)) return; if (orden.k === k) orden.dir *= -1; else { orden.k = k; orden.dir = ['num', 'con', 'estado'].includes(k) ? 1 : -1; } pintarTabla(actuales); };
    th.addEventListener('click', f);
    th.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } });
  });
  $('#d-cerrar').addEventListener('click', () => dlg.close());
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  let anchoPrevio = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== anchoPrevio) { anchoPrevio = innerWidth; requestAnimationFrame(graficas); } });

  // Lo que necesita exportar.js: siempre lo filtrado y en el orden visible
  window.TABLERO = {
    filas: () => ordenar(actuales), activos, suma, cop, copLargo, fecha, txtAdicion, txtTiempo, agrupar, docUrl, valorDe,
    grupo: (r) => GRUPOS[r.grupo].n, fuente: (r) => (r.fuente ? FUENTE[r.fuente] : ''), meta: D.meta, hoy: HOY
  };
  if (['tipo', 'estado', 'mod', 'valor', 'desde', 'hasta'].some((k) => S[k])) $('#mas-filtros').open = true;
  fijos();
  render();
})();
