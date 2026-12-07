import React from "react";
import { FELIX_RIG_SVG, startFelixRig, type FelixMood, type FelixReaction, type FelixRig } from "@/lib/felixRig";

/**
 * FELIX's animated portrait (Solo start card, Daily results). `reaction` (read
 * once) makes him react to a Daily result on arrival and now and then after. The SVG is injected once and the
 * rig in src/lib/felixRig.ts animates it directly; changing `mood` plays the
 * switch (wind-up, impact, colour cut). Idle emotes stop under reduced motion.
 */
const AnimatedFelix: React.FC<{ size: number; mood: FelixMood; reaction?: FelixReaction }> = ({ size, mood, reaction }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  const rig = React.useRef<FelixRig | null>(null);
  const prefix = "felix" + React.useId().replace(/[^a-zA-Z0-9]/g, "");
  const html = React.useMemo(() => FELIX_RIG_SVG.split("__P__").join(prefix), [prefix]);
  const first = React.useRef(mood);
  const firstReaction = React.useRef(reaction);

  React.useEffect(() => {
    if (!ref.current) return;
    rig.current = startFelixRig(ref.current, first.current, firstReaction.current);
    return () => { rig.current?.destroy(); rig.current = null; };
  }, []);
  React.useEffect(() => { rig.current?.setMood(mood); }, [mood]);

  return (
    <div
      ref={ref}
      data-testid="animated-felix"
      data-mood={mood}
      data-reaction={reaction}
      aria-hidden="true"
      style={{ width: size, height: size, flex: "none" }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
};

export default React.memo(AnimatedFelix);
