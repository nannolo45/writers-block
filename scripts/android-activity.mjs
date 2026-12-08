// After `tauri android init`, teaches the generated MainActivity to ask for "All files access" when the app opens
// without it: Android then shows the switch for Writer’s Block directly (Settings › All files access), instead of the
// user having to find it. Needed for the vault in a normal folder (PLAN, open question 2). Android 11 and later;
// Android 10 reads shared folders with the older storage permission.
// The generated project is not kept in the repository, so CI runs this on every build. It edits the generated file
// in place (it does not replace it), so it keeps working when Tauri changes its template, and fails loudly if the
// file no longer looks as expected.
//
// Phase 8 adds two ways into the Library's Inbox:
// - Share › Writer’s Block from any app (the manifest's SEND filter, scripts/android-manifest.mjs): the shared text
//   and its subject are written as `<time>.share` (JSON) into the app's own folder `wb-inbox`;
// - "New note" on the app icon's long-press menu (a dynamic shortcut, which can also be dragged to the home screen):
//   it opens the app with the action com.writers.block.CAPTURE, written as `<time>.capture`.
// The screen takes them on start and each time the app comes back (`shared_take` in lib.rs, state/inbox.svelte.ts).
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

const imports = [
  "android.content.Intent",
  "android.content.pm.ShortcutInfo",
  "android.content.pm.ShortcutManager",
  "android.graphics.drawable.Icon",
  "android.net.Uri",
  "android.os.Build",
  "android.os.Bundle",
  "android.os.Environment",
  "android.provider.Settings",
  "java.io.File",
  "org.json.JSONObject",
];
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

  // Writer’s Block: what another app shares, and the "New note" shortcut, wait in wb-inbox for the screen (Inbox).
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    keepShared(intent)
  }

  private fun keepShared(intent: Intent?) {
    if (intent == null) return
    try {
      val dir = File(applicationInfo.dataDir, "wb-inbox")
      val stamp = System.currentTimeMillis()
      when (intent.action) {
        Intent.ACTION_SEND -> {
          val text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString() ?: ""
          val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT) ?: intent.getStringExtra(Intent.EXTRA_TITLE) ?: ""
          if (text.isBlank() && subject.isBlank()) return
          dir.mkdirs()
          File(dir, "$stamp.share").writeText(JSONObject().put("subject", subject).put("text", text).toString())
        }
        "com.writers.block.CAPTURE" -> {
          dir.mkdirs()
          File(dir, "$stamp.capture").writeText("")
        }
        else -> return
      }
      // taken: the activity made again (a turned screen) must not share it twice
      intent.action = Intent.ACTION_MAIN
    } catch (e: Exception) {
    }
  }

  private fun addQuickNoteShortcut() {
    try {
      val sm = getSystemService(ShortcutManager::class.java) ?: return
      val open = Intent(this, MainActivity::class.java).setAction("com.writers.block.CAPTURE")
      val s = ShortcutInfo.Builder(this, "quick-note")
        .setShortLabel("New note")
        .setLongLabel("New quick note")
        .setIcon(Icon.createWithResource(this, R.mipmap.ic_launcher))
        .setIntent(open)
        .build()
      sm.dynamicShortcuts = listOf(s)
    } catch (e: Exception) {
    }
  }
`;

if (/super\.onCreate\(savedInstanceState\)/.test(kt)) {
  kt = kt.replace(/super\.onCreate\(savedInstanceState\)/, "super.onCreate(savedInstanceState)\n    askForAllFilesAccess()\n    keepShared(intent)\n    addQuickNoteShortcut()");
} else if (/class MainActivity\s*:\s*TauriActivity\(\)\s*(\{\s*\})?\s*$/m.test(kt)) {
  // The template with an empty class: add onCreate.
  kt = kt.replace(/class MainActivity\s*:\s*TauriActivity\(\)\s*(\{\s*\})?\s*$/m, "class MainActivity : TauriActivity() {\n  override fun onCreate(savedInstanceState: Bundle?) {\n    super.onCreate(savedInstanceState)\n    askForAllFilesAccess()\n    keepShared(intent)\n    addQuickNoteShortcut()\n  }\n}\n");
} else {
  throw new Error("MainActivity.kt: unexpected shape, cannot add the All files access request:\n" + kt);
}
const last = kt.lastIndexOf("}");
kt = kt.slice(0, last) + helper + kt.slice(last);
writeFileSync(file, kt);
console.log("MainActivity: asks for All files access, keeps what is shared, adds the New note shortcut →", file);
