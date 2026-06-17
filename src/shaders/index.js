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
import dissolveVariants from "./dissolveVariants.js";
import dissolveToParticles from "./dissolveToParticles.js";
import softIntersection from "./softIntersection.js";
import depthFade from "./depthFade.js";
import lava from "./lava.js";
import flowMap from "./flowMap.js";
import water from "./water.js";
import glass from "./glass.js";
import shield from "./shield.js";
import xray from "./xray.js";
import triplanar from "./triplanar.js";
import foliageWind from "./foliageWind.js";
import snowOverlay from "./snowOverlay.js";
import terrainBlend from "./terrainBlend.js";
import textureSplat from "./textureSplat.js";
import decal from "./decal.js";
import vertexColor from "./vertexColor.js";
import vertexWobble from "./vertexWobble.js";
import fur from "./fur.js";
import parallax from "./parallax.js";
import fakeSSS from "./fakeSSS.js";
import anisotropic from "./anisotropic.js";
import iridescence from "./iridescence.js";
import stylizedFire from "./stylizedFire.js";
import edgeOutline from "./edgeOutline.js";
import gerstnerOcean from "./gerstnerOcean.js";
import billboard from "./billboard.js";
import caustics from "./caustics.js";
import wireframe from "./wireframe.js";
import hatching from "./hatching.js";
import nightVision from "./nightVision.js";
import underwater from "./underwater.js";
import textureArray from "./textureArray.js";
import gpuInstancing from "./gpuInstancing.js";
import interiorMapping from "./interiorMapping.js";
import stencil from "./stencil.js";
import portal from "./portal.js";
import distortion from "./distortion.js";
import fullscreenEffect from "./fullscreenEffect.js";
import pixelate from "./pixelate.js";
// edgeOutline は Post FX 群に配置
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
  dissolveVariants,
  dissolveToParticles,
  softIntersection,
  depthFade,
  lava,
  flowMap,
  water,
  glass,
  shield,
  xray,
  triplanar,
  foliageWind,
  snowOverlay,
  terrainBlend,
  textureSplat,
  decal,
  vertexColor,
  vertexWobble,
  fur,
  parallax,
  fakeSSS,
  anisotropic,
  iridescence,
  stylizedFire,
  gerstnerOcean,
  billboard,
  caustics,
  wireframe,
  hatching,
  interiorMapping,
  stencil,
  portal,
  distortion,
  fullscreenEffect,
  pixelate,
  scanlineCRT,
  radialBlur,
  edgeOutline,
  nightVision,
  underwater,
  textureArray,
  gpuInstancing,
];
