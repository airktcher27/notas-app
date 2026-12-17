// Pizarras · cómo se guardan y se sincronizan.
//
// Las pizarras van en su propio archivo cifrado (pizarras.enc.json, en el mismo repo de datos que
// datos.enc.json). Así los trazos y las imágenes no hacen pesado el archivo de las notas, y Eco e
// Inicio (que leen datos.enc.json) no las ven. La nota de tipo "pizarra" sigue en el archivo de
// notas: título, cuaderno, etiquetas, fijada, recordatorio y papelera funcionan igual que siempre.
//
// Se usa la misma conexión y la misma contraseña que Notas (se copian de ahí): nunca se pide otra.
//
// Registros (para que el PC y el celular se mezclen elemento por elemento):
//   escenas    id = id de la nota       { modo, fondo, cuadricula, miniatura }
//   elementos  id = nota~elemento       { p: nota, v: versión, n: nonce, j: el elemento en JSON }
//   archivos   id = nota~archivo        { p: nota, f: id del archivo, m: tipo, d: dataURL, c: creado }
import { crearDocumento, ESTADOS } from "./comun/documento.js";
import { SyncError } from "./comun/errors.js";
import { VERSION } from "./nucleo.js";

export const SEP = "~";
const COLS = ["escenas", "elementos", "archivos"];
export const vacio = () => ({ escenas: {}, elementos: {}, archivos: {} });

export function aRegistros(d) {
  const r = [];
  for (const col of COLS) for (const [id, x] of Object.entries(d?.[col] || {})) r.push({ ...x, col, id });
  return r;
}

export function desdeRegistros(registros) {
  const d = vacio();
  for (const r of registros) {
    if (r.deleted || !COLS.includes(r.col)) continue;
    const { col, id, updatedAt, dev, deleted, trash, ...resto } = r;
    d[col][id] = resto;
  }
  return d;
}

// ---------- consultas sobre los datos ----------
export function elementosDe(d, pid) {
  const lista = [];
  for (const x of Object.values(d.elementos)) {
    if (x.p !== pid) continue;
    try { lista.push(JSON.parse(x.j)); } catch {}
  }
  return ordenar(lista);
}
export function archivosDe(d, pid) {
  return Object.values(d.archivos).filter((x) => x.p === pid)
    .map((x) => ({ id: x.f, mimeType: x.m, dataURL: x.d, created: x.c || Date.now() }));
}
// El orden de dibujo: Excalidraw guarda en cada elemento un índice fraccionario ("a0", "a1V"…).
export function ordenar(lista) {
  return lista.sort((a, b) => (a.index || "") < (b.index || "") ? -1 : (a.index || "") > (b.index || "") ? 1 : 0);
}
// Texto escrito en la pizarra (para buscarla desde Notas).
export function textoDe(elementos) {
  return elementos.filter((e) => !e.isDeleted && e.type === "text").map((e) => (e.originalText ?? e.text ?? "").trim())
    .filter(Boolean).join("\n");
}

// Guarda la escena de una pizarra dentro de los datos. Devuelve true si algo cambió.
// Solo se reescriben los elementos cuya versión cambió: lo que llegó de otro equipo no se vuelve a subir.
export function ponerEscena(d, pid, { elementos, archivos = {}, escena = null }) {
  let cambio = false;
  const vivos = new Map();
  for (const e of elementos) if (!e.isDeleted) vivos.set(e.id, e);
  for (const [k, x] of Object.entries(d.elementos)) {
    if (x.p !== pid) continue;
    const id = k.slice(pid.length + 1);
    if (!vivos.has(id)) { delete d.elementos[k]; cambio = true; }
  }
  for (const e of vivos.values()) {
    const k = `${pid}${SEP}${e.id}`;
    const ya = d.elementos[k];
    if (ya && ya.v === e.version && ya.n === e.versionNonce) continue;
    d.elementos[k] = { p: pid, v: e.version, n: e.versionNonce, j: JSON.stringify(e) };
    cambio = true;
  }
  // Las imágenes: solo las que siguen en la pizarra.
  const usados = new Set([...vivos.values()].filter((e) => e.type === "image" && e.fileId).map((e) => e.fileId));
  for (const [k, x] of Object.entries(d.archivos)) {
    if (x.p === pid && !usados.has(x.f)) { delete d.archivos[k]; cambio = true; }
  }
  for (const f of usados) {
    const a = archivos[f];
    const k = `${pid}${SEP}${f}`;
    if (!a?.dataURL || d.archivos[k]) continue;
    d.archivos[k] = { p: pid, f, m: a.mimeType, d: a.dataURL, c: a.created || Date.now() };
    cambio = true;
  }
  if (escena) {
    const antes = d.escenas[pid] || {};
    const nueva = { ...antes, ...escena };
    if (JSON.stringify(antes) !== JSON.stringify(nueva)) { d.escenas[pid] = nueva; cambio = true; }
  }
  return cambio;
}

// Borra todo lo de una pizarra (al borrarla para siempre).
export function quitarPizarra(d, pid) {
  let cambio = !!d.escenas[pid];
  delete d.escenas[pid];
  for (const col of ["elementos", "archivos"]) {
    for (const [k, x] of Object.entries(d[col])) if (x.p === pid) { delete d[col][k]; cambio = true; }
  }
  return cambio;
}

// Copia todo lo de una pizarra a otra (al duplicar). Los elementos conservan su id dentro de la copia.
export function copiarPizarra(d, de, a) {
  if (d.escenas[de]) d.escenas[a] = JSON.parse(JSON.stringify(d.escenas[de]));
  for (const col of ["elementos", "archivos"]) {
    for (const [k, x] of Object.entries(d[col])) {
      if (x.p !== de) continue;
      d[col][`${a}${SEP}${k.slice(de.length + 1)}`] = { ...x, p: a };
    }
  }
}

// Mezcla lo que llegó de otro equipo con lo que está en pantalla.
// locales: elementos en pantalla (con los borrados); remotos: los de los datos; guardados: id → versión
// de lo último que este equipo guardó. Devuelve null si no hay nada que cambiar.
export function mezclar(locales, remotos, guardados) {
  const porId = new Map(remotos.map((e) => [e.id, e]));
  const resultado = [];
  let cambio = false;
  for (const l of locales) {
    const r = porId.get(l.id);
    porId.delete(l.id);
    if (r) {
      const gana = r.version > l.version || (r.version === l.version && r.versionNonce !== l.versionNonce && r.versionNonce < l.versionNonce);
      resultado.push(gana ? r : l);
      if (gana) cambio = true;
    } else if (!l.isDeleted && guardados.has(l.id) && guardados.get(l.id) >= l.version) {
      // Estaba guardado, no lo tocaste después y ya no está en los datos: lo borraron en otro equipo.
      resultado.push({ ...l, isDeleted: true, version: l.version + 1, versionNonce: Math.floor(Math.random() * 2 ** 31), updated: Date.now() });
      cambio = true;
    } else {
      resultado.push(l);
    }
  }
  for (const r of porId.values()) { resultado.push(r); cambio = true; }
  return cambio ? ordenar(resultado) : null;
}

// ---------- el documento sincronizado ----------
// notasSync: el documento de Notas (de ahí salen la conexión y la clave de cifrado).
export async function crearPizarras({ notasSync, alCambiar }) {
  const K_NOTAS = "notas:sync";
  const K_PIZARRAS = "notas-pizarras:sync";
  // La conexión de Notas, apuntando al archivo de pizarras.
  const copiarConfig = () => {
    try {
      const c = JSON.parse(localStorage.getItem(K_NOTAS) || "null");
      const actual = localStorage.getItem(K_PIZARRAS);
      if (c && c.owner && c.repo && c.token) {
        const nueva = JSON.stringify({ ...c, path: "pizarras.enc.json" });
        if (actual !== nueva) localStorage.setItem(K_PIZARRAS, nueva);
      } else if (actual) localStorage.removeItem(K_PIZARRAS);
    } catch {}
  };
  copiarConfig();
  const doc = await crearDocumento({
    app: "notas-pizarras",
    version: VERSION,
    inicial: vacio,
    aRegistros,
    desdeRegistros,
    alCambiar,
    // Nunca se pide contraseña aquí: se usa la clave que ya tiene Notas en este dispositivo.
    pedirContrasena: async () => null,
    antesDeSincronizar: async ({ store }) => {
      const clave = await notasSync.store.getMeta("syncKey");
      if (!clave) { await store.delMeta("syncKey"); throw new SyncError("NEEDS_PASSPHRASE"); }
      await store.setMeta("syncKey", clave);
      return 0;
    },
  });
  return {
    get datos() { return doc.datos; },
    get estado() { return doc.estado; },
    get ultimaSincronizacion() { return doc.ultimaSincronizacion; },
    guardar: (d) => doc.guardar(d),
    // Después de cada sincronización de Notas (o al conectar/desconectar).
    async alSincronizarNotas() {
      copiarConfig();
      if (!localStorage.getItem(K_PIZARRAS)) return;
      if (doc.estado === ESTADOS.SINCRONIZANDO) return;
      if (doc.estado === ESTADOS.SINCRONIZADO && Date.now() - (doc.ultimaSincronizacion || 0) < 20e3) return;
      await doc.sincronizar();
    },
    copiarConfig,
    iniciar() { copiarConfig(); return doc.iniciar(); },
    sincronizar: () => doc.sincronizar(),
  };
}
