# Asks the app's window to close the way a window's close button does (WM_DELETE_WINDOW), so the app's own
# "save, then close" runs. WebDriver's own close destroys the window without asking. Linux (X11, Xvfb) only.
# Usage: python3 tests/e2e/close-window.py "Writer’s Block"
import sys
from Xlib import X, display, protocol

title = sys.argv[1] if len(sys.argv) > 1 else "Writer’s Block"
d = display.Display()
WM_PROTOCOLS = d.intern_atom("WM_PROTOCOLS")
WM_DELETE = d.intern_atom("WM_DELETE_WINDOW")
NET_NAME = d.intern_atom("_NET_WM_NAME")
UTF8 = d.intern_atom("UTF8_STRING")


def name(w):
    try:
        p = w.get_full_property(NET_NAME, UTF8)
        if p:
            return p.value.decode("utf-8", "replace")
        return w.get_wm_name() or ""
    except Exception:
        return ""


def walk(w):
    try:
        children = w.query_tree().children
    except Exception:
        return
    for c in children:
        if title in name(c):
            yield c
        yield from walk(c)


sent = 0
for w in walk(d.screen().root):
    ev = protocol.event.ClientMessage(window=w, client_type=WM_PROTOCOLS, data=(32, [WM_DELETE, X.CurrentTime, 0, 0, 0]))
    w.send_event(ev, event_mask=X.NoEventMask)
    sent += 1
d.flush()
print(f"close asked of {sent} window(s)")
sys.exit(0 if sent else 1)
