// Trae las materias de la app Semestre para crear sus cuadernos dentro de "Universidad".
//
// Semestre y Notas viven en el mismo sitio (airktcher27.github.io), así que desde aquí se puede LEER la base
// local de Semestre en este dispositivo. Nunca se escribe en ella. Si Semestre no está en este dispositivo,
// no pasa nada: los cuadernos que se crearon en otro llegan por la sincronización de Notas.

const pedir = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

// Abre la base SIN crearla: si no existe, aborta la creación y devuelve null.
function abrirSiExiste(nombre) {
  return new Promise((resolve) => {
    let nueva = false;
    const req = indexedDB.open(nombre);
    req.onupgradeneeded = (e) => {
      if (e.oldVersion === 0) { nueva = true; req.transaction.abort(); }
    };
    req.onsuccess = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("records")) { db.close(); resolve(null); return; }
      resolve(db);
    };
    req.onerror = (e) => { if (nueva) e.preventDefault(); resolve(null); };
    req.onblocked = () => resolve(null);
  });
}

// → { semestres: [{ id, nombre, archivado, materias: [{ id, nombre, color, cancelada }] }], activoId } o null
export async function leerSemestre() {
  try {
    if (indexedDB.databases) {
      const nombres = new Set((await indexedDB.databases()).map((d) => d.name));
      if (!nombres.has("semestre")) return null;
    }
    const db = await abrirSiExiste("semestre");
    if (!db) return null;
    let filas;
    try {
      filas = await pedir(db.transaction("records", "readonly").objectStore("records").getAll());
    } finally {
      db.close();
    }
    const vivos = filas.filter((r) => !r.deleted);
    const porOrden = (a, b) => (a.orden ?? 0) - (b.orden ?? 0);
    const semestres = vivos.filter((r) => r.col === "semestres").sort(porOrden).map((s) => ({
      id: s.id,
      nombre: s.nombre || "Semestre",
      archivado: !!s.archivado,
      orden: s.orden ?? 0,
      materias: vivos.filter((m) => m.col === "materias" && m.semestreId === s.id).sort(porOrden)
        .map((m) => ({ id: m.id, nombre: m.nombre || "Materia", color: m.color, cancelada: !!m.cancelada, orden: m.orden ?? 0 })),
    }));
    let activoId = null;
    try { activoId = JSON.parse(localStorage.getItem("semestre:semestreActivo")); } catch {}
    return { semestres, activoId };
  } catch {
    return null;
  }
}

// Crea o actualiza los cuadernos "Universidad › <semestre> › <materia>". Devuelve true si cambió algo.
// Ids fijos (sem-<id>, mat-<id>): el PC y el celular crean los mismos, sin duplicar.
// Si renombras o borras una materia en Semestre, su cuaderno se renombra o se archiva (las notas no se tocan).
export function aplicarMaterias(datos, sem) {
  if (!sem) return false;
  let cambio = false;
  const cuadernos = datos.cuadernos;
  const porId = new Map(cuadernos.map((c) => [c.id, c]));
  const poner = (c) => {
    const actual = porId.get(c.id);
    if (!actual) {
      cuadernos.push(c);
      porId.set(c.id, c);
      cambio = true;
      return;
    }
    // Solo se actualiza lo que viene de Semestre; lo que cambiaste tú en Notas (color) se respeta.
    for (const k of ["nombre", "archivado", "origen", "padreId", "orden"]) {
      if (JSON.stringify(actual[k] ?? null) !== JSON.stringify(c[k] ?? null)) { actual[k] = c[k]; cambio = true; }
    }
  };
  const total = sem.semestres.length;
  const vistos = new Set();
  sem.semestres.forEach((s, i) => {
    const idSem = `sem-${s.id}`;
    vistos.add(idSem);
    // El semestre más reciente arriba.
    poner({ id: idSem, nombre: s.nombre, padreId: "universidad", color: "#dc4c3e", orden: total - i, archivado: s.archivado, origen: { tipo: "semestre", id: s.id } });
    for (const m of s.materias) {
      const idMat = `mat-${m.id}`;
      vistos.add(idMat);
      const c = { id: idMat, nombre: m.nombre, padreId: idSem, color: m.color || "#6b7280", orden: m.orden, archivado: m.cancelada, origen: { tipo: "materia", id: m.id, semestreId: s.id } };
      if (porId.has(idMat)) delete c.color;
      poner(c);
    }
  });
  // Lo que ya no está en Semestre queda archivado (no se borra: puede tener notas).
  for (const c of cuadernos) {
    if (c.origen && !vistos.has(c.id) && !c.archivado) { c.archivado = true; cambio = true; }
  }
  return cambio;
}
