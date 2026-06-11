// Snow / Wetness Overlay — ワールド法線の上向きマスクで雪・濡れを重ねる
export default {
  id: "snowOverlay",
  name: "Snow / Wetness Overlay",
  category: "Environment",
  description:
    "ワールド法線の上向き成分＋ノイズによる高さブレンドで、上面にオーバーレイ色（雪・濡れ）を重ねるシェーダー。Smoothnessもオーバーレイ側へ上書きされ、濡れ表現では光沢が増す。Coverageを動的に変えると積雪・乾燥の演出ができる。Overlay色を暗くしSmoothnessを上げると「濡れ」になる。",
  unityFiles: [
    {
      fileName: "ShaderLib_SnowOverlay.shader",
      source: `Shader "ShaderLib/SnowOverlay"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (0.4, 0.3, 0.25, 1)
        _OverlayColor ("Overlay Color", Color) = (0.95, 0.97, 1, 1)
        _Coverage ("Coverage", Range(0, 1)) = 0.5
        _NoiseScale ("Noise Scale", Range(1, 20)) = 8
        _BaseSmoothness ("Base Smoothness", Range(0, 1)) = 0.2
        _OverlaySmoothness ("Overlay Smoothness", Range(0, 1)) = 0.55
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
            Name "SnowOverlay"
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
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float2 uv          : TEXCOORD0;
                float3 normalWS    : TEXCOORD1;
                float3 positionWS  : TEXCOORD2;
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4  _BaseColor;
                half4  _OverlayColor;
                half   _Coverage;
                half   _NoiseScale;
                half   _BaseSmoothness;
                half   _OverlaySmoothness;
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
                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                OUT.positionHCS = posInputs.positionCS;
                OUT.positionWS  = posInputs.positionWS;
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                half4 baseTex = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv);
                float3 normalWS = normalize(IN.normalWS);

                // 上向きマスク + ノイズによる高さブレンド
                half up = saturate(dot(normalWS, float3(0, 1, 0)));
                half noise = ValueNoise(IN.uv * _NoiseScale);
                half height = up + (noise - 0.5) * 0.4;
                half overlay = smoothstep(1.0 - _Coverage - 0.1,
                                          1.0 - _Coverage + 0.1, height);

                half3 albedo = lerp(_BaseColor.rgb * baseTex.rgb,
                                    _OverlayColor.rgb, overlay);
                half smoothness = lerp(_BaseSmoothness, _OverlaySmoothness, overlay);

                // ランバート + ブリン・フォン（Smoothnessはオーバーレイで上書き）
                float3 viewDirWS = normalize(GetWorldSpaceViewDir(IN.positionWS));
                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));
                float3 halfDir = normalize(mainLight.direction + viewDirWS);
                half shininess = exp2(10.0 * smoothness + 1.0);
                half spec = pow(saturate(dot(normalWS, halfDir)), shininess) * smoothness;

                half3 color = albedo * (mainLight.color * NdotL + SampleSH(normalWS))
                            + mainLight.color * spec;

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
    defaultMesh: "torusknot",
    vertex: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vPositionWS = worldPos.xyz;
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uOverlayColor;
      uniform float uCoverage;
      uniform float uNoiseScale;
      uniform float uBaseSmoothness;
      uniform float uOverlaySmoothness;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec2 vUv;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;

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
        vec3 N = normalize(vNormalWS);
        vec3 V = normalize(cameraPosition - vPositionWS);
        vec3 L = normalize(uLightDir);

        float up = clamp(dot(N, vec3(0.0, 1.0, 0.0)), 0.0, 1.0);
        float noise = valueNoise(vUv * uNoiseScale);
        float height = up + (noise - 0.5) * 0.4;
        float overlay = smoothstep(1.0 - uCoverage - 0.1, 1.0 - uCoverage + 0.1, height);

        vec3 albedo = mix(uBaseColor, uOverlayColor, overlay);
        float smoothness = mix(uBaseSmoothness, uOverlaySmoothness, overlay);

        float NdotL = max(dot(N, L), 0.0);
        vec3 H = normalize(L + V);
        float shininess = exp2(10.0 * smoothness + 1.0);
        float spec = pow(max(dot(N, H), 0.0), shininess) * smoothness;

        vec3 color = albedo * (uLightColor * NdotL + uAmbientColor * 3.0)
                   + uLightColor * spec;

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uBaseColor: { value: [0.4, 0.3, 0.25] },
      uOverlayColor: { value: [0.95, 0.97, 1.0] },
      uCoverage: { value: 0.5 },
      uNoiseScale: { value: 8 },
      uBaseSmoothness: { value: 0.2 },
      uOverlaySmoothness: { value: 0.55 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uBaseColor", label: "Base Color", type: "color", default: "#664d40" },
      { key: "uOverlayColor", label: "Overlay Color", type: "color", default: "#f2f7ff" },
      { key: "uCoverage", label: "Coverage", type: "range", min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: "uNoiseScale", label: "Noise Scale", type: "range", min: 1, max: 20, step: 0.5, default: 8 },
      { key: "uBaseSmoothness", label: "Base Smoothness", type: "range", min: 0, max: 1, step: 0.01, default: 0.2 },
      { key: "uOverlaySmoothness", label: "Overlay Smoothness", type: "range", min: 0, max: 1, step: 0.01, default: 0.55 },
    ],
  },
};
