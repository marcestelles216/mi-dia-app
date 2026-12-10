// Tareas que se repiten.
// Cada repetición es una «serie» (colección series) y cada día que toca se crea una tarea normal
// con id «serieId_AAAA-MM-DD». Aparece sola en su fecha aunque no hayas tachado la anterior.
// La app Android hace lo mismo al sincronizar; como el id es fijo, nunca se duplican.
import { store } from "./store.js";
import { hoyISO, aFecha, sumaDias } from "./util.js";

export const DIAS_SEM = ["D", "L", "M", "X", "J", "V", "S"]; // getDay(): 0 = domingo
export const MAX_POR_VEZ = 10; // como mucho se crean 10 copias atrasadas de golpe

// ¿Toca la serie en esta fecha?
export function toca(serie, iso) {
  const r = serie.regla || {};
  if (iso < serie.inicio) return false;
  if (serie.hasta && iso > serie.hasta) return false;
  const d = aFecha(iso), ini = aFecha(serie.inicio);
  if (r.tipo === "dia") return true;
  if (r.tipo === "semana") return (r.dias || []).includes(d.getDay());
  if (r.tipo === "mes") {
    const ultimo = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return d.getDate() === Math.min(ini.getDate(), ultimo);
  }
  if (r.tipo === "cadaN") return Math.round((d - ini) / 864e5) % Math.max(1, r.n || 1) === 0;
  return false;
}

export function siguiente(serie, desde) {
  for (let i = 1, f = sumaDias(desde, 1); i <= 400; i++, f = sumaDias(f, 1)) if (toca(serie, f)) return f;
  return null;
}

export function textoRegla(r) {
  if (!r) return "";
  if (r.tipo === "dia") return "cada día";
  if (r.tipo === "semana") {
    const ds = [...(r.dias || [])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    const nom = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
    if (ds.length === 1) return `cada ${nom[ds[0]]}`;
    if (ds.length === 5 && !ds.includes(0) && !ds.includes(6)) return "de lunes a viernes";
    return "cada semana · " + ds.map((x) => DIAS_SEM[x]).join(" ");
  }
  if (r.tipo === "mes") return "cada mes";
  if (r.tipo === "cadaN") return `cada ${r.n} días`;
  return "";
}

export const idInstancia = (serieId, iso) => `${serieId}_${iso}`;

export function datosInstancia(s, iso) {
  return {
    titulo: s.titulo, depId: s.depId, duracion: s.duracion || 60, fecha: iso,
    examen: false, selloDesde: null, hecha: false, creada: Date.now(), mod: Date.now(), serieId: s.id,
  };
}

// Crea las copias que tocan hasta hoy (incluido). Se llama al abrir la app y al volver a ella.
let generando = false;
export async function generarSeries() {
  if (generando || !store.cargado("tareas") || !store.cargado("series")) return;
  generando = true;
  try {
    const hoy = hoyISO(), ids = new Set(store.get("tareas").map((t) => t.id));
    for (const s of store.get("series")) {
      if (s.activa === false || !s.regla) continue;
      let desde = s.ultima || sumaDias(s.inicio, -1);
      const nuevas = [];
      for (let f = siguiente(s, desde); f && f <= hoy; f = siguiente(s, f)) {
        if (s.hasta && f > s.hasta) break;
        nuevas.push(f);
        desde = f;
      }
      for (const f of nuevas.slice(-MAX_POR_VEZ)) {
        const id = idInstancia(s.id, f);
        if (!ids.has(id)) await store.add("tareas", { id, ...datosInstancia(s, f) });
      }
      if (nuevas.length) await store.update("series", s.id, { ultima: nuevas[nuevas.length - 1] });
    }
  } catch (e) { console.warn("Series:", e); }
  generando = false;
}
