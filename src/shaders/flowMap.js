// Flow Map — フローマップでテクスチャを流体のように流す（デュアルフェーズ）
export default {
  id: "flowMap",
  name: "Flow Map",
  category: "Utility",
  description:
    "フローマップ（RG=流れ方向）に沿ってUVをずらし、半周期ずらした2フェーズをクロスフェードすることで破綻なく流し続ける定番テクニック。水流・魔法陣・炎・雲に。Unity版は_FlowMapテクスチャ（デフォルトgrey=静止）、プレビューは渦巻き＋ノイズの手続きフローを使用。",
  unityFiles: [
    {
      fileName: "ShaderLib_FlowMap.shader",
      source: `Shader "ShaderLib/FlowMap"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (1, 1, 1, 1)
        // RG = 流れ方向（0.5, 0.5 が静止）。デフォルトgreyで無効化
        _FlowMap ("Flow Map (RG)", 2D) = "grey" {}
        _FlowStrength ("Flow Strength", Range(0, 1)) = 0.3
        _FlowSpeed ("Flow Speed", Range(0, 3)) = 0.5
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Opaque"
            "RenderPipeline" = "UniversalPipeline"
            "Queue" = "Geometry"
        }

        Pass
        {
            Name "FlowMap"

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float2 uv         : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float2 uv          : TEXCOORD0;
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);
            TEXTURE2D(_FlowMap);
            SAMPLER(sampler_FlowMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4  _BaseColor;
                half   _FlowStrength;
                half   _FlowSpeed;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                // フローマップから流れ方向を取得（0.5,0.5 が静止）
                float2 flow = (SAMPLE_TEXTURE2D(_FlowMap, sampler_FlowMap, IN.uv).rg
                               * 2.0 - 1.0) * _FlowStrength;

                // 半周期ずらした2フェーズでクロスフェード（流れの破綻を防ぐ）
                float t0 = frac(_Time.y * _FlowSpeed);
                float t1 = frac(_Time.y * _FlowSpeed + 0.5);
                half4 s0 = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv - flow * t0);
                half4 s1 = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap,
                                            IN.uv - flow * t1 + 0.37);
                half blend = abs(2.0 * (t0 - 0.5));

                half4 color = lerp(s0, s1, blend) * _BaseColor;
                return half4(color.rgb, 1);
            }
            ENDHLSL
        }
    }
}
`,
    },
  ],
  preview: {
    autoRotate: false,
    defaultMesh: "quad",
    vertex: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uFlowStrength;
      uniform float uFlowSpeed;
      uniform float uTiling;
      uniform float uTime;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        for (int k = 0; k < 4; k++) {
          v += amp * valueNoise(p);
          p *= 2.0;
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        // 手続きフローマップ: 中心を回る渦＋ノイズの乱れ
        // （UnityではFlow MapテクスチャのRGがこれに相当）
        vec2 p = vUv - 0.5;
        vec2 flow = vec2(p.y, -p.x) * 1.5
                  + (vec2(fbm(vUv * 3.0), fbm(vUv * 3.0 + 7.0)) - 0.5);
        flow *= uFlowStrength;

        // 半周期ずらした2フェーズでクロスフェード
        float t0 = fract(uTime * uFlowSpeed);
        float t1 = fract(uTime * uFlowSpeed + 0.5);
        vec2 uv = vUv * uTiling;
        float s0 = fbm((uv - flow * uTiling * t0) * 2.0);
        float s1 = fbm((uv - flow * uTiling * t1 + 0.37) * 2.0);
        float blend = abs(2.0 * (t0 - 0.5));
        float v = mix(s0, s1, blend);

        vec3 color = mix(uColorA, uColorB, smoothstep(0.3, 0.7, v));
        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uColorA: { value: [0.02, 0.1, 0.25] },
      uColorB: { value: [0.3, 0.8, 1.0] },
      uFlowStrength: { value: 0.3 },
      uFlowSpeed: { value: 0.5 },
      uTiling: { value: 3 },
      uTime: { value: 0 },
    },
    params: [
      { key: "uColorA", label: "Color A", type: "color", default: "#04204d" },
      { key: "uColorB", label: "Color B", type: "color", default: "#8fd7ff" },
      { key: "uFlowStrength", label: "Flow Strength", type: "range", min: 0, max: 1, step: 0.01, default: 0.3 },
      { key: "uFlowSpeed", label: "Flow Speed", type: "range", min: 0, max: 3, step: 0.05, default: 0.5 },
      { key: "uTiling", label: "Tiling", type: "range", min: 1, max: 10, step: 0.5, default: 3 },
    ],
  },
};
