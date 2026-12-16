import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./styles/holo.css";
import "./styles/snow.css";
import { initTheme } from "./lib/nightMode";
import { initSkin } from "./lib/skin";
import { initPalette } from "./lib/palette";
import { initHoloSkin } from "./lib/holoSkin";
import { initSnowSkin } from "./lib/snowSkin";
import { initLang } from "./lib/i18n";
import "./lib/installPrompt";
import { installModalExitFade } from "./lib/modalExitFade";
import { installRotationReset } from "./lib/rotationReset";
import { applyMotionVars, installInstantPress } from "./lib/motion";
import { installGrowFromPress } from "./lib/growFromPress";
import { installNightDither } from "./lib/nightDither";

// Resolve light/night before the first paint so there is never a flash.
initTheme();
// Stamp the Spook Spook palette flag before first paint for the same reason.
initSkin();
// Punch palette preview (?palette=punch), also frozen before first paint.
initPalette();
initHoloSkin();
initSnowSkin();
initLang();
installModalExitFade();
// Landscape and back must not leave taps out of line with the screen.
installRotationReset();
// Named motion curves as CSS vars, and button presses that show the moment a
// finger lands on iPhone (src/lib/motion.ts).
applyMotionVars();
installInstantPress();
// Pop-ups grow out of the button that opened them.
installGrowFromPress();
// Night mode: a still speck layer so dark glows and fades never band.
installNightDither();

createRoot(document.getElementById("root")!).render(
  <App />
);
