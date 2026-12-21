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
//
// 0.39.0, updates from inside the app (state/updates.svelte.ts): the page gets `window.WBUpdater`. install(url)
// streams the APK from the repository's Releases straight into Android's PackageInstaller (no file left behind) and
// Android shows its own "Update this app?" (the APK is signed with the same test key, so it installs over this one).
// The first time, Android's "Install unknown apps" switch for Writer’s Block opens; coming back with it allowed
// starts the download. state() tells the page how far it is.
// 0.42.1 (his test: the prompt never came while the app was in the background, and the app stayed closed after the
// update): Android's answer comes to a receiver, not to the activity (an activity cannot open from the background).
// If the app is in sight, "Update this app?" opens at once; if not, a notification says the update is ready, and
// "Update this app?" opens as soon as the app is back. After the update, Android's MY_PACKAGE_REPLACED reaches
// UpdatedReceiver (below MainActivity), which reopens the app where the phone allows it and else posts "Updated, tap to
// open". Notifications need POST_NOTIFICATIONS (asked once, when Update is tapped, Android 13 and later).
// 0.42.4 (his test of 0.42.2: the prompt still waited for the app and the app stayed closed): Android lets an app
// open from the background only with "Display over other apps" (Xiaomi also asks for "Display pop-up windows while
// running in the background"). With it, "Update this app?" opens over whatever app is in use and the app reopens
// after the update. canReopen() / askReopen() back the switch in Settings › General › App › Updates.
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
  "android.Manifest",
  "android.app.Notification",
  "android.app.NotificationChannel",
  "android.app.NotificationManager",
  "android.app.PendingIntent",
  "android.content.BroadcastReceiver",
  "android.content.Context",
  "android.content.IntentFilter",
  "android.content.ComponentName",
  "android.content.Intent",
  "android.content.pm.PackageInstaller",
  "android.content.pm.PackageManager",
  "android.content.pm.ShortcutInfo",
  "android.content.pm.ShortcutManager",
  "android.graphics.drawable.Icon",
  "android.net.Uri",
  "android.os.Build",
  "android.os.Bundle",
  "android.os.Environment",
  "android.provider.Settings",
  "android.webkit.JavascriptInterface",
  "java.io.File",
  "java.net.HttpURLConnection",
  "java.net.URL",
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
    webView.addJavascriptInterface(Updater(), "WBUpdater")
    // Writer’s Block 0.46.1: Android's font size reached the page as text zoom, which enlarged text after layout and
    // clipped names in the grid; the page applies it itself (App.svelte sysFont), so the layout follows it.
    val zoom = webView.settings.textZoom
    webView.settings.textZoom = 100
    webView.addJavascriptInterface(FontScale(zoom), "WBFont")
    // Writer’s Block 0.46.2 (his note: Back closed the app): Android's Back goes back in the app's own history (the
    // screen, the sheet, the setting before), and only puts the app away once there is nothing left to go back to.
    onBackPressedDispatcher.addCallback(this, object : androidx.activity.OnBackPressedCallback(true) {
      override fun handleOnBackPressed() {
        if (webView.canGoBack()) webView.goBack() else moveTaskToBack(true)
      }
    })
  }

  class FontScale(private val zoom: Int) {
    @android.webkit.JavascriptInterface
    fun scale(): Int = zoom
  }

  // Writer’s Block 0.39.0: updates from the repository's Releases, installed from inside the app.
  @Volatile private var updPhase = "idle"
  @Volatile private var updGot = 0L
  @Volatile private var updTotal = -1L
  @Volatile private var updError = ""
  @Volatile private var updWaiting: String? = null
  @Volatile private var updCancel = false
  // Android's "Update this app?" waiting for the app to be in sight (0.42.1)
  @Volatile private var updConfirm: Intent? = null
  @Volatile private var wbFront = false
  private var updReceiver: BroadcastReceiver? = null

  inner class Updater {
    @JavascriptInterface
    fun install(url: String): String {
      if (!url.startsWith("https://github.com/nannolo45/writers-block/releases/download/") || !url.endsWith(".apk")) return "Not an update of Writer’s Block."
      if (updPhase == "download") return "ok"
      updError = ""
      askToNotify()
      if (!packageManager.canRequestPackageInstalls()) {
        updWaiting = url
        updPhase = "permission"
        runOnUiThread {
          try {
            startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
          } catch (e: Exception) {
            updPhase = "error"
            updError = "Allow Writer’s Block to install apps in Android's settings (Apps › Special app access › Install unknown apps)."
          }
        }
        return "ok"
      }
      downloadUpdate(url)
      return "ok"
    }

    // Cancel (his ask, 20 Dec): the download stops at its next block and Android forgets the half-written APK.
    @JavascriptInterface
    fun cancel() {
      updWaiting = null
      if (updPhase == "download") updCancel = true
      else if (updPhase == "permission" || updPhase == "error") updPhase = "idle"
    }

    @JavascriptInterface
    fun canReopen(): Boolean = Settings.canDrawOverlays(this@MainActivity)

    // Android's page for "Display over other apps"; on Xiaomi its own page with that and "pop-up windows in background"
    @JavascriptInterface
    fun askReopen() {
      runOnUiThread {
        val miui = Build.MANUFACTURER.equals("Xiaomi", true) || Build.MANUFACTURER.equals("Redmi", true) || Build.MANUFACTURER.equals("POCO", true)
        val tries = mutableListOf<Intent>()
        if (miui) {
          tries.add(Intent("miui.intent.action.APP_PERM_EDITOR").setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity").putExtra("extra_pkgname", packageName))
          tries.add(Intent("miui.intent.action.APP_PERM_EDITOR").putExtra("extra_pkgname", packageName))
        }
        tries.add(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:$packageName")))
        tries.add(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
        for (t in tries) {
          try {
            startActivity(t)
            break
          } catch (e: Exception) {
          }
        }
      }
    }

    @JavascriptInterface
    fun state(): String =
      JSONObject().put("phase", updPhase).put("got", updGot).put("total", updTotal).put("error", updError).toString()
  }

  // Back from "Install unknown apps": allowed, the download starts; not allowed, the page says so.
  override fun onResume() {
    super.onResume()
    wbFront = true
    listenForInstall()
    // 0.42.1: the update came in while the app was away: Android's question now
    updConfirm?.let {
      updConfirm = null
      cancelNote(WB_NOTE_READY)
      try { startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (e: Exception) { updPhase = "error"; updError = e.toString() }
    }
    cancelNote(WB_NOTE_UPDATED)
    val url = updWaiting ?: return
    updWaiting = null
    if (packageManager.canRequestPackageInstalls()) downloadUpdate(url)
    else {
      updPhase = "error"
      updError = "Installing apps from Writer’s Block is not allowed yet: tap Update again and switch it on."
    }
  }

  override fun onPause() {
    super.onPause()
    wbFront = false
  }

  override fun onDestroy() {
    updReceiver?.let { try { applicationContext.unregisterReceiver(it) } catch (e: Exception) {} }
    updReceiver = null
    super.onDestroy()
  }

  private fun tryStart(i: Intent): Boolean =
    try {
      startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    } catch (e: Exception) {
      false
    }

  private fun askToNotify() {
    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
      runOnUiThread { try { requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 41) } catch (e: Exception) {} }
    }
  }

  private fun cancelNote(id: Int) {
    try { getSystemService(NotificationManager::class.java)?.cancel(id) } catch (e: Exception) {}
  }

  // Android's answer to the install arrives here, whether the app is in sight or not.
  private fun listenForInstall() {
    if (updReceiver != null) return
    val r = object : BroadcastReceiver() {
      override fun onReceive(context: Context, intent: Intent) {
        updateAnswer(intent)
      }
    }
    val filter = IntentFilter(WB_UPDATE_ACTION)
    if (Build.VERSION.SDK_INT >= 33) applicationContext.registerReceiver(r, filter, Context.RECEIVER_NOT_EXPORTED)
    else applicationContext.registerReceiver(r, filter)
    updReceiver = r
  }

  private fun downloadUpdate(url: String) {
    updPhase = "download"
    updGot = 0L
    updTotal = -1L
    updCancel = false
    Thread {
      var session: PackageInstaller.Session? = null
      try {
        val installer = packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        params.setAppPackageName(packageName)
        val id = installer.createSession(params)
        val sess = installer.openSession(id)
        session = sess
        val conn = URL(url).openConnection() as HttpURLConnection
        conn.instanceFollowRedirects = true
        conn.connectTimeout = 20000
        conn.readTimeout = 60000
        if (conn.responseCode !in 200..299) throw Exception("GitHub answered " + conn.responseCode)
        updTotal = conn.contentLengthLong
        conn.inputStream.use { input ->
          sess.openWrite("writers-block.apk", 0, if (updTotal > 0) updTotal else -1).use { out ->
            val buf = ByteArray(65536)
            while (true) {
              if (updCancel) throw InterruptedException("cancelled")
              val n = input.read(buf)
              if (n < 0) break
              out.write(buf, 0, n)
              updGot += n
            }
            sess.fsync(out)
          }
        }
        runOnUiThread { listenForInstall() }
        val back = Intent(WB_UPDATE_ACTION).setPackage(packageName)
        val flags = PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
        updPhase = "confirm"
        sess.commit(PendingIntent.getBroadcast(this, 7, back, flags).intentSender)
        sess.close()
      } catch (e: Exception) {
        try { session?.abandon() } catch (x: Exception) {}
        if (updCancel) {
          updCancel = false
          updPhase = "idle"
          updGot = 0L
        } else {
          updPhase = "error"
          updError = "The update did not download: " + (e.message ?: e.toString())
        }
      }
    }.start()
  }

  // Android's answer to the install: ask the user (its own "Update this app?"), or done, or why not.
  private fun updateAnswer(intent: Intent?): Boolean {
    if (intent?.action != WB_UPDATE_ACTION) return false
    when (val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, -999)) {
      PackageInstaller.STATUS_PENDING_USER_ACTION -> {
        @Suppress("DEPRECATION")
        val confirm = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
        if (confirm != null) {
          if (wbFront) startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
          else if (Settings.canDrawOverlays(this) && tryStart(confirm)) {
            // allowed to open from the background (0.42.4): asked over the app in use
          } else {
            // away: asked when the app is back; meanwhile a notification brings it back
            updConfirm = confirm
            wbNotify(this, WB_NOTE_READY, "Update ready", "Tap to install the new Writer’s Block")
          }
        }
      }
      PackageInstaller.STATUS_SUCCESS -> updPhase = "done"
      PackageInstaller.STATUS_FAILURE_ABORTED -> updPhase = "idle"
      else -> {
        updPhase = "error"
        updError = "Android did not install it (" + status + "): " + (intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "")
      }
    }
    intent.action = Intent.ACTION_MAIN
    return true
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
    if (updateAnswer(intent)) return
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

// 0.42.1: outside MainActivity: the update's names, the notification, and the receiver that reopens the app after an update.
const after = `
const val WB_UPDATE_ACTION = "com.writers.block.UPDATE"
const val WB_NOTE_READY = 4101
const val WB_NOTE_UPDATED = 4102

fun wbNotify(context: Context, id: Int, title: String, text: String) {
  try {
    val nm = context.getSystemService(NotificationManager::class.java) ?: return
    nm.createNotificationChannel(NotificationChannel("updates", "Updates", NotificationManager.IMPORTANCE_HIGH))
    val open = Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    val pi = PendingIntent.getActivity(context, id, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val n = Notification.Builder(context, "updates")
      .setSmallIcon(android.R.drawable.stat_sys_download_done)
      .setContentTitle(title)
      .setContentText(text)
      .setContentIntent(pi)
      .setAutoCancel(true)
      .build()
    nm.notify(id, n)
  } catch (e: Exception) {
  }
}

// Writer’s Block 0.42.1: after an update Android closes the app; this reopens it (where the phone allows an app
// to open from the background) and leaves a notification to tap otherwise. MainActivity removes it when it opens.
class UpdatedReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_MY_PACKAGE_REPLACED) return
    // with "Display over other apps" (0.42.4) the start below works; the notification stays as the fallback
    wbNotify(context, WB_NOTE_UPDATED, "Writer’s Block updated", "Tap to open the new version")
    try {
      context.startActivity(Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    } catch (e: Exception) {
    }
  }
}
`;

if (/super\.onCreate\(savedInstanceState\)/.test(kt)) {
  kt = kt.replace(/super\.onCreate\(savedInstanceState\)/, "super.onCreate(savedInstanceState)\n    askForAllFilesAccess()\n    updateAnswer(intent)\n    keepShared(intent)\n    addQuickNoteShortcut()");
} else if (/class MainActivity\s*:\s*TauriActivity\(\)\s*(\{\s*\})?\s*$/m.test(kt)) {
  // The template with an empty class: add onCreate.
  kt = kt.replace(/class MainActivity\s*:\s*TauriActivity\(\)\s*(\{\s*\})?\s*$/m, "class MainActivity : TauriActivity() {\n  override fun onCreate(savedInstanceState: Bundle?) {\n    super.onCreate(savedInstanceState)\n    askForAllFilesAccess()\n    updateAnswer(intent)\n    keepShared(intent)\n    addQuickNoteShortcut()\n  }\n}\n");
} else {
  throw new Error("MainActivity.kt: unexpected shape, cannot add the All files access request:\n" + kt);
}
const last = kt.lastIndexOf("}");
kt = kt.slice(0, last) + helper + kt.slice(last) + after;
writeFileSync(file, kt);
console.log("MainActivity: asks for All files access, keeps what is shared, adds the New note shortcut →", file);
