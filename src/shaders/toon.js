// Toon — セル（バンド）シェーディング＋反転ハルのアウトライン
export default {
  id: "toon",
  name: "Toon",
  category: "Stylized",
  description:
    "ライティングを段階（バンド）に量子化するセルルックシェーダー。シェード色・段数・セル調スペキュラを調整でき、反転ハル方式のアウトラインパス付き。影の受け取り・落とし込みにも対応。キャラクターやスタイライズドな背景に。",
  unityFiles: [
    {
      fileName: "ShaderLib_Toon.shader",
      source: `Shader "ShaderLib/Toon"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (1, 1, 1, 1)
        _ShadeColor ("Shade Color", Color) = (0.25, 0.2, 0.35, 1)
        [IntRange] _Steps ("Shading Steps", Range(2, 6)) = 3
        _SpecIntensity ("Specular Intensity", Range(0, 1)) = 0.4
        _OutlineWidth ("Outline Width", Range(0, 0.05)) = 0.01
        _OutlineColor ("Outline Color", Color) = (0.1, 0.07, 0.09, 1)
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Opaque"
            "RenderPipeline" = "UniversalPipeline"
            "Queue" = "Geometry"
        }

        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

        CBUFFER_START(UnityPerMaterial)
            float4 _BaseMap_ST;
            half4  _BaseColor;
            half4  _ShadeColor;
            half   _Steps;
            half   _SpecIntensity;
            half   _OutlineWidth;
            half4  _OutlineColor;
        CBUFFER_END
        ENDHLSL

        Pass
        {
            Name "ForwardLit"
            Tags { "LightMode" = "UniversalForward" }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            // メインライトの影を受けるためのキーワード
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile _ _SHADOWS_SOFT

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

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                OUT.positionHCS = posInputs.positionCS;
                OUT.positionWS  = posInputs.positionWS;
                OUT.normalWS    = TransformObjectToWorldNormal(IN.normalOS);
                OUT.uv          = TRANSFORM_TEX(IN.uv, _BaseMap);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                half4 albedo = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv) * _BaseColor;

                float3 normalWS  = normalize(IN.normalWS);
                float3 viewDirWS = normalize(GetWorldSpaceViewDir(IN.positionWS));

                float4 shadowCoord = TransformWorldToShadowCoord(IN.positionWS);
                Light mainLight = GetMainLight(shadowCoord);

                // ライティングを段階に量子化（セルシェーディング）
                half lit = saturate(dot(normalWS, mainLight.direction))
                         * mainLight.shadowAttenuation;
                half band = saturate(floor(lit * _Steps) / max(_Steps - 1.0, 1.0));
                half3 lightColor = lerp(_ShadeColor.rgb, mainLight.color, band);

                // セル調スペキュラ（くっきりしたハイライト）
                float3 halfDir = normalize(mainLight.direction + viewDirWS);
                half spec = step(0.5, pow(saturate(dot(normalWS, halfDir)), 64.0))
                          * _SpecIntensity * band;

                half3 color = albedo.rgb * (lightColor + SampleSH(normalWS) * 0.3)
                            + mainLight.color * spec;

                return half4(color, 1);
            }
            ENDHLSL
        }

        // アウトライン（法線方向に押し出した裏面を描画する反転ハル方式）
        Pass
        {
            Name "Outline"
            Tags { "LightMode" = "SRPDefaultUnlit" }

            Cull Front

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
            };

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                // オブジェクト空間で法線方向に押し出す（太さはオブジェクトサイズ依存）
                float3 positionOS = IN.positionOS.xyz + IN.normalOS * _OutlineWidth;
                OUT.positionHCS = TransformObjectToHClip(positionOS);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                return half4(_OutlineColor.rgb, 1);
            }
            ENDHLSL
        }

        // 影を落とすためのパス
        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode" = "ShadowCaster" }

            ZWrite On
            ZTest LEqual
            ColorMask 0

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Shadows.hlsl"

            float3 _LightDirection;

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
            };

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                float3 positionWS = TransformObjectToWorld(IN.positionOS.xyz);
                float3 normalWS   = TransformObjectToWorldNormal(IN.normalOS);

                float4 positionHCS = TransformWorldToHClip(
                    ApplyShadowBias(positionWS, normalWS, _LightDirection));

                #if UNITY_REVERSED_Z
                    positionHCS.z = min(positionHCS.z, positionHCS.w * UNITY_NEAR_CLIP_VALUE);
                #else
                    positionHCS.z = max(positionHCS.z, positionHCS.w * UNITY_NEAR_CLIP_VALUE);
                #endif

                OUT.positionHCS = positionHCS;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                return 0;
            }
            ENDHLSL
        }
    }
}
`,
    },
  ],
  preview: {
    outline: { width: 0.03, color: "#1a1216" },
    vertex: /* glsl */ `
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vPositionWS = worldPos.xyz;
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uShadeColor;
      uniform float uSteps;
      uniform float uSpecIntensity;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;

      varying vec3 vNormalWS;
      varying vec3 vPositionWS;

      void main() {
        vec3 N = normalize(vNormalWS);
        vec3 L = normalize(uLightDir);
        vec3 V = normalize(cameraPosition - vPositionWS);

        // ライティングを段階に量子化（セルシェーディング）
        float lit = max(dot(N, L), 0.0);
        float band = clamp(floor(lit * uSteps) / max(uSteps - 1.0, 1.0), 0.0, 1.0);
        vec3 lightColor = mix(uShadeColor, uLightColor, band);

        // セル調スペキュラ
        vec3 H = normalize(L + V);
        float spec = step(0.5, pow(max(dot(N, H), 0.0), 64.0)) * uSpecIntensity * band;

        vec3 color = uBaseColor * (lightColor + uAmbientColor * 2.0)
                   + uLightColor * spec;

        color = pow(color, vec3(1.0 / 2.2));
        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uBaseColor: { value: [0.95, 0.6, 0.55] },
      uShadeColor: { value: [0.25, 0.2, 0.35] },
      uSteps: { value: 3 },
      uSpecIntensity: { value: 0.4 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uBaseColor", label: "Base Color", type: "color", default: "#f9a08d" },
      { key: "uShadeColor", label: "Shade Color", type: "color", default: "#48396b" },
      { key: "uSteps", label: "Shading Steps", type: "range", min: 2, max: 6, step: 1, default: 3 },
      { key: "uSpecIntensity", label: "Specular", type: "range", min: 0, max: 1, step: 0.01, default: 0.4 },
      { key: "uOutlineWidth", label: "Outline Width", type: "range", min: 0, max: 0.08, step: 0.002, default: 0.03, outline: true },
      { key: "uOutlineColor", label: "Outline Color", type: "color", default: "#1a1216", outline: true },
    ],
  },
};
