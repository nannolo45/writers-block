# Android test key

`debug.keystore` signs the test builds CI makes (store and key password `android`, alias `androiddebugkey`, the
standard values for Android test keys). It is not secret: it only lets one test build install over the last one, so
the app keeps its history and settings between updates. Builds meant to last get the app's real key, kept as GitHub
secrets plus one copy the author keeps (PLAN, section 7, "Signing").
