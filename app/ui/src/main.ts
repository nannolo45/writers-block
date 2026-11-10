import "./device";
import { mount } from "svelte";
import App from "./App.svelte";
// The fonts of the comfier look, bundled with the app (never loaded from the web), all under the SIL Open Font
// License: Fraunces for titles, Nunito Sans for the interface, Literata for the text.
import "@fontsource-variable/fraunces/index.css";
import "@fontsource-variable/nunito-sans/index.css";
import "@fontsource-variable/nunito-sans/wght-italic.css";
import "@fontsource-variable/literata/index.css";
import "@fontsource-variable/literata/wght-italic.css";
import "./kit/look.css";

mount(App, { target: document.getElementById("app")! });
