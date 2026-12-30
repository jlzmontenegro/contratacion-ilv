/* Descarga en Excel y PDF de lo que esté filtrado. Las librerías se cargan solo al pulsar el botón. */
(() => {
  'use strict';
  const T = window.TABLERO;
  if (!T) return;
  const $ = (s) => document.querySelector(s);
  const cargadas = {};
  const cargar = (src) => (cargadas[src] ||= new Promise((ok, mal) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok;
    s.onerror = () => { delete cargadas[src]; mal(new Error(`No se pudo cargar ${src}`)); };
    document.head.appendChild(s);
  }));
  const nombre = (ext) => `contratacion-ilv_${T.hoy}.${ext}`;
  const filtros = () => T.activos().map(([, l, v]) => `${l}: ${v}`).join(' · ') || 'Ninguno (todos los registros 2025–2026)';
  const NOTA = '«No reporta» no significa que no haya habido adición: la ILV no publica ese dato y hay que leer los documentos del contrato en SECOP.';
  function bajar(blob, n) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = n;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }

  async function excel(filas) {
    await cargar('vendor/exceljs.min.js');
    const wb = new ExcelJS.Workbook();
    const AZUL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1757AC' } }, PESOS = '"$"#,##0', DIA = 'dd/mm/yyyy';
    const dia = (s) => (s ? new Date(`${s}T00:00:00Z`) : null);
    const cabecera = (f) => { f.height = 32; f.eachCell((c) => { c.fill = AZUL; c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.alignment = { vertical: 'middle', wrapText: true }; }); };

    const h = wb.addWorksheet('Contratos', { views: [{ state: 'frozen', xSplit: 1, ySplit: 5 }] });
    h.columns = [15, 22, 34, 60, 19, 13, 13, 13, 24, 24, 20, 32, 28, 30, 18, 18].map((width) => ({ width }));
    h.getCell('A1').value = 'Contratación de la Industria de Licores del Valle';
    h.getCell('A1').font = { bold: true, size: 14 };
    h.getCell('A2').value = `Filtros: ${filtros()}`;
    h.getCell('A3').value = `${filas.length} registros · suma ${T.cop(T.suma(filas))} · datos descargados el ${T.fecha(T.meta.descargado.slice(0, 10))} · ${NOTA}`;
    const cab = h.getRow(5);
    cab.values = ['N.º contrato', 'Tipo', 'Contratista', 'Objeto', 'Valor', 'Firma', 'Inicio', 'Fin', 'Adiciones en dinero', 'Modificación de tiempo', 'Estado', 'Categoría', 'Grupo de gasto', 'Fuente del contratista', '¿Suma en el total?', 'Enlace'];
    cabecera(cab);
    for (const r of filas) {
      const f = h.addRow([r.num, r.tipo, r.con || 'No visible en datos abiertos', r.obj, r.valor, dia(r.firma), dia(r.inicio), dia(r.fin), r.adicion > 0 ? r.adicion : T.txtAdicion(r), r.dias > 0 ? r.dias : T.txtTiempo(r), r.estado, r.cat, T.grupo(r), T.fuente(r), r.cuenta ? 'Sí' : 'No', r.url ? { text: 'Ver en SECOP', hyperlink: r.url } : 'Sin enlace']);
      f.alignment = { vertical: 'top', wrapText: true };
      f.getCell(5).numFmt = PESOS;
      if (r.adicion > 0) f.getCell(9).numFmt = PESOS;
      for (const c of [6, 7, 8]) f.getCell(c).numFmt = DIA;
      if (r.url) f.getCell(16).font = { color: { argb: 'FF1B64BE' }, underline: true };
    }
    h.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5 + filas.length, column: 16 } };

    const gasto = filas.filter((r) => r.cuenta), total = T.suma(gasto) || 1;
    for (const [t, tit, f] of [['Por categoría', 'Categoría', (r) => r.cat], ['Por contratista', 'Contratista', (r) => r.con || 'Sin contratista visible']]) {
      const w = wb.addWorksheet(t, { views: [{ state: 'frozen', ySplit: 1 }] });
      w.columns = [{ width: 48 }, { width: 12 }, { width: 22 }, { width: 14 }];
      w.getRow(1).values = [tit, 'Registros', 'Valor', '% del total'];
      cabecera(w.getRow(1));
      for (const o of T.agrupar(gasto, f)) { const x = w.addRow([o.k, o.n, o.v, o.v / total]); x.getCell(3).numFmt = PESOS; x.getCell(4).numFmt = '0.0%'; }
    }
    bajar(new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nombre('xlsx'));
  }

  async function pdf(filas) {
    await cargar('vendor/jspdf.umd.min.js');
    await cargar('vendor/jspdf.plugin.autotable.min.js');
    const doc = new window.jspdf.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
    // Las fuentes estándar del PDF solo traen caracteres latinos
    const L = (s) => String(s ?? '').replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, '...').replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
    const M = 10, W = 297 - 2 * M, AZUL = [23, 87, 172], gasto = filas.filter((r) => r.cuenta), total = T.suma(gasto);
    doc.setFillColor(14, 61, 126); doc.rect(0, 0, 297, 24, 'F');
    doc.setTextColor(255); doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
    doc.text('Contratación de la Industria de Licores del Valle', M, 11);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    doc.text(L(`Datos descargados el ${T.fecha(T.meta.descargado.slice(0, 10))} · SECOP II, datos.gov.co y web de la ILV`), M, 18);
    doc.setTextColor(25); doc.setFontSize(9);
    let y = 31;
    const parrafo = (t) => { const l = doc.splitTextToSize(L(t), W); doc.text(l, M, y); y += l.length * 4.2 + 1.5; };
    doc.setFont('helvetica', 'bold');
    parrafo(`${filas.length} registros · ${T.cop(total)}`);
    doc.setFont('helvetica', 'normal');
    parrafo(`Filtros: ${filtros()}`);
    parrafo(NOTA);
    const base = { margin: { left: M, right: M, top: 12, bottom: 14 }, styles: { fontSize: 7, cellPadding: 1.4, overflow: 'linebreak', valign: 'top', lineColor: 225, lineWidth: 0.1 }, headStyles: { fillColor: AZUL, textColor: 255, fontStyle: 'bold' }, alternateRowStyles: { fillColor: [246, 248, 252] } };
    if (gasto.length) {
      doc.autoTable({ ...base, startY: y + 1, head: [['Categoría', 'Registros', 'Valor', '% del total']], body: T.agrupar(gasto, (r) => r.cat).map((o) => [L(o.k), o.n, T.cop(o.v), `${(total ? (o.v / total) * 100 : 0).toFixed(1).replace('.', ',')} %`]), tableWidth: 150, columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } } });
      y = doc.lastAutoTable.finalY + 5;
    }
    doc.autoTable({
      ...base, startY: y, rowPageBreak: 'avoid',
      head: [['N.º', 'Contratista', 'Objeto', 'Valor', 'Inicio', 'Fin', 'Adiciones en dinero', 'Modif. de tiempo', 'Estado', 'Contrato']],
      body: filas.map((r) => [r.num, L(r.con || 'No visible en datos abiertos'), L(r.obj.length > 260 ? `${r.obj.slice(0, 260)}...` : r.obj), T.valorDe(r), T.fecha(r.inicio).replace('—', '-'), T.fecha(r.fin).replace('—', '-'), L(T.txtAdicion(r)), L(T.txtTiempo(r)), r.estado, r.url ? 'Ver en SECOP' : 'Sin enlace']),
      columnStyles: { 0: { cellWidth: 19 }, 1: { cellWidth: 38 }, 2: { cellWidth: 'auto' }, 3: { cellWidth: 26, halign: 'right' }, 4: { cellWidth: 18 }, 5: { cellWidth: 18 }, 6: { cellWidth: 25 }, 7: { cellWidth: 24 }, 8: { cellWidth: 19 }, 9: { cellWidth: 19 } },
      didParseCell: (d) => { if (d.section === 'body' && d.column.index === 9 && filas[d.row.index].url) d.cell.styles.textColor = [27, 100, 190]; },
      didDrawCell: (d) => { if (d.section === 'body' && d.column.index === 9 && filas[d.row.index].url) doc.link(d.cell.x, d.cell.y, d.cell.width, d.cell.height, { url: filas[d.row.index].url }); }
    });
    const n = doc.getNumberOfPages();
    doc.setFontSize(7.5); doc.setTextColor(110);
    for (let i = 1; i <= n; i++) { doc.setPage(i); doc.text(`Página ${i} de ${n}`, 297 - M, 204, { align: 'right' }); doc.text('Sitio informativo no oficial. Valor contratado, no pagado.', M, 204); }
    bajar(doc.output('blob'), nombre('pdf'));
  }

  const est = $('#exp-estado');
  for (const [id, f, q] of [['#exp-excel', excel, 'Excel'], ['#exp-pdf', pdf, 'PDF']]) {
    const b = $(id);
    b.addEventListener('click', async () => {
      const filas = T.filas();
      if (!filas.length) { est.textContent = 'No hay nada que descargar con estos filtros.'; return; }
      b.disabled = true; est.textContent = `Preparando el ${q} con ${filas.length} registros…`;
      await new Promise((ok) => setTimeout(ok, 30));
      try { await f(filas); est.textContent = `Listo: ${q} con ${filas.length} registros, según los filtros activos.`; }
      catch (e) { console.error(e); est.textContent = `No se pudo generar el ${q}. Revise la conexión e intente de nuevo.`; }
      b.disabled = false;
    });
  }
})();
