// Descarga de datos.gov.co todo lo que la ILV publica en SECOP II. Uso: node scripts/fetch.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(RAIZ, 'data_raw');
const API = 'https://www.datos.gov.co/resource/';
const NIT = '890399012';
const LIMITE = 50000;

async function pedir(ds, params) {
  const u = new URL(`${API}${ds}.json`);
  for (const [k, v] of Object.entries({ $limit: LIMITE, ...params })) u.searchParams.set(k, v);
  for (let intento = 1; ; intento++) {
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(50000) });
      if (!r.ok) throw new Error(`${ds}: HTTP ${r.status}`);
      const j = await r.json();
      if (!Array.isArray(j)) throw new Error(`${ds}: respuesta inesperada`);
      if (j.length >= LIMITE) throw new Error(`${ds}: se alcanzó el límite, faltarían filas`);
      return j;
    } catch (e) {
      if (intento >= 3) throw e;
      await new Promise((ok) => setTimeout(ok, 1500 * intento));
    }
  }
}
const elegir = (o, ks) => Object.fromEntries(ks.filter((k) => o[k] != null).map((k) => [k, o[k]]));
const guardar = (n, d) => { fs.writeFileSync(path.join(RAW, n), JSON.stringify(d)); console.log(n.padEnd(20), d.length); };

const [procesos, contratos, a25, a26] = await Promise.all([
  pedir('p6dx-8zbt', { nit_entidad: NIT }),
  pedir('jbjy-vk9h', { nit_entidad: NIT }),
  pedir('h4m3-b4e2', { nit_entidad: NIT }),
  pedir('dmgg-8hin', { nit_entidad: NIT })
]);
const anterior = path.join(RAW, 'procesos.json');
if (fs.existsSync(anterior)) {
  const antes = JSON.parse(fs.readFileSync(anterior)).length;
  if (procesos.length < antes * 0.95) throw new Error(`Llegaron ${procesos.length} procesos y antes había ${antes}: se conserva lo anterior.`);
}

// El cronograma (firma, inicio y fin de ejecución) no trae NIT: se pide por identificador de proceso.
const ids = procesos.map((r) => r.id_del_proceso);
const lotes = Array.from({ length: Math.ceil(ids.length / 110) }, (_, i) => ids.slice(i * 110, i * 110 + 110));
const cronograma = (await Promise.all(lotes.map((l) => pedir('f3ev-294c', { $where: `id_del_proceso in(${l.map((x) => `'${x}'`).join(',')})` })))).flat();

guardar('procesos.json', procesos.map((r) => ({ ...elegir(r, ['id_del_proceso', 'referencia_del_proceso', 'id_del_portafolio', 'nombre_del_procedimiento', 'descripci_n_del_procedimiento', 'fecha_de_publicacion_del', 'precio_base', 'modalidad_de_contratacion', 'duracion', 'unidad_de_duracion', 'estado_del_procedimiento', 'nombre_del_proveedor', 'tipo_de_contrato']), url: r.urlproceso?.url || null })));
// Sin documentos de identidad ni datos personales de los representantes legales.
guardar('contratos.json', contratos.map((r) => elegir(r, ['proceso_de_compra', 'id_contrato', 'referencia_del_contrato', 'estado_contrato', 'fecha_de_firma', 'fecha_de_inicio_del_contrato', 'fecha_de_fin_del_contrato', 'proveedor_adjudicado', 'valor_del_contrato', 'dias_adicionados', 'objeto_del_contrato'])));
guardar('cronograma.json', cronograma.map((r) => elegir(r, ['id_del_proceso', 'fecha_de_firma_del_contrato', 'fecha_de_inicio_de_ejecuci', 'plazo_de_ejecuci_n_del'])));
guardar('archivos.json', [...a25, ...a26].map((r) => elegir(r, ['id_documento', 'proceso', 'nombre_archivo', 'fecha_carga'])));
fs.writeFileSync(path.join(RAW, 'meta.json'), JSON.stringify({ descargado: new Date().toISOString() }));
