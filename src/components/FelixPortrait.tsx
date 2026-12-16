import React from "react";
import portraitRaw from "@/assets/felix-portrait.svg?raw";
import { RAW } from "@/lib/tokens";

/** The burst background colour baked into felix-portrait.svg. */
const BASE_BG = "#0072B2";

/**
 * FELIX's portrait with a swappable burst background. The SVG carries its own
 * circle mask and ink ring, so no CSS border or border-radius is added: a
 * second ring on top of the SVG's own is what left thin hairlines round the
 * edge.
 */
const FelixPortrait: React.FC<{ size: number; background?: string; alt?: string }> = ({
  size,
  background = RAW.blue,
  alt = "",
}) => {
  const src = React.useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(portraitRaw.split(BASE_BG).join(background))}`,
    [background],
  );
  return (
    <img
      src={src}
      alt={alt}
      width={size}
      height={size}
      draggable={false}
      style={{ display: "block", width: size, height: size, transition: "none" }}
    />
  );
};

export default FelixPortrait;
