// Particle Additive — 加算合成のパーティクル用シェーダー
export default {
  id: "particleAdditive",
  name: "Particle Additive",
  category: "Particle",
  description:
    "加算合成（Blend SrcAlpha One）で光・魔法・レーザー・キラキラ系のパーティクルに使うシェーダー。頂点カラー・テクスチャ・HDRティントに対応し、Particle Systemにそのまま使用可能。プレビューではテクスチャの代わりにソフト円グラデーションを手続き的に生成している。",
  unityFiles: [
    {
      fileName: "ShaderLib_ParticleAdditive.shader",
      source: `Shader "ShaderLib/ParticleAdditive"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        [HDR] _BaseColor ("Tint Color", Color) = (1, 1, 1, 1)
        _Intensity ("Intensity", Range(0, 5)) = 1
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Transparent"
            "Queue" = "Transparent"
            "RenderPipeline" = "UniversalPipeline"
            "IgnoreProjector" = "True"
            "PreviewType" = "Plane"
        }

        Blend SrcAlpha One
        ZWrite Off
        Cull Off

        Pass
        {
            Name "ParticleAdditive"

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float2 uv         : TEXCOORD0;
                half4  color      : COLOR;     // Particle Systemの頂点カラー
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float2 uv          : TEXCOORD0;
                half4  color       : COLOR;
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4  _BaseColor;
                half   _Intensity;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                OUT.color = IN.color;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                half4 tex = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv);
                half4 color = tex * IN.color * _BaseColor;
                color.rgb *= _Intensity;
                // Blend SrcAlpha One: 出力RGB×アルファが背景に加算される
                return color;
            }
            ENDHLSL
        }
    }
}
`,
    },
  ],
  preview: {
    defaultMesh: "quad",
    autoRotate: false,
    material: { additive: true, doubleSide: true },
    vertex: /* glsl */ `
      varying vec2 vUv;

      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uTint;
      uniform float uIntensity;
      uniform float uFalloff;

      varying vec2 vUv;

      void main() {
        // テクスチャの代わりにソフト円のグラデーションを生成
        vec2 p = vUv - 0.5;
        float d = length(p) * 2.0;
        float glow = pow(max(1.0 - d, 0.0), uFalloff);

        // Blend SrcAlpha One 相当: rgb * alpha が背景に加算される
        gl_FragColor = vec4(uTint * uIntensity, glow);
      }
    `,
    uniforms: {
      uTint: { value: [0.45, 0.75, 1.0] },
      uIntensity: { value: 1.5 },
      uFalloff: { value: 2.0 },
    },
    params: [
      { key: "uTint", label: "Tint Color", type: "color", default: "#73bfff" },
      { key: "uIntensity", label: "Intensity", type: "range", min: 0, max: 5, step: 0.05, default: 1.5 },
      { key: "uFalloff", label: "Falloff", type: "range", min: 0.5, max: 6, step: 0.1, default: 2.0 },
    ],
  },
};
