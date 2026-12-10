// Página «Guardado»: ofertas de trabajo, contactos, cursos y links de interés.
// Cada cosa es un documento de la colección «guardados» con un campo «tipo».
// Las ofertas y cursos con fecha pueden crear una tarea enlazada (tareaId).
import { store } from "./store.js";
import { $, S, abrirCapa, aFecha, aj, cerrarCapa, dep, deps, depsDe, diasHasta, enDias, esc, etiquetas, fCorta, hoyISO, pill, tinta, toast } from "./util.js";

export const PESTANAS = [
  ["oferta", "💼", "Ofertas"], ["contacto", "👤", "Contactos"], ["curso", "🎓", "Cursos"], ["link", "🔗", "Links"],
];
const ESTADOS = {
  oferta: [["oferta", "¡Oferta!", "#768E78"], ["entrevista", "Entrevista", "#B7CBDB"], ["aplicada", "Aplicada", "#C6C09C"], ["interesa", "Me interesa", "#FCE3C9"], ["descartada", "Descartada", "#D9D4CC"]],
  curso: [["encurso", "En curso", "#768E78"], ["pendiente", "Pendiente", "#FCE3C9"], ["terminado", "Terminado", "#D9D4CC"]],
};
const estadoDe = (tipo, k) => (ESTADOS[tipo] || []).find((e) => e[0] === k) || ESTADOS[tipo]?.[ESTADOS[tipo].length === 5 ? 3 : 1];
const dominio = (u) => { try { return new URL(/^https?:/i.test(u) ? u : "https://" + u).hostname.replace(/^www\./, ""); } catch { return u; } };
const url = (u) => (!u ? "" : /^[a-z]+:/i.test(u) ? u : "https://" + u);
const titulo = (g) => g.tipo === "oferta" ? [g.puesto, g.empresa].filter(Boolean).join(" · ") || "(sin nombre)" : g.tipo === "contacto" ? g.nombre || "(sin nombre)" : g.titulo || g.nombre || "(sin nombre)";
const texto = (g) => Object.values(g).filter((v) => typeof v === "string").join(" ").toLowerCase();

/* ---------- pantalla ---------- */
export function pintarGuardado() {
  const tipo = (S.gTipo ||= "oferta"), busca = (S.gBusca || "").trim().toLowerCase();
  const todos = store.get("guardados") || [];
  const lista = todos.filter((g) => g.tipo === tipo && (!busca || texto(g).includes(busca)));
  let html = `<div class="top"><div><h1>Guardado</h1><small>${todos.length} cosa${todos.length === 1 ? "" : "s"} importante${todos.length === 1 ? "" : "s"}</small></div></div>
    <div class="chips gtabs">${PESTANAS.map(([k, i, t]) => `<button class="chip ${tipo === k ? "on" : ""}" data-gtab="${k}"><span class="gi">${i}</span>${t} <small>${todos.filter((g) => g.tipo === k).length}</small></button>`).join("")}</div>
    <div class="gbarra"><input id="gBusca" class="campo" placeholder="Buscar en ${PESTANAS.find((p) => p[0] === tipo)[2].toLowerCase()}…" value="${esc(S.gBusca || "")}" autocomplete="off"><button class="btn" data-gnuevo style="margin:0;width:auto;padding:0 18px">+ Añadir</button></div>`;
  const grupos = [];
  if (ESTADOS[tipo]) for (const [k, n, c] of ESTADOS[tipo]) grupos.push({ t: n, c, items: lista.filter((g) => (g.estado || estadoDe(tipo)[0]) === k) });
  if (tipo === "contacto") grupos.push({ t: "Contactos", items: [...lista].sort((a, b) => (a.nombre || "").localeCompare(b.nombre || "", "es")) });
  if (tipo === "link") {
    const cats = [...new Set(lista.map((g) => (g.categoria || "").trim()))].sort((a, b) => (!a) - (!b) || a.localeCompare(b, "es"));
    cats.forEach((cat) => grupos.push({ t: cat || "Sin categoría", items: lista.filter((g) => (g.categoria || "").trim() === cat) }));
  }
  const conCosas = grupos.filter((g) => g.items.length);
  html += `<div class="grupos">` + (conCosas.length ? conCosas.map((gr) => {
    const plegado = /Descartada|Terminado/.test(gr.t) && !S["gAbre" + gr.t];
    return `<div class="card"><h3>${gr.c ? `<span class="dot" style="background:${gr.c}"></span>` : ""}${esc(gr.t)}<span class="cuenta">${gr.items.length}</span>${plegado ? `<button class="mini" data-gabre="${esc(gr.t)}" style="margin-left:8px">Ver</button>` : ""}</h3>
      ${plegado ? "" : gr.items.sort((a, b) => (a.fecha || "9999").localeCompare(b.fecha || "9999") || (b.creada || 0) - (a.creada || 0)).map(fila).join("")}</div>`;
  }).join("") : `<div class="card"><div class="vacio">${busca ? "No hay nada que coincida con la búsqueda." : vacio(tipo)}</div></div>`) + `</div>`;
  html += `<button class="fab" data-gnuevo aria-label="Añadir">+</button>`;
  const app = $("#app"); app.innerHTML = html;
  app.querySelectorAll("[data-gtab]").forEach((b) => (b.onclick = () => { S.gTipo = b.dataset.gtab; S.gBusca = ""; pintarGuardado(); }));
  app.querySelectorAll("[data-gnuevo]").forEach((b) => (b.onclick = () => hojaGuardado(null, tipo)));
  app.querySelectorAll("[data-gedit]").forEach((b) => (b.onclick = () => hojaGuardado(todos.find((g) => g.id === b.dataset.gedit))));
  app.querySelectorAll("[data-crono]").forEach((b) => (b.onclick = (ev) => { ev.stopPropagation(); crono(b.dataset.id, b.dataset.crono, b); }));
  app.querySelectorAll("[data-gabre]").forEach((b) => (b.onclick = () => { S["gAbre" + b.dataset.gabre] = true; pintarGuardado(); }));
  const bi = $("#gBusca"); bi.oninput = () => { S.gBusca = bi.value; const p = bi.selectionStart; pintarGuardado(); const n = $("#gBusca"); n.focus(); n.setSelectionRange(p, p); };
}
const vacio = (t) => ({ oferta: "Aún no has guardado ofertas. Toca «+ Añadir» para apuntar una.", contacto: "Aún no tienes contactos guardados.", curso: "Aún no has guardado cursos.", link: "Aún no has guardado links." })[t];

function fila(g) {
  const sub = [], acc = [];
  if (g.tipo === "oferta") { if (g.estado === "descartada") sub.push("descartada"); }
  if (g.tipo === "contacto" && g.donde) sub.push(esc(g.donde));
  if (g.tipo === "curso" && g.donde) sub.push(esc(g.donde));
  let extra = "";
  if (g.tipo === "curso") {
    const h = g.horas || 0, d = g.duracion || 0;
    if (h || d) sub.push(`<b>${fmtH(h)} h</b>${d ? ` de ${fmtH(d)} h` : " dedicadas"}`);
    if (d) extra += `<div class="pbar gcurso"><i style="width:${Math.min(100, (h / d) * 100)}%"></i></div>`;
    if (g.estado !== "terminado") extra += cronoHTML(g);
  }
  if (g.tipo === "link" && g.enlace) sub.push(esc(dominio(g.enlace)));
  if (g.fecha) { const n = diasHasta(g.fecha), fin = g.estado === "descartada" || g.estado === "terminado"; sub.push(`<span class="${!fin && n <= 3 ? "tarde" : ""}">${g.tipo === "oferta" ? "límite " : ""}${fCorta(g.fecha)} · ${enDias(n)}</span>`); }
  if (g.tareaId) { const t = store.get("tareas").find((x) => x.id === g.tareaId); if (t) sub.push(t.hecha ? "☑ tarea hecha" : "☐ tarea creada"); }
  if (g.notas) sub.push(`📝 ${esc(g.notas.split("\n")[0].slice(0, 60))}`);
  if (g.enlace) acc.push(`<a class="gbtn" href="${esc(url(g.enlace))}" target="_blank" rel="noopener" title="Abrir enlace">↗</a>`);
  if (g.correo) acc.push(`<a class="gbtn" href="mailto:${esc(g.correo)}" title="${esc(g.correo)}">✉</a>`);
  if (g.telefono) acc.push(`<a class="gbtn" href="tel:${esc(g.telefono.replace(/\s/g, ""))}" title="${esc(g.telefono)}">📞</a>`);
  if (g.linkedin) acc.push(`<a class="gbtn" href="${esc(url(g.linkedin))}" target="_blank" rel="noopener" title="LinkedIn">in</a>`);
  return `<div class="tarea gitem ${g.estado === "descartada" || g.estado === "terminado" ? "apagada" : ""}"><div class="tx" data-gedit="${g.id}"><div class="tt">${esc(titulo(g))}</div>${sub.length ? `<div class="sub">${sub.join(" · ")}</div>` : ""}${extra}</div><div class="gacc">${acc.join("")}</div></div>`;
}

/* ---------- hoja para añadir o editar ---------- */
const CAMPOS = {
  oferta: [["empresa", "Empresa"], ["puesto", "Puesto"], ["enlace", "Enlace de la oferta", "url"]],
  contacto: [["nombre", "Nombre"], ["donde", "De dónde lo conoces (empresa, clase…)"], ["correo", "Correo", "email"], ["telefono", "Teléfono", "tel"], ["linkedin", "LinkedIn", "url"]],
  curso: [["titulo", "Nombre del curso"], ["donde", "Dónde (plataforma o centro)"], ["enlace", "Enlace", "url"], ["duracion", "Duración del curso (horas)", "num"], ["horas", "Horas dedicadas", "num"]],
  link: [["titulo", "Título"], ["enlace", "Enlace", "url"], ["categoria", "Categoría"]],
};
export function hojaGuardado(g, tipoNuevo) {
  const nuevo = !g, tipo = g?.tipo || tipoNuevo;
  const f = { estado: ESTADOS[tipo] ? estadoDe(tipo)[0] : undefined, ...(g || { tipo }) };
  const tareaAnt = g?.tareaId ? store.get("tareas").find((t) => t.id === g.tareaId) : null;
  let crearTarea = tareaAnt ? true : f.crearTarea !== false;
  let depT = tareaAnt?.depId || aj().guardadoDep?.[tipo] || null;
  const conFecha = tipo === "oferta" || tipo === "curso";
  // Sugerencias: lo que ya has escrito antes en ese campo (del mismo tipo), lo más usado primero
  const SUGERIR = { oferta: ["empresa", "puesto"], contacto: ["donde"], curso: ["donde"], link: ["categoria"] }[tipo];
  const sugerencias = (k) => {
    const cuenta = new Map();
    for (const x of store.get("guardados") || []) {
      if (x.tipo !== tipo || x.id === g?.id) continue;
      const v = (x[k] || "").trim(); if (!v) continue;
      const clave = v.toLowerCase(), o = cuenta.get(clave) || { v, n: 0 }; o.n++; cuenta.set(clave, o);
    }
    return [...cuenta.values()].sort((a, b) => b.n - a.n || a.v.localeCompare(b.v, "es")).map((o) => o.v);
  };
  const leer = (c) => { CAMPOS[tipo].forEach(([k, , ty]) => { const i = $(`#g_${k}`, c); if (!i) return; if (ty === "num") { const v = parseFloat(i.value.replace(",", ".")); f[k] = isNaN(v) ? null : Math.round(v * 100) / 100; } else f[k] = i.value.trim(); }); const fe = $("#g_fecha", c); if (fe) f.fecha = fe.value || null; f.notas = $("#g_notas", c).value.trim(); const sd = $("#g_dep", c); if (sd) depT = sd.value || null; };
  const pintar = () => {
    const nombreTipo = { oferta: "oferta", contacto: "contacto", curso: "curso", link: "link" }[tipo];
    const c = abrirCapa(`<h2>${nuevo ? "Nuevo" : "Editar"} ${nombreTipo}</h2>
      ${CAMPOS[tipo].map(([k, n, ty]) => ty === "num" ? (k === "duracion" ? `<div class="fila">` : "") + `<label class="caja"><span>${n}</span><input id="g_${k}" type="number" min="0" step="0.25" inputmode="decimal" value="${f[k] ?? ""}" placeholder="${k === "horas" ? "0" : "p. ej. 20"}"></label>` + (k === "horas" ? `</div>` : "")
        : `<div class="fila"><label class="caja"><span>${n}</span><input id="g_${k}" ${ty ? `type="${ty === "url" ? "text" : ty}" inputmode="${ty === "url" ? "url" : ty === "tel" ? "tel" : "email"}"` : ""} value="${esc(f[k] || "")}" ${SUGERIR.includes(k) ? `list="gl_${k}"` : ""} autocomplete="off"></label></div>`).join("")}
      ${SUGERIR.map((k) => `<datalist id="gl_${k}">${sugerencias(k).map((x) => `<option value="${esc(x)}">`).join("")}</datalist>`).join("")}
      ${tipo === "curso" ? `<div class="nota" style="padding:0 2px 6px">Las horas dedicadas suben solas con el temporizador ▶ de la lista de cursos.</div>` : ""}
      ${ESTADOS[tipo] ? `<div class="lbl">Estado</div><div class="chips" style="padding:0 0 6px;flex-wrap:wrap">${ESTADOS[tipo].map(([k, n, col]) => `<button class="chip ${f.estado === k ? "on" : ""}" data-gest="${k}" style="background:${col};color:${tinta(col)}">${n}</button>`).join("")}</div>` : ""}
      ${conFecha ? `<div class="fila"><label class="caja"><span>${tipo === "oferta" ? "Fecha límite" : "Fecha"} (opcional)</span><input type="date" id="g_fecha" value="${f.fecha || ""}"></label></div>
        ${f.fecha ? `<div class="interruptor" id="gSwT" style="background:var(--field)"><div class="t"><b>Crear una tarea para esa fecha</b><br>Sale en Hoy y en el Calendario${tareaAnt ? " · ya está creada" : ""}</div><span class="sw ${crearTarea ? "on" : ""}"></span></div>
          ${crearTarea ? `<div class="fila"><label class="caja"><span>Departamento de la tarea</span><select id="g_dep"><option value="">Elige…</option>${etiquetas().map((e) => `<optgroup label="${esc(e.nombre)}">${depsDe(e.id).map((d) => `<option value="${d.id}" ${depT === d.id ? "selected" : ""}>${esc(d.nombre)}</option>`).join("")}</optgroup>`).join("")}</select></label></div>` : ""}` : ""}` : ""}
      <div class="fila"><label class="caja"><span>Notas (opcional)</span><textarea id="g_notas" rows="3">${esc(f.notas || "")}</textarea></label></div>
      <button class="btn" id="gGuardar">Guardar</button>
      ${nuevo ? `<button class="btn sec" data-a="cerrar">Cancelar</button>` : `<button class="btn sec" id="gBorrar">Eliminar</button>`}`);
    c.querySelectorAll("[data-gest]").forEach((b) => (b.onclick = () => { leer(c); f.estado = b.dataset.gest; pintar(); }));
    const fe = $("#g_fecha", c); if (fe) fe.onchange = () => { leer(c); pintar(); };
    const sw = $("#gSwT", c); if (sw) sw.onclick = () => { leer(c); crearTarea = !crearTarea; pintar(); };
    $("#gGuardar", c).onclick = async () => {
      leer(c);
      const principal = tipo === "oferta" ? f.empresa || f.puesto : tipo === "contacto" ? f.nombre : f.titulo;
      if (!principal) return toast(tipo === "oferta" ? "Pon al menos la empresa o el puesto" : "Ponle un nombre");
      const quiereTarea = conFecha && f.fecha && crearTarea && f.estado !== "descartada";
      if (quiereTarea && !dep(depT)) return toast("Elige el departamento de la tarea");
      const datos = { ...f, mod: Date.now() }; delete datos.id; delete datos.crearTarea;
      Object.keys(datos).forEach((k) => datos[k] === undefined && delete datos[k]);
      if (nuevo) datos.creada = Date.now();
      cerrarCapa();
      const id = nuevo ? await store.add("guardados", datos) : (await store.update("guardados", g.id, datos), g.id);
      await enlazarTarea({ ...datos, id }, tareaAnt, quiereTarea ? depT : null);
      if (quiereTarea && depT !== aj().guardadoDep?.[tipo]) store.setAjustes({ guardadoDep: { ...(aj().guardadoDep || {}), [tipo]: depT } });
      toast(nuevo ? "Guardado" : "Cambios guardados");
    };
    const bb = $("#gBorrar", c); if (bb) bb.onclick = async () => {
      cerrarCapa(); await store.remove("guardados", g.id);
      const t = tareaAnt && !tareaAnt.hecha ? tareaAnt : null; if (t) await store.remove("tareas", t.id);
      toast(`Eliminado${t ? " (y su tarea)" : ""}`, async () => { const { id, ...resto } = g; await store.add("guardados", { ...resto, id }); if (t) { const { id: tid, ...r } = t; await store.add("tareas", { ...r, id: tid }); } });
    };
  };
  pintar();
}

// Crea, actualiza o quita la tarea enlazada a una oferta o curso
async function enlazarTarea(g, ant, depId) {
  const tit = g.tipo === "oferta" ? `Límite oferta: ${[g.puesto, g.empresa].filter(Boolean).join(" · ")}` : `Curso: ${g.titulo}`;
  const notas = [g.enlace ? url(g.enlace) : "", "(creada desde Guardado)"].filter(Boolean).join("\n");
  if (depId) {
    // Al terminar un curso, su tarea se marca hecha
    const hecha = g.tipo === "curso" && g.estado === "terminado";
    if (ant) return store.update("tareas", ant.id, { titulo: tit, fecha: g.fecha, depId, ...(hecha && !ant.hecha ? { hecha: true, completada: Date.now() } : {}), mod: Date.now() });
    const tid = await store.add("tareas", { titulo: tit, depId, fecha: g.fecha, duracion: 30, notas, hecha, ...(hecha ? { completada: Date.now() } : {}), guardadoId: g.id, creada: Date.now(), mod: Date.now() });
    return store.update("guardados", g.id, { tareaId: tid });
  }
  // Sin tarea: si había una pendiente, se quita (p. ej. oferta descartada o fecha borrada)
  if (ant && !ant.hecha) await store.remove("tareas", ant.id);
  if (g.tareaId) await store.update("guardados", g.id, { tareaId: null });
}

/* ---------- temporizador de cursos (como el de la web de Locked In) ---------- */
// curso.crono = { start: ms | null (en pausa), acc: ms acumulados }; se guarda en la base de datos,
// así que sigue contando aunque cierres la app o cambies de dispositivo.
export const fmtH = (h) => (Math.round((h || 0) * 100) / 100).toLocaleString("es-ES", { maximumFractionDigits: 2 });
const transcurrido = (c) => (c ? (c.acc || 0) + (c.start ? Date.now() - c.start : 0) : 0);
const reloj = (ms) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ":" : "") + String(m).padStart(h ? 2 : 1, "0") + ":" + String(x).padStart(2, "0"); };
const ICO = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>',
  pausa: '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
  parar: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  reiniciar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>',
};
function cronoHTML(g) {
  const c = g.crono, activo = !!c?.start, hay = !!c && (activo || c.acc > 0);
  return `<div class="crono ${activo ? "on" : ""}">
    <button class="cbtn" data-crono="${activo ? "pausa" : "play"}" data-id="${g.id}" title="${activo ? "Pausar el temporizador" : hay ? "Reanudar el temporizador" : "Empezar a contar horas"}">${activo ? ICO.pausa : ICO.play}</button>
    ${hay ? `<span class="mono" data-gclock data-start="${c.start || ""}" data-acc="${c.acc || 0}">${reloj(transcurrido(c))}</span>
      <button class="cbtn rojo" data-crono="parar" data-id="${g.id}" title="Parar y sumar este tiempo a las horas dedicadas">${ICO.parar}</button>
      <button class="cbtn" data-crono="reiniciar" data-id="${g.id}" title="Reiniciar el contador a 0:00 (pulsa dos veces)">${ICO.reiniciar}</button>` : `<span class="sub">Contar tiempo</span>`}
  </div>`;
}
async function crono(id, acc, boton) {
  const g = (store.get("guardados") || []).find((x) => x.id === id); if (!g) return;
  const ahora = Date.now(), c = g.crono || { start: null, acc: 0 };
  if (acc === "play") {
    // solo un temporizador en marcha: los demás se pausan
    for (const o of store.get("guardados") || []) if (o.id !== id && o.crono?.start) await store.update("guardados", o.id, { crono: { start: null, acc: transcurrido(o.crono) } });
    const extra = g.estado === "pendiente" || !g.estado ? { estado: "encurso" } : {};
    await store.update("guardados", id, { crono: { start: ahora, acc: c.acc || 0 }, ...extra });
    if (extra.estado) toast("Temporizador en marcha · el curso pasa a En curso");
  } else if (acc === "pausa") {
    await store.update("guardados", id, { crono: { start: null, acc: transcurrido(c) } });
  } else if (acc === "parar") {
    const ms = transcurrido(c), suma = Math.round(ms / 36000) / 100, horas = Math.round(((g.horas || 0) + suma) * 100) / 100;
    await store.update("guardados", id, { crono: null, horas, mod: ahora });
    toast(`+${fmtH(suma)} h en «${g.titulo}» · ${fmtH(horas)} h dedicadas${g.duracion ? ` de ${fmtH(g.duracion)}` : ""}`);
  } else if (acc === "reiniciar") {
    if (!boton.classList.contains("arma")) { boton.classList.add("arma"); boton.title = "Pulsa otra vez para confirmar el reinicio"; setTimeout(() => { boton.classList.remove("arma"); }, 3000); return; }
    await store.update("guardados", id, { crono: { start: c.start ? ahora : null, acc: 0 } });
  }
}
// Cada segundo: relojes de la lista y la pastilla flotante (se ve en toda la app)
function tic() {
  document.querySelectorAll("[data-gclock]").forEach((el) => { el.textContent = reloj(transcurrido({ start: +el.dataset.start || null, acc: +el.dataset.acc || 0 })); });
  let chip = document.getElementById("gchip");
  const g = (store.get("guardados") || []).find((x) => x.crono?.start) || (store.get("guardados") || []).find((x) => x.crono?.acc > 0);
  if (!S.user || !g || (S.vista === "guardado" && S.gTipo === "curso")) { if (chip) chip.hidden = true; return; }
  if (!chip) {
    chip = document.createElement("button"); chip.id = "gchip"; document.body.appendChild(chip);
    chip.onclick = () => { S.vista = "guardado"; S.gTipo = "curso"; S.render?.(); };
  }
  chip.hidden = false; chip.classList.toggle("pausa", !g.crono.start);
  chip.innerHTML = `<span class="pulso"></span><span class="mono">${reloj(transcurrido(g.crono))}</span><span class="tt">${esc(g.titulo || "Curso")}</span>`;
  chip.title = g.crono.start ? "Temporizador en marcha · toca para ir al curso" : "Temporizador en pausa · toca para ir al curso";
}
setInterval(tic, 1000);
