# Mi día · app Android

- La app abre la web (https://mi-dia-44f37.web.app) a pantalla completa (Trusted Web Activity):
  lo que publicas con PUBLICAR.bat aparece en la app sin reinstalar.
- El widget habla directamente con Firebase (Auth + Firestore) usando la vinculación que se hace
  desde la web (Ajustes › Calendario › App Android y widget › Vincular).
- Se compila en GitHub Actions (.github/workflows/android.yml). Cada compilación crea una
  «Release» con `mi-dia.apk` para descargar desde el móvil.
- Firma: secretos `KEYSTORE_B64` y `KEYSTORE_PASS` del repositorio. Usa SIEMPRE la misma firma
  o Android no dejará instalar las actualizaciones encima.
- La huella de la firma está en `public/.well-known/assetlinks.json` (sin ella la app mostraría
  la barra del navegador).
- Iconos: `preparar_iconos.py` convierte `public/iconos/*` en iconos de la app (uno por galería).
