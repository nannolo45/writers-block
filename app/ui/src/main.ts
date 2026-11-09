import "./device";
import { mount } from "svelte";
import App from "./App.svelte";
import "./kit/look.css";

mount(App, { target: document.getElementById("app")! });
