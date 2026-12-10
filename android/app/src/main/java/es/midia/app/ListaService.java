package es.midia.app;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import android.widget.RemoteViewsService;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

public class ListaService extends RemoteViewsService {
    @Override
    public RemoteViewsFactory onGetViewFactory(Intent intent) {
        return new Fabrica(getApplicationContext(), intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0));
    }

    static class Fabrica implements RemoteViewsFactory {
        final Context c;
        final int widgetId;
        List<JSONObject> items = new ArrayList<>();
        JSONObject cache = new JSONObject();

        Fabrica(Context c, int id) { this.c = c; this.widgetId = id; }

        @Override public void onCreate() {}
        @Override public void onDestroy() {}

        @Override
        public void onDataSetChanged() {
            cache = Datos.cache(c);
            items = new ArrayList<>();
            if (Datos.vinculado(c)) {
                String f = Datos.filtro(c, widgetId);
                items.addAll(Datos.periodos(cache, f));
                items.addAll(Datos.pendientes(cache, f));
            }
        }

        @Override public int getCount() { return items.size(); }

        @Override
        public RemoteViews getViewAt(int pos) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_fila);
            if (pos >= items.size()) return v;
            JSONObject t = items.get(pos);
            JSONObject aj = cache.optJSONObject("aj");
            if (t.optBoolean("periodo")) return filaPeriodo(t, aj);
            JSONObject d = Datos.buscar(cache.optJSONArray("deps"), Datos.texto(t, "depId"));
            boolean sello = Datos.selloActivo(t, aj);
            boolean examen = t.optBoolean("examen");

            v.setTextViewText(R.id.tt, t.optString("titulo"));
            String fecha = Datos.texto(t, "fecha");
            StringBuilder sub = new StringBuilder();
            if (examen && fecha != null) sub.append("EXAMEN · ").append(Datos.cuando(fecha));
            else if (fecha != null) sub.append(Datos.cuando(fecha));
            String serieId = Datos.texto(t, "serieId");
            if (serieId != null) {
                JSONObject sr = Datos.buscar(cache.optJSONArray("series"), serieId);
                sub.append(sub.length() > 0 ? " · " : "").append("🔁 ").append(sr != null ? Series.texto(sr.optJSONObject("regla")) : "se repite");
            }
            int dur = t.optInt("duracion", 0);
            if (dur > 0) sub.append(sub.length() > 0 ? " · " : "").append(Datos.duracion(dur));
            v.setTextViewText(R.id.sub, sub.toString());
            v.setViewVisibility(R.id.sub, sub.length() > 0 ? View.VISIBLE : View.GONE);

            // EXAMEN con sello: fondo miel y el sello en lugar de la casilla
            v.setInt(R.id.fila, "setBackgroundResource", sello ? R.drawable.fila_examen : R.drawable.fila);
            v.setViewVisibility(R.id.sello, sello ? View.VISIBLE : View.GONE);
            v.setViewVisibility(R.id.casilla, sello ? View.GONE : View.VISIBLE);
            v.setInt(R.id.casilla, "setBackgroundResource", examen ? R.drawable.casilla_examen : R.drawable.casilla);

            // Departamento con su color
            if (d != null) {
                int col = Datos.color(d.optString("color"), Color.LTGRAY);
                String nombre = d.optString("nombre") + (d.optInt("importancia", 0) == 1 ? " ‼" : "");
                v.setTextViewText(R.id.pill, nombre);
                v.setTextColor(R.id.pill, Datos.tinta(col));
                if (Build.VERSION.SDK_INT >= 31) v.setColorStateList(R.id.pill, "setBackgroundTintList", ColorStateList.valueOf(col));
                else v.setInt(R.id.pill, "setBackgroundColor", col);
                v.setViewVisibility(R.id.pill, View.VISIBLE);
            } else {
                v.setViewVisibility(R.id.pill, View.GONE);
            }

            // Tocar la casilla (o el sello) → tachar; tocar el texto → abrir la app
            Intent hecha = new Intent().putExtra("accion", "hecha").putExtra("id", t.optString("id"));
            v.setOnClickFillInIntent(R.id.zona_casilla, hecha);
            Intent abrir = new Intent().putExtra("accion", "abrir").putExtra("id", t.optString("id"));
            v.setOnClickFillInIntent(R.id.texto, abrir);
            v.setOnClickFillInIntent(R.id.pill, abrir);
            return v;
        }

        /** Fila de «Semana de exámenes»: barra miel con el sello cuando se acerca. */
        RemoteViews filaPeriodo(JSONObject p, JSONObject aj) {
            RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_fila);
            try {
                java.time.LocalDate hoy = java.time.LocalDate.now(), a = java.time.LocalDate.parse(p.getString("dIni")), b = java.time.LocalDate.parse(p.getString("dFin"));
                long n = java.time.temporal.ChronoUnit.DAYS.between(hoy, a), total = java.time.temporal.ChronoUnit.DAYS.between(a, b) + 1;
                int lim = aj != null ? aj.optInt("selloDefecto", 7) : 7;
                boolean sello = n <= lim;
                v.setTextViewText(R.id.tt, p.optString("titulo"));
                String sub = n <= 0 ? "Hoy · día " + (1 - n) + " de " + total : n == 1 ? "Empieza mañana · " + total + " días" : "Empieza en " + n + " días · " + total + " días";
                v.setTextViewText(R.id.sub, sub);
                v.setInt(R.id.fila, "setBackgroundResource", R.drawable.fila_examen);
                v.setViewVisibility(R.id.sello, sello ? View.VISIBLE : View.GONE);
                v.setViewVisibility(R.id.casilla, View.GONE);
                int col = Color.parseColor("#FCC88A");
                v.setTextViewText(R.id.pill, "EXÁMENES");
                v.setTextColor(R.id.pill, Datos.tinta(col));
                if (Build.VERSION.SDK_INT >= 31) v.setColorStateList(R.id.pill, "setBackgroundTintList", ColorStateList.valueOf(col));
                else v.setInt(R.id.pill, "setBackgroundColor", col);
                Intent abrir = new Intent().putExtra("accion", "abrir").putExtra("id", "");
                v.setOnClickFillInIntent(R.id.texto, abrir);
                v.setOnClickFillInIntent(R.id.zona_casilla, abrir);
            } catch (Exception ignored) {}
            return v;
        }

        @Override public RemoteViews getLoadingView() { return null; }
        @Override public int getViewTypeCount() { return 1; }
        @Override public long getItemId(int pos) { return pos < items.size() ? (items.get(pos).optBoolean("periodo") ? "p" : "t").concat(items.get(pos).optString("id")).hashCode() : pos; }
        @Override public boolean hasStableIds() { return true; }
    }
}
