package es.midia.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.text.SpannableString;
import android.text.style.StyleSpan;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.util.List;

public class MiDiaWidget extends AppWidgetProvider {

    static final String FILTRO = "es.midia.app.FILTRO";
    static final String REFRESCAR = "es.midia.app.REFRESCAR";
    static final int[] CHIPS = {R.id.chip0, R.id.chip1, R.id.chip2, R.id.chip3, R.id.chip4, R.id.chip5};

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) pintar(c, m, id);
        SyncWorker.programar(c);
        SyncWorker.ahora(c, null, null);
    }

    @Override
    public void onEnabled(Context c) {
        SyncWorker.programar(c);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        String a = i.getAction();
        if (FILTRO.equals(a)) {
            int id = i.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0);
            Datos.setFiltro(c, id, i.getStringExtra("f"));
            AppWidgetManager m = AppWidgetManager.getInstance(c);
            pintar(c, m, id);
            m.notifyAppWidgetViewDataChanged(id, R.id.lista);
        } else if (REFRESCAR.equals(a)) {
            Datos.prefs(c).edit().putBoolean("cargando", true).apply();
            actualizarTodos(c);
            SyncWorker.ahora(c, null, null);
        }
    }

    public static void actualizarTodos(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, MiDiaWidget.class));
        for (int id : ids) pintar(c, m, id);
        m.notifyAppWidgetViewDataChanged(ids, R.id.lista);
    }

    static int flags() {
        return PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
    }

    static void pintar(Context c, AppWidgetManager m, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        JSONObject cache = Datos.cache(c);
        String filtro = Datos.filtro(c, id);
        boolean vinc = Datos.vinculado(c);

        // Cabecera
        int n = vinc ? Datos.pendientes(cache, filtro).size() : 0;
        String err = Datos.prefs(c).getString("error", null);
        String sub;
        if (!vinc) sub = "Sin vincular";
        else if (err != null && err.contains("HTTP 4")) sub = "Vuelve a vincular el widget desde la app";
        else if (err != null) sub = n + " sin hacer · sin conexión";
        else sub = n + " sin hacer";
        v.setTextViewText(R.id.subtitulo, sub);
        Datos.prefs(c).edit().putBoolean("cargando", false).apply();

        // Abrir la app al tocar el título
        Intent abrir = new Intent(Intent.ACTION_VIEW, Uri.parse(c.getString(R.string.url_app)));
        abrir.setClassName(c, "com.google.androidbrowserhelper.trusted.LauncherActivity");
        abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.cabecera, PendingIntent.getActivity(c, 1, abrir, flags()));

        // «+» → ventanita para añadir
        Intent nueva = new Intent(c, NuevaTareaActivity.class);
        nueva.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        if (!"todo".equals(filtro)) nueva.putExtra("etiqueta", filtro);
        v.setOnClickPendingIntent(R.id.mas, PendingIntent.getActivity(c, 1000 + id, nueva, flags()));

        // ↻
        Intent ref = new Intent(c, MiDiaWidget.class).setAction(REFRESCAR);
        v.setOnClickPendingIntent(R.id.refrescar, PendingIntent.getBroadcast(c, 2, ref, flags()));

        // Chips de etiquetas
        List<JSONObject> etqs = Datos.etiquetas(cache);
        for (int k = 0; k < CHIPS.length; k++) {
            int chip = CHIPS[k];
            if (!vinc || k > etqs.size()) { v.setViewVisibility(chip, View.GONE); continue; }
            String fid = k == 0 ? "todo" : etqs.get(k - 1).optString("id");
            String nombre = k == 0 ? "Todo" : etqs.get(k - 1).optString("nombre");
            int col = k == 0 ? Color.WHITE : Datos.color(etqs.get(k - 1).optString("color"), Color.WHITE);
            boolean on = fid.equals(filtro);
            v.setViewVisibility(chip, View.VISIBLE);
            SpannableString s = new SpannableString(nombre);
            if (on) s.setSpan(new StyleSpan(Typeface.BOLD), 0, nombre.length(), 0);
            v.setTextViewText(chip, s);
            v.setInt(chip, "setBackgroundResource", on ? R.drawable.chip_on : R.drawable.chip);
            if (Build.VERSION.SDK_INT >= 31) v.setColorStateList(chip, "setBackgroundTintList", ColorStateList.valueOf(col));
            v.setTextColor(chip, Datos.tinta(col));
            Intent f = new Intent(c, MiDiaWidget.class).setAction(FILTRO)
                    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).putExtra("f", fid);
            v.setOnClickPendingIntent(chip, PendingIntent.getBroadcast(c, id * 10 + k + 100, f, flags()));
        }

        // Lista
        Intent svc = new Intent(c, ListaService.class).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        svc.setData(Uri.parse(svc.toUri(Intent.URI_INTENT_SCHEME)));
        v.setRemoteAdapter(R.id.lista, svc);
        v.setEmptyView(R.id.lista, R.id.vacio);
        v.setTextViewText(R.id.vacio, vinc ? "Nada pendiente aquí 🐸" : "Toca aquí para vincular el widget con tu cuenta");
        if (!vinc) {
            Intent vin = new Intent(Intent.ACTION_VIEW, Uri.parse(c.getString(R.string.url_app) + "?vincular"));
            vin.setClassName(c, "com.google.androidbrowserhelper.trusted.LauncherActivity");
            vin.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            v.setOnClickPendingIntent(R.id.vacio, PendingIntent.getActivity(c, 3, vin, flags()));
        }
        Intent plantilla = new Intent(c, AccionActivity.class);
        int fm = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
        v.setPendingIntentTemplate(R.id.lista, PendingIntent.getActivity(c, 4, plantilla, fm));

        m.updateAppWidget(id, v);
    }
}
