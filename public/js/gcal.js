// Google Calendar: conexión (mientras la app está abierta), lectura y escritura de eventos,
// y sincronización de los EXÁMENES con su calendario. En modo demo usa datos de ejemplo.
import { store } from "./store.js";
import { GOOGLE_CLIENT_ID } from "./config.js";
import { aj, fISO, sumaDias, hoyISO, toast, S, adivinarDep } from "./util.js";

const API = "https://www.googleapis.com/calendar/v3";
const SCOPE = "https://www.googleapis.com/auth/calendar";
const TK = "midia-gtoken";
const listeners = new Set();
export const G = { estado: "desconectado", calendarios: [], error: null }; // desconectado | conectando | conectado | sin-id
const avisar = () => listeners.forEach((f) => f());
export const onCambio = (f) => listeners.add(f);

/* ---------- token ---------- */
let token = null, tokenClient = null, esperando = null;
function tokenGuardado() {
  try { const t = JSON.parse(localStorage.getItem(TK) || "null"); if (t && t.exp > Date.now() + 60e3) return t.v; } catch {}
  return null;
}
function cargarGIS() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.onload = ok; s.onerror = () => ko(new Error("No se pudo cargar Google")); document.head.appendChild(s); });
}
async function pedirToken(interactivo) {
  await cargarGIS();
  if (!tokenClient) tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: GOOGLE_CLIENT_ID, scope: SCOPE,
    callback: (r) => { const p = esperando; esperando = null; if (r.error) return p?.ko(new Error(r.error)); token = r.access_token; localStorage.setItem(TK, JSON.stringify({ v: token, exp: Date.now() + (r.expires_in - 60) * 1000 })); p?.ok(token); },
    error_callback: (e) => { const p = esperando; esperando = null; p?.ko(new Error(e.type || "cancelado")); },
  });
  return new Promise((ok, ko) => { esperando = { ok, ko }; tokenClient.requestAccessToken({ prompt: "", login_hint: S.user?.email }); });
}

async function api(ruta, opt = {}) {
  if (!token) throw new Error("sin-token");
  const r = await fetch(API + ruta, { ...opt, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...(opt.headers || {}) } });
  if (r.status === 401) { token = null; localStorage.removeItem(TK); G.estado = "desconectado"; avisar(); throw new Error("sin-token"); }
  if (r.status === 204) return null;
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error?.message || "Error " + r.status); e.status = r.status; throw e; }
  return j;
}

/* ---------- datos de ejemplo (modo demo) ---------- */
const demo = () => store.demo;
let D = null;
function demoDatos() {
  if (D) return D;
  const h = hoyISO(), d = (n) => sumaDias(h, n);
  const lunes = (() => { const x = new Date(); const w = (x.getDay() + 6) % 7; x.setDate(x.getDate() - w); return fISO(x); })();
  const L = (n) => sumaDias(lunes, n);
  const cals = [["primary", "Principal", "#A08DB0"], ["post", "Postproducción", "#C6C09C"], ["ia", "IA", "#EBDEC0"], ["pg", "Programación Gráfica", "#EBDEC0"], ["tec", "Tecnologías", "#EBDEC0"], ["tfg", "TFG", "#C6C09C"], ["lie", "LIE", "#E79897"], ["exam", "EXAMENES", "#FCC88A"], ["eventos", "Eventos", "#D66842"]]
    .map(([id, summary, backgroundColor]) => ({ id, summary, backgroundColor, primary: id === "primary" }));
  const ev = [];
  const T = (cal, sum, dia, h1, h2, extra = {}) => ev.push({ id: "e" + ev.length, cal, summary: sum, start: { dateTime: `${dia}T${h1}:00` }, end: { dateTime: `${dia}T${h2}:00` }, updated: new Date(0).toISOString(), ...extra });
  const A = (cal, sum, d1, d2, extra = {}) => ev.push({ id: "e" + ev.length, cal, summary: sum, start: { date: d1 }, end: { date: sumaDias(d2, 1) }, updated: new Date(0).toISOString(), ...extra });
  for (let w = -3; w <= 5; w++) {
    const b = (n) => L(w * 7 + n);
    T("post", "Postproducción", b(0), "10:00", "12:00"); T("ia", "IA", b(1), "09:00", "11:00"); T("tec", "Tecnologías", b(1), "12:00", "14:00");
    T("pg", "Programación Gráfica", b(2), "10:00", "12:00"); T("post", "Postproducción", b(3), "10:00", "12:00");
    if (w % 2 === 0) T("tfg", "Tutoría TFG", b(4), "11:00", "12:00");
    T("primary", "Pádel", b(2), "19:00", "20:30", { extendedProperties: { private: { depId: "deporte" } } });
  }
  T("lie", "Sesión fotos Wasted Chef", L(1), "17:30", "18:30", { extendedProperties: { private: { depId: "redes" } } });
  T("lie", "Reunión Locked In", L(4), "18:00", "19:30", { extendedProperties: { private: { depId: "produccion" } } });
  T("primary", "Dentista", d(4), "12:30", "13:15", { extendedProperties: { private: { depId: "citas" } } });
  T("primary", "Cine", d(6), "20:00", "22:30", { extendedProperties: { private: { depId: "salidas" } } });
  A("primary", "Viaje a Valencia", L(4), L(7), { extendedProperties: { private: { depId: "vacaciones" } } });
  A("eventos", "Game jam de invierno con un nombre bastante largo", L(-7), L(-3));
  A("lie", "Campaña Instagram", L(10), L(11), { extendedProperties: { private: { depId: "redes" } } });
  A("primary", "Cumpleaños de mi prima", L(12), L(12), { extendedProperties: { private: { depId: "salidas" } } });
  A("eventos", "Feria indie: stand de Wasted Chef", L(19), L(20));
  A("exam", "Examen final Tecnologías (creado en Google)", d(25), d(25));
  A("exam", "Semana de exámenes", d(9), d(13));
  return (D = { cals, ev });
}
function demoApi(ruta, opt = {}) {
  const dd = demoDatos(), m = opt.method || "GET";
  if (ruta.startsWith("/users/me/calendarList")) return { items: dd.cals };
  const calId = ruta.split("/")[2] && decodeURIComponent(ruta.split("/")[2].split("?")[0]);
  const evId = ruta.split("/")[4] && decodeURIComponent(ruta.split("/")[4].split("?")[0]);
  if (m === "GET" && !evId) {
    const q = new URLSearchParams(ruta.split("?")[1]); const t0 = q.get("timeMin").slice(0, 10), t1 = q.get("timeMax").slice(0, 10);
    return { items: dd.ev.filter((e) => e.cal === calId && (e.start.date || e.start.dateTime.slice(0, 10)) < t1 && (e.end.date || e.end.dateTime.slice(0, 10)) >= t0) };
  }
  if (m === "GET") { const e = dd.ev.find((x) => x.id === evId); if (!e) { const er = new Error("404"); er.status = 404; throw er; } return e; }
  if (m === "POST") { const e = { ...JSON.parse(opt.body), id: "n" + Date.now() + Math.random().toString(36).slice(2, 5), cal: calId, updated: new Date().toISOString() }; dd.ev.push(e); return e; }
  if (m === "PATCH") { const e = dd.ev.find((x) => x.id === evId); Object.assign(e, JSON.parse(opt.body), { updated: new Date().toISOString() }); return e; }
  if (m === "DELETE") { dd.ev = dd.ev.filter((x) => x.id !== evId); return null; }
}
const llamar = (ruta, opt) => (demo() ? Promise.resolve(demoApi(ruta, opt)) : api(ruta, opt));

/* ---------- conexión ---------- */
export async function conectar(interactivo = false) {
  if (demo()) { G.estado = "conectado"; await cargarCalendarios(); return true; }
  if (!GOOGLE_CLIENT_ID) { G.estado = "sin-id"; avisar(); return false; }
  token = token || tokenGuardado();
  try {
    if (!token) {
      if (!interactivo) { G.estado = "desconectado"; avisar(); return false; }
      G.estado = "conectando"; avisar(); await pedirToken(true);
    }
    await cargarCalendarios(); G.estado = "conectado"; G.error = null;
    if (!aj().calendario?.conectado) store.setAjustes({ calendario: { ...(aj().calendario || {}), conectado: true } });
    avisar(); return true;
  } catch (e) { G.estado = "desconectado"; G.error = e.message; avisar(); return false; }
}
export function desconectar() {
  if (token && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(token, () => {});
  token = null; localStorage.removeItem(TK); G.estado = "desconectado"; cache.clear();
  store.setAjustes({ calendario: { ...(aj().calendario || {}), conectado: false } }); avisar();
}

async function cargarCalendarios() {
  const r = await llamar("/users/me/calendarList?minAccessRole=reader");
  G.calendarios = (r.items || []).map((c) => ({ id: c.id, nombre: c.primary ? "Principal" : c.summaryOverride || c.summary, color: c.backgroundColor, primario: !!c.primary, escribir: c.accessRole !== "reader" && c.accessRole !== "freeBusyReader" }));
  if (demo()) G.calendarios.forEach((c) => (c.escribir = true));
}
const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
export const calPorNombre = (n) => G.calendarios.find((c) => norm(c.nombre) === norm(n)) || (norm(n) === "principal" ? G.calendarios.find((c) => c.primario) : null);
export const calPorId = (id) => G.calendarios.find((c) => c.id === id);
export const calExamen = () => calPorNombre(aj().calendario?.calExamen || "EXAMENES");
// Calendarios que se muestran: los de los departamentos + EXÁMENES + los que actives a mano.
export function calsVisibles() {
  const set = new Set();
  store.get("departamentos").forEach((d) => { const c = calPorNombre(d.calendario); if (c) set.add(c.id); });
  const ex = calExamen(); if (ex) set.add(ex.id);
  const extra = aj().calendario?.extra || {};
  G.calendarios.forEach((c) => { if (extra[c.id] === true) set.add(c.id); if (extra[c.id] === false) set.delete(c.id); });
  return [...set];
}

/* ---------- eventos ---------- */
const cache = new Map(); // "calId|desde|hasta" -> {t, items}
function aEvento(e, calId) {
  const todoDia = !!e.start?.date;
  const ini = todoDia ? e.start.date : e.start.dateTime;
  const fin = todoDia ? sumaDias(e.end.date, -1) : e.end.dateTime;
  return {
    id: e.id, calId, titulo: e.summary || "(sin título)", todoDia,
    dIni: todoDia ? ini : fISO(new Date(ini)), dFin: todoDia ? fin : fISO(new Date(fin)),
    hIni: todoDia ? null : new Date(ini), hFin: todoDia ? null : new Date(fin),
    depId: e.extendedProperties?.private?.depId || null, tarea: e.extendedProperties?.private?.midiaTask || null,
    lugar: e.location || "", descripcion: e.description || "", serieGoogle: e.recurringEventId || null, updated: e.updated, raw: e,
  };
}
export async function eventos(desde, hasta, forzar = false) {
  if (G.estado !== "conectado") return [];
  const ids = calsVisibles(), out = [];
  await Promise.all(ids.map(async (id) => {
    const k = `${id}|${desde}|${hasta}`, c = cache.get(k);
    if (c && !forzar && Date.now() - c.t < 5 * 60e3) return out.push(...c.items);
    const items = [];
    let pageToken = "";
    do {
      const q = new URLSearchParams({ timeMin: desde + "T00:00:00Z", timeMax: sumaDias(hasta, 1) + "T23:59:59Z", singleEvents: "true", orderBy: "startTime", maxResults: "250", ...(pageToken ? { pageToken } : {}) });
      const r = await llamar(`/calendars/${encodeURIComponent(id)}/events?${q}`);
      (r.items || []).filter((e) => e.status !== "cancelled").forEach((e) => items.push(aEvento(e, id)));
      pageToken = r.nextPageToken || "";
    } while (pageToken);
    const filtrados = items.filter((e) => e.dFin >= desde && e.dIni <= hasta);
    cache.set(k, { t: Date.now(), items: filtrados }); out.push(...filtrados);
  }));
  return out;
}
export const invalidar = () => cache.clear();

function cuerpo(ev) {
  const b = { summary: ev.titulo, location: ev.lugar || undefined, description: ev.descripcion ?? undefined, extendedProperties: { private: { ...(ev.depId ? { depId: ev.depId } : {}), ...(ev.tarea ? { midiaTask: ev.tarea } : {}) } } };
  if (ev.todoDia) { b.start = { date: ev.dIni }; b.end = { date: sumaDias(ev.dFin || ev.dIni, 1) }; }
  else { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; b.start = { dateTime: `${ev.dIni}T${ev.hIniTxt}:00`, timeZone: tz }; b.end = { dateTime: `${ev.dFin || ev.dIni}T${ev.hFinTxt}:00`, timeZone: tz }; }
  return b;
}
export async function crearEvento(calId, ev) { const r = await llamar(`/calendars/${encodeURIComponent(calId)}/events`, { method: "POST", body: JSON.stringify(cuerpo(ev)) }); invalidar(); return r; }
export async function editarEvento(calIdViejo, id, calIdNuevo, ev) {
  let r;
  if (calIdViejo !== calIdNuevo) {
    await llamar(`/calendars/${encodeURIComponent(calIdViejo)}/events/${encodeURIComponent(id)}/move?destination=${encodeURIComponent(calIdNuevo)}`, { method: "POST" }).catch(async () => {
      // si no se puede mover, se crea en el nuevo y se borra el viejo
      const n = await crearEvento(calIdNuevo, ev); await borrarEvento(calIdViejo, id); id = n.id;
    });
  }
  r = await llamar(`/calendars/${encodeURIComponent(calIdNuevo)}/events/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(cuerpo(ev)) });
  invalidar(); return r;
}
export async function borrarEvento(calId, id) { await llamar(`/calendars/${encodeURIComponent(calId)}/events/${encodeURIComponent(id)}`, { method: "DELETE" }).catch((e) => { if (e.status !== 410 && e.status !== 404) throw e; }); invalidar(); }

/* ---------- EXÁMENES ⇄ calendario de exámenes ---------- */
// Sin jerarquía: gana el último cambio (o la opción elegida en Ajustes).
let sincronizando = false;
export async function sincronizarExamenes() {
  if (sincronizando || G.estado !== "conectado") return;
  const cal = calExamen(); if (!cal) return;
  sincronizando = true;
  try {
    const regla = aj().calendario?.conflicto || "ninguna";
    const desde = sumaDias(hoyISO(), -60), hasta = sumaDias(hoyISO(), 400);
    const todos = await eventos(desde, hasta, true).then((l) => l.filter((e) => e.calId === cal.id));
    // Los de varios días (p. ej. «Semana de exámenes») no son un examen: se quedan como periodo
    const evs = todos.filter((e) => e.dIni === e.dFin);
    guardarPeriodos(todos.filter((e) => e.todoDia && e.dIni !== e.dFin));
    const porId = new Map(evs.map((e) => [e.id, e]));
    const tareas = store.get("tareas");
    const enlazados = new Set();
    for (const t of tareas.filter((x) => x.examen && x.fecha)) {
      const ev = t.gId ? porId.get(t.gId) : null;
      const base = { titulo: t.titulo, todoDia: !t.hora, dIni: t.fecha, dFin: t.fecha, hIniTxt: t.hora, hFinTxt: t.hora ? sumarHora(t.hora, 60) : null, depId: t.depId, tarea: t.id };
      if (!t.gId) { const r = await crearEvento(cal.id, base); await store.update("tareas", t.id, { gId: r.id, gSync: marca(r) }); enlazados.add(r.id); continue; }
      if (!ev) {
        // no está en la ventana: ¿se borró en Google?
        let existe = true;
        try { const r = await llamar(`/calendars/${encodeURIComponent(cal.id)}/events/${encodeURIComponent(t.gId)}`); existe = r && r.status !== "cancelled"; } catch (e) { if (e.status === 404 || e.status === 410) existe = false; else throw e; }
        if (!existe) {
          // en la demo los eventos de ejemplo se regeneran al recargar: se vuelve a crear, nunca se borra la tarea
          if (demo() || ((t.mod || 0) > (t.gSync || 0) && regla !== "google")) { const r = await crearEvento(cal.id, base); await store.update("tareas", t.id, { gId: r.id, gSync: marca(r) }); }
          else { await store.remove("tareas", t.id); toast(`«${t.titulo}» se borró en Google Calendar`); }
        }
        continue;
      }
      enlazados.add(ev.id);
      const local = (t.mod || 0) > (t.gSync || 0) + 1000, remoto = Date.parse(ev.updated) > (t.gSync || 0) + 1000;
      if (!local && !remoto) continue;
      let ganaLocal = local && !remoto;
      if (local && remoto) ganaLocal = regla === "app" ? true : regla === "google" ? false : (t.mod || 0) >= Date.parse(ev.updated);
      if (ganaLocal) { const r = await editarEvento(cal.id, ev.id, cal.id, base); await store.update("tareas", t.id, { gSync: marca(r) }); }
      else {
        const hora = ev.todoDia ? null : `${String(ev.hIni.getHours()).padStart(2, "0")}:${String(ev.hIni.getMinutes()).padStart(2, "0")}`;
        await store.update("tareas", t.id, { titulo: ev.titulo, fecha: ev.dIni, hora, gSync: Date.parse(ev.updated) + 1, mod: Date.parse(ev.updated) + 1 });
      }
    }
    // Exámenes creados en Google Calendar → tareas nuevas
    const idsTareas = new Set(tareas.map((t) => t.id));
    for (const ev of evs) {
      if (enlazados.has(ev.id) || ev.dIni < hoyISO()) continue;
      if (ev.tarea && idsTareas.has(ev.tarea)) continue;
      if (tareas.some((t) => t.gId === ev.id)) continue;
      const hora = ev.todoDia ? null : `${String(ev.hIni.getHours()).padStart(2, "0")}:${String(ev.hIni.getMinutes()).padStart(2, "0")}`;
      const id = await store.add("tareas", { titulo: ev.titulo, depId: ev.depId || adivinarDep(ev.titulo), fecha: ev.dIni, hora, duracion: 60, examen: true, selloDesde: aj().selloDefecto ?? 7, hecha: false, creada: Date.now(), gId: ev.id });
      const r = await editarEvento(cal.id, ev.id, cal.id, { titulo: ev.titulo, todoDia: ev.todoDia, dIni: ev.dIni, dFin: ev.dFin, hIniTxt: hora, hFinTxt: hora ? sumarHora(hora, Math.round((ev.hFin - ev.hIni) / 60e3)) : null, depId: ev.depId, tarea: id });
      await store.update("tareas", id, { gSync: marca(r), mod: marca(r) });
    }
  } catch (e) { console.warn("Sincronización de exámenes:", e); }
  finally { sincronizando = false; avisar(); }
}
// Periodos de exámenes (eventos de varios días del calendario de exámenes): se guardan en los
// ajustes para que la pantalla de Tareas y el widget del móvil los enseñen.
export const periodos = () => (aj().periodos || []).filter((p) => p.dFin >= hoyISO());
function guardarPeriodos(lista) {
  const nuevos = lista.filter((e) => e.dFin >= hoyISO()).map((e) => ({ id: e.id, titulo: e.titulo, dIni: e.dIni, dFin: e.dFin })).sort((a, b) => a.dIni.localeCompare(b.dIni));
  if (JSON.stringify(nuevos) !== JSON.stringify(aj().periodos || [])) store.setAjustes({ periodos: nuevos });
}
// Tareas creadas desde un evento: siguen al evento si se mueve; si se borra, la tarea se queda (sin hora fija).
export async function sincronizarEnlazadas() {
  if (G.estado !== "conectado") return;
  const hh = (d) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  for (const t of store.get("tareas").filter((x) => x.evento && !x.hecha)) {
    try {
      const r = await llamar(`/calendars/${encodeURIComponent(t.evento.calId)}/events/${encodeURIComponent(t.evento.id)}`);
      if (!r || r.status === "cancelled") throw Object.assign(new Error("borrado"), { status: 410 });
      const e = aEvento(r, t.evento.calId);
      const cambios = {};
      if (e.dIni !== t.fecha) cambios.fecha = e.dIni;
      const hora = e.todoDia ? null : hh(e.hIni);
      if (hora !== (t.hora || null)) cambios.hora = hora;
      const dur = e.todoDia ? t.duracion : Math.max(15, Math.round((e.hFin - e.hIni) / 60e3));
      if (dur !== t.duracion) cambios.duracion = dur;
      if (Object.keys(cambios).length) await store.update("tareas", t.id, { ...cambios, mod: Date.now() });
    } catch (er) {
      if (er.status === 404 || er.status === 410) { await store.update("tareas", t.id, { evento: null, hora: null, mod: Date.now() }); toast(`El evento de «${t.titulo}» se borró; la tarea se queda`); }
    }
  }
}
const marca = (r) => Math.max(Date.parse(r?.updated || 0) || 0, Date.now());
export function sumarHora(hhmm, min) { const [h, m] = hhmm.split(":").map(Number); const t = h * 60 + m + min; return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`; }

// Cuando se borra un examen en la app o deja de ser examen, se borra su evento.
export async function quitarEventoDeTarea(t) {
  const cal = calExamen(); if (!t?.gId || !cal || G.estado !== "conectado") return;
  try { await borrarEvento(cal.id, t.gId); } catch (e) { console.warn(e); }
}
