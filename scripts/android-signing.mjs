// After `tauri android init`, signs the debug (test) build with the repository's fixed test key
// (app/android/debug.keystore), named in the generated app/build.gradle.kts itself.
// Until 0.21.0 CI copied the key to ~/.android/debug.keystore and trusted Gradle to pick it up; on GitHub's runners it
// did not (Android's user folder is elsewhere there), so each build had a new key and could not install over the last
// one. Naming the file in the build leaves nothing to chance. CI also checks the APK's certificate after the build.
// It edits the generated file in place and fails loudly if the file no longer looks as expected.
// Usage: node scripts/android-signing.mjs app/src-tauri/gen/android
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const file = join(process.argv[2], "app/build.gradle.kts");
const key = resolve(dirname(fileURLToPath(import.meta.url)), "../app/android/debug.keystore");
if (!existsSync(key)) throw new Error(`no test key at ${key}`);
let s = readFileSync(file, "utf8");
if (s.includes("wb-test-key")) process.exit(0);

const block = `
    // wb-test-key: the repository's fixed test key (scripts/android-signing.mjs)
    signingConfigs {
        getByName("debug") {
            storeFile = file(${JSON.stringify(key)})
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }`;
const a = s.match(/^android \{\s*$/m);
if (!a) throw new Error(`${file}: no "android {" block`);
s = s.slice(0, a.index + a[0].length) + block + s.slice(a.index + a[0].length);
// the debug build type (the getByName("debug") inside buildTypes)
const at = s.indexOf('getByName("debug") {', s.indexOf("buildTypes"));
if (at < 0) throw new Error(`${file}: no debug build type`);
const open = at + 'getByName("debug") {'.length;
s = s.slice(0, open) + '\n            signingConfig = signingConfigs.getByName("debug")' + s.slice(open);
writeFileSync(file, s);
console.log(`${file}: debug builds signed with ${key}`);
