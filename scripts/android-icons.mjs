// 0.29.2 (his ask: the app's icon in the current accent colour). After `tauri android init`, gives the generated
// project one launcher entry per colour (activity aliases Icon0…IconN of MainActivity, only Icon0 on at first) and
// their icons: the Capolettera WB, its W in that colour.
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

// 0.29.5 (his pick, R4 "Capolettera" of the WB icon canvas): a drop cap, a big Playfair Display W in the accent,
// a small B in Jost beside it, on Rivista's ivory paper. The letters as paths in a 1024 box, sized to the adaptive
// icon's visible area (made from the fonts once; no font is needed at build time).
const W = "M681.3 382.6V391.1Q672 395.3 661.4 407.6Q650.8 419.8 643.2 445.7L569.9 682.8Q565.7 682.4 561 682.2Q556.4 682 551.3 682Q547.1 682 542.2 682.2Q537.3 682.4 533.1 682.8L444.2 412.2Q440.4 400.4 434.6 395.9Q428.9 391.5 421.7 391.1V382.6Q434.9 383 452.6 383.4Q470.4 383.9 488.6 383.9Q507.7 383.9 524.6 383.4Q541.6 383 552.2 382.6V391.1Q539 391.5 531.8 394Q524.6 396.6 523.6 404Q522.5 411.4 527.6 426.6L586.5 606.6L575.4 628.2L620.8 483.8Q631.8 449.1 631.3 429Q630.9 408.8 621.4 400.2Q611.9 391.5 594.5 391.1V382.6Q610.2 383 622.7 383.4Q635.2 383.9 648.7 383.9Q657.6 383.9 666.3 383.4Q675 383 681.3 382.6ZM377.3 382.6V391.1Q369.2 392.3 366.3 397.8Q363.3 403.3 364.3 411.2Q365.4 419 367.9 426.6L431.9 610.8L420.5 627.3L473 479.6L478.9 491.4L413.3 682.8Q409 682.4 404.2 682.2Q399.3 682 394.6 682Q390 682 385.3 682.2Q380.7 682.4 376.4 682.8L279.9 418.2Q274.4 402.9 267.2 397.2Q260 391.5 254 391.1V382.6Q267.6 383 286.6 383.4Q305.7 383.9 323.1 383.9Q340.4 383.9 354.4 383.4Q368.4 383 377.3 382.6Z";
const B = "M715 625.7H732.3Q741.8 625.7 749.1 623Q756.3 620.4 760.4 615.2Q764.5 610 764.5 602.8Q764.5 594.6 760.4 589.2Q756.3 583.9 749.1 581.2Q741.8 578.6 732.3 578.6H700.4V674.2H734.3Q745 674.2 753 671.3Q761.1 668.5 765.5 662.5Q770 656.4 770 647Q770 639.9 767 634.9Q764.1 629.8 759 626.6Q754 623.4 747.6 621.9Q741.3 620.4 734.3 620.4H715V631H732.5Q736.2 631 739.4 631.8Q742.5 632.5 744.9 634.2Q747.3 636 748.6 638.5Q749.9 641 749.9 644.6Q749.9 649.5 747.6 652.6Q745.4 655.8 741.4 657.2Q737.5 658.6 732.5 658.6H720V594.2H730.5Q736.9 594.2 740.7 597Q744.4 599.9 744.4 605.4Q744.4 608.9 742.7 611.5Q741 614.1 737.9 615.5Q734.7 616.8 730.5 616.8H715Z";
const mark = (accent) => `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="1024" android:viewportHeight="1024">
  <path android:fillColor="#FF${accent.slice(1).toUpperCase()}" android:pathData="${W}" />
  <path android:fillColor="#FF1B1B1B" android:pathData="${B}" />
</vector>
`;
const adaptive = (i) => `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@color/wb_paper" />
  <foreground android:drawable="@drawable/wb_mark_${i}" />
</adaptive-icon>
`;
// Before Android 8 (no adaptive icons): the mark on a rounded grey card.
const legacy = (i) => `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item><shape android:shape="rectangle"><solid android:color="@color/wb_paper" /><corners android:radius="20dp" /></shape></item>
  <item android:drawable="@drawable/wb_mark_${i}" />
</layer-list>
`;
mkdirSync(join(res, "values"), { recursive: true });
writeFileSync(join(res, "values", "wb_paper.xml"), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <color name="wb_paper">#FFFBF9F3</color>\n</resources>\n`);
colours.forEach((c, i) => writeFileSync(join(res, "drawable", `wb_mark_${i}.xml`), mark(c)));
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
