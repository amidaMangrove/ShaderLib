// Unlit Shader — ライティングを受けない単色／テクスチャ表示
export default {
  id: "unlit",
  name: "Unlit",
  category: "Basic",
  description:
    "ライティングの影響を受けず、ベースカラーとテクスチャをそのまま表示する最も基本的なシェーダー。UIやエフェクト、ライティング不要の背景などに使用。フォグには対応。",
  unityFiles: [
    {
      fileName: "ShaderLib_Unlit.shader",
      source: `Shader "ShaderLib/Unlit"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (1, 1, 1, 1)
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
            Name "Unlit"

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            // フォグ対応
            #pragma multi_compile_fog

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
                half   fogFactor   : TEXCOORD1;
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4  _BaseColor;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                OUT.fogFactor = ComputeFogFactor(OUT.positionHCS.z);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                half4 color = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv) * _BaseColor;
                color.rgb = MixFog(color.rgb, IN.fogFactor);
                return color;
            }
            ENDHLSL
        }
    }
}
`,
    },
  ],
  preview: {
    vertex: /* glsl */ `
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uBaseColor;

      void main() {
        // リニア空間の色をsRGBへ戻して出力
        vec3 color = pow(uBaseColor, vec3(1.0 / 2.2));
        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uBaseColor: { value: [1.0, 0.35, 0.2] },
    },
    params: [
      {
        key: "uBaseColor",
        label: "Base Color",
        type: "color",
        default: "#ff7a44",
      },
    ],
  },
};
