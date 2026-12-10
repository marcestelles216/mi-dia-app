package es.midia.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

/** Recibe los toques de las filas del widget. No enseña nada. */
public class AccionActivity extends Activity {
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        Intent i = getIntent();
        String accion = i.getStringExtra("accion");
        String id = i.getStringExtra("id");
        if ("hecha".equals(accion) && id != null) {
            // Se quita al momento de la copia local y luego se guarda en la nube
            try {
                JSONObject cache = Datos.cache(this);
                JSONArray ts = cache.optJSONArray("tareas"), nuevas = new JSONArray();
                String titulo = "";
                if (ts != null) for (int k = 0; k < ts.length(); k++) {
                    JSONObject t = ts.getJSONObject(k);
                    if (id.equals(t.optString("id"))) titulo = t.optString("titulo"); else nuevas.put(t);
                }
                cache.put("tareas", nuevas);
                Datos.guardarCache(this, cache);
                Toast.makeText(this, "✓ " + titulo, Toast.LENGTH_SHORT).show();
            } catch (Exception ignored) {}
            MiDiaWidget.actualizarTodos(this);
            SyncWorker.ahora(this, id, null);
        } else {
            Intent abrir = new Intent(Intent.ACTION_VIEW, Uri.parse(getString(R.string.url_app)));
            abrir.setClassName(this, "com.google.androidbrowserhelper.trusted.LauncherActivity");
            abrir.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(abrir);
        }
        finish();
        overridePendingTransition(0, 0);
    }
}
