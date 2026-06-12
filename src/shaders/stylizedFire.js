// Stylized Fire — ノイズスクロール＋形状マスク＋色ランプの炎
export default {
  id: "stylizedFire",
  name: "Stylized Fire",
  category: "Effect",
  description:
    "上昇スクロールするfbmノイズで輪郭を揺らし、コア→中間→外炎の3段カラーランプで塗る手続き炎。加算ブレンドのQuad 1枚で動くため松明・キャンプファイア・魔法に。パーティクルに乗せて使うのが定番。テクスチャ不要。",
  unityFiles: [
    {
      fileName: "ShaderLib_StylizedFire.shader",
      source: `Shader "ShaderLib/StylizedFire"
{
    Properties
    {
        [HDR] _CoreColor ("Core Color", Color) = (2, 1.8, 0.8, 1)
        _MidColor ("Mid Color", Color) = (1, 0.45, 0.05, 1)
        _OuterColor ("Outer Color", Color) = (0.7, 0.1, 0.02, 1)
        _Speed ("Flame Speed", Range(0, 5)) = 1.5
        _NoiseScale ("Noise Scale", Range(1, 10)) = 3
        _Sway ("Sway", Range(0, 1)) = 0.4
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Transparent"
            "Queue" = "Transparent"
            "RenderPipeline" = "UniversalPipeline"
        }

        Blend SrcAlpha One
        ZWrite Off
        Cull Off

        Pass
        {
            Name "StylizedFire"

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
                half4 _CoreColor;
                half4 _MidColor;
                half4 _OuterColor;
                half  _Speed;
                half  _NoiseScale;
                half  _Sway;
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
                return lerp(lerp(Hash21(i), Hash21(i + float2(1, 0)), f.x),
                            lerp(Hash21(i + float2(0, 1)), Hash21(i + float2(1, 1)), f.x),
                            f.y);
            }

            float Fbm(float2 p)
            {
                float v = 0.0;
                float amp = 0.5;
                for (int k = 0; k < 4; k++) { v += amp * ValueNoise(p); p *= 2.0; amp *= 0.5; }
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
                float t = _Time.y * _Speed;
                float2 p = float2((IN.uv.x - 0.5) * 2.0, IN.uv.y);

                // 上昇するノイズで輪郭を揺らす（上ほど強く）
                float n = Fbm(float2(p.x * _NoiseScale, p.y * _NoiseScale * 1.5 - t * 2.0));
                p.x += (n - 0.5) * _Sway * (0.2 + p.y);

                // 炎のシルエット: 下太・上細
                float width = lerp(0.45, 0.05, p.y);
                float side = 1.0 - smoothstep(0.0, width, abs(p.x));
                float vert01 = 1.0 - smoothstep(0.5, 1.0, p.y);
                float flame = side * vert01 * (0.7 + 0.6 * n);

                // 3段カラーランプ
                half3 color = _OuterColor.rgb;
                color = lerp(color, _MidColor.rgb, smoothstep(0.25, 0.5, flame));
                color = lerp(color, _CoreColor.rgb, smoothstep(0.55, 0.85, flame));

                half alpha = smoothstep(0.12, 0.35, flame);
                return half4(color, alpha);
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
    material: { additive: true, doubleSide: true },
    vertex: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uCoreColor;
      uniform vec3 uMidColor;
      uniform vec3 uOuterColor;
      uniform float uSpeed;
      uniform float uNoiseScale;
      uniform float uSway;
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
        return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
                   mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        for (int k = 0; k < 4; k++) { v += amp * valueNoise(p); p *= 2.0; amp *= 0.5; }
        return v;
      }

      void main() {
        float t = uTime * uSpeed;
        vec2 p = vec2((vUv.x - 0.5) * 2.0, vUv.y);

        float n = fbm(vec2(p.x * uNoiseScale, p.y * uNoiseScale * 1.5 - t * 2.0));
        p.x += (n - 0.5) * uSway * (0.2 + p.y);

        float width = mix(0.45, 0.05, p.y);
        float side = 1.0 - smoothstep(0.0, width, abs(p.x));
        float vert01 = 1.0 - smoothstep(0.5, 1.0, p.y);
        float flame = side * vert01 * (0.7 + 0.6 * n);

        vec3 color = uOuterColor;
        color = mix(color, uMidColor, smoothstep(0.25, 0.5, flame));
        color = mix(color, uCoreColor * 2.0, smoothstep(0.55, 0.85, flame));

        float alpha = smoothstep(0.12, 0.35, flame);
        gl_FragColor = vec4(color, alpha);
      }
    `,
    uniforms: {
      uCoreColor: { value: [1.0, 0.9, 0.4] },
      uMidColor: { value: [1.0, 0.45, 0.05] },
      uOuterColor: { value: [0.7, 0.1, 0.02] },
      uSpeed: { value: 1.5 },
      uNoiseScale: { value: 3 },
      uSway: { value: 0.4 },
      uTime: { value: 0 },
    },
    params: [
      { key: "uCoreColor", label: "Core Color", type: "color", default: "#ffe666" },
      { key: "uMidColor", label: "Mid Color", type: "color", default: "#ff730d" },
      { key: "uOuterColor", label: "Outer Color", type: "color", default: "#b31a05" },
      { key: "uSpeed", label: "Speed", type: "range", min: 0, max: 5, step: 0.05, default: 1.5 },
      { key: "uNoiseScale", label: "Noise Scale", type: "range", min: 1, max: 10, step: 0.1, default: 3 },
      { key: "uSway", label: "Sway", type: "range", min: 0, max: 1, step: 0.01, default: 0.4 },
    ],
  },
};
