// Rim Light — フレネルによる輪郭発光（リムライト）
export default {
  id: "rimLight",
  name: "Rim Light",
  category: "Stylized",
  description:
    "視線と法線の角度（フレネル）でオブジェクトの輪郭をHDRカラーで発光させるシェーダー。ベースはランバートライティング。キャラクターの強調、ホログラム、選択ハイライト、SFの縁取りなどに使える。Rim Powerで発光の幅、Intensityで強さを調整。",
  unityFiles: [
    {
      fileName: "ShaderLib_RimLight.shader",
      source: `Shader "ShaderLib/RimLight"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (1, 1, 1, 1)
        [HDR] _RimColor ("Rim Color", Color) = (0.3, 1.5, 3, 1)
        _RimPower ("Rim Power", Range(0.5, 8)) = 3
        _RimIntensity ("Rim Intensity", Range(0, 3)) = 1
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
            half4  _RimColor;
            half   _RimPower;
            half   _RimIntensity;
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

                // ベースのランバートライティング（影の減衰込み）
                float4 shadowCoord = TransformWorldToShadowCoord(IN.positionWS);
                Light mainLight = GetMainLight(shadowCoord);
                half NdotL = saturate(dot(normalWS, mainLight.direction));
                half3 color = albedo.rgb
                            * (mainLight.color * NdotL * mainLight.shadowAttenuation
                               + SampleSH(normalWS));

                // リムライト: 視線と法線が直交する輪郭ほど強く発光
                half rim = pow(1.0 - saturate(dot(normalWS, viewDirWS)), _RimPower);
                color += _RimColor.rgb * rim * _RimIntensity;

                return half4(color, 1);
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
    defaultMesh: "torusknot",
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
      uniform vec3 uRimColor;
      uniform float uRimPower;
      uniform float uRimIntensity;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;

      varying vec3 vNormalWS;
      varying vec3 vPositionWS;

      void main() {
        vec3 N = normalize(vNormalWS);
        vec3 L = normalize(uLightDir);
        vec3 V = normalize(cameraPosition - vPositionWS);

        // ベースのランバートライティング
        float NdotL = max(dot(N, L), 0.0);
        vec3 color = uBaseColor * (uLightColor * NdotL + uAmbientColor * 3.0);

        // リムライト: 視線と法線が直交する輪郭ほど強く発光
        float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), uRimPower);
        color += uRimColor * rim * uRimIntensity * 3.0;

        color = pow(color, vec3(1.0 / 2.2));
        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uBaseColor: { value: [0.12, 0.14, 0.2] },
      uRimColor: { value: [0.2, 0.7, 1.0] },
      uRimPower: { value: 3.0 },
      uRimIntensity: { value: 1.0 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uBaseColor", label: "Base Color", type: "color", default: "#5a6275" },
      { key: "uRimColor", label: "Rim Color", type: "color", default: "#7ed4ff" },
      { key: "uRimPower", label: "Rim Power", type: "range", min: 0.5, max: 8, step: 0.1, default: 3 },
      { key: "uRimIntensity", label: "Rim Intensity", type: "range", min: 0, max: 3, step: 0.05, default: 1 },
    ],
  },
};
