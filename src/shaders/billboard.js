// Billboard — 常にカメラを向く頂点シェーダー
export default {
  id: "billboard",
  name: "Billboard",
  category: "Utility",
  description:
    "頂点シェーダーでクアッドを常にカメラへ向けるビルボード。球面（完全追従）とY軸固定（円柱・木や草向け）を切替可能。遠景の木・草・エフェクトスプライト・体力バーの基礎。プレビューは回転チェックONでもクアッドが正面を向き続けることで効果が分かる（スプライトは手続き生成のフレア）。",
  unityFiles: [
    {
      fileName: "ShaderLib_Billboard.shader",
      source: `Shader "ShaderLib/Billboard"
{
    Properties
    {
        _BaseMap ("Sprite", 2D) = "white" {}
        [HDR] _BaseColor ("Color", Color) = (1, 1, 1, 1)
        _Size ("Size", Range(0.1, 5)) = 1
        [Toggle] _Cylindrical ("Y-Axis Only (Cylindrical)", Float) = 0
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Transparent"
            "Queue" = "Transparent"
            "RenderPipeline" = "UniversalPipeline"
        }

        Blend SrcAlpha OneMinusSrcAlpha
        ZWrite Off
        Cull Off

        Pass
        {
            Name "Billboard"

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

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4  _BaseColor;
                half   _Size;
                half   _Cylindrical;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                float3 centerWS = TransformObjectToWorld(float3(0, 0, 0));

                if (_Cylindrical > 0.5)
                {
                    // Y軸固定: 水平方向だけカメラを向く（木・草向け）
                    float3 toCam = GetCameraPositionWS() - centerWS;
                    toCam.y = 0;
                    toCam = normalize(toCam);
                    float3 right = normalize(cross(float3(0, 1, 0), toCam));
                    float3 positionWS = centerWS
                        + right * IN.positionOS.x * _Size
                        + float3(0, 1, 0) * IN.positionOS.y * _Size;
                    OUT.positionHCS = TransformWorldToHClip(positionWS);
                }
                else
                {
                    // 球面: ビュー空間で中心にオフセットを足すだけ
                    float4 centerVS = mul(UNITY_MATRIX_V, float4(centerWS, 1.0));
                    centerVS.xy += IN.positionOS.xy * _Size;
                    OUT.positionHCS = mul(UNITY_MATRIX_P, centerVS);
                }

                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                half4 tex = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv);
                return tex * _BaseColor;
            }
            ENDHLSL
        }
    }
}
`,
    },
  ],
  preview: {
    defaultMesh: "quad",
    material: { additive: true, doubleSide: true },
    vertex: /* glsl */ `
      uniform float uSize;
      uniform float uCylindrical;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 centerWS = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        if (uCylindrical > 0.5) {
          vec3 toCam = cameraPosition - centerWS;
          toCam.y = 0.0;
          toCam = normalize(toCam);
          vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
          vec3 positionWS = centerWS
              + right * position.x * uSize
              + vec3(0.0, 1.0, 0.0) * position.y * uSize;
          gl_Position = projectionMatrix * viewMatrix * vec4(positionWS, 1.0);
        } else {
          vec4 centerVS = viewMatrix * vec4(centerWS, 1.0);
          centerVS.xy += position.xy * uSize;
          gl_Position = projectionMatrix * centerVS;
        }
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uColor;
      uniform float uFlare;
      varying vec2 vUv;

      void main() {
        // 手続きスプライト: グロー + 十字フレア + リング
        vec2 p = vUv - 0.5;
        float d = length(p) * 2.0;
        float glow = pow(max(1.0 - d, 0.0), 2.5);
        float cross1 = pow(max(1.0 - abs(p.x) * 8.0, 0.0), 2.0)
                     * pow(max(1.0 - abs(p.y) * 1.5, 0.0), 2.0);
        float cross2 = pow(max(1.0 - abs(p.y) * 8.0, 0.0), 2.0)
                     * pow(max(1.0 - abs(p.x) * 1.5, 0.0), 2.0);
        float ring = pow(max(1.0 - abs(d - 0.7) * 6.0, 0.0), 2.0) * 0.4;
        float a = glow + (cross1 + cross2) * uFlare + ring;
        gl_FragColor = vec4(uColor * 1.5, clamp(a, 0.0, 1.0));
      }
    `,
    uniforms: {
      uColor: { value: [1.0, 0.85, 0.5] },
      uSize: { value: 1 },
      uCylindrical: { value: 0 },
      uFlare: { value: 1 },
    },
    params: [
      { key: "uColor", label: "Color", type: "color", default: "#ffd980" },
      { key: "uSize", label: "Size", type: "range", min: 0.2, max: 3, step: 0.05, default: 1 },
      { key: "uCylindrical", label: "Y-Axis Only", type: "range", min: 0, max: 1, step: 1, default: 0 },
      { key: "uFlare", label: "Flare", type: "range", min: 0, max: 2, step: 0.05, default: 1 },
    ],
  },
};
