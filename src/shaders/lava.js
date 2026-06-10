// Lava / Energy Surface — ノイズスクロールする発光流動面
export default {
  id: "lava",
  name: "Lava / Energy Surface",
  category: "Effect",
  description:
    "fbmノイズを歪ませながらスクロールさせ、岩と溶岩をしきい値でブレンドする発光面。境界はエッジグローで強調。溶岩・毒沼・魔法床・SFエネルギー面に。色を変えるだけで毒（緑）やエネルギー（青）になる。",
  unityFiles: [
    {
      fileName: "ShaderLib_Lava.shader",
      source: `Shader "ShaderLib/Lava"
{
    Properties
    {
        [HDR] _LavaColor ("Lava Color", Color) = (3, 0.8, 0.1, 1)
        _RockColor ("Rock Color", Color) = (0.08, 0.05, 0.05, 1)
        _NoiseScale ("Noise Scale", Range(0.5, 10)) = 3
        _FlowSpeed ("Flow Speed", Range(0, 2)) = 0.3
        _Threshold ("Lava Amount", Range(0, 1)) = 0.5
        _EdgeGlow ("Edge Glow", Range(0, 3)) = 1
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
            Name "Lava"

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

            CBUFFER_START(UnityPerMaterial)
                half4 _LavaColor;
                half4 _RockColor;
                half  _NoiseScale;
                half  _FlowSpeed;
                half  _Threshold;
                half  _EdgeGlow;
            CBUFFER_END

            float Hash21(float2 p)
            {
                p = frac(p * float2(123.34, 456.21));
                p += dot(p, p + 45.32);
                return frac(p.x * p.y);
            }

            float ValueNoise(float2 p)
            {
                float2 i = floor(p);
                float2 f = frac(p);
                f = f * f * (3.0 - 2.0 * f);
                float a = Hash21(i);
                float b = Hash21(i + float2(1, 0));
                float c = Hash21(i + float2(0, 1));
                float d = Hash21(i + float2(1, 1));
                return lerp(lerp(a, b, f.x), lerp(c, d, f.x), f.y);
            }

            float Fbm(float2 p)
            {
                float v = 0.0;
                float amp = 0.5;
                for (int k = 0; k < 4; k++)
                {
                    v += amp * ValueNoise(p);
                    p *= 2.0;
                    amp *= 0.5;
                }
                return v;
            }

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.uv = IN.uv;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float2 uv = IN.uv * _NoiseScale;
                float t = _Time.y * _FlowSpeed;

                // ノイズで歪ませながらスクロール（流動感）
                float2 warp;
                warp.x = Fbm(uv + t * 0.7);
                warp.y = Fbm(uv - t * 0.5 + 3.7);
                float heat = Fbm(uv + warp * 1.5 + float2(t, -t * 0.6));

                // 岩 ⇔ 溶岩のブレンド
                half cut = 1.0 - _Threshold;
                half lavaMask = smoothstep(cut - 0.15, cut + 0.15, heat);
                half3 color = lerp(_RockColor.rgb, _LavaColor.rgb, lavaMask);

                // 境界のエッジグロー
                half edge = (1.0 - abs(heat - cut) * 6.0);
                color += _LavaColor.rgb * saturate(edge) * _EdgeGlow * 0.5;

                // 溶岩部の脈動
                color += _LavaColor.rgb * lavaMask * (0.1 + 0.1 * sin(_Time.y * 2.0));

                return half4(color, 1);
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
    vertex: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uLavaColor;
      uniform vec3 uRockColor;
      uniform float uNoiseScale;
      uniform float uFlowSpeed;
      uniform float uThreshold;
      uniform float uEdgeGlow;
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
        vec2 uv = vUv * uNoiseScale;
        float t = uTime * uFlowSpeed;

        vec2 warp;
        warp.x = fbm(uv + t * 0.7);
        warp.y = fbm(uv - t * 0.5 + 3.7);
        float heat = fbm(uv + warp * 1.5 + vec2(t, -t * 0.6));

        float cut = 1.0 - uThreshold;
        float lavaMask = smoothstep(cut - 0.15, cut + 0.15, heat);
        vec3 color = mix(uRockColor, uLavaColor * 2.5, lavaMask);

        float edge = 1.0 - abs(heat - cut) * 6.0;
        color += uLavaColor * clamp(edge, 0.0, 1.0) * uEdgeGlow * 1.2;
        color += uLavaColor * lavaMask * (0.2 + 0.2 * sin(uTime * 2.0));

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uLavaColor: { value: [1.0, 0.3, 0.05] },
      uRockColor: { value: [0.08, 0.05, 0.05] },
      uNoiseScale: { value: 3 },
      uFlowSpeed: { value: 0.3 },
      uThreshold: { value: 0.5 },
      uEdgeGlow: { value: 1 },
      uTime: { value: 0 },
    },
    params: [
      { key: "uLavaColor", label: "Lava Color", type: "color", default: "#ff4d0d" },
      { key: "uRockColor", label: "Rock Color", type: "color", default: "#170e0e" },
      { key: "uNoiseScale", label: "Noise Scale", type: "range", min: 0.5, max: 10, step: 0.1, default: 3 },
      { key: "uFlowSpeed", label: "Flow Speed", type: "range", min: 0, max: 2, step: 0.01, default: 0.3 },
      { key: "uThreshold", label: "Lava Amount", type: "range", min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: "uEdgeGlow", label: "Edge Glow", type: "range", min: 0, max: 3, step: 0.05, default: 1 },
    ],
  },
};
