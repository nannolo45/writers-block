// Phone or laptop, decided once before anything else runs: the phone gets larger tap areas everywhere and its own
// layout (one look, two sizes: DESIGN, "UI and interaction rules").
export const isPhone =
  typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches || /Android/i.test(navigator.userAgent));
if (typeof document !== "undefined") document.body.classList.toggle("is-mobile", isPhone);
