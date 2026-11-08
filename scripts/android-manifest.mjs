// After `tauri android init`, adds what the app needs to Android's manifest (the generated project is not kept in
// the repository, so CI runs this on every build):
// - MANAGE_EXTERNAL_STORAGE, so "All files access" can be allowed and the vault can live in a normal folder
//   (open question 2: Documents/Vault, which Obsidian can open too);
// - requestLegacyExternalStorage, for Android 10.
// Usage: node scripts/android-manifest.mjs app/src-tauri/gen/android/app/src/main/AndroidManifest.xml
import { readFileSync, writeFileSync } from "node:fs";
const file = process.argv[2];
let xml = readFileSync(file, "utf8");
const perms = [
  '<uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE" />',
  '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
  '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />',
];
for (const p of perms) {
  const name = /android:name="([^"]+)"/.exec(p)[1];
  if (!xml.includes(name)) xml = xml.replace(/<application/, `${p}\n    <application`);
}
if (!xml.includes("requestLegacyExternalStorage")) xml = xml.replace(/<application/, '<application android:requestLegacyExternalStorage="true"');
writeFileSync(file, xml);
console.log("Android manifest: storage permissions added");
