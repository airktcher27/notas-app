# Notas

Tus notas de la universidad, idiomas, lo que estás aprendiendo e ideas (como las de la tesis), ordenadas por **cuadernos** y **etiquetas**, con **recordatorios**.
Funciona en el PC y en el celular (instalable), sin internet, y se sincroniza cifrada con un repo privado de GitHub, igual que tus otras apps.

**Versión 0.2.1**

## Qué hace

- **Cuadernos** dentro de cuadernos. Vienen de partida: *Universidad*, *Idiomas*, *Aprendiendo › CBS* e *Ideas › Tesis*. Creas los tuyos con **+ Nuevo** (p. ej. *Idiomas › Portugués*); con ✎ los renombras, cambias de color o borras (sus notas pasan al cuaderno de arriba).
- **Materias desde Semestre:** dentro de *Universidad* aparece un cuaderno por semestre y uno por materia, con sus colores. Se actualizan solos si cambias algo en Semestre; las materias canceladas y los semestres archivados quedan aparte. Se puede apagar en Ajustes.
- **Etiquetas** libres (`#parcial`, `#repasar`, `#idea`) que cruzan cuadernos; cada una tiene su lista en el lateral.
- **Editor visual** con negrita, cursiva, tachado, títulos, listas, casillas, citas, código, enlaces y líneas. Por dentro se guarda en Markdown.
  - Atajos al escribir: `# ` título, `## ` subtítulo, `- ` lista, `1. ` numerada, `[] ` casilla, `> ` cita, ```` ``` ```` código.
  - Teclado: <kbd>Ctrl</kbd>+<kbd>B</kbd>/<kbd>I</kbd>/<kbd>K</kbd> (enlace), <kbd>Tab</kbd> para sangrar en listas, Enter dos veces para salir de una lista.
  - Lo que pegas desde otra página conserva el formato y descarta lo demás.
- **Recordatorios** con día y hora (opcional) en cada nota (la campana). La vista *Recordatorios* los agrupa en vencidos, hoy, próximos y hechos. Con las notificaciones permitidas te avisa a la hora; sin hora, a las 8 a. m. Salen también en **Inicio**: los de hoy en *Hoy* y los vencidos en *Recordatorios*.
- **Fijadas** arriba, **búsqueda** en todas las notas (sin importar tildes; también busca por cuaderno y etiqueta). Atajos: <kbd>N</kbd> nueva nota, <kbd>/</kbd> buscar.
- **Papelera** de 30 días, duplicar, copiar o descargar una nota en Markdown, y **descargar todo** como `.zip` de archivos `.md` en carpetas por cuaderno (se abre tal cual en Obsidian).
- **Enlace directo a una nota:** `…/notas-app/#nota=<id>` la abre (lo usan Inicio y Eco, el buscador por significado), también con Notas ya abierta.
- Los cinco estilos de tus apps (Sereno, Daylight, Panel, Gatitos y Tinta), cada uno en claro, oscuro o negro.

## Publicarla (una sola vez)

1. Crea en GitHub el repo **público** `notas-app` y sube esta carpeta. En *Settings → Pages* elige la rama `main` y la carpeta raíz.
2. Crea el repo **privado** `notas-datos` (vacío).
3. Crea un token *fine-grained* con permiso **Contents: Read and write** solo sobre `notas-datos`.
4. Abre `https://airktcher27.github.io/notas-app/`, toca **Conectar** y escribe tu usuario, el repo y el token. Luego crea la contraseña de cifrado (la misma en el PC y el celular).

## Cómo se guarda

- Cada nota y cada cuaderno es un registro aparte (módulo común `js/comun/`): si editas una nota en el PC y otra en el celular, se conservan las dos. Si editas **la misma** nota en los dos sin sincronizar, gana la última versión.
- El contenido se guarda en Markdown (`md`), así que tus notas no dependen de la app.

## Estructura

| Archivo | Para qué |
|---|---|
| `js/app.js` | Arranque, lateral, lista, la nota abierta, recordatorios, ajustes y sincronización |
| `js/editor.js` | Editor visual ↔ Markdown |
| `js/semestre.js` | Lee (sin escribir) las materias de Semestre en el mismo dispositivo |
| `js/nucleo.js` | Estado, fechas, consultas (Inicio también lo usa) |
| `js/registros.js` | Documento ↔ registros para el módulo común (Inicio también lo usa) |
| `js/zip.js` | Exportar todo como .zip |
| `js/vendor/` | [marked](https://github.com/markedjs/marked) y [turndown](https://github.com/mixmark-io/turndown), licencia MIT |
| `img/gatos/` | Gatos de una colección de uso libre, para Gatitos y Tinta |
