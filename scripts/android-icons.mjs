// 0.29.2 (his ask: the app's icon in the current accent colour). After `tauri android init`, gives the generated
// project one launcher entry per colour (activity aliases Icon0…IconN of MainActivity, only Icon0 on at first) and
// their icons: Flusso's mark (three lines, the dot) drawn as a vector with the dot in that colour, on the grey card.
// The screen writes the wanted alias into the app's data folder (`launcher_icon` in lib.rs, kit/launcher.ts);
// MainActivity switches to it when the app goes out of sight (scripts/android-activity.mjs).
// The colours: app/ui/src/kit/launcherColours.json (the looks' accents; a custom accent takes the nearest).
// Usage: node scripts/android-icons.mjs app/src-tauri/gen/android
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const colours = JSON.parse(readFileSync(join(here, "../app/ui/src/kit/launcherColours.json"), "utf8"));
const id = JSON.parse(readFileSync(join(here, "../app/src-tauri/tauri.conf.json"), "utf8")).identifier;
const main = join(process.argv[2], "app/src/main");
const res = join(main, "res");
for (const d of ["drawable", "mipmap-anydpi-v26", "mipmap"]) mkdirSync(join(res, d), { recursive: true });

const INK = "#FF23262E";
const mark = (dot) => `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="1024" android:viewportHeight="1024">
  <group android:pivotX="512" android:pivotY="512" android:scaleX="0.78" android:scaleY="0.78" android:translateY="-10">
    <path android:strokeColor="${INK}" android:strokeWidth="62" android:strokeLineCap="round" android:pathData="M259,368 L765,368" />
    <path android:strokeColor="${INK}" android:strokeWidth="62" android:strokeLineCap="round" android:pathData="M259,512 C300,490 360,490 420,510 C470,527 500,530 545,510 C590,490 640,492 710,498" />
    <path android:strokeColor="${INK}" android:strokeWidth="62" android:strokeLineCap="round" android:pathData="M259,656 L478,656" />
    <path android:fillColor="#FF${dot.slice(1).toUpperCase()}" android:pathData="M544,656 a58,58 0 1,0 116,0 a58,58 0 1,0 -116,0 Z" />
  </group>
</vector>
`;
const adaptive = (i) => `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@color/ic_launcher_background" />
  <foreground android:drawable="@drawable/wb_mark_${i}" />
</adaptive-icon>
`;
// Before Android 8 (no adaptive icons): the mark on a rounded grey card.
const legacy = (i) => `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item><shape android:shape="rectangle"><solid android:color="@color/ic_launcher_background" /><corners android:radius="20dp" /></shape></item>
  <item android:drawable="@drawable/wb_mark_${i}" />
</layer-list>
`;
colours.forEach((c, i) => {
  writeFileSync(join(res, "drawable", `wb_mark_${i}.xml`), mark(c));
  writeFileSync(join(res, "mipmap-anydpi-v26", `wb_icon_${i}.xml`), adaptive(i));
});

const file = join(main, "AndroidManifest.xml");
let xml = readFileSync(file, "utf8");
if (xml.includes(`${id}.Icon0`)) {
  console.log("Android icons: already added");
  process.exit(0);
}
// MainActivity stays the activity; the launcher entries are its aliases, one per colour.
const launcher = /\s*<category android:name="android\.intent\.category\.LAUNCHER"\s*\/>/;
if (!launcher.test(xml)) throw new Error("AndroidManifest.xml: no LAUNCHER category on the main activity");
xml = xml.replace(launcher, "");
const aliases = colours
  .map(
    (_, i) => `
        <activity-alias
            android:name="${id}.Icon${i}"
            android:targetActivity=".MainActivity"
            android:enabled="${i === 0}"
            android:exported="true"
            android:icon="@mipmap/wb_icon_${i}"
            android:roundIcon="@mipmap/wb_icon_${i}">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity-alias>`,
  )
  .join("");
const end = xml.indexOf("</activity>");
if (end < 0) throw new Error("AndroidManifest.xml: no </activity>");
xml = xml.slice(0, end + "</activity>".length) + aliases + xml.slice(end + "</activity>".length);
writeFileSync(file, xml);
// The legacy icon for Android 7 and older: the same name in the plain mipmap folder.
colours.forEach((_, i) => writeFileSync(join(res, "mipmap", `wb_icon_${i}.xml`), legacy(i)));
console.log(`Android icons: ${colours.length} launcher colours added`);
