import { createRoot } from "react-dom/client";
import { HelmetProvider } from "react-helmet-async";
import App from "./App.tsx";
import "./index.css";
import "./styles/holo.css";
import "./styles/snow.css";
import { initTheme } from "./lib/nightMode";
import { initSkin } from "./lib/skin";
import { initHoloSkin } from "./lib/holoSkin";
import { initSnowSkin } from "./lib/snowSkin";
import { initLang } from "./lib/i18n";
import "./lib/installPrompt";
import { installModalExitFade } from "./lib/modalExitFade";
import { installRotationReset } from "./lib/rotationReset";

// Resolve light/night before the first paint so there is never a flash.
initTheme();
// Stamp the Spook Spook palette flag before first paint for the same reason.
initSkin();
initHoloSkin();
initSnowSkin();
initLang();
installModalExitFade();
// Landscape and back must not leave taps out of line with the screen.
installRotationReset();

createRoot(document.getElementById("root")!).render(
  <HelmetProvider>
    <App />
  </HelmetProvider>
);
