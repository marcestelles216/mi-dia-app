// Datos iniciales (se crean la primera vez que entras) y tareas de ejemplo del modo demo.
export const PALETA = [
  ["Fern", "#768E78"], ["Pistachio", "#C6C09C"], ["Fennel", "#EBDEC0"], ["Cherry blossom", "#FECDBE"],
  ["Peony", "#E79897"], ["Bluebell", "#B7CBDB"], ["Honey", "#FCC88A"], ["Lavanda", "#A08DB0"],
];

export const HORARIO_DUENA = {
  inicio: 7 * 60, fin: 25 * 60, prepClase: 150, prepPersonal: 120,
  calsClase: ["Postproducción", "IA", "Programación Gráfica", "Tecnologías"], calsPersonal: ["Principal"],
  ejercicio: { activo: true, dias: [1, 3, 5], min: 120 },
};
export const HORARIO_GENERICO = { ...HORARIO_DUENA, calsClase: [], ejercicio: { activo: false, dias: [1, 3, 5], min: 60 } };

const E = (id, nombre, color, orden, admiteExamen = false) => ({ id, nombre, color, orden, admiteExamen });
const D = (id, etiquetaId, nombre, color, orden, importancia, calendario) => ({ id, etiquetaId, nombre, color, orden, importancia, calendario });

export const semilla = {
  etiquetas: [
    E("uni", "Uni", "#768E78", 0, true),
    E("extra", "Extra", "#B7CBDB", 1),
    E("lockedin", "Locked In", "#E79897", 2),
    E("personal", "Personal", "#A08DB0", 3),
  ],
  departamentos: [
    D("post", "uni", "Postproducción", "#C6C09C", 0, null, "Postproducción"),
    D("ia", "uni", "IA", "#EBDEC0", 1, null, "IA"),
    D("pg", "uni", "Programación Gráfica", "#EBDEC0", 2, null, "Programación Gráfica"),
    D("tec", "uni", "Tecnologías", "#EBDEC0", 3, null, "Tecnologías"),
    D("tfg", "uni", "TFG", "#C6C09C", 4, null, "TFG"),
    D("delegada", "extra", "Delegada", "#8FAAC4", 0, 1, "Principal"),
    D("deporte", "extra", "Deporte", "#D5DFE7", 1, 2, "Principal"),
    D("web", "lockedin", "Web", "#FECDBE", 0, 2, "LIE"),
    D("produccion", "lockedin", "Producción", "#F1B2AC", 1, 1, "LIE"),
    D("redes", "lockedin", "Redes", "#F1B2AC", 2, 1, "LIE"),
    D("citas", "personal", "Citas médicas", "#B9A7C8", 0, null, "Principal"),
    D("salidas", "personal", "Salidas", "#D2C6DD", 1, null, "Principal"),
    D("vacaciones", "personal", "Vacaciones", "#8C77A0", 2, null, "Principal"),
  ],
  ajustes: {
    fondo: "ranas", opacidad: 60, icono: "15de0d103dc1620d373af188a6e1a28a.jpg", tema: "auto",
    selloActivo: true, selloDefecto: 7,
    calendario: { sincronizar: false, conflicto: "ninguna", calExamen: "EXAMENES" },
    horario: HORARIO_DUENA,
  },
};

const hoy = new Date();
const dia = (n) => { const d = new Date(hoy); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const T = (titulo, depId, extra = {}) => ({ titulo, depId, hecha: false, fecha: null, duracion: 60, examen: false, creada: Date.now(), ...extra });

export const ejemplos = () => [
  T("Entrega Postproducción", "post", { examen: true, fecha: dia(3), selloDesde: 7, duracion: 120 }),
  T("Examen Tecnologías", "tec", { examen: true, fecha: dia(20), selloDesde: 14 }),
  T("Orden del día reunión de delegados", "delegada", { fecha: dia(1) }),
  T("Correo a coordinación", "delegada", { duracion: 30 }),
  T("Apuntarme a pádel del trimestre", "deporte"),
  T("Calendario de posts de diciembre", "redes", { fecha: dia(2), duracion: 90 }),
  T("Arreglar menú móvil", "web"),
  T("Capítulo 2 de la memoria", "tfg", { fecha: dia(6), duracion: 180 }),
  T("Práctica shaders", "pg", { fecha: dia(5), duracion: 120 }),
  T("Pedir cita dentista", "citas", { duracion: 30 }),
  T("Cena con las de clase", "salidas", { fecha: dia(1) }),
  T("Leer apuntes de IA", "ia", { hecha: true, completada: Date.now() }),
];

// Demo pública (?demo): misma estructura que la tuya, sin proyectos privados.
export const semillaDemo = {
  etiquetas: semilla.etiquetas.map((e) => ({ ...e })),
  departamentos: semilla.departamentos.map((d) => ({ ...d })),
  ajustes: { ...semilla.ajustes, calendario: { ...semilla.ajustes.calendario }, horario: { ...HORARIO_DUENA }, fondo: "fennel", fondoMovil: "fennel" },
};
// Demo: un día ya vivido en el Horario para que el Cierre del día tenga contenido.
// Devuelve tareas nuevas (hechas ese día) y los bloques colocados. «nuevoId» lo pone store.js.
export function diaDemo(tareas, nuevoId, fecha) {
  const id = (titulo) => tareas.find((t) => t.titulo === titulo)?.id;
  const base = new Date(fecha + "T00:00:00").getTime();
  const hecha = (titulo, depId, min, dur) => ({ id: nuevoId(), titulo, depId, hecha: true, completada: base + (min + dur) * 60e3, fecha, duracion: dur, examen: false, creada: base });
  const nuevas = [hecha("Subir stories de la feria", "redes", 16 * 60 + 30, 30), hecha("Responder dudas del grupo de TFG", "tfg", 17 * 60, 30)];
  const B = (tipo, titulo, h, m, dur, extra = {}) => ({ id: nuevoId(), tipo, titulo, ini: h * 60 + m, dur, colocado: true, fijado: false, ...extra });
  const bloques = [
    B("ejercicio", "Ejercicio", 7, 30, 60, { hecho: true }),
    B("comida", "Comida", 14, 0, 60, { hecho: true }),
    B("estudio", "Estudio · Entrega Postproducción", 15, 0, 90, { tareaId: id("Entrega Postproducción"), hecho: true }),
    B("tarea", nuevas[0].titulo, 16, 30, 30, { tareaId: nuevas[0].id }),
    B("tarea", nuevas[1].titulo, 17, 0, 30, { tareaId: nuevas[1].id }),
    B("descanso", "Descanso", 17, 30, 30, { hecho: true }),
    B("tarea", "Capítulo 2 de la memoria", 18, 0, 60, { tareaId: id("Capítulo 2 de la memoria") }),
    B("tarea", "Arreglar menú móvil", 21, 0, 60, { tareaId: id("Arreglar menú móvil") }),
  ].filter((b) => b.tipo !== "tarea" && b.tipo !== "estudio" || b.tareaId);
  return { nuevas, bloques };
}

// Ejemplos de la página Guardado en la demo (empresas y personas inventadas).
export const guardadosDemo = () => [
  { tipo: "oferta", empresa: "Estudio indie (ejemplo)", puesto: "Junior Producer", enlace: "", estado: "entrevista", notas: "Segunda entrevista: preparar un caso de planificación de sprint." },
  { tipo: "oferta", empresa: "Empresa de apps (ejemplo)", puesto: "Prácticas de desarrollo", enlace: "", estado: "aplicada" },
  { tipo: "contacto", nombre: "Laura (ejemplo)", donde: "Feria indie, stand de al lado", correo: "", linkedin: "" },
  { tipo: "curso", titulo: "Gestión ágil de proyectos", donde: "Curso online", enlace: "", duracion: 20, horas: 6, estado: "encurso" },
  { tipo: "link", titulo: "Guía para preparar un pitch", enlace: "", categoria: "Producción" },
].map((g, i) => ({ ...g, creada: Date.now() - i * 864e5, mod: Date.now() - i * 864e5 }));

// Para otras personas: la misma estructura (colores, examen, importancias) pero sin nombres.
export const CORREOS_DUENA = ["tu-correo@gmail.com"]; // recibe la estructura completa de departamentos
export function semillaGenerica() {
  const n = {};
  const etiquetas = semilla.etiquetas.map((e, i) => { n[e.id] = i + 1; return { ...e, nombre: `Etiqueta ${i + 1}` }; });
  const cuenta = {};
  const departamentos = semilla.departamentos.map((d) => {
    cuenta[d.etiquetaId] = (cuenta[d.etiquetaId] || 0) + 1;
    return { ...d, nombre: `Departamento ${n[d.etiquetaId]}.${cuenta[d.etiquetaId]}`, calendario: "" };
  });
  return { etiquetas, departamentos, ajustes: { ...semilla.ajustes, calendario: { ...semilla.ajustes.calendario }, horario: HORARIO_GENERICO } };
}
