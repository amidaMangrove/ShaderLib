import unlit from "./unlit.js";
import lit from "./lit.js";
import toon from "./toon.js";
import rimLight from "./rimLight.js";
import particleAdditive from "./particleAdditive.js";
import dissolve from "./dissolve.js";
import depthFade from "./depthFade.js";
import stencil from "./stencil.js";
import distortion from "./distortion.js";
import fullscreenEffect from "./fullscreenEffect.js";

// 表示順 = 配列順
export const shaders = [
  unlit,
  lit,
  toon,
  rimLight,
  particleAdditive,
  dissolve,
  depthFade,
  stencil,
  distortion,
  fullscreenEffect,
];
