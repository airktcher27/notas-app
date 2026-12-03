// Cómo se parte el documento de Notas en registros para el módulo común (y cómo se rearma).
// Cada nota y cada cuaderno es un registro aparte: si editas una nota en el PC y otra en el celular,
// se conservan las dos. Si editas LA MISMA nota en los dos, gana la última versión guardada.

const sin = (obj, ...claves) => {
  const c = { ...obj };
  for (const k of claves) delete c[k];
  return c;
};

export function aRegistros(d) {
  const r = [];
  r.push({ ...(d.ajustes || {}), col: "ajustes", id: "general" });
  (d.cuadernos || []).forEach((c) => r.push({ ...sin(c, "id"), col: "cuadernos", id: c.id }));
  (d.notas || []).forEach((n) => r.push({ ...sin(n, "id"), col: "notas", id: n.id }));
  return r;
}

const limpiar = (r, ...extra) => sin(r, "col", "updatedAt", "dev", "deleted", "trash", ...extra);

export function desdeRegistros(registros) {
  const de = (col) => registros.filter((r) => r.col === col && !r.deleted);
  const ajustes = de("ajustes").find((r) => r.id === "general");
  return {
    esquema: 1,
    ajustes: ajustes ? limpiar(ajustes, "id") : undefined,
    cuadernos: de("cuadernos").map((c) => limpiar(c)),
    notas: de("notas").map((n) => limpiar(n)),
  };
}
