import { lockupStills } from "@/components/DailyLogoLockup";
import spookLightLogo from "@/assets/spook/spook-logo-light.svg?url";
import spookNightLogo from "@/assets/spook/spook-logo-night.svg?url";
import { SPOOK_AT_LOAD } from "@/lib/skin";
import { PATTERN_URL } from "@/components/DailyShapeRule";

/**
 * What the entry screen must have decoded before it appears: the logo still
 * it actually shows, in the current theme only, plus the pattern strip.
 * (It used to wait on both themes of the Classic lockup, which Home never
 * shows, so the logo on screen wasn't part of the wait.)
 */
export const entryAssetsFor = (variant: "plain" | "classic", night: boolean): readonly string[] => {
  if (SPOOK_AT_LOAD) return [night ? spookNightLogo : spookLightLogo, PATTERN_URL];
  const [still, cream] = lockupStills(variant);
  return [night ? cream : still, PATTERN_URL];
};
