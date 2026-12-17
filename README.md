# Notas

Tus notas de la universidad, idiomas, lo que estás aprendiendo e ideas (como las de la tesis), ordenadas por **cuadernos** y **etiquetas**, con **recordatorios**.
Funciona en el PC y en el celular (instalable), sin internet, y se sincroniza cifrada con un repo privado de GitHub, igual que tus otras apps.

**Versión 0.5.0**

**Novedades de la 0.5.0: Pizarra.** Con **+ Pizarra** (al lado de **+ Nota**) eliges una **pizarra a mano** (escribes y dibujas con el lápiz, el dedo o el mouse) o un **tablero de ideas** (notas adhesivas en los colores de Sobrio, flechas con texto, grupos, imágenes y tres plantillas: lluvia de ideas, mapa conceptual y esquema de lectura). Cada pizarra es como una nota: título, cuaderno, etiquetas, fijar, recordatorio y papelera. Se ve con miniatura en la lista, se encuentra por el texto que escribas en ella, funciona sin internet y se sincroniza cifrada en su propio archivo (`pizarras.enc.json`), mezclando por elemento lo del PC y lo del celular. Puedes enlazar una tarjeta a una nota, convertir una tarjeta en nota, mostrar una pizarra dentro de una nota de texto (⋯ → *Mostrar una pizarra aquí*) y descargarla en PNG, SVG o `.excalidraw`. Las pizarras recientes salen también en **Inicio**.

**Novedades de la 0.4.0:** nuevo estilo **Sobrio** (con 12 tonos para elegir en Ajustes → Tono) y **movimiento** en toda la app: las notas entran con un fundido, la lista se reordena con suavidad al fijar o completar, los cuadros y avisos aparecen y se van con suavidad, el botón de sincronizar muestra un ✓ al terminar, barra de lectura en la nota y botón para volver arriba en listas largas. En Ajustes → Movimiento eliges Completo, Suave (solo fundidos) o Apagado; la elección vale para todas tus apps de este equipo.

**Novedades de la 0.3.1:** si una nota cambia en otro equipo mientras la escribes, ya no se pierde ninguna de las dos versiones: lo tuyo se queda en la nota y la del otro equipo se guarda aparte como «(versión de otro equipo)». Si no habías cambiado nada, la nota simplemente se actualiza.

## Qué hace

- **Cuadernos** dentro de cuadernos. Vienen de partida: *Universidad*, *Idiomas*, *Aprendiendo › CBS* e *Ideas › Tesis*. Creas los tuyos con **+ Nuevo** (p. ej. *Idiomas › Portugués*); con ✎ los renombras, cambias de color o borras (sus notas pasan al cuaderno de arriba).
- **Materias desde Semestre:** dentro de *Universidad* aparece un cuaderno por semestre y uno por materia, con sus colores. Se actualizan solos si cambias algo en Semestre; las materias canceladas y los semestres archivados quedan aparte. Se puede apagar en Ajustes.
- **Etiquetas** libres (`#parcial`, `#repasar`, `#idea`) que cruzan cuadernos; cada una tiene su lista en el lateral.
- **Editor visual** con negrita, cursiva, tachado, títulos, listas, casillas, citas, código, enlaces y líneas. Por dentro se guarda en Markdown.
  - Atajos al escribir: `# ` título, `## ` subtítulo, `- ` lista, `1. ` numerada, `[] ` casilla, `> ` cita, ```` ``` ```` código.
  - Teclado: <kbd>Ctrl</kbd>+<kbd>B</kbd>/<kbd>I</kbd>/<kbd>K</kbd> (enlace), <kbd>Tab</kbd> para sangrar en listas, Enter dos veces para salir de una lista.
  - Lo que pegas desde otra página conserva el formato y descarta lo demás.
- **Recordatorios** con día y hora (opcional) en cada nota (la campana). La vista *Recordatorios* los agrupa en vencidos, hoy, próximos y hechos. Con las notificaciones permitidas te avisa a la hora; sin hora, a las 8 a. m. Salen también en **Inicio**: los de hoy en *Hoy* y los vencidos en *Recordatorios*.
- **Avisos al celular aunque Notas esté cerrada:** un revisor en GitHub Actions manda cada recordatorio a tu **ntfy** a su hora (o a las 8 a. m. si no tiene hora). Por privacidad, el aviso lleva **solo el título** de la nota y cuándo era; tocarlo abre la nota. Se configura en Ajustes → *Avisos al celular* (ver abajo).
- **Fijadas** arriba, **búsqueda** en todas las notas (sin importar tildes; también busca por cuaderno y etiqueta). Atajos: <kbd>N</kbd> nueva nota, <kbd>/</kbd> buscar.
- **Papelera** de 30 días, duplicar, copiar o descargar una nota en Markdown, y **descargar todo** como `.zip` de archivos `.md` en carpetas por cuaderno (se abre tal cual en Obsidian).
- **Pizarras** (con [Excalidraw](https://github.com/excalidraw/excalidraw), licencia MIT): a mano o tablero de ideas, con notas adhesivas, flechas, imágenes, plantillas, enlaces a notas y descarga en PNG, SVG y `.excalidraw`. El botón de las esquinas (*Ampliar*) deja solo la pizarra en pantalla.
- **Enlace directo a una nota:** `…/notas-app/#nota=<id>` la abre (lo usan Inicio y Eco, el buscador por significado), también con Notas ya abierta.
- Los seis estilos de tus apps (Sereno, Daylight, Panel, Gatitos, Tinta y Sobrio), cada uno en claro, oscuro o negro. Sobrio tiene además 12 tonos.
- Movimiento: Completo, Suave o Apagado (lo mismo en todas tus apps).

## Publicarla (una sola vez)

1. Crea en GitHub el repo **público** `notas-app` y sube esta carpeta. En *Settings → Pages* elige la rama `main` y la carpeta raíz.
2. Crea el repo **privado** `notas-datos` (vacío).
3. Crea un token *fine-grained* con permiso **Contents: Read and write** solo sobre `notas-datos`.
4. Abre `https://airktcher27.github.io/notas-app/`, toca **Conectar** y escribe tu usuario, el repo y el token. Luego crea la contraseña de cifrado (la misma en el PC y el celular).

## Avisos al celular (una sola vez)

1. **Secretos del revisor:** en `notas-app` → *Settings → Secrets and variables → Actions* → *New repository secret*:
   - `NOTAS_TOKEN`: un token con **Contents: Read and write** sobre `notas-datos` (sirve el mismo de la app).
   - `NOTAS_CLAVE`: tu contraseña de cifrado de Notas.
2. **Tema:** en la app, Ajustes → *Avisos al celular*, escribe tu tema de ntfy (puede ser el mismo de Vigía; si ya lo pusiste en Semestre, aparece un botón para usarlo) y toca **Enviar aviso de prueba**.
3. **Probar el revisor:** en `notas-app` → *Actions* → *Avisos de Notas* → *Run workflow*. Si todo está bien, el registro dice «Avisos mandados: 0» (o los que tocaban).
4. **Puntualidad (recomendado):** el horario de GitHub (cada 5 min) a veces se atrasa o se salta. Como en Vigía, crea en **cron-job.org** un trabajo cada 5 minutos que haga
   `POST https://api.github.com/repos/airktcher27/notas-app/actions/workflows/avisar.yml/dispatches` con el cuerpo `{"ref":"main"}` y los encabezados
   `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`. El token necesita **Actions: Read and write** sobre `notas-app`
   (puedes editar el token que ya usa cron-job.org para Vigía y añadirle `notas-app`).

Cómo decide: cada recordatorio pendiente sale una sola vez, cuando llega su hora; si GitHub se atrasa, sale igual hasta 12 horas después. La primera vez que corre no manda los recordatorios viejos. Si cambias la fecha u hora de un recordatorio, vuelve a avisar en la nueva. Lo que ya se mandó se guarda cifrado en `notas-datos`. El repo es público, así que el registro de cada ejecución solo dice cuántos avisos salieron.

## Cómo se guarda

- Cada nota y cada cuaderno es un registro aparte (módulo común `js/comun/`): si editas una nota en el PC y otra en el celular, se conservan las dos. Si editas **la misma** nota en los dos sin sincronizar, gana la última versión; si la tienes abierta escribiendo cuando llega el cambio, la otra versión se guarda como nota aparte.
- El contenido se guarda en Markdown (`md`), así que tus notas no dependen de la app.
- Las pizarras son notas con `tipo: "pizarra"` (y `texto`, lo escrito en ellas, para buscar). Sus dibujos van aparte, cifrados con la misma contraseña, en `pizarras.enc.json` del mismo repo de datos: cada trazo o tarjeta es un registro, así que lo que dibujas en dos equipos se junta. Usa la conexión y la contraseña de Notas; nunca pide otra.

## Estructura

| Archivo | Para qué |
|---|---|
| `js/app.js` | Arranque, lateral, lista, la nota abierta, recordatorios, ajustes y sincronización |
| `js/editor.js` | Editor visual ↔ Markdown |
| `js/semestre.js` | Lee (sin escribir) las materias de Semestre en el mismo dispositivo |
| `js/nucleo.js` | Estado, fechas, consultas (Inicio también lo usa) |
| `js/registros.js` | Documento ↔ registros para el módulo común (Inicio también lo usa) |
| `js/zip.js` | Exportar todo como .zip |
| `js/pizarras.js` | Cómo se guardan y se sincronizan las pizarras (sin pantalla) |
| `js/pizarra.js` | La pizarra en pantalla: notas adhesivas, plantillas, miniatura, exportar |
| `js/vendor/excalidraw-0.18.1/` | Excalidraw armado para usar sin internet (ver `herramientas/pizarra/LEEME.md` para rehacerlo) |
| `revisor/avisar.mjs` y `.github/workflows/avisar.yml` | El revisor de GitHub Actions que manda los recordatorios a ntfy |
| `js/vendor/` | [marked](https://github.com/markedjs/marked) y [turndown](https://github.com/mixmark-io/turndown), licencia MIT |
| `img/gatos/` | Gatos de una colección de uso libre, para Gatitos y Tinta |
