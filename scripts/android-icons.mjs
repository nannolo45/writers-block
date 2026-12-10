// 0.29.2 (his ask: the app's icon in the current accent colour). After `tauri android init`, gives the generated
// project one launcher entry per colour (activity aliases Icon0…IconN of MainActivity, only Icon0 on at first) and
// their icons: the WB lettering in white on that colour.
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

// 0.29.3 (his pick): the "WB" lettering of the Manifesto mockup (Archivo Black 900, tight), white on the accent.
// The letters as one path in a 1024 box, centred (made from the font once; no font is needed at build time).
const WB = "M304.9 615.2 256.6 408.8H325.6L343.6 497Q344.1 499.4 345 504.4Q345.9 509.3 347.1 515.2Q348.4 521 349.2 525.8H350.4Q351.1 523.1 351.8 519.4Q352.6 515.6 353.3 511.7Q354.1 507.8 354.8 503.9Q355.6 500 356.1 497L373.9 408.8H439.2L458.1 497Q458.8 500 459.8 505.1Q460.9 510.2 462.1 515.8Q463.2 521.3 464.1 525.8H465.4Q466 522.8 466.7 519.1Q467.5 515.3 468.1 511.4Q468.6 507.5 469.4 503.8Q470.1 500 470.8 497L487.6 408.8H553.5L505.2 615.2H432.4L412 518.6Q411.4 514.7 410.2 509.5Q409 504.2 407.8 498.8Q406.6 493.4 405.6 489.5H404.5Q403.6 493.1 402.5 498.4Q401.5 503.6 400.2 508.9Q399.1 514.1 398.1 518.6L377.8 615.2Z M568.2 615.2V408.8H705.6Q721.2 408.8 734.1 415.3Q747 421.7 754.8 433.1Q762.6 444.5 762.6 459.5Q762.6 474.5 757.8 484.1Q753 493.7 745.2 499.3Q737.4 504.8 728.1 507.5V508.7Q738.9 511.1 747.8 517Q756.6 522.8 762 533.3Q767.4 543.8 767.4 560.3Q767.4 576.8 759.3 589.1Q751.2 601.4 737.8 608.3Q724.2 615.2 707.4 615.2ZM634.5 567.2H684.9Q691.8 567.2 696 562.4Q700.2 557.6 700.2 548Q700.2 543.5 698.3 539.8Q696.3 536 692.9 533.9Q689.4 531.8 684.9 531.8H634.5ZM634.5 489.2H680.1Q684.9 489.2 688.2 487Q691.5 484.7 693.5 480.5Q695.4 476.3 695.4 470Q695.4 463.4 690.9 458.8Q686.4 454.1 680.1 454.1H634.5Z";
const mark = () => `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="1024" android:viewportHeight="1024">
  <path android:fillColor="#FFFFFFFF" android:pathData="${WB}" />
</vector>
`;
const adaptive = (i) => `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@color/wb_accent_${i}" />
  <foreground android:drawable="@drawable/wb_mark" />
</adaptive-icon>
`;
// Before Android 8 (no adaptive icons): the mark on a rounded grey card.
const legacy = (i) => `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item><shape android:shape="rectangle"><solid android:color="@color/wb_accent_${i}" /><corners android:radius="20dp" /></shape></item>
  <item android:drawable="@drawable/wb_mark" />
</layer-list>
`;
mkdirSync(join(res, "values"), { recursive: true });
writeFileSync(join(res, "drawable", "wb_mark.xml"), mark());
writeFileSync(
  join(res, "values", "wb_accents.xml"),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n${colours.map((c, i) => `  <color name="wb_accent_${i}">#FF${c.slice(1).toUpperCase()}</color>`).join("\n")}\n</resources>\n`,
);
colours.forEach((c, i) => {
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
