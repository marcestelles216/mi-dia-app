package es.midia.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.UUID;

/** Habla directamente con Firebase (Auth + Firestore) usando la vinculación hecha desde la web. */
public final class Api {
    private Api() {}

    static final String REFERER = "https://mi-dia-44f37.web.app/";

    static String http(String metodo, String url, String cuerpo, String tipo, String token) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setRequestMethod(metodo);
        h.setConnectTimeout(15000);
        h.setReadTimeout(20000);
        h.setRequestProperty("Referer", REFERER);
        if (token != null) h.setRequestProperty("Authorization", "Bearer " + token);
        if (cuerpo != null) {
            h.setDoOutput(true);
            h.setRequestProperty("Content-Type", tipo);
            try (OutputStream os = h.getOutputStream()) { os.write(cuerpo.getBytes(StandardCharsets.UTF_8)); }
        }
        int code = h.getResponseCode();
        InputStream is = code >= 400 ? h.getErrorStream() : h.getInputStream();
        String r = leer(is);
        if (code >= 400) throw new Exception("HTTP " + code + ": " + r);
        return r;
    }

    static String leer(InputStream is) throws Exception {
        if (is == null) return "";
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = is.read(buf)) > 0) b.write(buf, 0, n);
        is.close();
        return b.toString("UTF-8");
    }

    /** Token de acceso de Firebase (se renueva solo con el refresh token guardado). */
    static synchronized String token(Context c) throws Exception {
        SharedPreferences p = Datos.prefs(c);
        String t = p.getString("idToken", null);
        if (t != null && System.currentTimeMillis() < p.getLong("idExp", 0) - 60000) return t;
        String rt = p.getString("rt", null), key = p.getString("key", null);
        if (rt == null || key == null) throw new IllegalStateException("sin-vincular");
        String body = "grant_type=refresh_token&refresh_token=" + URLEncoder.encode(rt, "UTF-8");
        JSONObject r = new JSONObject(http("POST", "https://securetoken.googleapis.com/v1/token?key=" + key, body,
                "application/x-www-form-urlencoded", null));
        t = r.getString("id_token");
        p.edit()
                .putString("idToken", t)
                .putLong("idExp", System.currentTimeMillis() + Long.parseLong(r.optString("expires_in", "3600")) * 1000)
                .putString("rt", r.optString("refresh_token", rt))
                .putString("uid", r.optString("user_id", p.getString("uid", "")))
                .apply();
        return t;
    }

    static String base(Context c) {
        SharedPreferences p = Datos.prefs(c);
        return "https://firestore.googleapis.com/v1/projects/" + p.getString("proyecto", "mi-dia-44f37")
                + "/databases/(default)/documents";
    }

    static String ruta(Context c) {
        return "projects/" + Datos.prefs(c).getString("proyecto", "mi-dia-44f37")
                + "/databases/(default)/documents/usuarios/" + Datos.prefs(c).getString("uid", "");
    }

    /* ---------- conversión de valores de Firestore ---------- */
    static Object desdeFs(JSONObject v) throws Exception {
        if (v.has("stringValue")) return v.getString("stringValue");
        if (v.has("booleanValue")) return v.getBoolean("booleanValue");
        if (v.has("integerValue")) return Long.parseLong(v.getString("integerValue"));
        if (v.has("doubleValue")) return v.getDouble("doubleValue");
        if (v.has("timestampValue")) return v.getString("timestampValue");
        if (v.has("mapValue")) return campos(v.getJSONObject("mapValue").optJSONObject("fields"));
        if (v.has("arrayValue")) {
            JSONArray a = new JSONArray(), vals = v.getJSONObject("arrayValue").optJSONArray("values");
            if (vals != null) for (int i = 0; i < vals.length(); i++) a.put(desdeFs(vals.getJSONObject(i)));
            return a;
        }
        return JSONObject.NULL;
    }

    static JSONObject campos(JSONObject f) throws Exception {
        JSONObject o = new JSONObject();
        if (f == null) return o;
        Iterator<String> it = f.keys();
        while (it.hasNext()) {
            String k = it.next();
            o.put(k, desdeFs(f.getJSONObject(k)));
        }
        return o;
    }

    static JSONObject aFs(Object v) throws Exception {
        JSONObject r = new JSONObject();
        if (v == null || v == JSONObject.NULL) r.put("nullValue", "NULL_VALUE");
        else if (v instanceof Boolean) r.put("booleanValue", v);
        else if (v instanceof Integer || v instanceof Long) r.put("integerValue", String.valueOf(v));
        else if (v instanceof Number) r.put("doubleValue", v);
        else r.put("stringValue", String.valueOf(v));
        return r;
    }

    static JSONArray listar(Context c, String col, String tok) throws Exception {
        JSONArray out = new JSONArray();
        String pageToken = "";
        String uid = Datos.prefs(c).getString("uid", "");
        do {
            String url = base(c) + "/usuarios/" + uid + "/" + col + "?pageSize=300"
                    + (pageToken.isEmpty() ? "" : "&pageToken=" + URLEncoder.encode(pageToken, "UTF-8"));
            JSONObject r = new JSONObject(http("GET", url, null, null, tok));
            JSONArray docs = r.optJSONArray("documents");
            if (docs != null) for (int i = 0; i < docs.length(); i++) {
                JSONObject d = docs.getJSONObject(i);
                JSONObject o = campos(d.optJSONObject("fields"));
                String name = d.getString("name");
                o.put("id", name.substring(name.lastIndexOf('/') + 1));
                out.put(o);
            }
            pageToken = r.optString("nextPageToken", "");
        } while (!pageToken.isEmpty());
        return out;
    }

    /** Descarga tareas, departamentos, etiquetas y ajustes y los guarda en la copia local. */
    public static void sincronizar(Context c) throws Exception {
        String tok = token(c);
        JSONObject cache = new JSONObject();
        JSONArray tareas = listar(c, "tareas", tok), pend = new JSONArray();
        java.util.Set<String> ids = new java.util.HashSet<>();
        for (int i = 0; i < tareas.length(); i++) {
            ids.add(tareas.getJSONObject(i).optString("id"));
            if (!tareas.getJSONObject(i).optBoolean("hecha")) pend.put(tareas.getJSONObject(i));
        }
        // Tareas que se repiten: crear las que tocan hasta hoy
        JSONArray series = new JSONArray();
        try { series = listar(c, "series", tok); } catch (Exception ignored) {}
        java.time.LocalDate hoy = java.time.LocalDate.now();
        for (int i = 0; i < series.length(); i++) {
            JSONObject s = series.getJSONObject(i);
            if (s.has("activa") && !s.optBoolean("activa", true)) continue;
            java.util.List<java.time.LocalDate> fechas = Series.pendientes(s, hoy);
            if (fechas.isEmpty()) continue;
            for (java.time.LocalDate f : fechas) {
                String id = s.optString("id") + "_" + f;
                if (ids.contains(id)) continue;
                long ahora = System.currentTimeMillis();
                JSONObject t = new JSONObject()
                        .put("id", id).put("titulo", s.optString("titulo")).put("depId", s.opt("depId"))
                        .put("duracion", s.optLong("duracion", 60)).put("fecha", f.toString())
                        .put("examen", false).put("selloDesde", JSONObject.NULL).put("hecha", false)
                        .put("creada", ahora).put("mod", ahora).put("serieId", s.optString("id"));
                try { crear(c, t); pend.put(t); ids.add(id); } catch (Exception ignored) {}
            }
            try {
                String ult = fechas.get(fechas.size() - 1).toString();
                JSONObject w = new JSONObject()
                        .put("update", new JSONObject().put("name", ruta(c) + "/series/" + s.optString("id"))
                                .put("fields", new JSONObject().put("ultima", aFs(ult))))
                        .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("ultima")));
                commit(c, new JSONArray().put(w));
                s.put("ultima", ult);
            } catch (Exception ignored) {}
        }
        cache.put("tareas", pend);
        cache.put("series", series);
        cache.put("deps", listar(c, "departamentos", tok));
        cache.put("etqs", listar(c, "etiquetas", tok));
        JSONObject aj = new JSONObject();
        try {
            JSONObject d = new JSONObject(http("GET", base(c) + "/usuarios/" + Datos.prefs(c).getString("uid", "") + "/ajustes/general", null, null, tok));
            aj = campos(d.optJSONObject("fields"));
        } catch (Exception ignored) {}
        cache.put("aj", aj);
        // Plan de hoy y de mañana (para los avisos del horario y del cierre)
        JSONObject dias = new JSONObject();
        for (java.time.LocalDate f : new java.time.LocalDate[]{hoy, hoy.plusDays(1)}) {
            try {
                JSONObject d = new JSONObject(http("GET", base(c) + "/usuarios/" + Datos.prefs(c).getString("uid", "") + "/dias/" + f, null, null, tok));
                JSONObject campos = campos(d.optJSONObject("fields"));
                dias.put(f.toString(), campos.optJSONArray("bloques") != null ? campos.optJSONArray("bloques") : new JSONArray());
            } catch (Exception e) {
                dias.put(f.toString(), new JSONArray());
            }
        }
        cache.put("dias", dias);
        cache.put("t", System.currentTimeMillis());
        Datos.guardarCache(c, cache);
    }

    static void commit(Context c, JSONArray writes) throws Exception {
        JSONObject body = new JSONObject().put("writes", writes);
        http("POST", base(c) + ":commit", body.toString(), "application/json", token(c));
    }

    /** Marca una tarea como hecha. */
    public static void marcarHecha(Context c, String id) throws Exception {
        long ahora = System.currentTimeMillis();
        JSONObject fields = new JSONObject()
                .put("hecha", aFs(true))
                .put("completada", aFs(ahora))
                .put("mod", aFs(ahora));
        JSONObject w = new JSONObject()
                .put("update", new JSONObject().put("name", ruta(c) + "/tareas/" + id).put("fields", fields))
                .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("hecha").put("completada").put("mod")))
                .put("currentDocument", new JSONObject().put("exists", true));
        commit(c, new JSONArray().put(w));
    }

    /** Cambia la fecha de una tarea (botón «Mañana» de los avisos). */
    public static void cambiarFecha(Context c, String id, String fecha) throws Exception {
        long ahora = System.currentTimeMillis();
        JSONObject fields = new JSONObject().put("fecha", aFs(fecha)).put("mod", aFs(ahora));
        JSONObject w = new JSONObject()
                .put("update", new JSONObject().put("name", ruta(c) + "/tareas/" + id).put("fields", fields))
                .put("updateMask", new JSONObject().put("fieldPaths", new JSONArray().put("fecha").put("mod")))
                .put("currentDocument", new JSONObject().put("exists", true));
        commit(c, new JSONArray().put(w));
    }

    /** Crea una tarea nueva (los campos llegan ya preparados desde la ventanita). */
    public static void crear(Context c, JSONObject t) throws Exception {
        String id = t.optString("id", "");
        if (id.isEmpty()) id = UUID.randomUUID().toString().replace("-", "").substring(0, 20);
        JSONObject fields = new JSONObject();
        Iterator<String> it = t.keys();
        while (it.hasNext()) {
            String k = it.next();
            if (!k.equals("id")) fields.put(k, aFs(t.get(k)));
        }
        JSONObject w = new JSONObject()
                .put("update", new JSONObject().put("name", ruta(c) + "/tareas/" + id).put("fields", fields))
                .put("currentDocument", new JSONObject().put("exists", false));
        commit(c, new JSONArray().put(w));
    }
}
