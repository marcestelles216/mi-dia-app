package es.midia.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Al encender el móvil (o actualizar la app) se vuelven a programar los avisos. */
public class ArranqueReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        Avisos.programar(c);
        SyncWorker.programar(c);
        SyncWorker.ahora(c, null, null);
    }
}
