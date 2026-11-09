// After `tauri android init`, teaches the generated MainActivity to ask for "All files access" when the app opens
// without it: Android then shows the switch for Writer’s Block directly (Settings › All files access), instead of the
// user having to find it. Needed for the vault in a normal folder (PLAN, open question 2). Android 11 and later;
// Android 10 reads shared folders with the older storage permission.
// The generated project is not kept in the repository, so CI runs this on every build. It edits the generated file
// in place (it does not replace it), so it keeps working when Tauri changes its template, and fails loudly if the
// file no longer looks as expected.
// Usage: node scripts/android-activity.mjs app/src-tauri/gen/android
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function find(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      const hit = find(p);
      if (hit) return hit;
    } else if (name === "MainActivity.kt") return p;
  }
  return null;
}

const file = find(join(process.argv[2], "app/src/main"));
if (!file) throw new Error("MainActivity.kt not found under " + process.argv[2]);
let kt = readFileSync(file, "utf8");
if (kt.includes("askForAllFilesAccess")) {
  console.log("MainActivity: already patched");
  process.exit(0);
}

const imports = ["android.content.Intent", "android.net.Uri", "android.os.Build", "android.os.Bundle", "android.os.Environment", "android.provider.Settings"];
const pkg = /^package [^\n]+\n/m.exec(kt);
if (!pkg) throw new Error("MainActivity.kt: no package line");
const missing = imports.filter((i) => !kt.includes(`import ${i}\n`)).map((i) => `import ${i}\n`).join("");
kt = kt.slice(0, pkg.index + pkg[0].length) + "\n" + missing + kt.slice(pkg.index + pkg[0].length);

const helper = `
  // Writer’s Block: the vault lives in a normal folder (Documents/Vault), which needs "All files access".
  private fun askForAllFilesAccess() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && !Environment.isExternalStorageManager()) {
      try {
        startActivity(Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:$packageName")))
      } catch (e: Exception) {
        startActivity(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION))
      }
    }
  }
`;

if (/super\.onCreate\(savedInstanceState\)/.test(kt)) {
  kt = kt.replace(/super\.onCreate\(savedInstanceState\)/, "super.onCreate(savedInstanceState)\n    askForAllFilesAccess()");
} else if (/class MainActivity\s*:\s*TauriActivity\(\)\s*(\{\s*\})?\s*$/m.test(kt)) {
  // The template with an empty class: add onCreate.
  kt = kt.replace(/class MainActivity\s*:\s*TauriActivity\(\)\s*(\{\s*\})?\s*$/m, "class MainActivity : TauriActivity() {\n  override fun onCreate(savedInstanceState: Bundle?) {\n    super.onCreate(savedInstanceState)\n    askForAllFilesAccess()\n  }\n}\n");
} else {
  throw new Error("MainActivity.kt: unexpected shape, cannot add the All files access request:\n" + kt);
}
const last = kt.lastIndexOf("}");
kt = kt.slice(0, last) + helper + kt.slice(last);
writeFileSync(file, kt);
console.log("MainActivity: asks for All files access →", file);
