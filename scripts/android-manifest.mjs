// After `tauri android init`, adds what the app needs to Android's manifest (the generated project is not kept in
// the repository, so CI runs this on every build):
// - MANAGE_EXTERNAL_STORAGE, so "All files access" can be allowed and the vault can live in a normal folder
//   (open question 2: Documents/Vault, which Obsidian can open too);
// - requestLegacyExternalStorage, for Android 10;
// - Share › Writer’s Block: the main activity accepts text shared from other apps (Phase 8; MainActivity keeps it for
//   the screen, scripts/android-activity.mjs).
// Usage: node scripts/android-manifest.mjs app/src-tauri/gen/android/app/src/main/AndroidManifest.xml
import { readFileSync, writeFileSync } from "node:fs";
const file = process.argv[2];
let xml = readFileSync(file, "utf8");
const perms = [
  '<uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE" />',
  '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
  '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />',
  // 0.39.0: updates installed from inside the app (scripts/android-activity.mjs, Updater)
  '<uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />',
  // 0.42.1: "Update ready" / "Updated, tap to open"
  '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
  // 0.42.4: open from the background (the update's question over other apps, reopening after it)
  '<uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />',
];
for (const p of perms) {
  const name = /android:name="([^"]+)"/.exec(p)[1];
  if (!xml.includes(name)) xml = xml.replace(/<application/, `${p}\n    <application`);
}
if (!xml.includes("requestLegacyExternalStorage")) xml = xml.replace(/<application/, '<application android:requestLegacyExternalStorage="true"');
if (!xml.includes("android.intent.action.SEND")) {
  const share = `
            <intent-filter>
                <action android:name="android.intent.action.SEND" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:mimeType="text/*" />
            </intent-filter>`;
  const at = xml.indexOf("</intent-filter>");
  if (at < 0) throw new Error("AndroidManifest.xml: no intent-filter on the main activity, cannot add Share");
  xml = xml.slice(0, at + "</intent-filter>".length) + share + xml.slice(at + "</intent-filter>".length);
}
// 0.42.1: reopens the app after it updated itself (UpdatedReceiver in scripts/android-activity.mjs)
if (!xml.includes("UpdatedReceiver")) {
  if (!xml.includes("</application>")) throw new Error("AndroidManifest.xml: no </application>");
  xml = xml.replace(
    "</application>",
    `    <receiver android:name=".UpdatedReceiver" android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
            </intent-filter>
        </receiver>
    </application>`,
  );
}
writeFileSync(file, xml);
console.log("Android manifest: storage permissions and Share added");
