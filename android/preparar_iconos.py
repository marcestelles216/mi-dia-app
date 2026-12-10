"""Genera los iconos de la galería para Android y las entradas del manifiesto.
Lee ../public/iconos/iconos.json (la misma galería de la web) y crea:
  - app/src/main/res/mipmap-xxxhdpi/ic_gN.png y ic_gN_round.png
  - app/src/main/res/values/iconos.xml (lista de nombres)
  - las entradas <activity-alias> en AndroidManifest.xml (una por icono)
"""
import json, os, sys
from PIL import Image, ImageDraw

AQUI = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(AQUI, "..", "public", "iconos")
RES = os.path.join(AQUI, "app", "src", "main", "res")
MANIF = os.path.join(AQUI, "app", "src", "main", "AndroidManifest.xml")
DEFECTO = "15de0d103dc1620d373af188a6e1a28a.jpg"

nombres = json.load(open(os.path.join(WEB, "iconos.json"), encoding="utf-8"))
nombres = [n for n in nombres if os.path.exists(os.path.join(WEB, n))]
if not nombres:
    sys.exit("No hay iconos en public/iconos")
os.makedirs(os.path.join(RES, "mipmap-xxxhdpi"), exist_ok=True)

for i, n in enumerate(nombres):
    im = Image.open(os.path.join(WEB, n)).convert("RGB")
    w, h = im.size
    m = min(w, h)
    im = im.crop(((w - m) // 2, (h - m) // 2, (w - m) // 2 + m, (h - m) // 2 + m)).resize((192, 192), Image.LANCZOS)
    im.save(os.path.join(RES, "mipmap-xxxhdpi", f"ic_g{i}.png"))
    mask = Image.new("L", (192, 192), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, 191, 191), fill=255)
    r = Image.new("RGBA", (192, 192), (0, 0, 0, 0))
    r.paste(im, (0, 0), mask)
    r.save(os.path.join(RES, "mipmap-xxxhdpi", f"ic_g{i}_round.png"))

with open(os.path.join(RES, "values", "iconos.xml"), "w", encoding="utf-8") as f:
    f.write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <string-array name="iconos">\n')
    for n in nombres:
        f.write(f"        <item>{n}</item>\n")
    f.write("    </string-array>\n</resources>\n")

defecto = nombres.index(DEFECTO) if DEFECTO in nombres else 0
alias = []
for i in range(len(nombres)):
    alias.append(f'''        <activity-alias
            android:name=".Icono{i}"
            android:targetActivity="com.google.androidbrowserhelper.trusted.LauncherActivity"
            android:enabled="{"true" if i == defecto else "false"}"
            android:exported="true"
            android:label="@string/app_name"
            android:icon="@mipmap/ic_g{i}"
            android:roundIcon="@mipmap/ic_g{i}_round">
            <meta-data android:name="android.support.customtabs.trusted.DEFAULT_URL" android:value="@string/url_app" />
            <meta-data android:name="android.support.customtabs.trusted.STATUS_BAR_COLOR" android:resource="@color/verde" />
            <meta-data android:name="android.support.customtabs.trusted.NAVIGATION_BAR_COLOR" android:resource="@color/crema" />
            <meta-data android:name="android.support.customtabs.trusted.SPLASH_SCREEN_BACKGROUND_COLOR" android:resource="@color/crema" />
            <meta-data android:name="android.support.customtabs.trusted.FALLBACK_STRATEGY" android:value="customtabs" />
            <meta-data android:name="android.app.shortcuts" android:resource="@xml/shortcuts" />
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity-alias>''')
m = open(MANIF, encoding="utf-8").read()
if "<!--ALIAS-->" not in m:
    sys.exit("Falta la marca <!--ALIAS--> en el manifiesto")
m = m.replace("<!--ALIAS-->", "\n".join(alias))
m = m.replace('android:icon="@mipmap/ic_g0"', f'android:icon="@mipmap/ic_g{defecto}"').replace('android:roundIcon="@mipmap/ic_g0_round"', f'android:roundIcon="@mipmap/ic_g{defecto}_round"')
open(MANIF, "w", encoding="utf-8").write(m)
print(f"{len(nombres)} iconos preparados (por defecto: Icono{defecto})")
