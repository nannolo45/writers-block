# Real-app tests (WebDriver through tauri-driver)

`exit-test.mjs` is the Phase 1 exit test on the built app: open a copy of `tests/fixtures/vault`, edit and wait, kill
the app while typing, reopen (the words come back and the app says so), type and close the window at once (saved),
and check nothing else in the vault changed. `close-window.py` closes the window the way its close button does
(WebDriver's own close destroys it without asking). Linux, in CI on every push; Windows later.

```bash
cargo install tauri-driver --locked
sudo apt-get install webkit2gtk-driver xvfb python3-xlib
(cd app && npx tauri build --debug --no-bundle)
xvfb-run -a node tests/e2e/exit-test.mjs app/src-tauri/target/debug/writers-block
```
