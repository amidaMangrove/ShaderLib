// Stencil — マスク領域内だけ描画する2シェーダー構成（ポータル・窓・MR表示制御）
export default {
  id: "stencil",
  name: "Stencil",
  category: "Masking",
  description:
    "ステンシルバッファを使い、マスクオブジェクトが描画された領域内にのみ表示するシェーダー。ポータル・窓・MRの表示制御に使える。2ファイル構成: StencilMask（マスク形状に貼る・画面には描画されずステンシル値のみ書く）と StencilMasked（表示したいオブジェクトに貼る）。Maskが先に描画されるようQueueはGeometry-1にしてある。プレビューでは枠（マスク領域）の内側だけ球が見える。",
  unityFiles: [
    {
      fileName: "ShaderLib_StencilMask.shader",
      source: `// マスク側: マスク形状（板など）に貼る。画面には何も描画せず、
// ステンシルバッファに Ref 値だけを書き込む。
Shader "ShaderLib/StencilMask"
{
    Properties
    {
        [IntRange] _StencilRef ("Stencil Ref", Range(0, 255)) = 1
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Opaque"
            "Queue" = "Geometry-1"
            "RenderPipeline" = "UniversalPipeline"
        }

        Pass
        {
            Name "StencilMask"

            ZWrite Off
            ColorMask 0

            Stencil
            {
                Ref [_StencilRef]
                Comp Always
                Pass Replace
            }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
            };

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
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
    {
      fileName: "ShaderLib_StencilMasked.shader",
      source: `// 表示側: マスク領域内にだけ表示したいオブジェクトに貼る。
// ステンシル値が Ref と一致するピクセルのみ描画される。
Shader "ShaderLib/StencilMasked"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (1, 1, 1, 1)
        [IntRange] _StencilRef ("Stencil Ref", Range(0, 255)) = 1
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Opaque"
            "Queue" = "Geometry"
            "RenderPipeline" = "UniversalPipeline"
        }

        Pass
        {
            Name "StencilMasked"
            Tags { "LightMode" = "UniversalForward" }

            Stencil
            {
                Ref [_StencilRef]
                Comp Equal
            }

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
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4  _BaseColor;
                half   _StencilRef;
            CBUFFER_END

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

                // シンプルなライティング（ランバート + 環境光）
                float3 normalWS = normalize(IN.normalWS);
                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));
                half3 color = albedo.rgb * (mainLight.color * NdotL + SampleSH(normalWS));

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
    stencilMask: true,
    vertex: /* glsl */ `
      varying vec3 vNormalWS;

      void main() {
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;

      varying vec3 vNormalWS;

      void main() {
        vec3 N = normalize(vNormalWS);
        vec3 L = normalize(uLightDir);
        float NdotL = max(dot(N, L), 0.0);
        vec3 color = uBaseColor * (uLightColor * NdotL + uAmbientColor * 3.0);
        color = pow(color, vec3(1.0 / 2.2));
        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uBaseColor: { value: [0.35, 0.72, 1.0] },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uBaseColor", label: "Base Color", type: "color", default: "#59b8ff" },
    ],
  },
};
