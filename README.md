# Contratación de la Industria de Licores del Valle · 2025–2026

Tablero ciudadano para analizar en qué gasta la plata la Industria de Licores del Valle (ILV, NIT 890.399.012): contratos, órdenes de compra y órdenes de servicio de las vigencias 2025 y 2026.

**Sitio:** https://jlzmontenegro.github.io/contratacion-ilv/

Los filtros quedan en la dirección de la página, así que una consulta se comparte copiando el enlace. El Excel y el PDF descargan solo lo filtrado.

## Fuentes

| Fuente | Qué aporta |
|---|---|
| [SECOP II – Procesos](https://www.datos.gov.co/d/p6dx-8zbt) | Lista completa, objeto y valor publicado |
| [SECOP II – Contratos Electrónicos](https://www.datos.gov.co/d/jbjy-vk9h) | Los 13 contratos electrónicos del periodo |
| [SECOP II – Fechas Cronograma](https://www.datos.gov.co/d/f3ev-294c) | Firma, inicio y fin de ejecución |
| Archivos Descarga [2025](https://www.datos.gov.co/d/h4m3-b4e2) y [2026](https://www.datos.gov.co/d/dmgg-8hin) | Documentos adjuntos: modificaciones, actas y contratos en PDF |
| Web de la ILV: [2025](https://ilvalle.com.co/wp-content/uploads/2026/07/CONTRATOS-2025.pdf) y [ene–jun 2026](https://ilvalle.com.co/wp-content/uploads/2026/08/CONTRATOS-ENERO-A-JUNIO-DE-2026.pdf) | Contratista de cada contrato numerado |

## Límites que conviene conocer

- **Adiciones y prórrogas:** la ILV no las publica como dato, solo como archivos adjuntos. Se leyeron los PDF de modificación encontrados y no se suman al valor contratado, salvo la de Peldar, que tiene orden propia. «No reporta» no significa que no existan.
- **Contratista:** 291 órdenes, casi todas de 2025, no lo traían en datos abiertos ni en la web; se leyó en el registro presupuestal o en la orden firmada. Faltan 3: OB25000013, OS25000147 y OS26000071.
- **Valor:** es lo contratado o publicado, no lo pagado.
- **Compra a UT Dodoline (OP25000089 + OP26000001):** la relación entre esas dos órdenes se dedujo de los nombres de los adjuntos y de los valores.
- El crédito de tesorería y los contratos de distribución (sin cuantía) aparecen en la tabla, pero no suman.

Los registros excluidos y su motivo están en el sitio y en `docs/data/contratos.json`.

## Actualizar

Requiere Node.js 18 o superior, sin dependencias.

```bash
node scripts/fetch.mjs   # descarga de datos.gov.co a data_raw/
node scripts/build.mjs   # depura, valida y genera docs/data/
node scripts/serve.js    # vista local en http://localhost:8080
```

- `data_raw/ajustes.json`: datos leídos a mano en los PDF de SECOP de modificación (fechas, adición, prórroga y notas). Tienen prioridad sobre los demás.
- `data_raw/contratistas_registro.json`: contratistas leídos en los registros presupuestales y órdenes firmadas.
- `data_raw/web_ilv.json`: relación de contratos de la web de la ILV, extraída de sus dos PDF.
- `data_raw/contratistas_adjuntos.json`: contratistas leídos del nombre de los adjuntos.

Librerías incluidas en `docs/vendor`: ExcelJS 4.4.0, jsPDF 2.5.2 y jsPDF-AutoTable 3.8.4 (licencia MIT).

Sitio informativo no oficial.
