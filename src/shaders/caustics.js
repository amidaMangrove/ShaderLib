// Caustics — 水底の光模様（手続き生成・加算オーバーレイ）
export default {
  id: "caustics",
  name: "Caustics",
  category: "Environment",
  description:
    "2層のfbmノイズの差分が細い網目状に光る性質を使った手続きコースティクス。RGBを微妙にずらしてサンプリングする色収差で水の屈折感を出す。床に加算ブレンドで重ねるだけでプール・海底・水槽の表現になる。Waterシェーダーと組み合わせると効果的。",
  unityFiles: [
    {
      fileName: "ShaderLib_Caustics.shader",
      source: `// 床の上に薄いQuadを置いて重ねる（加算ブレンド）
Shader "ShaderLib/Caustics"
{
    Properties
    {
        [HDR] _CausticColor ("Caustic Color", Color) = (0.5, 0.9, 1, 1)
        _Scale ("Scale", Range(1, 20)) = 6
        _Speed ("Speed", Range(0, 2)) = 0.5
        _Intensity ("Intensity", Range(0, 3)) = 1
        _Chromatic ("Chromatic Offset", Range(0, 0.02)) = 0.005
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

        Pass
        {
            Name "Caustics"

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
                half4 _CausticColor;
                half  _Scale;
                half  _Speed;
                half  _Intensity;
                half  _Chromatic;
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
                for (int k = 0; k < 3; k++) { v += amp * ValueNoise(p); p *= 2.0; amp *= 0.5; }
                return v;
            }

            // 2層ノイズの差が小さい所が細く光る = コースティクスの網目
            float Caustic(float2 p, float t)
            {
                float a = Fbm(p + float2(t * 0.7, t * 0.3));
                float b = Fbm(p * 1.3 - float2(t * 0.4, t * 0.6) + 2.7);
                return pow(saturate(1.0 - abs(a - b) * 4.0), 4.0);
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
                float2 p = IN.uv * _Scale;
                float t = _Time.y * _Speed;

                // RGBを少しずらして色収差（水の屈折感）
                half r = Caustic(p + float2(_Chromatic * _Scale, 0), t);
                half g = Caustic(p, t);
                half b = Caustic(p - float2(_Chromatic * _Scale, 0), t);

                half3 color = half3(r, g, b) * _CausticColor.rgb * _Intensity;
                return half4(color, saturate(g * _Intensity));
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
    meshRotation: [-Math.PI / 2, 0, 0],
    meshScale: 3,
    meshY: -1.05,
    environment: true,
    material: { additive: true },
    vertex: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uCausticColor;
      uniform float uScale;
      uniform float uSpeed;
      uniform float uIntensity;
      uniform float uChromatic;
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
        for (int k = 0; k < 3; k++) { v += amp * valueNoise(p); p *= 2.0; amp *= 0.5; }
        return v;
      }
      float caustic(vec2 p, float t) {
        float a = fbm(p + vec2(t * 0.7, t * 0.3));
        float b = fbm(p * 1.3 - vec2(t * 0.4, t * 0.6) + 2.7);
        return pow(clamp(1.0 - abs(a - b) * 4.0, 0.0, 1.0), 4.0);
      }

      void main() {
        vec2 p = vUv * uScale;
        float t = uTime * uSpeed;

        float r = caustic(p + vec2(uChromatic * uScale, 0.0), t);
        float g = caustic(p, t);
        float b = caustic(p - vec2(uChromatic * uScale, 0.0), t);

        vec3 color = vec3(r, g, b) * uCausticColor * uIntensity * 1.5;
        gl_FragColor = vec4(color, clamp(g * uIntensity, 0.0, 1.0));
      }
    `,
    uniforms: {
      uCausticColor: { value: [0.5, 0.9, 1.0] },
      uScale: { value: 6 },
      uSpeed: { value: 0.5 },
      uIntensity: { value: 1 },
      uChromatic: { value: 0.005 },
      uTime: { value: 0 },
    },
    params: [
      { key: "uCausticColor", label: "Caustic Color", type: "color", default: "#80e6ff" },
      { key: "uScale", label: "Scale", type: "range", min: 1, max: 20, step: 0.5, default: 6 },
      { key: "uSpeed", label: "Speed", type: "range", min: 0, max: 2, step: 0.02, default: 0.5 },
      { key: "uIntensity", label: "Intensity", type: "range", min: 0, max: 3, step: 0.05, default: 1 },
      { key: "uChromatic", label: "Chromatic", type: "range", min: 0, max: 0.02, step: 0.0005, default: 0.005 },
    ],
  },
};
