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
// The looks' fonts (kit/looks.ts), bundled the same way and under the same license: Manrope (Fiume); Playfair
// Display, Source Serif 4 and Jost (Rivista); Bricolage Grotesque and DM Sans (Studio Pop). The browser fetches each
// file only when a look uses it.
import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/playfair-display/index.css";
import "@fontsource-variable/playfair-display/wght-italic.css";
import "@fontsource-variable/source-serif-4/index.css";
import "@fontsource-variable/source-serif-4/wght-italic.css";
import "@fontsource-variable/jost/index.css";
import "@fontsource-variable/bricolage-grotesque/index.css";
import "@fontsource-variable/dm-sans/index.css";
import "@fontsource-variable/dm-sans/wght-italic.css";
import "@fontsource/courier-prime/400.css";
import "@fontsource/courier-prime/700.css";
import "@fontsource/courier-prime/400-italic.css";
import "@fontsource/courier-prime/700-italic.css";
import "@fontsource/special-elite/400.css";
// 0.42.0: the fonts of the five writing-tool looks
import "@fontsource-variable/newsreader/index.css";
import "@fontsource-variable/newsreader/wght-italic.css";
import "@fontsource-variable/figtree/index.css";
import "@fontsource-variable/archivo/index.css";
import "@fontsource-variable/cormorant-garamond/index.css";
import "@fontsource-variable/cormorant-garamond/wght-italic.css";
import "@fontsource-variable/eb-garamond/index.css";
import "@fontsource-variable/eb-garamond/wght-italic.css";
import "@fontsource-variable/ibm-plex-sans/index.css";
import "@fontsource-variable/ibm-plex-sans/wght-italic.css";
// 0.43.0: round 3's looks (Grafite: Instrument Serif, Spectral, Geist; Schedario: IBM Plex Serif and Mono)
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource/spectral/400.css";
import "@fontsource/spectral/400-italic.css";
import "@fontsource/spectral/600.css";
import "@fontsource/spectral/600-italic.css";
import "@fontsource-variable/geist/index.css";
import "@fontsource/ibm-plex-serif/400.css";
import "@fontsource/ibm-plex-serif/400-italic.css";
import "@fontsource/ibm-plex-serif/600.css";
import "@fontsource/ibm-plex-serif/600-italic.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./kit/look.css";
import "./kit/looks.css";

mount(App, { target: document.getElementById("app")! });
