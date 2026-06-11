// X-Ray / See Through — 遮蔽物の裏側にいる対象をリム表示
export default {
  id: "xray",
  name: "X-Ray / See Through",
  category: "Utility",
  description:
    "2パス構成: 通常描画パス＋『遮蔽されている部分だけ』ZTest Greaterで描くゴーストパス。壁の裏の味方・重要アイテム・スキャン表示に。プレビューでは手前のパネルに隠れた部分だけリムゴーストが見える（実体はグレーで通常描画）。",
  unityFiles: [
    {
      fileName: "ShaderLib_XRay.shader",
      source: `Shader "ShaderLib/XRay"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (1, 1, 1, 1)
        [HDR] _XRayColor ("X-Ray Color", Color) = (0.3, 1.5, 2.5, 1)
        _XRayRimPower ("X-Ray Rim Power", Range(0.5, 8)) = 2
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Opaque"
            "RenderPipeline" = "UniversalPipeline"
            // 遮蔽物より後に描画されるよう少し遅らせる
            "Queue" = "Geometry+10"
        }

        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

        CBUFFER_START(UnityPerMaterial)
            float4 _BaseMap_ST;
            half4  _BaseColor;
            half4  _XRayColor;
            half   _XRayRimPower;
        CBUFFER_END
        ENDHLSL

        // パス1: 見えている部分の通常描画
        Pass
        {
            Name "ForwardLit"
            Tags { "LightMode" = "UniversalForward" }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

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
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                half4 albedo = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv) * _BaseColor;
                float3 normalWS = normalize(IN.normalWS);
                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));
                half3 color = albedo.rgb * (mainLight.color * NdotL + SampleSH(normalWS));
                return half4(color, 1);
            }
            ENDHLSL
        }

        // パス2: 遮蔽されている部分だけリムゴーストを描く
        Pass
        {
            Name "XRayGhost"
            Tags { "LightMode" = "SRPDefaultUnlit" }

            ZTest Greater
            ZWrite Off
            Blend SrcAlpha One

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
                float3 normalWS    : TEXCOORD0;
                float3 positionWS  : TEXCOORD1;
            };

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                OUT.positionHCS = posInputs.positionCS;
                OUT.positionWS  = posInputs.positionWS;
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float3 normalWS  = normalize(IN.normalWS);
                float3 viewDirWS = normalize(GetWorldSpaceViewDir(IN.positionWS));
                half rim = pow(1.0 - abs(dot(normalWS, viewDirWS)), _XRayRimPower);
                return half4(_XRayColor.rgb, saturate(rim + 0.15));
            }
            ENDHLSL
        }
    }
}
`,
    },
  ],
  preview: {
    environment: true,
    occluder: true,
    solidBase: true,
    material: { additive: true, xrayGhost: true },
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
      uniform vec3 uXRayColor;
      uniform float uRimPower;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;

      void main() {
        vec3 N = normalize(vNormalWS);
        vec3 V = normalize(cameraPosition - vPositionWS);
        float rim = pow(1.0 - abs(dot(N, V)), uRimPower);
        gl_FragColor = vec4(uXRayColor * 2.0, clamp(rim + 0.15, 0.0, 1.0));
      }
    `,
    uniforms: {
      uXRayColor: { value: [0.2, 0.9, 1.0] },
      uRimPower: { value: 2 },
    },
    params: [
      { key: "uXRayColor", label: "X-Ray Color", type: "color", default: "#33e6ff" },
      { key: "uRimPower", label: "Rim Power", type: "range", min: 0.5, max: 8, step: 0.1, default: 2 },
    ],
  },
};
