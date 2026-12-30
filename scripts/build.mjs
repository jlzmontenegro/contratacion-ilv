// Depura data_raw/ y genera docs/data/. Uso: node scripts/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const leer = (f) => JSON.parse(fs.readFileSync(path.join(RAIZ, 'data_raw', f), 'utf8'));
const procesos = leer('procesos.json'), eContratos = leer('contratos.json'), web = leer('web_ilv.json');
const adjuntos = leer('contratistas_adjuntos.json'), registro = leer('contratistas_registro.json'), ajustes = leer('ajustes.json'), meta = leer('meta.json');
const crono = new Map(leer('cronograma.json').map((r) => [r.id_del_proceso, r]));
const docs = new Map();
for (const a of leer('archivos.json')) {
  if (!docs.has(a.proceso)) docs.set(a.proceso, new Map());
  docs.get(a.proceso).set(a.id_documento, { n: a.nombre_archivo.trim(), f: (a.fecha_carga || '').slice(0, 10), id: a.id_documento });
}

// ---------- Utilidades ----------
const plano = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const aviso = (u) => (String(u || '').match(/CO1\.NTC\.\d+/) || [null])[0];
// El cronograma viene en UTC; Colombia es UTC-5 (un fin «04:59» es el día anterior).
const fechaCO = (s) => { if (!s) return null; const d = new Date(`${s.slice(0, 19).replace(' ', 'T')}Z`); return isNaN(d) ? null : new Date(d - 5 * 36e5).toISOString().slice(0, 10); };
const dia = (s) => (s ? s.slice(0, 10) : null);

// Erratas en la referencia que la propia ILV escribió en SECOP (verificadas contra sus adjuntos y su web)
const ERRATAS = { 202500024: '20250024', 2026018: '20260018', OB2500005: 'OB25000005', OS250000165: 'OS25000165', OS000105: 'OS25000105' };
const numero = (ref) => { const n = ref.toUpperCase().replace(/\s+/g, ''); return ERRATAS[n] || n; };
const vigencia = (n) => { const m = n.match(/^(?:O[BPS])?(?:20)?(2\d)\d{4,}/); return m ? 2000 + +m[1] : null; };
const tipoDe = (n) => (n.startsWith('OB') ? 'Orden de compra (OB)' : n.startsWith('OP') ? 'Orden de compra (OP)' : n.startsWith('OS') ? 'Orden de servicio (OS)' : /^\d{8}$/.test(n) && n.startsWith('20') ? 'Contrato' : 'Orden de compra (OB)');

// ---------- Contratistas: un solo nombre por empresa o persona ----------
const ALIAS = [
  [/rapiase?so|rapiaseo/, 'Rapiaseo SAS'], [/^sos (activos|jubilados)/, 'SOS (Servicio Occidental de Salud)'], [/^allianz/, 'Allianz Seguros de Vida SA'],
  [/seguridad napoles/, 'Seguridad Nápoles Ltda.'], [/c ?(&|y) ?o group/, 'C&O Group SAS'], [/alianza t[iy]e?mporal|alianza tyemporal/, 'EST Alianza Temporal'],
  [/mulato/, 'Compañía Artística El Mulato y su Swing Latino'], [/arte y vida/, 'Corporación Cultural Arte y Vida'],
  [/corporacion departamental para la recreacion|recreavalle/, 'Recreavalle'], [/corporacion para la recreacion popular/, 'Corporación para la Recreación Popular'],
  [/omega packing/, 'Omnia Technologies / Omega Packing'], [/^(dodona|dona sas)/, 'Dodona SAS'], [/everest tea?ch/, 'Everest Techpark Latam SAS'],
  [/francisco( javier)? gil/, 'Francisco Javier Gil Gómez'], [/gui.*valderrama/, 'Guiovanni Valderrama Téllez'], [/heriberto valencia/, 'Heriberto Valencia Cárdenas'],
  [/peldar/, 'Cristalería Peldar SA'], [/mas ?eventos/, 'Maseventos SAS'], [/eventiar/, 'Eventiar Agencia SAS'], [/^caracol/, 'Caracol Primera Cadena Radial'],
  [/asociacion colombiana de empresas/, 'Asociación Colombiana de Empresas Licoreras (ACIL)'], [/america de cali/, 'América de Cali SA'],
  [/deportivo cali/, 'Deportivo Cali'], [/alas de liberta/, 'Fundación Alas de Libertad 23'], [/prosperidad y futuro/, 'Fundación Prosperidad y Futuro del Pacífico'],
  [/martinee?lli/, 'Eugenio David Martinelli'], [/^irley/, 'Irley Andrea Rivera López'], [/luvaga/, 'Luvaga SAS'], [/quimpac/, 'Quimpac de Colombia SA'], [/transportes especiales a/, 'Transportes Especiales A&S SAS'],
  [/nelson( david)? correa/, 'Nelson David Correa Quintero'], [/digital advertisement/, 'Digital Advertisement Group SAS'], [/^quack/, 'Quack de Colombia SAS'],
  [/estado,? vida y previsora/, 'UT Estado Vida y Previsora'], [/ruesa/, 'Comercializadora Ruesa SAS'], [/^guala/, 'Guala Closures de Colombia Ltda'], [/^lucta/, 'Lucta Grancolombiana SAS'], [/truher/, 'Plásticos Truher SA'], [/^jowat/, 'Jowat Andina SAS'],
  [/^tapas (de )?las americas/, 'Tapas de las Américas SAS'], [/^control y automatizacion/, 'Control y Automatización Virtual SAS'], [/^liberty networks/, 'Liberty Networks de Colombia SAS'],
  [/^empresas municipales/, 'Empresas Municipales de Cali (Emcali)'], [/^(claro|comcel)/, 'Comcel (Claro)'], [/^laboratorios? (de metrologia )?sigma/, 'Laboratorios de Metrología Sigma'],
  [/^asdeoccidente|^asociacion de criadores de caballos/, 'Asociación de Criadores de Caballos de Paso y Fomento Equino del Occidente'], [/^soluciones kazak/, 'Soluciones Kazak SAS'], [/^dispapeles/, 'Dispapeles SAS'], [/^orca it/, 'Orca IT SAS'], [/cartones america/, 'Cartones América SA'], [/^cadena/, 'Cadena SA'],
  [/^cav service/, 'CAV Service División SAS'], [/^afv/, 'AFV Grupo Empresarial SAS'], [/^arecol/, 'Arecol SAS'], [/imaginarte/, 'Imaginarte Marketing SAS'],
  [/inside media/, 'Inside Media SAS'], [/people pass/, 'People Pass SAS'], [/fundacion delirio/, 'Fundación Delirio'], [/fundacion atenea/, 'Fundación Atenea'],
  [/ensalsate/, 'Fundación Ensálsate'], [/jf asociados/, 'Agencia de Aduanas JF Asociados SAS'], [/gcq/, 'GCQ Enterprises SAS'], [/clip tecnologia/, 'Clip Tecnología SAS'],
  [/julio y luis/, 'Julio y Luis SAS'], [/modulor/, 'Modulor Compañía SAS'], [/^ernst/, 'Ernst & Young SAS'], [/^cedelec/, 'Cedelec'], [/ambiocom/, 'Ambiocom'], [/postobon/, 'Postobón SA'],
  [/olimpica/, 'Organización Radial Olímpica'], [/quetama/, 'Liceth Vanessa Quetama'], [/luz piedad/, 'Luz Piedad Jaramillo Perea'], [/gonzalo manrique/, 'Gonzalo Manrique Zuluaga'],
  [/ossa jaramillo/, 'Juan David Ossa Jaramillo'], [/sarmiento producciones/, 'Sarmiento Producciones SAS'], [/^prensa y entretenim/, 'Prensa y Entretenimiento'],
  [/entretenimiento y distribuciones$|entretenimiento y distribuciones sas/, 'Entretenimiento y Distribuciones SAS'], [/^oga/, 'OGA Movimiento Consciente y Bienestar'],
  [/^wm impresores/, 'WM Impresores SA'], [/^aviatur|viajes y turismo aviatur/, 'Aviatur SAS'], [/totaal/, 'Totaal Marketing Distributie'], [/l y l producc/, 'L y L Producciones SAS']
];
const SIGLAS = /^(SAS|SA|UT|GCQ|FA|HSST|SM|MCT|JR|IT|WM|II|ILV|MGB|IBO|US|CORP|BKF|PPAG|ABC|CH-OB|EME|BBVA)$/;
const MENORES = /^(de|del|la|las|los|el|y|e|en|para|a|al)$/i;
function nombrar(s) {
  if (!s) return null;
  const limpio = s.replace(/\s+/g, ' ').trim();
  const p = plano(limpio).toLowerCase().replace(/\./g, '');
  if (/^(crp|no defini)/.test(p)) return null; // «CRP» no es un contratista: es el nombre de otro documento
  for (const [re, n] of ALIAS) if (re.test(p)) return n;
  let t = limpio.replace(/S\.\s?A\.\s?S\.?/gi, 'SAS').replace(/S[.,]\s?A\.?(?=\s|$)/g, 'SA').replace(/\bS A$/, 'SA').replace(/\bSA[sS]\b/g, 'SAS').replace(/[.,]$/, '');
  if (t === t.toUpperCase()) t = t.split(' ').map((w, i) => (SIGLAS.test(w) ? w : i && MENORES.test(w) ? w.toLowerCase() : w.charAt(0) + w.slice(1).toLowerCase())).join(' ');
  return t;
}

// ---------- En qué se gasta: primera regla que coincide ----------
const REGLAS = [
  ['Asesorías, jurídica y auditoría', 'adm', /^representar|mandatario judicial|apoderado judicial|estudios electricos/],
  ['Vigilancia, aseo y alimentación', 'adm', /compra de jabon/],
  ['Crédito de tesorería', 'fin', /emprestito|credito de tesoreria/],
  ['Distribución y venta (sin cuantía)', 'fin', /comprar y vender de manera exclusiva|compra, importacion, distribucion|vender, distribuir y comercializar|contratar la distribucion, comercializacion/],
  ['Alcohol para reventa a otras licoreras', 'fla', /alcohol.*(venta a la|venta o\/d|fabrica de licores)/],
  ['Alcohol para producción propia', 'ins', /alcohol (puro|potable|de cana|extra|etilico)/],
  ['Maquinaria y equipos de planta', 'pla', /despaletiz|monoblock/],
  ['Seguros', 'adm', /programa de seguros|polizas? de seguro|corredor.*seguros|intermediario de seguros/],
  ['Mantenimiento y repuestos', 'pla', /mantenimiento|repuestos|calibracion|cadenas? tabletop|luminarias|obras de|montacargas|demarcacion|recarga de extintores/, /software|jd ?edwards|jde|oracle|\bfactura(s|cion)? electronicas?|facturacion|\bnomina\b|orfeo|zimbra|servidor de dominio|\bdominio?\b|hosting|telefon|avaya|impresor|\bups\b|cctv|zonas verdes|\bibm\b|isolucion|aplicativo|combustible|patrocinio/],
  ['Tecnología y comunicaciones', 'adm', /software|jd ?edwards|jde|oracle|\bfactura(s|cion)? electronicas?|facturacion|\bnomina\b|orfeo|zimbra|\bdominio?\b|hosting|telefon|avaya|\bups\b|cctv|\bibm\b|isoluci|aplicativo|\binternet\b|ciberseguridad|backup|informatic|pagina web|pag\. web|conmutador|celulares|llamadas|firma electronica|helppeople|bases de datos|\bservidor\b|toners?|impresoras|licencia/, /tintas?.*(lotes|cajas)|impresora de (lotes|cajas)|solvente/],
  ['Envases y tapas', 'ins', /envases? (de|375|pet)|\btapas?\b|botellas? (de vidrio|pet)|botellas pet/, /recuperacion de envases|limpieza de envase|patrocinio/],
  ['Etiquetas, cajas y empaques', 'ins', /etiquetas|c\/etiqueta|contraetiquetas|stretch|cajas? (corrugad|agte|ron)|estuches|empaques? (de|para)|hotmelt|adhesivo|pegante|artemelt?|bolsas/, /recuperacion de|etiquetadora|patrocinio/],
  ['Publicidad, medios y marca', 'mer', /publicidad|publicitari|publisi|vallas|agencia de medios|marketing|mensajes|mensjes|pauta|influenciador|nuevas marcas|elementos promocionales|material pop|investigacion de mercado|estudio de mercado|trasmision|transmision|espacios digitales|exhibicion/, /patrocinio y fortalecimiento/],
  ['Patrocinios y eventos', 'mer', /patrocin|marca e imagen|evento|fiesta|feria|festival|concierto|carnaval|cabalgata|artist|artista|concurso|activacion|imagen, publicitar|promocionar y rotar|viejoteca|espectaculo|rotar los productos|agotamiento|romeria|desfile|celebra|presentacion de|orquesta|musica|torneo|reinado|encuentro|copa |deportivo cali|america de cali/, /vacaciones recreativas|trabajadores|imposicion de medallas|edictos/],
  ['Salud y bienestar laboral', 'adm', /salud|medic|fisioterap|psicolog|lentes y monturas|dotacion|bonos|zapatos|uniformes|proteccion personal|trabajadores|dia internacional de la mujer|retiro laboral|deportiv|bienestar|vacaciones recreativas|tarjetas premio|tarjetas de regalo|botones|medallas|audiometr|botiquin|hijos menores|actividades fisicas/, /servicio de transporte para el personal|alimentos|valoracion actuarial/],
  ['Vigilancia, aseo y alimentación', 'adm', /vigilancia privada|\baseo\b|cafeteria|alimentos|cafe\b|cafe,|botellones|plagas|zonas verdes|residuos|jabon|menaje|elementos medicos|agua cristal/],
  ['Transporte, aduanas y logística', 'adm', /transporte|agente de carga|aduan|combustible|mensajeria|camioneta|vehiculo|tiquetes|pasajes/, /cintas/],
  ['Insumos de producción', 'ins', /filtro|filtrante|esencia|anis|aroma|insumos para planta|hipoclorito|cloro|hidrogeno|carbon activado|tinta|solvente|azucar|colorante|reactivo|sellos de seguridad|fragancia|glicerina|sabor|caramelo|materia prima|recuperacion de envases|laboratorio/, /acreditacion|auditoria|evaluacion/],
  ['Asesorías, jurídica y auditoría', 'adm', /asesor|consultor|auditor|judicial|juridic|revisor|actuarial|apoderado|representar|procesos judiciales|proceso arbitral|estudios|diseno|avalu|archivist|acreditacion|evaluacion|edictos|vigilancia, de los proce|vigilancia de los proce|consultas/],
  ['Personal y apoyo administrativo', 'adm', /servicios temporales|personal en mision|apoyo (en|a la)|talento humano/],
  ['Dotación de oficinas y equipos', 'adm', /papeleria|muebles|mobiliario|puestos de trabajo|aires? acondicionado|senaliza|avisos|electrodomest/]
];
const PREVIAS = [['Maquinaria y equipos de planta', 'pla', /compra.*(bomba|compresor|tanque|banda transportadora|equipo de laboratorio)/]];
function clasificar(txt) {
  const t = plano(txt).toLowerCase().replace(/\s+/g, ' ');
  for (const [c, g, si, no] of [...REGLAS, ...PREVIAS]) if (si.test(t) && !(no && no.test(t))) return [c, g];
  return ['Otros', 'adm'];
}

// ---------- 1. Unificar registros ----------
const excluidos = [];
const excluir = (r, motivo) => excluidos.push({ ref: r.referencia_del_proceso, objeto: r.descripci_n_del_procedimiento.slice(0, 160), valor: Math.round(+r.precio_base), motivo, url: r.url });
const webPorNum = new Map(web.contratos.map((w) => [w.numero, w]));
const eReciente = eContratos.filter((c) => /^202[56]\d{4}$/.test(c.referencia_del_contrato));
const eProceso = new Set(eReciente.map((c) => c.proceso_de_compra)), eNum = new Set(eReciente.map((c) => c.referencia_del_contrato));
const urlDe = (r) => { const n = aviso(r?.url); return n ? `https://community.secop.gov.co/Public/Tendering/OpportunityDetail/Index?noticeUID=${n}&isFromPublicArea=True&isModal=False` : null; };

const filas = [];
for (const c of eReciente) {
  const p = procesos.find((r) => r.id_del_portafolio === c.proceso_de_compra);
  filas.push({
    num: c.referencia_del_contrato, proceso: p, refProceso: p.referencia_del_proceso, objeto: c.objeto_del_contrato || p.descripci_n_del_procedimiento, valor: Math.round(+c.valor_del_contrato),
    firma: dia(c.fecha_de_firma), inicio: dia(c.fecha_de_inicio_del_contrato), fin: dia(c.fecha_de_fin_del_contrato), con: nombrar(c.proveedor_adjudicado), fuente: 'secop', dias: +c.dias_adicionados || 0, electronico: true
  });
}
for (const p of procesos) {
  if (eProceso.has(p.id_del_portafolio)) continue; // la invitación ya está representada por su contrato numerado
  const pub = (p.fecha_de_publicacion_del || '').slice(0, 4), num = numero(p.referencia_del_proceso), vig = vigencia(num);
  const enPeriodo = vig ? vig >= 2025 && vig <= 2026 : pub >= '2025';
  if (!enPeriodo) { if (pub >= '2025') excluir(p, `Es de la vigencia ${vig}, aunque se publicó en ${pub}`); continue; }
  if (/cancelado/i.test(p.estado_del_procedimiento)) { excluir(p, eNum.has(num) ? 'Proceso cancelado; el contrato vigente se tomó del contrato electrónico' : 'Proceso cancelado'); continue; }
  if (/borrador/i.test(p.estado_del_procedimiento)) { excluir(p, 'Borrador nunca publicado (su contrato quedó como 20250067)'); continue; }
  if (/^ILV/.test(num)) { excluir(p, 'Invitación abierta sin contrato registrado'); continue; }
  const k = crono.get(p.id_del_proceso) || {}, w = webPorNum.get(num);
  const deSecop = nombrar(p.nombre_del_proveedor), deWeb = nombrar(w?.contratista), deReg = nombrar(registro[num]), deAdj = nombrar(adjuntos[num]);
  const obj = [p.descripci_n_del_procedimiento, w?.objeto, p.nombre_del_procedimiento].find((o) => o && !/^(no definido|[\d.\s]+)$/i.test(o.trim()));
  filas.push({
    num, proceso: p, refProceso: p.referencia_del_proceso, objeto: obj, valor: Math.round(+p.precio_base),
    firma: fechaCO(k.fecha_de_firma_del_contrato), inicio: fechaCO(k.fecha_de_inicio_de_ejecuci), fin: fechaCO(k.plazo_de_ejecuci_n_del),
    con: deSecop || deWeb || deReg || deAdj, fuente: deSecop ? 'secop' : deWeb ? 'web' : deReg ? 'registro' : deAdj ? 'adjunto' : null, dias: null, electronico: false
  });
}

// ---------- 2. Enriquecer ----------
const PARTES = { OB26000050: ['OB26000026', 'Es la adición del 50 % a la compra de envases a Peldar (OB26000026, contrato 20260023), según la modificación n.º 1.'], OP26000001: ['OP25000089', 'Segunda parte (60 %) de la compra de maquinaria a UT Dodoline con vigencia futura 2025–2026. La primera (40 %) es OP25000089. Se suman: no son un duplicado.'], OP25000089: ['OP26000001', 'Primera parte (40 %) de la compra de maquinaria a UT Dodoline con vigencia futura 2025–2026. La segunda (60 %) es OP26000001. Se suman: no son un duplicado.'] };
const MODIF = /modi?[dfo]|otro ?s[ií]|pr[oó]rroga|adici[oó]n/i, SOPORTE = /p[oó]liza|^crp/i; // la ILV escribe MODIF, MODF, MODIDFICACION, MODIOFICACION…
const documentos = {};
const contratos = filas.map((f) => {
  const vig = vigencia(f.num) || +f.proceso.fecha_de_publicacion_del.slice(0, 4);
  const lista = [...(docs.get(f.proceso.id_del_portafolio)?.values() || [])].sort((a, b) => a.f.localeCompare(b.f) || a.n.localeCompare(b.n));
  const mods = lista.filter((d) => MODIF.test(d.n) && !SOPORTE.test(d.n));
  let [cat, grupo] = clasificar(`${f.objeto} ${f.proceso.nombre_del_procedimiento}`);
  const aj = ajustes[f.num] || {};
  const notas = [];
  if (PARTES[f.num]) notas.push(PARTES[f.num][1]);
  if (aj.nota) notas.push(aj.nota);
  if (aj.sinMods) mods.length = 0; // el adjunto es de otro contrato
  if (f.valor < 1000 && cat !== 'Distribución y venta (sin cuantía)') notas.push('La ILV registró un valor simbólico en SECOP.');
  if (!urlDe(f.proceso)) notas.push('datos.gov.co no trae el enlace de este proceso; búsquelo en SECOP II por su número.');
  if (cat === 'Crédito de tesorería') notas.push('Es un préstamo que recibe la ILV, no un gasto: no se suma en los totales.');
  let { firma, inicio, fin } = f;
  if (aj.inicio) inicio = aj.inicio;
  if (aj.fin) fin = aj.fin;
  if (inicio && fin && fin < inicio) notas.push(`SECOP reporta fechas inconsistentes: inicio ${inicio} y fin ${fin}.`);
  if (firma && +firma.slice(0, 4) < vig - 1) firma = null;
  if (firma && firma.slice(0, 4) !== String(vig)) notas.push(`SECOP reporta firma en ${firma.slice(0, 4)}, distinta de la vigencia del número (${vig}).`);
  if (lista.length) documentos[f.num] = lista.map((d) => [d.n, d.f, d.id]);
  const hay = (re) => lista.some((d) => re.test(d.n));
  return {
    num: f.num, ref: f.refProceso !== f.num ? f.refProceso : undefined, vig, tipo: tipoDe(f.num), obj: f.objeto.replace(/\s+/g, ' ').trim(),
    con: nombrar(aj.contratista) || f.con, fuente: aj.contratista ? 'manual' : f.fuente, valor: f.valor, firma, inicio, fin, pub: dia(f.proceso.fecha_de_publicacion_del),
    cat, grupo, cuenta: grupo !== 'fin',
    adicion: aj.adicion ?? null, esAdicionDe: f.num === 'OB26000050' ? 'OB26000026' : undefined,
    dias: aj.dias ?? f.dias, mods: mods.map((d) => [d.n, d.f, d.id]),
    cierre: hay(/liquidaci/i) ? 'Liquidado' : hay(/termina(ci|nci)/i) ? 'Terminado' : null,
    pdf: (lista.find((d) => /^contrato.*\.pdf$/i.test(d.n)) || lista.find((d) => /^o[bps] ?\d{8}(_\d+)?( ?firmas?)?\s*\.pdf$|^orden de (compra|servicio)/i.test(d.n)))?.id || null,
    url: urlDe(f.proceso), ndocs: lista.length, notas
  };
}).sort((a, b) => b.valor - a.valor);

// ---------- 3. Controles: si algo no cuadra, no se publica ----------
const SIN_ENLACE = new Set(['OS26000087']); // datos.gov.co no trae el enlace de este proceso
const fallas = [];
const nums = new Set();
for (const c of contratos) {
  if (nums.has(c.num)) fallas.push(`Número repetido: ${c.num}`);
  nums.add(c.num);
  if (!(c.valor >= 0)) fallas.push(`Valor inválido: ${c.num}`);
  if (!c.url && !SIN_ENLACE.has(c.num)) fallas.push(`Sin enlace: ${c.num}`);
}
const faltan = web.contratos.filter((w) => !nums.has(w.numero));
const esperados = new Set(['20250060']); // la web lo lista con ese número; en SECOP es 20250067
for (const k of [...Object.keys(ajustes), ...Object.keys(registro)]) if (!k.startsWith('_') && !nums.has(k)) fallas.push(`Dato leído de un PDF sin registro: ${k}`);
for (const w of faltan) if (!esperados.has(w.numero)) fallas.push(`Está en la web de la ILV y no en el tablero: ${w.numero} ${w.contratista}`);
if (fallas.length) { console.error(fallas.join('\n')); process.exit(1); }

const salida = { meta: { descargado: meta.descargado, procesosIlv: procesos.length, web: web.contratos.length, fuentesWeb: web.fuentes }, contratos, excluidos };
fs.mkdirSync(path.join(RAIZ, 'docs/data'), { recursive: true });
fs.writeFileSync(path.join(RAIZ, 'docs/data/datos.js'), `window.DATOS=${JSON.stringify(salida)};`);
fs.writeFileSync(path.join(RAIZ, 'docs/data/contratos.json'), JSON.stringify(salida, null, 1));
fs.writeFileSync(path.join(RAIZ, 'docs/data/documentos.json'), JSON.stringify(documentos));
const M = (a) => (a.reduce((s, c) => s + c.valor, 0) / 1e6).toFixed(0);
console.log(`${contratos.length} registros · cuentan ${contratos.filter((c) => c.cuenta).length} por $${M(contratos.filter((c) => c.cuenta))} M · excluidos ${excluidos.length}`);
