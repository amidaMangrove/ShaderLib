import unlit from "./unlit.js";
import lit from "./lit.js";
import toon from "./toon.js";
import rimLight from "./rimLight.js";
import outline from "./outline.js";
import matcap from "./matcap.js";
import hologram from "./hologram.js";
import highlightSelection from "./highlightSelection.js";
import damageFlash from "./damageFlash.js";
import particleAdditive from "./particleAdditive.js";
import dissolve from "./dissolve.js";
import depthFade from "./depthFade.js";
import lava from "./lava.js";
import flowMap from "./flowMap.js";
import stencil from "./stencil.js";
import distortion from "./distortion.js";
import fullscreenEffect from "./fullscreenEffect.js";
import pixelate from "./pixelate.js";
import scanlineCRT from "./scanlineCRT.js";
import radialBlur from "./radialBlur.js";

// 表示順 = 配列順
export const shaders = [
  unlit,
  lit,
  toon,
  rimLight,
  outline,
  matcap,
  hologram,
  highlightSelection,
  damageFlash,
  particleAdditive,
  dissolve,
  depthFade,
  lava,
  flowMap,
  stencil,
  distortion,
  fullscreenEffect,
  pixelate,
  scanlineCRT,
  radialBlur,
];
