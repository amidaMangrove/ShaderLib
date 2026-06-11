// Foliage / Grass Wind — 頂点シェーダーで草・葉を風で揺らす
export default {
  id: "foliageWind",
  name: "Foliage / Grass Wind",
  category: "Environment",
  description:
    "頂点シェーダーでサイン波＋ノイズの風揺れを与えるシェーダー。UVのV（上ほど大きく揺れる）×頂点カラーRをマスクに使用。両面描画で草・葉・ツタ・旗に。プレビューはQuadを草に見立てて根元固定で揺れる（要 頂点分割メッシュ）。",
  unityFiles: [
    {
      fileName: "ShaderLib_FoliageWind.shader",
      source: `Shader "ShaderLib/FoliageWind"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _RootColor ("Root Color", Color) = (0.1, 0.25, 0.05, 1)
        _TipColor ("Tip Color", Color) = (0.4, 0.7, 0.2, 1)
        _WindStrength ("Wind Strength", Range(0, 1)) = 0.3
        _WindSpeed ("Wind Speed", Range(0, 10)) = 2
        _WindDirection ("Wind Direction (deg)", Range(0, 360)) = 0
        _VertexColorMask ("Use Vertex Color Mask", Range(0, 1)) = 0
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Opaque"
            "RenderPipeline" = "UniversalPipeline"
            "Queue" = "Geometry"
        }

        Cull Off // 両面描画

        Pass
        {
            Name "FoliageWind"
            Tags { "LightMode" = "UniversalForward" }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
                float2 uv         : TEXCOORD0;
                half4  color      : COLOR;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float2 uv          : TEXCOORD0;
                float3 normalWS    : TEXCOORD1;
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4  _RootColor;
                half4  _TipColor;
                half   _WindStrength;
                half   _WindSpeed;
                half   _WindDirection;
                half   _VertexColorMask;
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

            Varyings vert(Attributes IN)
            {
                Varyings OUT;

                // 揺れマスク: UVのV（上ほど揺れる）× 頂点カラーR（任意）
                half mask = IN.uv.y * lerp(1.0, IN.color.r, _VertexColorMask);

                float3 positionWS = TransformObjectToWorld(IN.positionOS.xyz);

                // 風: メインのサイン波 + ノイズの突風
                float rad = radians(_WindDirection);
                float2 windDir = float2(cos(rad), sin(rad));
                float wave = sin(_Time.y * _WindSpeed
                                 + positionWS.x * 1.5 + positionWS.z * 1.2);
                float gust = ValueNoise(positionWS.xz * 0.5
                                        + _Time.y * _WindSpeed * 0.25) - 0.5;
                positionWS.xz += windDir * (wave * 0.5 + gust) * _WindStrength * mask;

                OUT.positionHCS = TransformWorldToHClip(positionWS);
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                half4 tex = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv);
                // 根元→先端のグラデーション
                half3 albedo = lerp(_RootColor.rgb, _TipColor.rgb, IN.uv.y) * tex.rgb;

                // 両面ライティング（絶対値）
                float3 normalWS = normalize(IN.normalWS);
                Light mainLight = GetMainLight();
                half NdotL = abs(dot(normalWS, mainLight.direction));
                half3 color = albedo * (mainLight.color * NdotL + SampleSH(normalWS));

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
    defaultMesh: "quad",
    material: { doubleSide: true },
    vertex: /* glsl */ `
      uniform float uWindStrength;
      uniform float uWindSpeed;
      uniform float uWindDirection;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalWS;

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

      void main() {
        vUv = uv;
        vNormalWS = normalize(mat3(modelMatrix) * normal);

        vec3 positionWS = (modelMatrix * vec4(position, 1.0)).xyz;
        float mask = uv.y;

        float rad = radians(uWindDirection);
        vec2 windDir = vec2(cos(rad), sin(rad));
        float wave = sin(uTime * uWindSpeed + positionWS.x * 1.5 + positionWS.z * 1.2);
        float gust = valueNoise(positionWS.xz * 0.5 + uTime * uWindSpeed * 0.25) - 0.5;
        positionWS.xz += windDir * (wave * 0.5 + gust) * uWindStrength * mask;

        gl_Position = projectionMatrix * viewMatrix * vec4(positionWS, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uRootColor;
      uniform vec3 uTipColor;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec2 vUv;
      varying vec3 vNormalWS;

      void main() {
        vec3 albedo = mix(uRootColor, uTipColor, vUv.y);
        vec3 N = normalize(vNormalWS);
        float NdotL = abs(dot(N, normalize(uLightDir)));
        vec3 color = albedo * (uLightColor * NdotL + uAmbientColor * 3.0);
        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uRootColor: { value: [0.1, 0.25, 0.05] },
      uTipColor: { value: [0.4, 0.7, 0.2] },
      uWindStrength: { value: 0.3 },
      uWindSpeed: { value: 2 },
      uWindDirection: { value: 0 },
      uTime: { value: 0 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uRootColor", label: "Root Color", type: "color", default: "#1a400d" },
      { key: "uTipColor", label: "Tip Color", type: "color", default: "#66b333" },
      { key: "uWindStrength", label: "Wind Strength", type: "range", min: 0, max: 1, step: 0.01, default: 0.3 },
      { key: "uWindSpeed", label: "Wind Speed", type: "range", min: 0, max: 10, step: 0.1, default: 2 },
      { key: "uWindDirection", label: "Wind Direction", type: "range", min: 0, max: 360, step: 5, default: 0 },
    ],
  },
};
