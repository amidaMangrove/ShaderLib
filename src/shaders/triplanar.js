// Triplanar Mapping — UVに依存せずワールド座標から3軸投影
export default {
  id: "triplanar",
  name: "Triplanar Mapping",
  category: "Environment",
  description:
    "ワールド座標のXYZ三方向からテクスチャを投影し、ワールド法線の向きでブレンドするUV不要のマッピング。岩・地形・UVが不完全なモデルに。Blend Sharpnessで境界の硬さを調整。Unity版は_BaseMapを3回サンプリング（プレビューは手続きチェッカー）。",
  unityFiles: [
    {
      fileName: "ShaderLib_Triplanar.shader",
      source: `Shader "ShaderLib/Triplanar"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (1, 1, 1, 1)
        _Tiling ("World Tiling", Range(0.1, 10)) = 1
        _BlendSharpness ("Blend Sharpness", Range(1, 16)) = 4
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
            Name "Triplanar"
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
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float3 normalWS    : TEXCOORD0;
                float3 positionWS  : TEXCOORD1;
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4  _BaseColor;
                half   _Tiling;
                half   _BlendSharpness;
            CBUFFER_END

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
                float3 normalWS = normalize(IN.normalWS);
                float3 p = IN.positionWS * _Tiling;

                // 法線の向きで3方向の投影をブレンド
                half3 w = pow(abs(normalWS), _BlendSharpness);
                w /= (w.x + w.y + w.z);

                half3 cx = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, p.zy).rgb; // X投影
                half3 cy = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, p.xz).rgb; // Y投影
                half3 cz = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, p.xy).rgb; // Z投影
                half3 albedo = (cx * w.x + cy * w.y + cz * w.z) * _BaseColor.rgb;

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
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uTiling;
      uniform float uBlendSharpness;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;

      // 手続きチェッカー（Unityでは_BaseMapのサンプリング）
      vec3 checker(vec2 p) {
        float c = mod(floor(p.x) + floor(p.y), 2.0);
        return mix(uColorA, uColorB, c);
      }

      void main() {
        vec3 N = normalize(vNormalWS);
        vec3 p = vPositionWS * uTiling * 2.0;

        vec3 w = pow(abs(N), vec3(uBlendSharpness));
        w /= (w.x + w.y + w.z);

        vec3 albedo = checker(p.zy) * w.x + checker(p.xz) * w.y + checker(p.xy) * w.z;

        float NdotL = max(dot(N, normalize(uLightDir)), 0.0);
        vec3 color = albedo * (uLightColor * NdotL + uAmbientColor * 3.0);

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uColorA: { value: [0.45, 0.4, 0.35] },
      uColorB: { value: [0.8, 0.75, 0.65] },
      uTiling: { value: 1 },
      uBlendSharpness: { value: 4 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uColorA", label: "Color A", type: "color", default: "#b3a18c" },
      { key: "uColorB", label: "Color B", type: "color", default: "#e6dbc4" },
      { key: "uTiling", label: "World Tiling", type: "range", min: 0.1, max: 5, step: 0.1, default: 1 },
      { key: "uBlendSharpness", label: "Blend Sharpness", type: "range", min: 1, max: 16, step: 0.5, default: 4 },
    ],
  },
};
