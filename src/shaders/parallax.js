// Parallax Occlusion Mapping — ハイトマップで凹凸の視差を再現
export default {
  id: "parallax",
  name: "Parallax / POM",
  category: "Surface",
  description:
    "視線レイをハイトフィールドに沿ってレイマーチし、平面に本物の凹凸があるような視差を出すPOM（Parallax Occlusion Mapping）。ステップ数で品質と負荷をトレードオフ。岩壁・レンガ・地面のディテールに。ハイトは手続きノイズ（実プロジェクトではハイトマップテクスチャに置換）。カメラを斜めから見ると凹凸の遮蔽が分かる。",
  unityFiles: [
    {
      fileName: "ShaderLib_ParallaxPOM.shader",
      source: `Shader "ShaderLib/ParallaxPOM"
{
    Properties
    {
        _ColorLow ("Low Color", Color) = (0.25, 0.18, 0.14, 1)
        _ColorHigh ("High Color", Color) = (0.75, 0.65, 0.55, 1)
        _HeightScale ("Height Scale", Range(0, 0.2)) = 0.08
        _NoiseScale ("Noise Scale", Range(1, 20)) = 5
        [IntRange] _Steps ("Ray Steps", Range(8, 64)) = 24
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
            Name "ParallaxPOM"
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
                float4 tangentOS  : TANGENT;
                float2 uv         : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float2 uv          : TEXCOORD0;
                float3 positionWS  : TEXCOORD1;
                float3 tangentWS   : TEXCOORD2;
                float3 bitangentWS : TEXCOORD3;
                float3 normalWS    : TEXCOORD4;
            };

            CBUFFER_START(UnityPerMaterial)
                half4 _ColorLow;
                half4 _ColorHigh;
                half  _HeightScale;
                half  _NoiseScale;
                half  _Steps;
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

            // ハイトフィールド（テクスチャに置き換え可。0=深い, 1=高い）
            float Height(float2 uv)
            {
                float v = 0.0;
                float amp = 0.5;
                float2 p = uv * _NoiseScale;
                for (int k = 0; k < 4; k++) { v += amp * ValueNoise(p); p *= 2.0; amp *= 0.5; }
                return v;
            }

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                VertexNormalInputs normInputs = GetVertexNormalInputs(IN.normalOS, IN.tangentOS);
                OUT.positionHCS = posInputs.positionCS;
                OUT.positionWS  = posInputs.positionWS;
                OUT.tangentWS   = normInputs.tangentWS;
                OUT.bitangentWS = normInputs.bitangentWS;
                OUT.normalWS    = normInputs.normalWS;
                OUT.uv = IN.uv;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                // 視線をタンジェント空間へ
                float3 viewWS = IN.positionWS - GetCameraPositionWS();
                float3 viewTS;
                viewTS.x = dot(viewWS, normalize(IN.tangentWS));
                viewTS.y = dot(viewWS, normalize(IN.bitangentWS));
                viewTS.z = dot(viewWS, normalize(IN.normalWS));
                viewTS = normalize(viewTS);

                // レイマーチ: 深さ0から視線に沿って降ろし、地形と交差した点を採用
                int steps = (int)_Steps;
                float layer = 1.0 / steps;
                float2 deltaUV = viewTS.xy / max(abs(viewTS.z), 0.1)
                               * _HeightScale * layer;
                float2 uv = IN.uv;
                float currentDepth = 0.0;
                float surfaceDepth = 1.0 - Height(uv);

                for (int i = 0; i < 64; i++)
                {
                    if (i >= steps || currentDepth >= surfaceDepth) break;
                    uv -= deltaUV;
                    currentDepth += layer;
                    surfaceDepth = 1.0 - Height(uv);
                }

                // 高さで色分け + 簡易法線（ハイトの勾配）でライティング
                float h = Height(uv);
                half3 albedo = lerp(_ColorLow.rgb, _ColorHigh.rgb, h);

                float e = 0.01;
                float hx = Height(uv + float2(e, 0)) - Height(uv - float2(e, 0));
                float hy = Height(uv + float2(0, e)) - Height(uv - float2(0, e));
                float3 bumpTS = normalize(float3(-hx * 6.0, -hy * 6.0, 1.0));
                float3 normalWS = normalize(
                    bumpTS.x * normalize(IN.tangentWS) +
                    bumpTS.y * normalize(IN.bitangentWS) +
                    bumpTS.z * normalize(IN.normalWS));

                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));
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
    meshScale: 1.6,
    vertex: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vViewOS;
      void main() {
        vUv = uv;
        vec3 viewWS = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;
        mat3 m = mat3(modelMatrix);
        vViewOS = vec3(dot(m[0], viewWS), dot(m[1], viewWS), dot(m[2], viewWS));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform mat4 modelMatrix; // フラグメントでは自動宣言されないため明示
      uniform vec3 uColorLow;
      uniform vec3 uColorHigh;
      uniform float uHeightScale;
      uniform float uNoiseScale;
      uniform float uSteps;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec2 vUv;
      varying vec3 vViewOS;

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
      float height(vec2 uv) {
        float v = 0.0;
        float amp = 0.5;
        vec2 p = uv * uNoiseScale;
        for (int k = 0; k < 4; k++) { v += amp * valueNoise(p); p *= 2.0; amp *= 0.5; }
        return v;
      }

      void main() {
        vec3 viewTS = normalize(vViewOS);

        float steps = uSteps;
        float layer = 1.0 / steps;
        vec2 deltaUV = viewTS.xy / max(abs(viewTS.z), 0.1) * uHeightScale * layer;

        vec2 uv = vUv;
        float currentDepth = 0.0;
        float surfaceDepth = 1.0 - height(uv);

        for (int i = 0; i < 64; i++) {
          if (float(i) >= steps || currentDepth >= surfaceDepth) break;
          uv -= deltaUV;
          currentDepth += layer;
          surfaceDepth = 1.0 - height(uv);
        }

        float h = height(uv);
        vec3 albedo = mix(uColorLow, uColorHigh, h);

        float e = 0.01;
        float hx = height(uv + vec2(e, 0.0)) - height(uv - vec2(e, 0.0));
        float hy = height(uv + vec2(0.0, e)) - height(uv - vec2(0.0, e));
        vec3 N = normalize(vec3(-hx * 6.0, -hy * 6.0, 1.0));

        // クアッド正面ではタンジェント空間 ≒ オブジェクト空間
        vec3 NWS = normalize(mat3(modelMatrix) * N);
        float NdotL = max(dot(NWS, normalize(uLightDir)), 0.0);
        vec3 color = albedo * (uLightColor * NdotL + uAmbientColor * 3.0);

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uColorLow: { value: [0.25, 0.18, 0.14] },
      uColorHigh: { value: [0.75, 0.65, 0.55] },
      uHeightScale: { value: 0.08 },
      uNoiseScale: { value: 5 },
      uSteps: { value: 24 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uColorLow", label: "Low Color", type: "color", default: "#402e24" },
      { key: "uColorHigh", label: "High Color", type: "color", default: "#bfa68c" },
      { key: "uHeightScale", label: "Height Scale", type: "range", min: 0, max: 0.2, step: 0.005, default: 0.08 },
      { key: "uNoiseScale", label: "Noise Scale", type: "range", min: 1, max: 20, step: 0.5, default: 5 },
      { key: "uSteps", label: "Ray Steps", type: "range", min: 8, max: 64, step: 1, default: 24 },
    ],
  },
};
