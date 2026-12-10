import { store } from "./store.js";

/* ---------- utilidades ---------- */
export const $ = (s, r = document) => r.querySelector(s);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const hoyISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
export const aFecha = (iso) => new Date(iso + "T00:00:00");
export const diasHasta = (iso) => Math.round((aFecha(iso) - aFecha(hoyISO())) / 864e5);
export const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
export const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const fCorta = (iso) => { const d = aFecha(iso); return `${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}`; };
export const fLarga = (d = new Date()) => d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
export const durTxt = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? " " + (m % 60) : ""}`);
export const enDias = (n) => (n === 0 ? "hoy" : n === 1 ? "mañana" : n === -1 ? "ayer" : n < 0 ? `hace ${-n} días` : `en ${n} días`);

export function rgb(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
export function hex([r, g, b]) { return "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase(); }
export const mezcla = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));
export const tonos = (c) => [mezcla(c, "#FFFFFF", 0.45), c, mezcla(c, "#2F3A30", 0.22)];
export const tinta = (c) => { const [r, g, b] = rgb(c); return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#2F3A30" : "#FFFFFF"; };
export const pill = (c, txt) => `<span class="pill" style="background:${c};color:${tinta(c)}">${txt}</span>`;

let toastT;
export function toast(msg, deshacer) {
  const t = $("#toast");
  t.innerHTML = esc(msg) + (deshacer ? ' <button id="undo">Deshacer</button>' : "");
  t.classList.add("on");
  if (deshacer) $("#undo").onclick = () => { deshacer(); t.classList.remove("on"); };
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 4000);
}

/* ---------- estado ---------- */
export const S = { user: null, filtro: "todo", verHechas: false, pest: "dep", iconos: [], vista: "tareas" };
export const etiquetas = () => [...store.get("etiquetas")].sort((a, b) => a.orden - b.orden);
export const deps = () => [...store.get("departamentos")].sort((a, b) => (etq(a.etiquetaId)?.orden ?? 99) - (etq(b.etiquetaId)?.orden ?? 99) || a.orden - b.orden);
export const depsDe = (eid) => deps().filter((d) => d.etiquetaId === eid);
export const dep = (id) => store.get("departamentos").find((d) => d.id === id);
export const etq = (id) => store.get("etiquetas").find((e) => e.id === id);
export const aj = () => store.ajustes || {};

// ¿Este examen ya lleva el sello?
export function selloActivo(t) {
  if (!t.examen || t.hecha || !t.fecha || aj().selloActivo === false) return false;
  const d = diasHasta(t.fecha);
  if (typeof t.selloDesde === "string") return hoyISO() >= t.selloDesde;
  return d <= (t.selloDesde ?? aj().selloDefecto ?? 7);
}
export const impOrden = (t) => ({ 1: 0, 2: 1 }[dep(t.depId)?.importancia] ?? 2);
export function ordenar(a, b) {
  return impOrden(a) - impOrden(b) || (a.fecha || "9999").localeCompare(b.fecha || "9999") || (a.creada || 0) - (b.creada || 0);
}

/* ---------- capas ---------- */
export function abrirCapa(html, tipo = "hoja") {
  const c = $("#capa");
  if (tipo === "hoja" && S.capa === "dep") S.capa = "dep>"; // hoja abierta encima de la página de un departamento
  c.innerHTML = tipo === "hoja" ? `<div class="velo" data-a="cerrar"></div><div class="hoja"><div class="agarre"></div>${html}</div>` : `<div class="panel"><div class="in">${html}</div></div>`;
  c.classList.add("on");
  return c;
}
export function cerrarCapa() { const c = $("#capa");
  // si había una hoja encima de la página de un departamento, se vuelve a esa página
  if (S.capa === "dep>" && S.reabrirDep) { c.innerHTML = ""; S.reabrirDep(); return; }
  c.classList.remove("on"); c.innerHTML = ""; S.capa = null;
}


export const fISO = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
export const sumaDias = (iso, n) => { const d = aFecha(iso); d.setDate(d.getDate() + n); return fISO(d); };

/* ---------- adivinar el departamento por el nombre ---------- */
const sinTildes = (x) => (x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const palabras = (x) => sinTildes(x).split(/[^a-z0-9ñ]+/).filter(Boolean);
// Devuelve el id del departamento si solo encaja uno (prioriza los de etiquetas que admiten examen)
export function adivinarDep(titulo, soloExamen = true) {
  const ws = palabras(titulo);
  const cands = deps().filter((d) => !soloExamen || etq(d.etiquetaId)?.admiteExamen);
  const puntos = cands.map((d) => {
    let p = 0;
    for (const n of palabras(d.nombre)) {
      if (n.length < 2) continue;
      for (const w of ws) {
        if (w === n) p += 3;
        else if (w.length >= 4 && n.length >= 4 && (n.startsWith(w) || w.startsWith(n))) p += 2;
      }
    }
    if (d.calendario && sinTildes(titulo).includes(sinTildes(d.calendario))) p += 1;
    return { d, p };
  }).filter((x) => x.p > 0).sort((a, b) => b.p - a.p);
  if (!puntos.length || (puntos[1] && puntos[1].p === puntos[0].p)) return null;
  return puntos[0].d.id;
}
