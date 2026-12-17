// Núcleo compartido: estado, utilidades, fechas y consultas sobre cuadernos y notas.

export const VERSION = "0.5.0";
export const ESQUEMA = 1;

export const estado = { datos: null };

// app.js conecta estas funciones al arrancar.
export const ganchos = { guardar: () => {}, pintar: () => {}, toast: () => {} };
export const guardar = (opciones) => ganchos.guardar(opciones);
export const pintar = () => ganchos.pintar();
export const toast = (texto, opciones) => ganchos.toast(texto, opciones);

// ---------- utilidades ----------
export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
export const nuevoId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
export const clonar = (o) => JSON.parse(JSON.stringify(o));

export function escapar(texto) {
  return String(texto ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// Sin tildes y en minúsculas, para buscar ("Psicología" = "psicologia").
export const normalizar = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function preferencia(clave, porDefecto) {
  try {
    const v = localStorage.getItem(`notas:${clave}`);
    return v === null ? porDefecto : JSON.parse(v);
  } catch {
    return porDefecto;
  }
}
export function guardarPreferencia(clave, valor) {
  try { localStorage.setItem(`notas:${clave}`, JSON.stringify(valor)); } catch {}
}

// ---------- fechas (hora local) ----------
export function hoyISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function deISO(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function sumarDias(iso, n) {
  const d = deISO(iso);
  d.setDate(d.getDate() + n);
  return hoyISO(d);
}
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
export function fechaCorta(iso) {
  const d = deISO(iso);
  return `${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}`;
}
export function fechaRelativa(iso, hoy = hoyISO()) {
  const n = Math.round((deISO(iso) - deISO(hoy)) / 864e5);
  if (n === 0) return "hoy";
  if (n === 1) return "mañana";
  if (n === -1) return "ayer";
  return fechaCorta(iso);
}
// 1733200000000 → "hace 5 min", "hoy 3:40 p. m.", "ayer", "12 nov"
export function cuando(ms, ahora = Date.now()) {
  if (!ms) return "";
  const dif = ahora - ms;
  if (dif < 60e3) return "ahora";
  if (dif < 3600e3) return `hace ${Math.round(dif / 60e3)} min`;
  const iso = hoyISO(new Date(ms));
  const hoy = hoyISO(new Date(ahora));
  if (iso === hoy) return new Date(ms).toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });
  if (iso === sumarDias(hoy, -1)) return "ayer";
  const d = new Date(ms);
  return d.getFullYear() === new Date(ahora).getFullYear() ? `${d.getDate()} ${MESES[d.getMonth()]}` : `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
}
export function horaBonita(hhmm) {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(2000, 0, 1, h, m);
  return d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });
}

// ---------- catálogos ----------
export const COLORES = [
  "#dc4c3e", "#e8833a", "#d9a21b", "#7cb342", "#2f9e6a", "#159ba3",
  "#2b7fc4", "#5b5fd6", "#9b4fb8", "#c2458b", "#8d6e63", "#6b7280",
];

// Cuadernos de partida (ids fijos: dos dispositivos nuevos no los duplican).
export const CUADERNOS_INICIALES = () => [
  { id: "universidad", nombre: "Universidad", padreId: null, color: "#dc4c3e", orden: 0 },
  { id: "idiomas", nombre: "Idiomas", padreId: null, color: "#2b7fc4", orden: 1 },
  { id: "aprendiendo", nombre: "Aprendiendo", padreId: null, color: "#2f9e6a", orden: 2 },
  { id: "cbs", nombre: "CBS", padreId: "aprendiendo", color: "#159ba3", orden: 0 },
  { id: "ideas", nombre: "Ideas", padreId: null, color: "#d9a21b", orden: 3 },
  { id: "tesis", nombre: "Tesis", padreId: "ideas", color: "#9b4fb8", orden: 0 },
];

// ---------- consultas ----------
export const cuadernos = () => estado.datos.cuadernos;
export const buscarCuaderno = (id) => estado.datos.cuadernos.find((c) => c.id === id) || null;
export const buscarNota = (id) => estado.datos.notas.find((n) => n.id === id) || null;
export const notasVivas = () => estado.datos.notas.filter((n) => !n.papelera);

export function hijos(padreId) {
  return estado.datos.cuadernos
    .filter((c) => (c.padreId || null) === padreId)
    .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0) || a.nombre.localeCompare(b.nombre, "es"));
}

// El cuaderno y todos los que cuelgan de él.
export function descendientes(id) {
  const ids = new Set([id]);
  let crecio = true;
  while (crecio) {
    crecio = false;
    for (const c of estado.datos.cuadernos) if (c.padreId && ids.has(c.padreId) && !ids.has(c.id)) { ids.add(c.id); crecio = true; }
  }
  return ids;
}

// "Universidad › Semestre 8 › Psicología clínica"
export function ruta(id) {
  const partes = [];
  let c = buscarCuaderno(id);
  const vistos = new Set();
  while (c && !vistos.has(c.id)) {
    vistos.add(c.id);
    partes.unshift(c.nombre);
    c = c.padreId ? buscarCuaderno(c.padreId) : null;
  }
  return partes;
}

export function todasLasEtiquetas() {
  const cuenta = new Map();
  for (const n of notasVivas()) for (const e of n.etiquetas || []) cuenta.set(e, (cuenta.get(e) || 0) + 1);
  return [...cuenta.entries()].sort((a, b) => a[0].localeCompare(b[0], "es"));
}

// Texto plano de una nota (para buscar y para el resumen de la lista).
export function textoPlano(md) {
  return String(md || "")
    .replace(/```[\s\S]*?```/g, (m) => m.replace(/```\w*/g, ""))
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, "")
    .replace(/\[[ xX]\]\s/g, "")
    .replace(/(?<!\\)[*_~`]/g, "")
    .replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, "$1");
}

export function tituloDe(n) {
  if (n.titulo?.trim()) return n.titulo.trim();
  if (n.tipo === "pizarra") return n.modo === "mano" ? "Pizarra a mano sin título" : "Tablero sin título";
  const primera = textoPlano(n.md).split("\n").map((l) => l.trim()).find(Boolean);
  return primera ? recortar(primera, 160) : "Sin título";
}

// Una pizarra es una nota con tipo "pizarra": su texto buscable es lo escrito con el teclado en el lienzo.
export const esPizarra = (n) => n?.tipo === "pizarra";
// El texto de una nota para buscar y resumir (en una pizarra, el texto escrito en ella).
export function cuerpoDe(n) {
  return esPizarra(n) ? (n.texto || "") : textoPlano(n.md);
}

// Corta en un espacio (nunca a mitad de palabra) y agrega "…".
export function recortar(texto, max) {
  if (texto.length <= max) return texto;
  const corte = texto.lastIndexOf(" ", max);
  return `${texto.slice(0, corte > max * 0.6 ? corte : max).trimEnd()}…`;
}

// Lo que va debajo del título en la lista: sin título propio, el texto desde la segunda línea.
export function resumenDe(n) {
  const lineas = cuerpoDe(n).split("\n").map((l) => l.trim()).filter(Boolean);
  const resto = n.titulo?.trim() || esPizarra(n) ? lineas : lineas.slice(1);
  return recortar(resto.join(" ").replace(/\s+/g, " "), 180);
}
