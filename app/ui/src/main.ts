import { mount } from "svelte";
import App from "./App.svelte";
import "./kit/look.css";

// The phone gets larger tap areas everywhere (one look, two sizes: DESIGN, "UI and interaction rules").
const phone = matchMedia("(pointer: coarse)").matches || /Android/i.test(navigator.userAgent);
document.body.classList.toggle("is-mobile", phone);

mount(App, { target: document.getElementById("app")! });
