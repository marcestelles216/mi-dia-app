// Pestañas Horario y Cierre del día.
// El plan de cada día se guarda en usuarios/{uid}/dias/{AAAA-MM-DD} → { bloques: [...] }
// bloque: { id, tipo: "tarea"|"estudio"|"ejercicio"|"comida"|"descanso"|"libre", tareaId?, titulo, ini (min desde 00:00), dur, colocado, fijado, gEvId?, hecho? }
import { store } from "./store.js";
import { HORARIO_DUENA, HORARIO_GENERICO, CORREOS_DUENA } from "./seed.js";
import { $, S, esc, aj, dep, etq, etiquetas, tinta, hoyISO, aFecha, sumaDias, fLarga, fCorta, durTxt, selloActivo, ordenar, abrirCapa, cerrarCapa, toast } from "./util.js";
import * as GC from "./gcal.js";

const PX = 40; // píxeles por hora
const H = (S.hor = { fecha: hoyISO(), plan: { bloques: [] }, evs: [], unsub: null, cargado: "" });
const uid = () => Math.random().toString(36).slice(2, 10);
const mm = (m) => { m = ((m % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
const COLOR = { estudio: "#FCC88A", ejercicio: "#C6C09C", comida: "#EBDEC0", descanso: "#EBDEC0", libre: "#D5DFE7" };
const NOMBRE = { estudio: "📚 Estudio", ejercicio: "🏃 Ejercicio", comida: "🍽 Comida", descanso: "☕ Descanso" };
// El cierre sigue en el día de ayer hasta las 5:00; el horario siempre abre en hoy.
export function fechaInicial(vista) {
  const ayer = new Date().getHours() < 5;
  H.fecha = vista === "cierre" && ayer ? sumaDias(hoyISO(), -1) : hoyISO();
  H.scrolled = false;
}
export function cfg() {
  const base = store.demo || CORREOS_DUENA.includes((S.user?.email || "").toLowerCase()) ? HORARIO_DUENA : HORARIO_GENERICO;
  return { ...base, ...(aj().horario || {}), ejercicio: { ...base.ejercicio, ...(aj().horario?.ejercicio || {}) } };
}
const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
const esPin = (e) => (e.titulo || "").startsWith("📌");

/* ---------- eventos sin preparación ---------- */
// ajustes.sinPrep = { ids: [eventos sueltos], series: [eventos repetidos de Google] }
export function sinPrep(e) {
  const sp = aj().sinPrep || {};
  return (sp.ids || []).includes(e.id) || (!!e.serieGoogle && (sp.series || []).includes(e.serieGoogle));
}
export function modoPrep(e) {
  const sp = aj().sinPrep || {};
  if (e.serieGoogle && (sp.series || []).includes(e.serieGoogle)) return "siempre";
  if ((sp.ids || []).includes(e.id)) return "este";
  return "con";
}
export async function ponerPrep(e, modo) {
  const sp = aj().sinPrep || {};
  let ids = (sp.ids || []).filter((x) => x !== e.id), series = (sp.series || []).filter((x) => x !== e.serieGoogle);
  if (modo === "este") ids.push(e.id);
  if (modo === "siempre") { if (e.serieGoogle) series.push(e.serieGoogle); else ids.push(e.id); }
  await store.setAjustes({ sinPrep: { ids: ids.slice(-300), series } });
}

/* ---------- datos del día ---------- */
function suscribir() {
  if (H.cargado === H.fecha) return;
  H.unsub?.(); H.cargado = H.fecha; H.plan = { bloques: [] };
  H.unsub = store.onDia(H.fecha, (d) => { H.plan = { bloques: d.bloques || [] }; repintar(); });
  cargarEventos();
}
async function cargarEventos() {
  const f = H.fecha;
  if (GC.G.estado !== "conectado") { H.evs = []; repintar(); return; }
  try {
    const evs = await GC.eventos(f, sumaDias(f, 1));
    if (f !== H.fecha) return;
    H.evs = evs.filter((e) => !e.todoDia);
    await reconciliarFijados();
  } catch (e) { if (e.message !== "sin-token") toast("No se pudieron leer tus eventos"); }
  repintar();
}
GC.onCambio(() => { if (S.vista === "horario" || S.vista === "cierre") cargarEventos(); });
const guardar = (plan = H.plan) => store.setDia(H.fecha, { bloques: plan.bloques });

// minutos (desde las 00:00 del día del horario) de un evento
function rangoEv(e) {
  const base = aFecha(H.fecha).getTime();
  return [Math.round((e.hIni - base) / 60e3), Math.round((e.hFin - base) / 60e3)];
}
// Eventos con hora del día: ocupados + huecos de preparación (reglas de la app antigua)
function ocupacion() {
  const c = cfg(), ocup = [], prep = [];
  const visibles = H.evs.filter((e) => !esPin(e)).map((e) => ({ e, r: rangoEv(e) })).filter(({ r }) => r[1] > c.inicio && r[0] < c.fin);
  const conPrep = visibles.filter(({ e }) => !sinPrep(e));
  const ocultos = new Set(store.get("tareas").filter((t) => t.evento && t.fecha === H.fecha).map((t) => t.evento.id));
  visibles.filter(({ e }) => !ocultos.has(e.id)).forEach(({ e, r }) => ocup.push({ ini: r[0], fin: r[1], e }));
  const clases = new Set(c.calsClase.map(norm)), pers = new Set(c.calsPersonal.map(norm));
  const nombreCal = (id) => norm(GC.calPorId(id)?.nombre);
  const primeraClase = visibles.filter(({ e, r }) => clases.has(nombreCal(e.calId)) && r[0] >= 0 && r[0] < 1440).sort((a, b) => a.r[0] - b.r[0])[0];
  if (primeraClase && !sinPrep(primeraClase.e) && c.prepClase) prep.push({ ini: primeraClase.r[0] - c.prepClase, fin: primeraClase.r[0], txt: `antes de clase · ${durTxt(c.prepClase)}`, e: primeraClase.e });
  conPrep.filter(({ e }) => pers.has(nombreCal(e.calId))).forEach(({ e, r }) => { if (c.prepPersonal) prep.push({ ini: r[0] - c.prepPersonal, fin: r[0], txt: `antes de «${e.titulo}» · ${durTxt(c.prepPersonal)}`, e }); });
  // la preparación no pisa eventos: se recorta
  const recorte = [];
  prep.forEach((p) => {
    let tramos = [[Math.max(p.ini, c.inicio), p.fin]];
    ocup.forEach((o) => { tramos = tramos.flatMap(([a, b]) => (o.fin <= a || o.ini >= b ? [[a, b]] : [[a, Math.min(b, o.ini)], [Math.max(a, o.fin), b]].filter(([x, y]) => y - x >= 15))); });
    tramos.forEach(([a, b]) => { if (b - a >= 15 && !recorte.some((r) => r.ini < b && r.fin > a)) recorte.push({ ini: a, fin: b, txt: p.txt, e: p.e }); });
  });
  return { ocup, prep: recorte };
}
// Tareas creadas desde un evento: van fijas a su hora y sustituyen al bloque gris del evento
const enlazadas = () => store.get("tareas").filter((t) => t.evento && t.hora && t.fecha === H.fecha).map((t) => {
  const [h, m] = t.hora.split(":").map(Number);
  return { id: "enl_" + t.id, tipo: "tarea", tareaId: t.id, titulo: t.titulo, ini: h * 60 + m, dur: t.duracion || 60, colocado: true, enlazado: true };
});
const colocados = () => [...H.plan.bloques.filter((b) => b.colocado), ...enlazadas()];
function libre(ini, dur, ignorar) {
  const c = cfg(), { ocup, prep } = ocupacion(), fin = ini + dur;
  if (ini < c.inicio || fin > c.fin) return false;
  return ![...ocup, ...prep, ...colocados().filter((b) => b.id !== ignorar).map((b) => ({ ini: b.ini, fin: b.ini + b.dur }))].some((o) => o.ini < fin && o.fin > ini);
}
function primerHueco(dur, desde, ignorar) {
  const c = cfg();
  for (let t = Math.max(desde, c.inicio); t + dur <= c.fin; t += 15) if (libre(t, dur, ignorar)) return t;
  return null;
}
const ahoraMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const desdeHoy = () => (H.fecha === hoyISO() ? Math.ceil(ahoraMin() / 15) * 15 : cfg().inicio);

// Los eventos «📌 …» del calendario Principal se convierten en bloques fijados (y si se borran a mano, se desfijan)
async function reconciliarFijados() {
  const pins = H.evs.filter(esPin);
  let cambio = false;
  const bs = H.plan.bloques;
  bs.filter((b) => b.fijado && b.gEvId && !pins.some((e) => e.id === b.gEvId)).forEach((b) => { b.fijado = false; b.gEvId = null; cambio = true; });
  pins.forEach((e) => {
    if (bs.some((b) => b.gEvId === e.id)) return;
    const [a, z] = rangoEv(e);
    if (a < 0 || a >= 1440 + 60) return;
    const t = store.get("tareas").find((x) => !x.hecha && "📌 " + x.titulo === e.titulo);
    bs.push({ id: uid(), tipo: t ? "tarea" : "libre", tareaId: t?.id || null, titulo: e.titulo.replace(/^📌\s*/, ""), ini: a, dur: Math.max(15, z - a), colocado: true, fijado: true, gEvId: e.id });
    cambio = true;
  });
  if (cambio) await guardar();
}

/* ---------- sugerencias y pendientes ---------- */
function sugerencias() {
  const c = cfg(), out = [], dia = aFecha(H.fecha).getDay();
  const ya = (pred) => H.plan.bloques.some(pred);
  store.get("tareas").filter((t) => t.examen && !t.hecha && t.fecha && t.fecha >= H.fecha && selloEnFecha(t, H.fecha))
    .forEach((t) => { if (!ya((b) => b.tipo === "estudio" && b.tareaId === t.id)) out.push({ tipo: "estudio", tareaId: t.id, titulo: `Estudio · ${t.titulo}`, dur: 90 }); });
  if (c.ejercicio.activo && c.ejercicio.dias.includes(dia) && !ya((b) => b.tipo === "ejercicio")) out.push({ tipo: "ejercicio", titulo: "Ejercicio", dur: c.ejercicio.min });
  if (!ya((b) => b.tipo === "comida")) out.push({ tipo: "comida", titulo: "Comida", dur: 60, pref: 14 * 60 });
  if (!ya((b) => b.tipo === "descanso")) out.push({ tipo: "descanso", titulo: "Descanso", dur: 30, pref: 18 * 60 });
  return out;
}
// ¿el sello de este examen está activo en esa fecha?
function selloEnFecha(t, f) {
  if (typeof t.selloDesde === "string") return f >= t.selloDesde;
  const n = Math.round((aFecha(t.fecha) - aFecha(f)) / 864e5);
  return n <= (t.selloDesde ?? aj().selloDefecto ?? 7);
}
function prioridad(a, b) {
  const ex = (t) => (t.examen ? 0 : 1);
  return ex(a) - ex(b) || (a.fecha || "9999").localeCompare(b.fecha || "9999") || ordenar(a, b);
}
const pendientes = () => store.get("tareas").filter((t) => !t.hecha && !(t.evento && t.hora && t.fecha === H.fecha) && !H.plan.bloques.some((b) => b.tareaId === t.id && b.tipo === "tarea")).sort(prioridad);

/* ---------- acciones ---------- */
async function anadir(b, colocar = false) {
  const nb = { id: uid(), colocado: false, fijado: false, ini: null, ...b };
  if (colocar) { const t = nb.pref && libre(nb.pref, nb.dur) ? nb.pref : primerHueco(nb.dur, desdeHoy()); if (t != null) { nb.ini = t; nb.colocado = true; } else toast("No hay hueco libre para eso hoy"); }
  delete nb.pref;
  H.plan.bloques.push(nb); await guardar();
}
async function colocarTodo() {
  const sin = H.plan.bloques.filter((b) => !b.colocado);
  if (!sin.length) return toast("No hay nada por colocar");
  let n = 0;
  // primero exámenes, luego por prioridad de la tarea
  const peso = (b) => { const t = store.get("tareas").find((x) => x.id === b.tareaId); return b.tipo === "comida" || b.tipo === "descanso" ? -3 : b.tipo === "estudio" ? -2 : t?.examen ? -1 : t ? 0 : 1; };
  sin.sort((a, b) => peso(a) - peso(b));
  for (const b of sin) {
    const pref = b.tipo === "comida" ? 14 * 60 : b.tipo === "descanso" ? 18 * 60 : null;
    const t = pref != null && libre(pref, b.dur, b.id) ? pref : primerHueco(b.dur, desdeHoy(), b.id);
    if (t != null) { b.ini = t; b.colocado = true; n++; }
  }
  await guardar();
  toast(n === sin.length ? `Colocados ${n} bloques` : `Colocados ${n} de ${sin.length}: no hay hueco para el resto`);
}
async function mover(id, cambio) {
  const b = H.plan.bloques.find((x) => x.id === id); if (!b) return;
  if (cambio.dur != null) {
    if (cambio.dur < 15) return;
    if (b.colocado && !libre(b.ini, cambio.dur, b.id)) return toast("Choca con otra cosa");
  }
  Object.assign(b, cambio); await guardar();
}
async function aManana(id) {
  const i = H.plan.bloques.findIndex((x) => x.id === id); if (i < 0) return;
  const [b] = H.plan.bloques.splice(i, 1);
  if (b.fijado && b.gEvId) await desfijarEv(b);
  const m = sumaDias(H.fecha, 1), d = await store.getDia(m);
  d.bloques = [...(d.bloques || []), { ...b, id: uid(), colocado: false, fijado: false, gEvId: null, ini: null, hecho: false }];
  await store.setDia(m, d); await guardar(); toast(`«${b.titulo}» pasa a mañana`);
}
async function quitar(id) { const i = H.plan.bloques.findIndex((x) => x.id === id); if (i < 0) return; const [b] = H.plan.bloques.splice(i, 1); if (b.fijado) await desfijarEv(b); await guardar(); }
async function fijar(id) {
  const b = H.plan.bloques.find((x) => x.id === id); if (!b?.colocado) return;
  if (b.fijado) { await desfijarEv(b); b.fijado = false; b.gEvId = null; await guardar(); return toast("Bloque desfijado"); }
  if (GC.G.estado !== "conectado") return toast("Conecta Google Calendar para fijar bloques");
  const cal = GC.calPorNombre("Principal"); if (!cal) return toast("No encuentro tu calendario principal");
  const dIni = b.ini >= 1440 ? sumaDias(H.fecha, 1) : H.fecha, fin = b.ini + b.dur, dFin = fin > 1440 ? sumaDias(H.fecha, 1) : H.fecha;
  try {
    const r = await GC.crearEvento(cal.id, { titulo: "📌 " + b.titulo, todoDia: false, dIni, dFin, hIniTxt: mm(b.ini), hFinTxt: fin === 1440 ? "23:59" : mm(fin), depId: b.tareaId ? store.get("tareas").find((t) => t.id === b.tareaId)?.depId : null });
    b.fijado = true; b.gEvId = r.id; await guardar(); toast("Fijado en tu Google Calendar 📌"); cargarEventos();
  } catch (e) { toast("No se pudo fijar: " + e.message); }
}
async function desfijarEv(b) { const cal = GC.calPorNombre("Principal"); if (cal && b.gEvId) { try { await GC.borrarEvento(cal.id, b.gEvId); } catch {} } }

/* ---------- pintar Horario ---------- */
function repintar() { if (S.vista === "horario") pintarHorario(); else if (S.vista === "cierre") pintarCierre(); }
function colorBloque(b) {
  if (b.tipo === "tarea") { const t = store.get("tareas").find((x) => x.id === b.tareaId); return t?.examen ? "#FCC88A" : dep(t?.depId)?.color || "#D5DFE7"; }
  return COLOR[b.tipo] || "#D5DFE7";
}
function cabecera(titulo, sub, extra = "") {
  return `<div class="top"><div><h1 style="font-size:23px">${titulo}</h1><small>${sub}</small></div><div class="botcal"><button class="redondo" data-hd="-1" aria-label="Día anterior">‹</button>${H.fecha !== hoyISO() ? '<button class="redondo" data-hd="0" style="font-size:12px;font-weight:800">Hoy</button>' : ""}<button class="redondo" data-hd="1" aria-label="Día siguiente">›</button>${extra}<button class="redondo" data-a="ajustes" aria-label="Ajustes">⚙︎</button></div></div>`;
}
function avisoExamen() {
  const exs = store.get("tareas").filter((t) => t.examen && !t.hecha && t.fecha && t.fecha >= H.fecha && selloEnFecha(t, H.fecha)).sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (!exs.length) return "";
  const t = exs[0], n = Math.round((aFecha(t.fecha) - aFecha(H.fecha)) / 864e5);
  const res = H.plan.bloques.some((b) => b.tipo === "estudio" && b.tareaId === t.id);
  return `<div class="card exaviso"><span class="minisello"></span><div><b>${esc(t.titulo)} ${n === 0 ? "hoy" : n === 1 ? "mañana" : `en ${n} días`}</b><br><span class="sub">${res ? "Tienes el estudio en el horario." : "Añade 1 h 30 de estudio desde «Por colocar»."}${exs.length > 1 ? ` · y ${exs.length - 1} examen(es) más` : ""}</span></div></div>`;
}
export function pintarHorario() {
  suscribir();
  const c = cfg(), { ocup, prep } = ocupacion();
  const ocupado = [...ocup, ...prep].reduce((s, o) => s + Math.max(0, Math.min(o.fin, c.fin) - Math.max(o.ini, c.inicio)), 0) + colocados().reduce((s, b) => s + b.dur, 0);
  const libres = Math.max(0, c.fin - c.inicio - ocupado);
  const y = (m) => ((m - c.inicio) / 60) * PX, alto = ((c.fin - c.inicio) / 60) * PX;
  const sin = H.plan.bloques.filter((b) => !b.colocado).length;
  let tl = "";
  for (let h = Math.ceil(c.inicio / 60); h <= Math.floor(c.fin / 60); h++) tl += `<div class="hl" style="top:${y(h * 60)}px"><span>${mm(h * 60)}</span></div>`;
  H.preps = prep;
  prep.forEach((p, i) => (tl += `<div class="blq prep" data-prep="${i}" style="top:${y(p.ini)}px;height:${((p.fin - p.ini) / 60) * PX - 2}px;cursor:pointer"><b>Preparación</b><span>${esc(p.txt)} · toca para quitarla</span></div>`));
  ocup.forEach((o) => { const a = Math.max(o.ini, c.inicio), z = Math.min(o.fin, c.fin); tl += `<div class="blq ocup${z - a <= 30 ? " corto" : ""}" style="top:${y(a)}px;height:${((z - a) / 60) * PX - 2}px"><b>${esc(o.e.titulo)}</b><span>📅 ${esc(GC.calPorId(o.e.calId)?.nombre || "")} · ${mm(o.ini)} – ${mm(o.fin)}</span></div>`; });
  colocados().forEach((b) => {
    const col = colorBloque(b), corto = b.dur <= 30;
    const ctl = b.enlazado ? `<div class="ctl"><span title="Enlazada a un evento de Google" style="font-size:13px">📅</span></div>` : b.fijado ? `<div class="ctl"><button data-hb="fijar" data-id="${b.id}" class="on" title="Desfijar">📌</button></div>`
      : `<div class="ctl"><button data-hb="menos" data-id="${b.id}" title="−30 min">−</button><button data-hb="mas" data-id="${b.id}" title="+30 min">+</button><button data-hb="quitar" data-id="${b.id}" title="Devolver a Por colocar">↩</button><button data-hb="manana" data-id="${b.id}" title="Pasar a mañana">⏭</button><button data-hb="fijar" data-id="${b.id}" title="Fijar en Google Calendar">📍</button></div>`;
    tl += `<div class="blq ${b.enlazado ? "fijo enl" : b.fijado ? "fijo" : "mov"}${b.tipo === "estudio" ? " exa" : ""}${corto ? " corto" : ""}" data-blq="${b.id}" style="top:${y(b.ini)}px;height:${(b.dur / 60) * PX - 2}px;background:${col};color:${tinta(col)}">
      <div class="bt"><b>${esc(NOMBRE[b.tipo] && b.tipo !== "estudio" ? NOMBRE[b.tipo] : b.titulo)}</b><span>${mm(b.ini)} – ${mm(b.ini + b.dur)}${b.enlazado ? " · evento de Google" : b.fijado ? " · fijado en Google" : ""}</span></div>${ctl}</div>`;
  });
  if (H.fecha === hoyISO()) { const a = ahoraMin() < c.inicio ? ahoraMin() + 1440 : ahoraMin(); if (a >= c.inicio && a <= c.fin) tl += `<div class="ahora" style="top:${y(a)}px"></div>`; }
  const aviso = GC.G.estado === "conectado" ? "" : `<div class="card aviso"><div>Sin Google Calendar no veo tus clases ni eventos.</div>${GC.G.estado === "desconectado" ? '<button class="btn" data-a="gconectar" style="margin:0;width:auto;padding:9px 14px">Conectar</button>' : ""}</div>`;
  $("#app").innerHTML = `${cabecera("Horario", `${fCorta(H.fecha)} · ${durTxt(libres)} libres`)}${aviso}${avisoExamen()}
    <div class="barra-acc"><button class="btn" data-ha="colocar" style="margin:0">✨ Colocar lo pendiente</button><button class="btn gris" data-ha="porcolocar" style="margin:0;flex:none;width:auto;padding:12px 14px">Por colocar · ${sin}</button></div>
    <div class="hor-layout"><div class="card linea"><div class="tl" id="tl" style="height:${alto}px">${tl}</div></div>${ancho() ? `<div class="card lado" id="ladoPC"></div>` : ""}</div>`;
  enlazarHorario();
  if (ancho()) porColocarEn($("#ladoPC"), false);
  if (H.fecha === hoyISO() && !H.scrolled) { H.scrolled = true; const a = y(Math.max(ahoraMin() - 60, c.inicio)); window.scrollTo(0, Math.max(0, a + $("#tl").getBoundingClientRect().top + scrollY - 160)); }
}

function enlazarHorario() {
  const app = $("#app");
  app.querySelectorAll("[data-hd]").forEach((b) => (b.onclick = () => { const n = +b.dataset.hd; H.fecha = n === 0 ? hoyISO() : sumaDias(H.fecha, n); H.scrolled = false; repintar(); }));
  app.querySelectorAll("[data-ha]").forEach((b) => (b.onclick = () => (b.dataset.ha === "colocar" ? colocarTodo() : hojaPorColocar())));
  app.querySelectorAll("[data-hb]").forEach((b) => (b.onclick = (ev) => {
    ev.stopPropagation(); const id = b.dataset.id, bl = H.plan.bloques.find((x) => x.id === id);
    ({ menos: () => mover(id, { dur: bl.dur - 30 }), mas: () => mover(id, { dur: bl.dur + 30 }), quitar: () => mover(id, { colocado: false, ini: null }), manana: () => aManana(id), fijar: () => fijar(id) })[b.dataset.hb]();
  }));
  app.querySelectorAll("[data-prep]").forEach((b) => (b.onclick = () => hojaPrep(H.preps[+b.dataset.prep]?.e)));
  // arrastrar bloques (saltos de 15 min); si cae sobre algo ocupado, vuelve a su sitio
  app.querySelectorAll(".blq.mov").forEach((el) => {
    el.onpointerdown = (ev) => {
      if (ev.target.closest("button")) return;
      const b = H.plan.bloques.find((x) => x.id === el.dataset.blq); if (!b) return;
      const y0 = ev.clientY, top0 = parseFloat(el.style.top), c = cfg();
      let nuevo = b.ini, movido = false;
      el.setPointerCapture(ev.pointerId); el.classList.add("arrastrando");
      el.onpointermove = (e) => {
        const dy = e.clientY - y0; if (Math.abs(dy) > 4) movido = true;
        nuevo = Math.min(Math.max(c.inicio, Math.round((b.ini + (dy / PX) * 60) / 15) * 15), c.fin - b.dur);
        el.style.top = top0 + ((nuevo - b.ini) / 60) * PX + "px";
        el.classList.toggle("choca", !libre(nuevo, b.dur, b.id));
        el.querySelector(".bt span").textContent = `${mm(nuevo)} – ${mm(nuevo + b.dur)}`;
      };
      el.onpointerup = el.onpointercancel = async () => {
        el.onpointermove = el.onpointerup = el.onpointercancel = null; el.classList.remove("arrastrando", "choca");
        if (!movido || nuevo === b.ini) return pintarHorario();
        if (!libre(nuevo, b.dur, b.id)) { toast("Ahí hay otra cosa"); return pintarHorario(); }
        b.ini = nuevo; await guardar();
      };
    };
  });
}

function hojaPrep(e) {
  if (!e) return;
  const c = abrirCapa(`<h2>Preparación antes de «${esc(e.titulo)}»</h2>
    <div class="nota" style="padding:0 0 10px">Es el hueco que la app reserva para arreglarte o ir hasta allí. Puedes quitarlo para este evento.</div>
    <button class="btn" id="pEste">Quitar solo este día</button>
    ${e.serieGoogle ? `<button class="btn gris" id="pSiempre" style="margin-top:8px">Quitar siempre para «${esc(e.titulo)}» (se repite)</button>` : ""}
    <button class="btn sec" data-a="cerrar">Dejarla</button>`);
  $("#pEste").onclick = async () => { await ponerPrep(e, "este"); cerrarCapa(); toast("Preparación quitada"); repintar(); };
  const ps = $("#pSiempre"); if (ps) ps.onclick = async () => { await ponerPrep(e, "siempre"); cerrarCapa(); toast("Ya no tendrá preparación"); repintar(); };
}

const ancho = () => innerWidth >= 1000;
function hojaPorColocar() {
  if (ancho() && $("#ladoPC")) { $("#ladoPC").scrollIntoView({ behavior: "smooth" }); return; }
  porColocarEn(null, true);
}
// Pinta «Por colocar» en una hoja (móvil) o en el panel lateral (ordenador)
function porColocarEn(destino, enHoja) {
  const pint = () => {
    const sugs = sugerencias(), pend = pendientes(), sin = H.plan.bloques.filter((b) => !b.colocado);
    const html = (`<h2>Por colocar</h2>
      ${sin.length ? `<div class="lbl">En espera para hoy</div>${sin.map((b) => `<div class="pc"><div class="tx"><div class="tt">${esc(NOMBRE[b.tipo] && b.tipo !== "estudio" ? NOMBRE[b.tipo] : b.titulo)}</div><div class="sub">${durTxt(b.dur)}</div></div><button class="mini" data-pq="${b.id}">Quitar</button><button class="mas2" data-pp="${b.id}" title="Colocar">↧</button></div>`).join("")}` : ""}
      ${sugs.length ? `<div class="lbl">Sugerencias de hoy</div><div class="grupo">${sugs.map((s, i) => `<button class="chip" data-sug="${i}" style="background:${COLOR[s.tipo]};color:${tinta(COLOR[s.tipo])}">${s.tipo === "estudio" ? "📚 " + esc(s.titulo) : NOMBRE[s.tipo]} · ${durTxt(s.dur)}</button>`).join("")}</div>` : ""}
      <div class="lbl">Tareas pendientes · por prioridad</div>
      ${pend.length ? pend.slice(0, 40).map((t) => { const d = dep(t.depId); const n = t.fecha ? Math.round((aFecha(t.fecha) - aFecha(hoyISO())) / 864e5) : null; return `<div class="pc"><div class="tx"><div class="tt">${t.examen ? '<span class="minisello"></span> ' : ""}${esc(t.titulo)}</div><div class="sub">${t.fecha ? (n < 0 ? "atrasada" : n === 0 ? "hoy" : n === 1 ? "mañana" : `en ${n} días`) : "sin fecha"}${d?.importancia ? " · importancia " + d.importancia : ""}</div></div>
        ${d ? `<span class="pill" style="background:${d.color};color:${tinta(d.color)}">${esc(d.nombre)}</span>` : ""}<select class="dur" data-dur="${t.id}">${[15, 30, 45, 60, 90, 120, 180, 240].map((m) => `<option value="${m}" ${(t.duracion || 60) === m ? "selected" : ""}>${durTxt(m)}</option>`).join("")}</select><button class="mas2" data-pt="${t.id}" title="Añadir a hoy">+</button></div>`; }).join("") : `<div class="vacio">No tienes tareas pendientes 🐸</div>`}
      <div class="fila"><button class="btn gris" id="libre" style="margin-top:12px">+ Bloque solo para hoy</button><button class="btn" id="nuevaT" style="margin-top:12px">+ Nueva tarea</button></div>
      <button class="btn gris" id="volcarT" style="margin-top:8px">✍︎ Volcado rápido (varias de golpe)</button>
      ${enHoja ? `<button class="btn gris" data-a="cerrar" style="margin-top:8px">Listo</button>` : ""}`);
    let c;
    if (enHoja) c = abrirCapa(html); else { destino.innerHTML = html; c = destino; }
    if (!enHoja) { const pintar0 = pint; c.__repintar = pintar0; }
    c.querySelectorAll("[data-sug]").forEach((b) => (b.onclick = async () => { await anadir({ ...sugs[+b.dataset.sug] }, false); toast("Añadido a Por colocar"); pint(); }));
    c.querySelectorAll("[data-pt]").forEach((b) => (b.onclick = async () => { const t = store.get("tareas").find((x) => x.id === b.dataset.pt); const dur = +c.querySelector(`[data-dur="${t.id}"]`).value; await anadir({ tipo: "tarea", tareaId: t.id, titulo: t.titulo, dur }, false); toast("Añadida a Por colocar"); pint(); }));
    c.querySelectorAll("[data-pq]").forEach((b) => (b.onclick = async () => { await quitar(b.dataset.pq); pint(); }));
    c.querySelectorAll("[data-pp]").forEach((b) => (b.onclick = async () => { const bl = H.plan.bloques.find((x) => x.id === b.dataset.pp); const t = primerHueco(bl.dur, desdeHoy(), bl.id); if (t == null) return toast("No hay hueco libre"); bl.ini = t; bl.colocado = true; await guardar(); pint(); }));
    c.querySelector("#libre").onclick = () => {
      const c2 = abrirCapa(`<h2>Bloque solo para hoy</h2><input class="campo" id="lt" placeholder="¿Qué es? (p. ej. Recados)"><div class="fila"><label class="caja"><span>Duración</span><select id="ld">${[15, 30, 45, 60, 90, 120, 180].map((m) => `<option value="${m}" ${m === 60 ? "selected" : ""}>${durTxt(m)}</option>`).join("")}</select></label></div><button class="btn" id="lg">Añadir</button>`);
      $("#lg").onclick = async () => { const t = $("#lt").value.trim(); if (!t) return toast("Ponle un nombre"); await anadir({ tipo: "libre", titulo: t, dur: +$("#ld").value }, true); cerrarCapa(); };
    };
    c.querySelector("#nuevaT").onclick = () => S.hojaTarea?.(null, {});
    c.querySelector("#volcarT").onclick = () => S.volcado?.();
  };
  pint();
}

/* ---------- Cierre del día ---------- */
const cuenta = (b) => b.tipo !== "comida" && b.tipo !== "descanso";
function hechoB(b) { if (b.tipo === "tarea") return !!store.get("tareas").find((t) => t.id === b.tareaId)?.hecha; return !!b.hecho; }
function etiquetaB(b) {
  const t = store.get("tareas").find((x) => x.id === b.tareaId);
  return t ? dep(t.depId)?.etiquetaId || null : null;
}
export function pintarCierre() {
  suscribir();
  const bs = colocados().filter(cuenta).sort((a, b) => a.ini - b.ini);
  const hechos = bs.filter(hechoB), pend = bs.filter((b) => !hechoB(b));
  const min = hechos.reduce((s, b) => s + b.dur, 0), minP = pend.reduce((s, b) => s + b.dur, 0);
  const sueltas = store.get("tareas").filter((t) => t.hecha && t.completada && new Date(t.completada).toDateString() === aFecha(H.fecha).toDateString() && !bs.some((b) => b.tareaId === t.id));
  const pct = bs.length ? Math.round((hechos.length / bs.length) * 100) : 0;
  const porEtq = etiquetas().map((e) => ({ e, m: hechos.filter((b) => etiquetaB(b) === e.id).reduce((s, b) => s + b.dur, 0) }));
  const otros = hechos.filter((b) => !etiquetaB(b)).reduce((s, b) => s + b.dur, 0);
  const max = Math.max(60, ...porEtq.map((x) => x.m), otros);
  const fila = (b, ok) => { const col = colorBloque(b); return `<div class="ci ${ok ? "ok" : ""}"><div class="tx"><div class="tt">${esc(NOMBRE[b.tipo] && b.tipo !== "estudio" ? NOMBRE[b.tipo] : b.titulo)}</div><div class="sub">${mm(b.ini)} – ${mm(b.ini + b.dur)}</div></div>
    <span class="pill" style="background:${col};color:${tinta(col)}">${b.tipo === "tarea" ? esc(dep(store.get("tareas").find((t) => t.id === b.tareaId)?.depId)?.nombre || "Tarea") : b.tipo === "estudio" ? "EXAMEN" : b.tipo === "libre" ? "Bloque" : esc(b.titulo)}</span>
    ${ok ? `<button class="okb" data-cd="${b.id}" title="Desmarcar">✓ Hecha</button>` : `<div class="acc2"><button class="mini v" data-ch="${b.id}">Hecha</button>${b.enlazado ? "" : `<button class="mini" data-cm="${b.id}">Mañana</button>`}</div>`}</div>`; };
  const manana = sumaDias(H.fecha, 1);
  const exM = store.get("tareas").filter((t) => t.examen && !t.hecha && t.fecha === manana);
  $("#app").innerHTML = `${cabecera("Cierre del día", fCorta(H.fecha))}<div class="cierre-layout"><div>
    ${bs.length ? `<div class="card resumen"><div class="anillo"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(47,58,48,.12)" stroke-width="4"/><circle cx="18" cy="18" r="15.5" fill="none" stroke="#768E78" stroke-width="4" stroke-dasharray="${pct} 100" pathLength="100" stroke-linecap="round" transform="rotate(-90 18 18)"/></svg><b>${hechos.length}/${bs.length}</b></div>
      <div><b style="font-size:16px">${hechos.length} de ${bs.length} bloques hechos</b><div class="sub">${durTxt(min || 0) === "0 min" ? "0 h" : durTxt(min)} de trabajo${minP ? ` · ${durTxt(minP)} sin terminar` : ""}${sueltas.length ? ` · +${sueltas.length} tarea(s) fuera del horario` : ""}</div></div></div>
    <div class="card">${porEtq.map(({ e, m }) => `<div class="rb"><span>${esc(e.nombre)}</span><div class="rbt"><div style="width:${(m / max) * 100}%;background:${e.color}"></div></div><b>${m ? durTxt(m) : "—"}</b></div>`).join("")}${otros ? `<div class="rb"><span>Otros</span><div class="rbt"><div style="width:${(otros / max) * 100}%;background:#C6C09C"></div></div><b>${durTxt(otros)}</b></div>` : ""}</div>` : `<div class="card"><div class="vacio">No hay bloques en el horario de este día. Lo que tachaste en Tareas sale abajo.</div></div>`}
    </div><div>
    ${hechos.length || sueltas.length ? `<div class="card"><h3><span class="dot" style="background:#768E78"></span>Completadas</h3>${hechos.map((b) => fila(b, true)).join("")}${sueltas.map((t) => `<div class="ci ok"><div class="tx"><div class="tt">${esc(t.titulo)}</div><div class="sub">marcada en Tareas</div></div>${dep(t.depId) ? `<span class="pill" style="background:${dep(t.depId).color};color:${tinta(dep(t.depId).color)}">${esc(dep(t.depId).nombre)}</span>` : ""}<span class="okb">✓ Hecha</span></div>`).join("")}</div>` : ""}
    ${pend.length ? `<div class="card"><h3><span class="dot" style="background:#D66842"></span>Sigue en desarrollo</h3>${pend.map((b) => fila(b, false)).join("")}<button class="btn gris" data-ca="todoManana" style="margin-top:8px">⏭ Pasar todo lo pendiente a mañana</button></div>` : ""}
    ${exM.map((t) => `<div class="card exaviso"><span class="minisello" style="width:44px;height:40px"></span><div><b>Mañana: ${esc(t.titulo)}</b><br><span class="sub">${t.hora ? t.hora + " · " : ""}Márcalo en Tareas cuando lo entregues.</span></div></div>`).join("")}</div></div>`;
  const app = $("#app");
  app.querySelectorAll("[data-hd]").forEach((b) => (b.onclick = () => { const n = +b.dataset.hd; H.fecha = n === 0 ? hoyISO() : sumaDias(H.fecha, n); repintar(); }));
  app.querySelectorAll("[data-ch]").forEach((b) => (b.onclick = () => marcar(b.dataset.ch, true)));
  app.querySelectorAll("[data-cd]").forEach((b) => (b.onclick = () => marcar(b.dataset.cd, false)));
  app.querySelectorAll("[data-cm]").forEach((b) => (b.onclick = () => aManana(b.dataset.cm)));
  const tm = app.querySelector('[data-ca="todoManana"]'); if (tm) tm.onclick = async () => { for (const b of pend.filter((x) => !x.enlazado)) await aManana(b.id); toast("Lo pendiente pasa a mañana"); };
}
async function marcar(id, v) {
  const b = colocados().find((x) => x.id === id); if (!b) return;
  if (b.tipo === "tarea") await store.update("tareas", b.tareaId, { hecha: v, completada: v ? Date.now() : null, mod: Date.now() });
  else { b.hecho = v; await guardar(); }
}
export const refrescarHorario = () => { H.cargado = ""; repintar(); };
