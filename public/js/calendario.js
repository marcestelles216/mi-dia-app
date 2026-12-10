// Pestaña Calendario: vistas Mes / Semana / Agenda, hoja del día y hoja de evento.
import { store } from "./store.js";
import { $, S, esc, aj, dep, deps, etq, etiquetas, depsDe, tinta, hoyISO, aFecha, fISO, sumaDias, fLarga, durTxt, selloActivo, abrirCapa, cerrarCapa, toast, MESES } from "./util.js";
import * as GC from "./gcal.js";
import { modoPrep, ponerPrep } from "./horario.js";

let ctx = {}; // { hojaTarea, alternarHecha }
export const initCalendario = (c) => (ctx = c);
const C = (S.cal = { vista: "mes", ref: hoyISO(), evs: [], rango: "", cargando: false });
const DS = ["L", "M", "X", "J", "V", "S", "D"];
const NOMBRES_MES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const lunesDe = (iso) => { const d = aFecha(iso); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return fISO(d); };
const hhmm = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
const LH = 15;
const LIM = () => (innerWidth >= 1000 ? 6 : 3); // en el ordenador caben más eventos por día

/* ---------- tareas enlazadas a un evento ---------- */
export const tareaDeEvento = (e) => store.get("tareas").find((t) => t.evento?.id === e.id && t.evento?.calId === e.calId);
const enlazadaConEvento = (t) => t.evento && C.evs.some((e) => e.id === t.evento.id);

/* ---------- colores y filtro ---------- */
const depsDeCal = (calId) => deps().filter((d) => GC.calPorNombre(d.calendario)?.id === calId);
export function depDeEvento(e) {
  if (e.depId && dep(e.depId)) return dep(e.depId);
  const ds = depsDeCal(e.calId);
  return ds.length === 1 ? ds[0] : null;
}
function etiquetaDeEvento(e) {
  const d = depDeEvento(e); if (d) return d.etiquetaId;
  const ds = depsDeCal(e.calId); const es = [...new Set(ds.map((x) => x.etiquetaId))];
  return es.length === 1 ? es[0] : null;
}
function colorEvento(e) {
  if (e.calId === GC.calExamen()?.id) return "#FCC88A";
  const d = depDeEvento(e); if (d) return d.color;
  const eid = etiquetaDeEvento(e); if (eid) return etq(eid)?.color;
  return GC.calPorId(e.calId)?.color || "#C9C4B8";
}
const pasaFiltro = (eid) => S.filtro === "todo" || eid === S.filtro;

/* ---------- datos del rango ---------- */
function rangoVista() {
  if (C.vista === "mes") { const d = aFecha(C.ref); const p = fISO(new Date(d.getFullYear(), d.getMonth(), 1)); const u = fISO(new Date(d.getFullYear(), d.getMonth() + 1, 0)); return [lunesDe(p), sumaDias(lunesDe(u), 6)]; }
  if (C.vista === "semana") { const l = lunesDe(C.ref); return [l, sumaDias(l, 6)]; }
  return [C.ref, sumaDias(C.ref, 34)];
}
async function cargar(forzar = false) {
  const [a, b] = rangoVista(), k = a + b;
  if (GC.G.estado !== "conectado") { C.evs = []; return; }
  C.cargando = true;
  try {
    const evs = await GC.eventos(a, b, forzar);
    if (k === rangoVista().join("")) { C.evs = evs; C.rango = k; }
  } catch (e) { if (e.message !== "sin-token") toast("No se pudo leer Google Calendar: " + e.message); }
  C.cargando = false;
  if (S.vista === "cal") pintarCalendario(false);
}
GC.onCambio(() => { if (S.vista === "cal") { pintarCalendario(false); cargar(); } });

// Items del día: eventos (sin los exámenes enlazados a tareas) + tareas con fecha
function itemsRango() {
  const ts = store.get("tareas").filter((t) => t.fecha && !t.hecha);
  const gIds = new Set(ts.map((t) => t.gId).filter(Boolean)), tIds = new Set(store.get("tareas").map((t) => t.id));
  const evs = C.evs.filter((e) => !gIds.has(e.id) && !(e.tarea && tIds.has(e.tarea)) && !store.get("tareas").some((t) => t.gId === e.id))
    .filter((e) => pasaFiltro(etiquetaDeEvento(e)));
  const tareas = ts.filter((t) => pasaFiltro(dep(t.depId)?.etiquetaId));
  return { evs, tareas };
}
function delDia(iso, it) {
  const todoDia = it.evs.filter((e) => e.todoDia && e.dIni <= iso && e.dFin >= iso);
  const conHora = it.evs.filter((e) => !e.todoDia && e.dIni <= iso && e.dFin >= iso).sort((a, b) => a.hIni - b.hIni);
  const tareas = it.tareas.filter((t) => t.fecha === iso).sort((a, b) => (b.examen ? 1 : 0) - (a.examen ? 1 : 0));
  return { todoDia, conHora, tareas };
}
// reparte barras de varios días en líneas (para que no se pisen)
function lineas(segs) {
  segs.sort((a, b) => a.c0 - b.c0 || b.c1 - b.c0 - (a.c1 - a.c0));
  const ls = [];
  for (const s of segs) { let i = ls.findIndex((l) => l.every((o) => s.c0 > o.c1 || s.c1 < o.c0)); if (i < 0) { ls.push([]); i = ls.length - 1; } ls[i].push(s); s.l = i; }
  return ls.length;
}
function barra(s, top) {
  const col = colorEvento(s.e);
  return `<div class="btd${s.ci ? " ci" : ""}${s.cd ? " cdr" : ""}" data-ev="${esc(s.e.calId)}|${esc(s.e.id)}" style="left:calc(${s.c0}*100%/7 + 2px);width:calc(${s.c1 - s.c0 + 1}*100%/7 - 4px);top:${top + s.l * LH}px;background:${col};color:${tinta(col)}">${esc(s.e.titulo)}</div>`;
}

/* ---------- vistas ---------- */
function vistaMes(it) {
  const [a] = rangoVista(), mes = aFecha(C.ref).getMonth(), hoy = hoyISO();
  let filas = "";
  for (let w = 0; w < 6; w++) {
    const l = sumaDias(a, w * 7);
    if (w > 3 && aFecha(l).getMonth() !== mes) break;
    const dias = [...Array(7)].map((_, i) => sumaDias(l, i)), fin = dias[6];
    const segs = it.evs.filter((e) => e.todoDia && e.dIni <= fin && e.dFin >= l).map((e) => {
      const lo = e.dIni < l ? l : e.dIni, hi = e.dFin > fin ? fin : e.dFin;
      return { e, c0: dias.indexOf(lo), c1: dias.indexOf(hi), ci: e.dIni < l, cd: e.dFin > fin };
    });
    const nl = lineas(segs);
    const celdas = dias.map((d) => {
      const x = delDia(d, it), chips = [];
      x.tareas.filter((t) => !enlazadaConEvento(t)).forEach((t) => { const dp = dep(t.depId); const c = t.examen ? "#FCC88A" : dp?.color || "#ddd"; chips.push(`<div class="ev${t.examen ? " exa" : " tar"}" style="background:${c};color:${tinta(c)}">${esc(t.titulo)}</div>`); });
      x.conHora.forEach((e) => { const c = colorEvento(e), t = tareaDeEvento(e); chips.push(`<div class="ev" style="background:${c};color:${tinta(c)}">${t ? (t.hecha ? "✓ " : "☑ ") : ""}${esc(e.titulo)}</div>`); });
      const exa = x.tareas.some((t) => t.examen);
      return `<div class="cd${aFecha(d).getMonth() !== mes ? " fuera" : ""}${d === hoy ? " hoy" : ""}" data-dia="${d}"><div class="n">${aFecha(d).getDate()}</div><div style="height:${nl * LH}px"></div>
        ${chips.slice(0, LIM()).join("")}${chips.length > LIM() ? `<div class="mas">+${chips.length - LIM()}</div>` : ""}${exa ? '<span class="msel"></span>' : ""}</div>`;
    }).join("");
    filas += `<div class="semana">${celdas}${segs.map((s) => barra(s, 21)).join("")}</div>`;
  }
  return `<div class="card mesc"><div class="dsem">${DS.map((x) => `<span>${x}</span>`).join("")}</div><div class="gridm">${filas}</div></div>`;
}

function vistaSemana(it) {
  const l = lunesDe(C.ref), dias = [...Array(7)].map((_, i) => sumaDias(l, i)), hoy = hoyISO();
  const segs = it.evs.filter((e) => e.todoDia && e.dIni <= dias[6] && e.dFin >= l).map((e) => ({ e, c0: dias.indexOf(e.dIni < l ? l : e.dIni), c1: dias.indexOf(e.dFin > dias[6] ? dias[6] : e.dFin), ci: e.dIni < l, cd: e.dFin > dias[6] }));
  const nl = lineas(segs);
  const porDia = dias.map((d) => delDia(d, it));
  let h0 = 8, h1 = 22;
  porDia.forEach((x) => x.conHora.forEach((e) => { if (e.dIni === e.dFin) { h0 = Math.min(h0, e.hIni.getHours()); h1 = Math.max(h1, e.hFin.getHours() + (e.hFin.getMinutes() ? 1 : 0)); } }));
  const H = 34, horas = [...Array(h1 - h0)].map((_, i) => h0 + i);
  const cols = dias.map((d, i) => {
    const evs = porDia[i].conHora.map((e) => {
      const ini = e.dIni < d ? h0 * 60 : e.hIni.getHours() * 60 + e.hIni.getMinutes();
      const fin = e.dFin > d ? h1 * 60 : e.hFin.getHours() * 60 + e.hFin.getMinutes();
      return { e, ini: Math.max(ini, h0 * 60), fin: Math.min(Math.max(fin, ini + 20), h1 * 60) };
    });
    // solapes: columnas dentro del día
    const colsD = [];
    evs.sort((a, b) => a.ini - b.ini).forEach((x) => { let c = colsD.findIndex((fin) => fin <= x.ini); if (c < 0) { colsD.push(0); c = colsD.length - 1; } colsD[c] = x.fin; x.c = c; });
    const n = Math.max(1, colsD.length);
    return `<div class="sbody" data-dia="${d}" style="height:${H * horas.length}px">${evs.map((x) => { const col = colorEvento(x.e); return `<div class="sev" data-ev="${esc(x.e.calId)}|${esc(x.e.id)}" style="top:${((x.ini - h0 * 60) / 60) * H}px;height:${((x.fin - x.ini) / 60) * H - 2}px;left:calc(${x.c}*100%/${n} + 1px);width:calc(100%/${n} - 2px);background:${col};color:${tinta(col)}">${esc(x.e.titulo)}</div>`; }).join("")}</div>`;
  }).join("");
  const sinHora = dias.flatMap((d, i) => porDia[i].tareas.filter((t) => !enlazadaConEvento(t)).map((t) => `${esc(t.titulo)} (${DS[i].toLowerCase()})`));
  return `<div class="card" style="padding:8px 6px"><div class="semg"><div class="hcol"><div class="hh"></div><div class="tdl" style="height:${nl * LH + 6}px">${nl ? "todo el día" : ""}</div>${horas.map((h) => `<div style="height:${H}px">${h}</div>`).join("")}</div>
    <div style="flex:1;min-width:0"><div class="semh">${dias.map((d, i) => `<div class="sh${d === hoy ? " shoy" : ""}" data-dia="${d}">${DS[i]}<b>${aFecha(d).getDate()}</b>${porDia[i].tareas.some((t) => t.examen) ? '<span class="msel2"></span>' : ""}</div>`).join("")}</div>
    <div class="tdz" style="height:${nl * LH + 6}px">${segs.map((s) => barra(s, 2)).join("")}</div><div class="semb">${cols}</div></div></div></div>
    ${sinHora.length ? `<div class="card" style="padding:9px 14px"><div class="sub" style="margin:0"><b>Tareas de la semana:</b> ${sinHora.join(" · ")}</div></div>` : ""}`;
}

function vistaAgenda(it) {
  let h = "", hay = false;
  for (let i = 0; i < 35; i++) {
    const d = sumaDias(C.ref, i), x = delDia(d, it);
    if (!x.todoDia.length && !x.conHora.length && !x.tareas.length) continue;
    hay = true;
    h += `<div class="card ag"><h3 data-dia="${d}">${fLarga(aFecha(d))}${d === hoyISO() ? ' <span class="etq">hoy</span>' : ""}</h3>
      ${x.todoDia.map((e) => filaEvento(e, d)).join("")}${x.conHora.map((e) => filaEvento(e, d)).join("")}${x.tareas.map(filaTareaCal).join("")}</div>`;
  }
  return h || `<div class="card"><div class="vacio">Nada en las próximas semanas.</div></div>`;
}

function filaEvento(e, d) {
  const col = colorEvento(e), cal = GC.calPorId(e.calId), dp = depDeEvento(e);
  let hora;
  if (e.todoDia) { const n = Math.round((aFecha(e.dFin) - aFecha(e.dIni)) / 864e5) + 1; hora = n > 1 ? `<span class="hora">todo<br>el día</span>` : `<span class="hora">todo<br>el día</span>`; }
  else hora = `<span class="hora">${e.dIni < d ? "…" : hhmm(e.hIni)}<br><i>${e.dFin > d ? "…" : hhmm(e.hFin)}</i></span>`;
  const extra = e.todoDia && e.dIni !== e.dFin ? ` · día ${Math.round((aFecha(d) - aFecha(e.dIni)) / 864e5) + 1} de ${Math.round((aFecha(e.dFin) - aFecha(e.dIni)) / 864e5) + 1}` : "";
  return `<div class="fev" data-ev="${esc(e.calId)}|${esc(e.id)}">${hora}<span class="barra" style="background:${col}"></span><div><b>${(() => { const t = tareaDeEvento(e); return t ? (t.hecha ? "✓ " : "☑ ") : ""; })()}${esc(e.titulo)}</b><small>📅 ${esc(cal?.nombre || "")}${dp ? " · " + esc(dp.nombre) : ""}${extra}${e.lugar ? " · " + esc(e.lugar) : ""}</small>${e.descripcion ? `<small class="desc">${esc(e.descripcion.replace(/<[^>]+>/g, " ").slice(0, 140))}</small>` : ""}</div></div>`;
}
function filaTareaCal(t) {
  const dp = dep(t.depId);
  return `<div class="tarea"><button class="cb" data-a="hecha" data-id="${t.id}"></button><div class="tx" data-a="editar" data-id="${t.id}"><div class="tt">${t.examen ? '<span class="minisello"></span> ' : ""}${esc(t.titulo)}</div><div class="sub">${t.examen ? "EXAMEN · " : ""}${t.hora ? t.hora + " · " : ""}${durTxt(t.duracion || 60)}</div>${t.notas ? `<div class="desc">📝 ${esc(t.notas.split("\n")[0].slice(0, 120))}</div>` : ""}</div>${dp ? `<span class="pill" style="background:${dp.color};color:${tinta(dp.color)}">${esc(dp.nombre)}</span>` : ""}</div>`;
}

/* ---------- pantalla ---------- */
export function pintarCalendario(recargar = true) {
  const [a, b] = rangoVista();
  if (recargar || C.rango !== a + b) { if (C.rango !== a + b) C.evs = C.rango ? C.evs : []; cargar(); }
  const it = itemsRango();
  const d = aFecha(C.ref);
  const titulo = C.vista === "mes" ? NOMBRES_MES[d.getMonth()] : C.vista === "semana" ? "Semana" : "Agenda";
  const l = lunesDe(C.ref);
  const sub = C.vista === "mes" ? `${d.getFullYear()} · toca un día para verlo` : C.vista === "semana" ? `${aFecha(l).getDate()} ${MESES[aFecha(l).getMonth()]} – ${aFecha(sumaDias(l, 6)).getDate()} ${MESES[aFecha(sumaDias(l, 6)).getMonth()]}` : `desde ${fLarga(d)}`;
  const g = GC.G;
  const aviso = g.estado === "conectado" ? "" : g.estado === "sin-id"
    ? `<div class="card aviso">Esta versión no tiene el ID de Google Calendar. Vuelve a ejecutar PUBLICAR.bat y recarga la página.</div>`
    : `<div class="card aviso"><div>${g.estado === "conectando" ? "Conectando con Google Calendar…" : "Google Calendar no está conectado (el permiso dura una hora y se renueva con un toque)."}${g.error ? `<div class="sub">${esc(g.error)}</div>` : ""}</div>${g.estado === "conectando" ? "" : '<button class="btn" data-a="gconectar" style="margin:0;width:auto;padding:9px 14px">Conectar</button>'}</div>`;
  $("#app").innerHTML = `<div class="top"><div><h1>${titulo}</h1><small>${sub}${C.cargando ? " · actualizando…" : ""}</small></div>
    <div class="botcal"><button class="redondo" data-cal="prev" aria-label="Anterior">‹</button><button class="redondo" data-cal="hoy" aria-label="Hoy" style="font-size:12px;font-weight:800">Hoy</button><button class="redondo" data-cal="next" aria-label="Siguiente">›</button><button class="redondo" data-a="ajustes" aria-label="Ajustes">⚙︎</button></div></div>
    <div class="seg2">${[["mes", "Mes"], ["semana", "Semana"], ["agenda", "Agenda"]].map(([k, t]) => `<button class="${C.vista === k ? "on" : ""}" data-calv="${k}">${t}</button>`).join("")}</div>
    <div class="chips"><button class="chip ${S.filtro === "todo" ? "on" : ""}" data-a="filtro" data-id="todo">Todo</button>${etiquetas().map((e) => `<button class="chip ${S.filtro === e.id ? "on" : ""}" data-a="filtro" data-id="${e.id}" style="background:${e.color};color:${tinta(e.color)}">${esc(e.nombre)}</button>`).join("")}</div>
    ${aviso}${C.vista === "mes" ? vistaMes(it) : C.vista === "semana" ? vistaSemana(it) : vistaAgenda(it)}
    <button class="fab" data-a="nuevoEv" aria-label="Nuevo">+</button>`;
  enlazar();
}

function mover(n) {
  const d = aFecha(C.ref);
  if (C.vista === "mes") C.ref = fISO(new Date(d.getFullYear(), d.getMonth() + n, 1));
  else C.ref = sumaDias(C.ref, n * (C.vista === "semana" ? 7 : 14));
  pintarCalendario();
}
function enlazar() {
  const app = $("#app");
  app.querySelectorAll("[data-cal]").forEach((b) => (b.onclick = () => { const k = b.dataset.cal; if (k === "hoy") { C.ref = hoyISO(); pintarCalendario(); } else mover(k === "next" ? 1 : -1); }));
  app.querySelectorAll("[data-calv]").forEach((b) => (b.onclick = () => { C.vista = b.dataset.calv; if (C.vista === "agenda") C.ref = hoyISO(); pintarCalendario(); }));
  app.querySelectorAll("[data-ev]").forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); const [c, id] = b.dataset.ev.split("|"); const e = C.evs.find((x) => x.calId === c && x.id === id); if (e) hojaEvento(e); }));
  app.querySelectorAll("[data-dia]").forEach((b) => (b.onclick = () => hojaDia(b.dataset.dia)));
  // deslizar para cambiar de mes/semana
  let x0 = null;
  app.ontouchstart = (e) => { x0 = e.touches[0].clientX; };
  app.ontouchend = (e) => { if (x0 === null || $("#capa.on")) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 70 && C.vista !== "agenda") mover(dx < 0 ? 1 : -1); };
}

/* ---------- hoja del día ---------- */
export function hojaDia(iso) {
  C.diaAbierto = iso;
  const it = itemsRango(), x = delDia(iso, it);
  const exas = x.tareas.filter((t) => t.examen), resto = x.tareas.filter((t) => !t.examen);
  const c = abrirCapa(`<h2 class="cap">${fLarga(aFecha(iso))}</h2>
    ${exas.map((t) => `<div class="card examen" data-a="editar" data-id="${t.id}" style="margin:24px 0 12px"><div class="sello" style="width:90px;height:84px;top:-20px"></div><span class="etq">EXAMEN · ${esc(etq(dep(t.depId)?.etiquetaId)?.nombre || "")}</span><div class="tt" style="font-size:15.5px">${esc(t.titulo)}</div><div class="meta">${t.hora ? t.hora + " · " : ""}${esc(dep(t.depId)?.nombre || "")}</div></div>`).join("")}
    ${x.todoDia.length ? `<div class="lbl">Todo el día</div>${x.todoDia.map((e) => { const col = colorEvento(e); const n = Math.round((aFecha(e.dFin) - aFecha(e.dIni)) / 864e5) + 1; return `<div class="btdg" data-ev="${esc(e.calId)}|${esc(e.id)}" style="background:${col};color:${tinta(col)}">${esc(e.titulo)}${n > 1 ? `<span> · ${aFecha(e.dIni).getDate()} ${MESES[aFecha(e.dIni).getMonth()]} – ${aFecha(e.dFin).getDate()} ${MESES[aFecha(e.dFin).getMonth()]} · día ${Math.round((aFecha(iso) - aFecha(e.dIni)) / 864e5) + 1} de ${n}</span>` : ""}</div>`; }).join("")}` : ""}
    ${x.conHora.length ? `<div class="lbl">Eventos · Google Calendar</div>${x.conHora.map((e) => filaEvento(e, iso)).join("")}` : ""}
    ${resto.length ? `<div class="lbl">Tareas con fecha</div>${resto.map(filaTareaCal).join("")}` : ""}
    ${!exas.length && !x.todoDia.length && !x.conHora.length && !resto.length ? `<div class="vacio" style="padding:10px 0">Día libre 🐸</div>` : ""}
    <div class="fila"><button class="btn gris" id="masEv" style="margin-top:10px">+ Evento</button><button class="btn" id="masTa" style="margin-top:10px">+ Tarea</button></div>`);
  c.querySelectorAll(".hoja [data-ev]").forEach((b) => (b.onclick = () => { const [ci, id] = b.dataset.ev.split("|"); const e = C.evs.find((y) => y.calId === ci && y.id === id); if (e) hojaEvento(e); }));
  $("#masEv").onclick = () => hojaEvento(null, iso);
  $("#masTa").onclick = () => ctx.hojaTarea(null, { fecha: iso });
}

/* ---------- hoja de evento ---------- */
export function hojaEvento(e, iso) {
  if (GC.G.estado !== "conectado") return toast("Conecta Google Calendar para crear eventos");
  const nuevo = !e, dia = iso || C.diaAbierto || hoyISO();
  const calOrig = e ? GC.calPorId(e.calId) : null;
  const soloLectura = e && calOrig && !calOrig.escribir;
  const f = e ? { titulo: e.titulo, depId: depDeEvento(e)?.id || null, calId: e.calId, todoDia: e.todoDia, dIni: e.dIni, dFin: e.dFin, hIniTxt: e.hIni ? hhmm(e.hIni) : "10:00", hFinTxt: e.hFin ? hhmm(e.hFin) : "11:00", lugar: e.lugar, descripcion: (e.descripcion || "").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""), tarea: e.tarea, prep: modoPrep(e) }
    : { titulo: "", depId: null, calId: GC.calPorNombre("Principal")?.id, todoDia: false, dIni: dia, dFin: dia, hIniTxt: "10:00", hFinTxt: "11:00", lugar: "", descripcion: "", prep: "con" };
  const escribibles = GC.G.calendarios.filter((c) => c.escribir);
  const pintar = () => {
    const c = abrirCapa(`<h2>${nuevo ? "Nuevo evento" : soloLectura ? "Evento (solo lectura)" : "Editar evento"}</h2>
      <input class="campo" id="evt" placeholder="Título" value="${esc(f.titulo)}" ${soloLectura ? "disabled" : ""}>
      <div class="lbl">Departamento <span style="text-transform:none;font-weight:600">(elige y se pone su calendario)</span></div>
      ${etiquetas().map((et) => `<div class="grupo"><b>${esc(et.nombre)}</b>${depsDe(et.id).map((x) => `<button class="chip ${f.depId === x.id ? "on" : ""}" data-dep="${x.id}" style="background:${x.color};color:${tinta(x.color)}">${esc(x.nombre)}</button>`).join("")}</div>`).join("")}
      <div class="fila"><label class="caja"><span>Calendario</span><select id="evc" ${soloLectura ? "disabled" : ""}>${(soloLectura ? [calOrig] : escribibles).map((x) => `<option value="${esc(x.id)}" ${x.id === f.calId ? "selected" : ""}>${esc(x.nombre)}</option>`).join("")}</select></label></div>
      <div class="interruptor" id="swTd" style="background:var(--field)"><div class="t"><b>Todo el día</b></div><span class="sw ${f.todoDia ? "on" : ""}"></span></div>
      ${f.todoDia ? `<div class="fila"><label class="caja"><span>Desde</span><input type="date" id="evd1" value="${f.dIni}"></label><label class="caja"><span>Hasta</span><input type="date" id="evd2" value="${f.dFin}"></label></div>`
        : `<div class="fila"><label class="caja"><span>Día</span><input type="date" id="evd1" value="${f.dIni}"></label></div><div class="fila"><label class="caja"><span>Empieza</span><input type="time" id="evh1" value="${f.hIniTxt}"></label><label class="caja"><span>Termina</span><input type="time" id="evh2" value="${f.hFinTxt}"></label></div>`}
      <div class="fila"><label class="caja"><span>Lugar (opcional)</span><input id="evl" value="${esc(f.lugar || "")}" ${soloLectura ? "disabled" : ""}></label></div>
      <div class="fila"><label class="caja"><span>Descripción (opcional)</span><textarea id="evdesc" rows="3" placeholder="Notas, enlaces, qué llevar…" ${soloLectura ? "disabled" : ""}>${esc(f.descripcion || "")}</textarea></label></div>
      ${!f.todoDia && !nuevo ? `<div class="lbl">Preparación en el horario</div><div class="grupo">${[["con", "Con preparación"], ["este", "Sin preparación (solo este)"], ...(e?.serieGoogle ? [["siempre", "Sin preparación (siempre que se repita)"]] : [])].map(([k, t]) => `<button class="chip ${f.prep === k ? "on" : ""}" data-prep="${k}">${t}</button>`).join("")}</div>` : ""}
      ${!nuevo ? (() => { const t = tareaDeEvento(e); return `<button class="btn gris" id="evTarea" style="margin-top:12px">${t ? (t.hecha ? "✓ Ver tarea (hecha)" : "☑ Ver tarea") : "☑ Crear tarea de este evento"}</button>`; })() : ""}
      ${soloLectura ? "" : `<button class="btn" id="evg">Guardar</button>`}
      ${nuevo || soloLectura ? "" : `<button class="btn sec" id="evb">Eliminar evento</button>`}`);
    const leer = () => {
      f.titulo = $("#evt").value; f.calId = $("#evc").value; f.lugar = $("#evl").value; f.descripcion = $("#evdesc").value; f.dIni = $("#evd1").value || f.dIni;
      if (f.todoDia) f.dFin = $("#evd2").value || f.dIni; else { f.dFin = f.dIni; f.hIniTxt = $("#evh1").value || f.hIniTxt; f.hFinTxt = $("#evh2").value || f.hFinTxt; }
    };
    const bt = $("#evTarea"); if (bt) bt.onclick = () => {
      const t = tareaDeEvento(e);
      if (t) return ctx.hojaTarea(t);
      const dur = e.todoDia ? 60 : Math.max(15, Math.round((e.hFin - e.hIni) / 60e3));
      ctx.hojaTarea(null, { titulo: e.titulo, depId: depDeEvento(e)?.id || null, fecha: e.dIni, hora: e.todoDia ? null : hhmm(e.hIni), duracion: dur, evento: { calId: e.calId, id: e.id, titulo: e.titulo } });
    };
    c.querySelectorAll("[data-prep]").forEach((b) => (b.onclick = async () => { if (!soloLectura) leer(); f.prep = b.dataset.prep; await ponerPrep(e, f.prep); toast(f.prep === "con" ? "Con preparación" : "Sin preparación en el horario"); pintar(); }));
    if (soloLectura) return;
    c.querySelectorAll("[data-dep]").forEach((b) => (b.onclick = () => {
      leer(); f.depId = f.depId === b.dataset.dep ? null : b.dataset.dep;
      const cal = f.depId && GC.calPorNombre(dep(f.depId).calendario); if (cal?.escribir) f.calId = cal.id; pintar();
    }));
    $("#swTd").onclick = () => { leer(); f.todoDia = !f.todoDia; pintar(); };
    $("#evg").onclick = async () => {
      leer();
      if (!f.titulo.trim()) return toast("Ponle un título");
      if (f.todoDia && f.dFin < f.dIni) return toast("La fecha final es anterior a la inicial");
      if (!f.todoDia && f.hFinTxt <= f.hIniTxt) return toast("La hora de fin debe ser posterior");
      const datos = { ...f, titulo: f.titulo.trim() };
      try {
        cerrarCapa();
        if (nuevo) await GC.crearEvento(f.calId, datos); else await GC.editarEvento(e.calId, e.id, f.calId, datos);
        toast(nuevo ? "Evento creado en Google Calendar" : "Evento guardado"); await cargar(true); if (!nuevo) GC.sincronizarEnlazadas();
      } catch (er) { toast("No se pudo guardar: " + er.message); }
    };
    const bb = $("#evb"); if (bb) bb.onclick = async () => {
      try { cerrarCapa(); await GC.borrarEvento(e.calId, e.id); toast("Evento eliminado"); await cargar(true); } catch (er) { toast("No se pudo borrar: " + er.message); }
    };
  };
  pintar();
}

export const recargarCalendario = () => cargar(true);
