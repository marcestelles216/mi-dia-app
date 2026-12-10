// Capa de datos: Firebase (web publicada) o modo demo (localStorage) para pruebas.
import { semilla, semillaDemo, guardadosDemo, diaDemo, ejemplos, semillaGenerica, CORREOS_DUENA } from "./seed.js";

const V = "11.0.2";
const COLS = ["etiquetas", "departamentos", "tareas", "fondos", "series", "guardados"];
const demo = location.protocol === "file:" || new URLSearchParams(location.search).has("demo");

let api = null;
const subs = {};      // coll -> [cb]
const cache = {};     // coll -> [{id,...}]
let ajustes = {};
let ajustesSubs = [];

const emit = (c) => (subs[c] || []).forEach((f) => f(cache[c] || []));
const emitAj = () => ajustesSubs.forEach((f) => f(ajustes));
const uid8 = () => Math.random().toString(36).slice(2, 10);

/* ---------- Modo demo ---------- */
function demoApi() {
  const K = "midia-demo-v4"; ["midia-demo", "midia-demo-v2", "midia-demo-v3"].forEach((k) => localStorage.removeItem(k));
  let db = JSON.parse(localStorage.getItem(K) || "null");
  if (!db) {
    db = { ajustes: semillaDemo.ajustes, fondos: [] };
    db.etiquetas = semillaDemo.etiquetas.map((e) => ({ ...e }));
    db.departamentos = semillaDemo.departamentos.map((d) => ({ ...d }));
    db.tareas = ejemplos().map((t) => ({ id: uid8(), ...t }));
    db.guardados = guardadosDemo().map((g) => ({ id: uid8(), ...g }));
  }
  db.series ||= [];
  db.guardados ||= [];
  db.dias ||= {};
  // un día de ejemplo en el Horario (el que muestra el Cierre: hasta las 5:00 sigue siendo «ayer»)
  { const n = new Date(); if (n.getHours() < 5) n.setDate(n.getDate() - 1);
    const f = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
    if (!db.dias[f]) { const { nuevas, bloques } = diaDemo(db.tareas, uid8, f); db.tareas.push(...nuevas); db.dias[f] = { bloques }; } }
  const save = () => localStorage.setItem(K, JSON.stringify(db));
  save();
  const sync = (c) => { cache[c] = db[c]; emit(c); };
  return {
    demo: true,
    async start(onUser) {
      COLS.forEach(sync); ajustes = db.ajustes; emitAj();
      onUser({ displayName: "Demo", email: "Demo (datos de ejemplo)" });
    },
    async login() {}, async logout() { localStorage.removeItem(K); location.reload(); },
    async add(c, d) { const id = d.id || uid8(); db[c].push({ ...d, id }); save(); sync(c); return id; },
    async update(c, id, d) { const o = db[c].find((x) => x.id === id); if (o) Object.assign(o, d); save(); sync(c); },
    async remove(c, id) { db[c] = db[c].filter((x) => x.id !== id); save(); sync(c); },
    async setAjustes(d) { Object.assign(db.ajustes, d); ajustes = db.ajustes; save(); emitAj(); },
    onDia(f, cb) { db.dias ||= {}; const k = () => cb(JSON.parse(JSON.stringify(db.dias[f] || { bloques: [] }))); if (!diaSubs.has(f)) diaSubs.set(f, new Set()); diaSubs.get(f).add(k); k(); return () => diaSubs.get(f)?.delete(k); },
    async getDia(f) { db.dias ||= {}; return JSON.parse(JSON.stringify(db.dias[f] || { bloques: [] })); },
    credencialesWidget: () => ({ rt: "demo", uid: "demo", key: "demo", p: "demo" }),
    async setDia(f, d) { db.dias ||= {}; db.dias[f] = { ...(db.dias[f] || {}), ...JSON.parse(JSON.stringify(d)) }; save(); diaSubs.get(f)?.forEach((k) => k()); },
  };
}
const diaSubs = new Map();

/* ---------- Firebase ---------- */
async function firebaseApi() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
  ]);
  const cfg = await (await fetch("/__/firebase/init.json")).json();
  const app = initializeApp(cfg);
  const auth = A.getAuth(app);
  const fs = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  let uid = null, unsubs = [];
  const col = (c) => F.collection(fs, "usuarios", uid, c);
  const ajDoc = () => F.doc(fs, "usuarios", uid, "ajustes", "general");

  async function sembrar(u) {
    const s = await F.getDoc(ajDoc());
    if (s.exists()) return;
    const sem = CORREOS_DUENA.includes((u.email || "").toLowerCase()) ? semilla : semillaGenerica();
    const b = F.writeBatch(fs);
    sem.etiquetas.forEach((e) => b.set(F.doc(col("etiquetas"), e.id), e));
    sem.departamentos.forEach((d) => b.set(F.doc(col("departamentos"), d.id), d));
    b.set(ajDoc(), sem.ajustes);
    await b.commit();
  }

  return {
    demo: false,
    async start(onUser) {
      A.onAuthStateChanged(auth, async (u) => {
        unsubs.forEach((f) => f()); unsubs = [];
        uid = u ? u.uid : null;
        if (u) {
          try { await sembrar(u); }
          catch (e) { if (e.code === "permission-denied") { onUser({ ...u, sinAcceso: true, email: u.email }); return; } throw e; }
          COLS.forEach((c) => unsubs.push(F.onSnapshot(col(c), (q) => {
            cache[c] = q.docs.map((d) => ({ id: d.id, ...d.data() })); emit(c);
          })));
          unsubs.push(F.onSnapshot(ajDoc(), (d) => { ajustes = d.data() || {}; emitAj(); }));
        }
        onUser(u);
      });
    },
    // Al iniciar sesión se pide también el permiso de Google Calendar (un solo paso).
    async login() {
      const p = new A.GoogleAuthProvider();
      p.addScope("https://www.googleapis.com/auth/calendar");
      const r = await A.signInWithPopup(auth, p);
      const c = A.GoogleAuthProvider.credentialFromResult(r);
      if (c?.accessToken) localStorage.setItem("midia-gtoken", JSON.stringify({ v: c.accessToken, exp: Date.now() + 55 * 60e3 }));
    },
    logout: () => A.signOut(auth),
    async add(c, d) { const r = d.id ? F.doc(col(c), d.id) : F.doc(col(c)); const { id, ...rest } = d; await F.setDoc(r, rest); return r.id; },
    update: (c, id, d) => F.updateDoc(F.doc(col(c), id), d),
    remove: (c, id) => F.deleteDoc(F.doc(col(c), id)),
    setAjustes: (d) => F.setDoc(ajDoc(), d, { merge: true }),
    onDia: (f, cb) => F.onSnapshot(F.doc(fs, "usuarios", uid, "dias", f), (d) => cb(d.data() || { bloques: [] })),
    getDia: async (f) => (await F.getDoc(F.doc(fs, "usuarios", uid, "dias", f))).data() || { bloques: [] },
    // merge: guardar el horario no borra la nota del día (y al revés)
    setDia: (f, d) => F.setDoc(F.doc(fs, "usuarios", uid, "dias", f), d, { merge: true }),
    credencialesWidget: () => ({ rt: auth.currentUser?.refreshToken, uid: auth.currentUser?.uid, key: app.options.apiKey, p: app.options.projectId }),
  };
}

export const store = {
  get demo() { return api?.demo; },
  async start(onUser) { api = demo ? demoApi() : await firebaseApi(); await api.start(onUser); },
  on(c, cb) { (subs[c] ||= []).push(cb); if (cache[c]) cb(cache[c]); },
  onAjustes(cb) { ajustesSubs.push(cb); cb(ajustes); },
  get: (c) => cache[c] || [],
  cargado: (c) => cache[c] !== undefined,
  get ajustes() { return ajustes; },
  login: () => api.login(), logout: () => api.logout(),
  add: (c, d) => api.add(c, d), update: (c, id, d) => api.update(c, id, d), remove: (c, id) => api.remove(c, id),
  setAjustes: (d) => api.setAjustes(d),
  credencialesWidget: () => api.credencialesWidget(),
  onDia: (f, cb) => api.onDia(f, cb), getDia: (f) => api.getDia(f), setDia: (f, d) => api.setDia(f, d),
  get email() { return api?.email; },
};
