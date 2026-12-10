package es.midia.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.LocalDate;
import java.time.format.TextStyle;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/** Guarda la vinculación y la última copia de los datos, y prepara la lista que enseña el widget. */
public final class Datos {
    private Datos() {}

    public static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("midia", Context.MODE_PRIVATE);
    }

    public static boolean vinculado(Context c) {
        return prefs(c).getString("rt", null) != null;
    }

    /** Copia local: {tareas:[], deps:[], etqs:[], aj:{}, t: ms} */
    public static JSONObject cache(Context c) {
        try {
            return new JSONObject(prefs(c).getString("cache", "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    public static synchronized void guardarCache(Context c, JSONObject o) {
        prefs(c).edit().putString("cache", o.toString()).apply();
    }

    public static String filtro(Context c, int widgetId) {
        return prefs(c).getString("filtro_" + widgetId, "todo");
    }

    public static void setFiltro(Context c, int widgetId, String f) {
        prefs(c).edit().putString("filtro_" + widgetId, f).apply();
    }

    public static JSONObject buscar(JSONArray a, String id) {
        if (a == null || id == null) return null;
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null && id.equals(o.optString("id"))) return o;
        }
        return null;
    }

    public static List<JSONObject> lista(JSONArray a) {
        List<JSONObject> l = new ArrayList<>();
        if (a == null) return l;
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null) l.add(o);
        }
        return l;
    }

    public static List<JSONObject> etiquetas(JSONObject cache) {
        List<JSONObject> l = lista(cache.optJSONArray("etqs"));
        Collections.sort(l, (a, b) -> Double.compare(a.optDouble("orden", 99), b.optDouble("orden", 99)));
        return l;
    }

    public static List<JSONObject> departamentos(JSONObject cache) {
        List<JSONObject> etqs = etiquetas(cache);
        List<JSONObject> l = lista(cache.optJSONArray("deps"));
        Collections.sort(l, (a, b) -> {
            int ea = indice(etqs, a.optString("etiquetaId")), eb = indice(etqs, b.optString("etiquetaId"));
            if (ea != eb) return ea - eb;
            return Double.compare(a.optDouble("orden", 99), b.optDouble("orden", 99));
        });
        return l;
    }

    private static int indice(List<JSONObject> l, String id) {
        for (int i = 0; i < l.size(); i++) if (id.equals(l.get(i).optString("id"))) return i;
        return 99;
    }

    public static String texto(JSONObject o, String k) {
        if (o == null || o.isNull(k)) return null;
        String s = o.optString(k, null);
        return (s == null || s.isEmpty()) ? null : s;
    }

    /** ¿El examen lleva ya el sello? (misma regla que la web) */
    public static boolean selloActivo(JSONObject t, JSONObject aj) {
        if (!t.optBoolean("examen") || t.optBoolean("hecha")) return false;
        String f = texto(t, "fecha");
        if (f == null || (aj != null && aj.has("selloActivo") && !aj.optBoolean("selloActivo", true))) return false;
        LocalDate hoy = LocalDate.now();
        Object sd = t.opt("selloDesde");
        if (sd instanceof String && !((String) sd).isEmpty()) {
            try { return !hoy.isBefore(LocalDate.parse((String) sd)); } catch (Exception e) { return false; }
        }
        long dias;
        try { dias = ChronoUnit.DAYS.between(hoy, LocalDate.parse(f)); } catch (Exception e) { return false; }
        int limite = (sd instanceof Number) ? ((Number) sd).intValue() : (aj != null ? aj.optInt("selloDefecto", 7) : 7);
        return dias <= limite;
    }

    private static int importancia(JSONObject t, JSONObject cache) {
        JSONObject d = buscar(cache.optJSONArray("deps"), texto(t, "depId"));
        if (d == null || d.isNull("importancia")) return 3;
        int i = d.optInt("importancia", 3);
        return i == 1 ? 1 : i == 2 ? 2 : 3;
    }

    /** Pendientes para el widget: exámenes con sello arriba, luego importancia 1, 2 y fecha. */
    public static List<JSONObject> pendientes(JSONObject cache, String filtro) {
        JSONObject aj = cache.optJSONObject("aj");
        List<JSONObject> out = new ArrayList<>();
        for (JSONObject t : lista(cache.optJSONArray("tareas"))) {
            if (t.optBoolean("hecha")) continue;
            if (!"todo".equals(filtro)) {
                JSONObject d = buscar(cache.optJSONArray("deps"), texto(t, "depId"));
                if (d == null || !filtro.equals(d.optString("etiquetaId"))) continue;
            }
            out.add(t);
        }
        Collections.sort(out, (a, b) -> {
            boolean sa = selloActivo(a, aj), sb = selloActivo(b, aj);
            if (sa != sb) return sa ? -1 : 1;
            if (sa) return texto(a, "fecha").compareTo(texto(b, "fecha"));
            int ia = importancia(a, cache), ib = importancia(b, cache);
            if (ia != ib) return ia - ib;
            String fa = texto(a, "fecha"), fb = texto(b, "fecha");
            fa = fa == null ? "9999" : fa;
            fb = fb == null ? "9999" : fb;
            int c = fa.compareTo(fb);
            if (c != 0) return c;
            return Long.compare(a.optLong("creada", 0), b.optLong("creada", 0));
        });
        return out;
    }

    /** Semanas de exámenes (las guarda la web en ajustes.periodos) que empiezan en ≤30 días o están en curso. */
    public static List<JSONObject> periodos(JSONObject cache, String filtro) {
        List<JSONObject> out = new ArrayList<>();
        if (!"todo".equals(filtro)) {
            JSONObject e = buscar(cache.optJSONArray("etqs"), filtro);
            if (e == null || !e.optBoolean("admiteExamen")) return out;
        }
        JSONObject aj = cache.optJSONObject("aj");
        JSONArray ps = aj != null ? aj.optJSONArray("periodos") : null;
        LocalDate hoy = LocalDate.now();
        for (JSONObject p : lista(ps)) {
            try {
                LocalDate a = LocalDate.parse(p.getString("dIni")), b = LocalDate.parse(p.getString("dFin"));
                if (b.isBefore(hoy) || ChronoUnit.DAYS.between(hoy, a) > 30) continue;
                JSONObject o = new JSONObject(p.toString());
                o.put("periodo", true);
                out.add(o);
            } catch (Exception ignored) {}
        }
        return out;
    }

    public static String cuando(String iso) {
        try {
            LocalDate d = LocalDate.parse(iso), hoy = LocalDate.now();
            long n = ChronoUnit.DAYS.between(hoy, d);
            String dia = d.getDayOfWeek().getDisplayName(TextStyle.SHORT, new Locale("es", "ES")).replace(".", "")
                    + " " + d.getDayOfMonth();
            if (n == 0) return "hoy";
            if (n == 1) return "mañana";
            if (n == -1) return "ayer";
            if (n < 0) return dia + " · hace " + (-n) + " días";
            return dia + " · en " + n + " días";
        } catch (Exception e) {
            return iso;
        }
    }

    public static String duracion(int m) {
        if (m < 60) return m + " min";
        return (m / 60) + " h" + (m % 60 != 0 ? " " + (m % 60) : "");
    }

    public static int color(String hex, int defecto) {
        try { return Color.parseColor(hex); } catch (Exception e) { return defecto; }
    }

    /** Texto oscuro o blanco según lo claro que sea el fondo */
    public static int tinta(int c) {
        double l = 0.299 * Color.red(c) + 0.587 * Color.green(c) + 0.114 * Color.blue(c);
        return l > 150 ? Color.parseColor("#2F3A30") : Color.WHITE;
    }
}
