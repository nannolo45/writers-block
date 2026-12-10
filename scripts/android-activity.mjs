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
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ICONS = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../app/ui/src/kit/launcherColours.json"), "utf8")).length;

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
  "android.content.ComponentName",
  "android.content.Intent",
  "android.content.pm.PackageManager",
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
  // Writer’s Block 0.30.0: the page's own viewport tag is followed (as in Chrome), so Settings › Look › Text ›
  // Interface size can scale the whole page, buttons and all, not only its text.
  override fun onWebViewCreate(webView: android.webkit.WebView) {
    super.onWebViewCreate(webView)
    webView.settings.useWideViewPort = true
    webView.settings.loadWithOverviewMode = false
  }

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

  // Writer’s Block (0.29.2): the launcher icon in the look's accent. Each colour is an alias of this activity
  // (scripts/android-icons.mjs); the screen writes the one it wants into wb-icon, and it is switched on here, when
  // the app goes out of sight, so the switch never closes the screen in use.
  override fun onStop() {
    super.onStop()
    switchLauncherIcon()
  }

  // 0.29.3: the screen's choice may sit in the data folder or in files/ (where Tauri keeps app data): the newest wins.
  private fun launcherAlias(): String {
    val found = listOf(File(applicationInfo.dataDir, "wb-icon"), File(filesDir, "wb-icon"), File(applicationInfo.dataDir, "files/wb-icon"))
      .filter { it.exists() }
      .maxByOrNull { it.lastModified() }
    val want = try { found?.readText()?.trim() ?: "" } catch (e: Exception) { "" }
    return if (Regex("Icon[0-9]{1,2}").matches(want)) want else "Icon0"
  }

  private fun switchLauncherIcon() {
    try {
      val want = launcherAlias()
      val pm = packageManager
      val target = ComponentName(this, "$packageName.$want")
      if (pm.getComponentEnabledSetting(target) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) return
      pm.setComponentEnabledSetting(target, PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP)
      // the aliases (scripts/android-icons.mjs, one per colour of kit/launcherColours.json)
      for (i in 0 until ${ICONS}) {
        val c = ComponentName(this, "$packageName.Icon$i")
        if (c == target) continue
        try {
          pm.setComponentEnabledSetting(c, PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP)
        } catch (e: Exception) {
        }
      }
      addQuickNoteShortcut()
    } catch (e: Exception) {
    }
  }

  private fun addQuickNoteShortcut() {
    try {
      val sm = getSystemService(ShortcutManager::class.java) ?: return
      val open = Intent(this, MainActivity::class.java).setAction("com.writers.block.CAPTURE")
      val s = ShortcutInfo.Builder(this, "quick-note")
        .setActivity(ComponentName(this, "$packageName." + launcherAlias()))
        .setShortLabel("New note")
        .setLongLabel("New quick note")
        .setIcon(Icon.createWithResource(this, resources.getIdentifier("wb_icon_" + launcherAlias().removePrefix("Icon"), "mipmap", packageName).takeIf { it != 0 } ?: R.mipmap.ic_launcher))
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
