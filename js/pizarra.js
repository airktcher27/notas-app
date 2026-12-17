// Pizarra · el lienzo (Excalidraw, MIT) dentro de la hoja de una nota.
//
// Excalidraw se carga solo la primera vez que abres una pizarra (js/vendor/excalidraw-0.18.1, ~1,4 MB
// que el service worker guarda para usar sin internet). Lo que dibujas se guarda en pizarras.js.
import { elementosDe, archivosDe, ponerEscena, mezclar, textoDe } from "./pizarras.js";

const CARPETA = new URL("./vendor/excalidraw-0.18.1/", import.meta.url).href;
let modulo = null;
export function cargarExcalidraw() {
  if (!modulo) {
    // Las letras de dibujo (Excalifont, Nunito…) se buscan aquí y no en internet.
    window.EXCALIDRAW_ASSET_PATH = CARPETA;
    if (!document.querySelector("link[data-excalidraw]")) {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = `${CARPETA}excalidraw.css`;
      css.dataset.excalidraw = "";
      document.head.append(css);
    }
    modulo = import(`${CARPETA}excalidraw.js`).catch((e) => { modulo = null; throw e; });
  }
  return modulo;
}

// Colores de las notas adhesivas (los pastel de Sobrio) y la tinta de su texto.
export const ADHESIVAS = [
  { nombre: "Azul", color: "#d4e6ff", borde: "#a9c8f0" },
  { nombre: "Lila", color: "#ebdefb", borde: "#cdb8ec" },
  { nombre: "Verde", color: "#cff2de", borde: "#9fd9b8" },
  { nombre: "Amarillo", color: "#f8edc4", borde: "#e6d38f" },
  { nombre: "Rosa", color: "#fbdde3", borde: "#eeb1bd" },
  { nombre: "Durazno", color: "#fde3cc", borde: "#f1bf93" },
];
const TINTA = "#1d2027";

export const PLANTILLAS = [
  { id: "lluvia", nombre: "Lluvia de ideas" },
  { id: "mapa", nombre: "Mapa conceptual" },
  { id: "lectura", nombre: "Esquema de lectura" },
];

const aleatorio = () => Math.floor(Math.random() * 2 ** 31);
const nuevoIdElemento = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/-/g, "").slice(0, 20);

function blobADataURL(blob) {
  return new Promise((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => mal(r.error);
    r.readAsDataURL(blob);
  });
}

// Imagen pequeña de la pizarra para la lista, Inicio y las notas que la muestran.
export async function hacerMiniatura(X, elementos, fondo, archivos) {
  const vivos = elementos.filter((e) => !e.isDeleted);
  if (!vivos.length) return null;
  const opciones = (max) => ({
    elements: vivos,
    appState: { exportBackground: true, viewBackgroundColor: fondo || "#ffffff", exportWithDarkMode: false },
    files: archivos,
    mimeType: "image/png",
    maxWidthOrHeight: max,
    exportPadding: 24,
  });
  let url = await blobADataURL(await X.exportToBlob(opciones(720)));
  if (url.length > 400e3) url = await blobADataURL(await X.exportToBlob(opciones(420)));
  return url;
}

// Abre una pizarra en `contenedor`. Devuelve un control con lo que la barra de la pizarra necesita.
export async function abrirPizarra({ contenedor, pid, modo = "tablero", pz, tema = "light", soloLectura = false, alGuardar, alAbrirNota }) {
  const X = await cargarExcalidraw();
  const datos = pz.datos;
  const escena = datos.escenas[pid] || {};
  const elementos = elementosDe(datos, pid);
  const archivos = archivosDe(datos, pid);
  let guardados = new Map(elementos.map((e) => [e.id, e.version]));
  let api = null;
  let pendienteRemoto = false;
  let cerrado = false;
  let temporizador = null;
  let tMiniatura = null;
  const tablero = modo !== "mano";

  contenedor.innerHTML = "";
  const div = document.createElement("div");
  div.className = "lienzo-excalidraw";
  contenedor.append(div);

  const vista = X.montar(div, {
    initialData: {
      elements: elementos,
      files: Object.fromEntries(archivos.map((f) => [f.id, f])),
      scrollToContent: elementos.length > 0,
      appState: {
        viewBackgroundColor: escena.fondo || "#ffffff",
        gridModeEnabled: escena.cuadricula ?? tablero,
        currentItemFontFamily: tablero ? X.FONT_FAMILY.Nunito : X.FONT_FAMILY.Excalifont,
        currentItemRoughness: tablero ? 0 : 1,
        currentItemStrokeColor: TINTA,
      },
    },
    theme: tema,
    aiEnabled: false, // "texto a diagrama" usa un servidor de Excalidraw: apagado
    viewModeEnabled: soloLectura,
    autoFocus: !soloLectura,
    excalidrawAPI: (a) => {
      api = a;
      // Pizarra a mano nueva: empieza con el lápiz.
      if (!tablero && !elementos.length && !soloLectura) setTimeout(() => api?.setActiveTool({ type: "freedraw" }), 0);
      if (pendienteRemoto) setTimeout(remoto, 0);
      // Al abrir se ve todo el contenido (sin acercar más del 100 %).
      if (elementos.length) setTimeout(() => { try { api?.scrollToContent(undefined, { fitToContent: true }); } catch {} }, 60);
    },
    onChange: () => {
      if (cerrado || soloLectura || !api) return;
      clearTimeout(temporizador);
      temporizador = setTimeout(guardarYa, 700);
    },
    // Un enlace a una nota (#nota=<id>) abre la nota en Notas, sin salir de la app.
    onLinkOpen: (el, ev) => {
      const m = /^#nota=(.+)$/.exec(el.link || "");
      if (!m) return;
      ev.preventDefault();
      alAbrirNota?.(decodeURIComponent(m[1]));
    },
  });

  function guardarYa() {
    clearTimeout(temporizador);
    temporizador = null;
    if (!api || soloLectura) return false;
    const els = api.getSceneElementsIncludingDeleted();
    const st = api.getAppState();
    const d = pz.datos;
    const cambio = ponerEscena(d, pid, {
      elementos: els,
      archivos: api.getFiles(),
      escena: { modo, fondo: st.viewBackgroundColor, cuadricula: !!st.gridModeEnabled },
    });
    if (!cambio) return false;
    guardados = new Map(els.filter((e) => !e.isDeleted).map((e) => [e.id, e.version]));
    pz.guardar(d);
    alGuardar?.({ texto: textoDe(els), vacia: !els.some((e) => !e.isDeleted) });
    clearTimeout(tMiniatura);
    tMiniatura = setTimeout(() => miniaturaYa(), 2500);
    return true;
  }

  async function miniaturaYa(captura = null) {
    clearTimeout(tMiniatura);
    tMiniatura = null;
    const c = captura || (api && { els: api.getSceneElements(), fondo: api.getAppState().viewBackgroundColor, files: api.getFiles() });
    if (!c) return;
    let m = null;
    try { m = await hacerMiniatura(X, c.els, c.fondo, c.files); } catch { return; }
    const d = pz.datos;
    if (!d.escenas[pid] && !m) return;
    if ((d.escenas[pid]?.miniatura || null) === m) return;
    d.escenas[pid] = { ...(d.escenas[pid] || { modo }), miniatura: m };
    pz.guardar(d);
    alGuardar?.({ soloMiniatura: true });
  }

  // Llegaron cambios de otro equipo: se mezclan elemento por elemento con lo que hay en pantalla.
  function remoto() {
    if (cerrado) return;
    if (!api) { pendienteRemoto = true; return; }
    pendienteRemoto = false;
    const d = pz.datos;
    const remotos = elementosDe(d, pid);
    const mezcla = mezclar(api.getSceneElementsIncludingDeleted(), remotos, guardados);
    guardados = new Map(remotos.map((e) => [e.id, e.version]));
    const tengo = api.getFiles();
    const nuevos = archivosDe(d, pid).filter((f) => !tengo[f.id]);
    if (nuevos.length) api.addFiles(nuevos);
    const fondo = d.escenas[pid]?.fondo;
    const appState = fondo && fondo !== api.getAppState().viewBackgroundColor ? { viewBackgroundColor: fondo } : undefined;
    if (mezcla || appState) api.updateScene({ elements: mezcla || undefined, appState, captureUpdate: X.CaptureUpdateAction.NEVER });
  }

  // ---------- lo que agrega la barra de la pizarra ----------
  function centro() {
    const st = api.getAppState();
    const z = st.zoom?.value || 1;
    return { x: -st.scrollX + st.width / 2 / z, y: -st.scrollY + st.height / 2 / z };
  }
  function agregar(esqueletos) {
    if (!api || soloLectura) return;
    const nuevos = X.convertToExcalidrawElements(esqueletos, { regenerateIds: false });
    const seleccion = {};
    for (const e of nuevos) if (!e.containerId && e.type !== "arrow" && e.type !== "frame") seleccion[e.id] = true;
    api.updateScene({
      elements: [...api.getSceneElementsIncludingDeleted(), ...nuevos],
      appState: { selectedElementIds: seleccion },
      captureUpdate: X.CaptureUpdateAction.IMMEDIATELY,
    });
    api.setActiveTool({ type: "selection" });
    return nuevos;
  }
  const etiqueta = (texto, extra = {}) => ({ text: texto, fontFamily: X.FONT_FAMILY.Nunito, fontSize: 20, strokeColor: TINTA, ...extra });
  const tarjeta = (id, x, y, w, h, tono, texto, extra = {}) => ({
    type: "rectangle", id, x, y, width: w, height: h, backgroundColor: tono.color, strokeColor: tono.borde,
    fillStyle: "solid", strokeWidth: 1, roughness: 0, roundness: { type: 3 }, label: etiqueta(texto, extra),
  });
  const flecha = (a, b, desde, hasta, texto) => ({
    type: "arrow", id: nuevoIdElemento(), x: desde.x, y: desde.y, width: hasta.x - desde.x, height: hasta.y - desde.y,
    strokeColor: "#5c646e", strokeWidth: 2, roughness: 0, endArrowhead: "arrow",
    start: { id: a }, end: { id: b }, ...(texto ? { label: etiqueta(texto, { fontSize: 16 }) } : {}),
  });

  function adhesiva(i = 0) {
    const tono = ADHESIVAS[i] || ADHESIVAS[0];
    const c = centro();
    const desfase = (Math.random() - 0.5) * 40;
    agregar([tarjeta(nuevoIdElemento(), c.x - 110 + desfase, c.y - 80 + desfase, 220, 160, tono, "Idea")]);
  }

  function plantilla(tipo) {
    const c = centro();
    const [azul, lila, verde, amarillo, rosa, durazno] = ADHESIVAS;
    const e = [];
    if (tipo === "lluvia") {
      const centroId = nuevoIdElemento();
      e.push({ type: "ellipse", id: centroId, x: c.x - 140, y: c.y - 65, width: 280, height: 130, backgroundColor: azul.color, strokeColor: azul.borde,
        fillStyle: "solid", strokeWidth: 2, roughness: 0, label: etiqueta("Tema", { fontSize: 24 }) });
      const tonos = [amarillo, verde, lila, rosa, durazno, amarillo];
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI / 3) * i - Math.PI / 2;
        const px = c.x + Math.cos(ang) * 380;
        const py = c.y + Math.sin(ang) * 250;
        const id = nuevoIdElemento();
        e.push(tarjeta(id, px - 100, py - 65, 200, 130, tonos[i], "Idea"));
        e.push(flecha(centroId, id, { x: c.x + Math.cos(ang) * 150, y: c.y + Math.sin(ang) * 70 }, { x: px - Math.cos(ang) * 105, y: py - Math.sin(ang) * 70 }));
      }
    } else if (tipo === "mapa") {
      const raiz = nuevoIdElemento();
      e.push(tarjeta(raiz, c.x - 150, c.y - 300, 300, 100, azul, "Concepto principal", { fontSize: 24 }));
      const enlaces = ["incluye", "se relaciona con", "por ejemplo"];
      const hijos = [];
      for (let i = 0; i < 3; i++) {
        const id = nuevoIdElemento();
        const x = c.x + (i - 1) * 380;
        hijos.push({ id, x });
        e.push(tarjeta(id, x - 120, c.y - 70, 240, 90, lila, "Concepto"));
        e.push(flecha(raiz, id, { x: c.x + (i - 1) * 60, y: c.y - 198 }, { x, y: c.y - 72 }, enlaces[i]));
      }
      for (const h of [hijos[0], hijos[2]]) {
        for (let j = 0; j < 2; j++) {
          const id = nuevoIdElemento();
          const x = h.x + (j ? 130 : -130);
          e.push(tarjeta(id, x - 105, c.y + 140, 210, 80, verde, "Ejemplo o detalle", { fontSize: 18 }));
          e.push(flecha(h.id, id, { x: h.x + (j ? 40 : -40), y: c.y + 22 }, { x, y: c.y + 138 }));
        }
      }
    } else if (tipo === "lectura") {
      const partes = [
        ["Texto y autor", azul], ["Idea central (tesis)", amarillo], ["Argumentos principales", verde],
        ["Conceptos clave", lila], ["Preguntas que me deja", rosa], ["Mi postura", durazno],
      ];
      const ids = [];
      partes.forEach(([titulo, tono], i) => {
        const id = nuevoIdElemento();
        ids.push(id);
        const col = i % 2;
        const fila = Math.floor(i / 2);
        e.push(tarjeta(id, c.x - 340 + col * 360, c.y - 300 + fila * 210, 340, 190, tono, `${titulo}\n…`,
          { textAlign: "left", verticalAlign: "top", fontSize: 18 }));
      });
      e.push({ type: "frame", id: nuevoIdElemento(), children: ids, name: "Esquema de lectura" });
    }
    const nuevos = e.length ? agregar(e) : null;
    // Una plantilla es grande: se acomoda la vista para verla entera.
    if (nuevos?.length) requestAnimationFrame(() => api?.scrollToContent(nuevos, { fitToContent: true, animate: true, duration: 300 }));
  }

  // Elementos elegidos (con el texto que llevan adentro).
  function seleccion() {
    if (!api) return [];
    const ids = api.getAppState().selectedElementIds || {};
    const todos = api.getSceneElements();
    const elegidos = todos.filter((x) => ids[x.id]);
    const conTexto = new Set(elegidos.map((x) => x.id));
    for (const x of todos) if (x.containerId && conTexto.has(x.containerId) && !ids[x.id]) elegidos.push(x);
    return elegidos;
  }
  // El texto de lo elegido, en orden de arriba abajo.
  function textoElegido() {
    return seleccion().filter((x) => x.type === "text").sort((a, b) => a.y - b.y || a.x - b.x)
      .map((x) => (x.originalText ?? x.text ?? "").trim()).filter(Boolean);
  }
  // Pone un enlace (#nota=<id>) en lo elegido: la tarjeta, no el texto de adentro.
  function enlazar(url) {
    const elegidos = seleccion().filter((x) => !x.containerId || !seleccion().some((y) => y.id === x.containerId));
    if (!elegidos.length) return 0;
    const ids = new Set(elegidos.map((x) => x.id));
    const elementos2 = api.getSceneElementsIncludingDeleted().map((x) => ids.has(x.id)
      ? { ...x, link: url, version: x.version + 1, versionNonce: aleatorio(), updated: Date.now() } : x);
    api.updateScene({ elements: elementos2, captureUpdate: X.CaptureUpdateAction.IMMEDIATELY });
    return elegidos.length;
  }

  // ---------- exportar ----------
  async function exportar(formato) {
    const els = api.getSceneElements();
    const st = api.getAppState();
    const files = api.getFiles();
    const appState = { ...st, exportBackground: true, exportWithDarkMode: false, exportScale: 2 };
    if (formato === "svg") {
      const svg = await X.exportToSvg({ elements: els, appState, files, exportPadding: 24 });
      return new Blob([svg.outerHTML], { type: "image/svg+xml" });
    }
    if (formato === "png") return X.exportToBlob({ elements: els, appState, files, mimeType: "image/png", exportPadding: 24 });
    return new Blob([X.serializeAsJSON(els, st, files, "local")], { type: "application/json" });
  }

  return {
    pid,
    get listo() { return !!api; },
    get soloLectura() { return soloLectura; },
    guardarYa,
    remoto,
    adhesiva,
    plantilla,
    textoElegido,
    hayEleccion: () => seleccion().length > 0,
    enlazar,
    exportar,
    tema(t) { vista.actualizar({ theme: t }); },
    // Guarda lo pendiente, hace la miniatura y quita el lienzo.
    cerrar() {
      if (cerrado) return;
      guardarYa();
      const captura = api && { els: api.getSceneElements(), fondo: api.getAppState().viewBackgroundColor, files: api.getFiles() };
      const habiaMiniatura = !!tMiniatura;
      cerrado = true;
      clearTimeout(temporizador);
      try { vista.desmontar(); } catch {}
      div.remove();
      if (habiaMiniatura && captura) miniaturaYa(captura);
    },
  };
}
