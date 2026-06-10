// MatCap — ビュー空間法線でMatCapテクスチャを参照する軽量ライティング
export default {
  id: "matcap",
  name: "MatCap",
  category: "Stylized",
  description:
    "ビュー空間法線のXYでMatCapテクスチャをサンプリングし、ライト計算なしで質感を出す超軽量シェーダー。金属・アニメ調素材・モバイル/Quest向けに最適。プレビューはMatCapテクスチャの代わりに手続き生成のスタジオ風球面ライティングを使用。",
  unityFiles: [
    {
      fileName: "ShaderLib_MatCap.shader",
      source: `Shader "ShaderLib/MatCap"
{
    Properties
    {
        _MatCap ("MatCap Texture", 2D) = "grey" {}
        _BaseMap ("Base Map (Tint Mask)", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (1, 1, 1, 1)
        [HDR] _RimColor ("Rim Color", Color) = (0, 0, 0, 1)
        _RimPower ("Rim Power", Range(0.5, 8)) = 3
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
            Name "MatCap"

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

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

            TEXTURE2D(_MatCap);
            SAMPLER(sampler_MatCap);
            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4  _BaseColor;
                half4  _RimColor;
                half   _RimPower;
            CBUFFER_END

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
                float3 normalWS = normalize(IN.normalWS);

                // ビュー空間法線のXY → MatCap UV（ライト計算は不要）
                float3 normalVS = TransformWorldToViewDir(normalWS, true);
                float2 matcapUV = normalVS.xy * 0.5 + 0.5;

                half3 matcap = SAMPLE_TEXTURE2D(_MatCap, sampler_MatCap, matcapUV).rgb;
                half4 baseTex = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv);

                half3 color = matcap * baseTex.rgb * _BaseColor.rgb;

                // オプションのリム
                float3 viewDirWS = normalize(GetWorldSpaceViewDir(IN.positionWS));
                half rim = pow(1.0 - saturate(dot(normalWS, viewDirWS)), _RimPower);
                color += _RimColor.rgb * rim;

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
      uniform vec3 uColorLight;
      uniform vec3 uColorDark;
      uniform float uShine;
      uniform vec3 uRimColor;
      uniform float uRimPower;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;

      void main() {
        vec3 N = normalize(vNormalWS);
        vec3 V = normalize(cameraPosition - vPositionWS);

        // ビュー空間法線（UnityではこのXYでMatCapテクスチャを参照）
        vec3 Nvs = normalize((viewMatrix * vec4(N, 0.0)).xyz);
        vec2 m = Nvs.xy;

        // 手続き生成のスタジオ風MatCap（上下グラデ＋2つのハイライト）
        vec3 base = mix(uColorDark, uColorLight, m.y * 0.5 + 0.5);
        float spot1 = pow(max(0.0, 1.0 - length(m - vec2(0.35, 0.4)) * 1.6), 3.0);
        float spot2 = pow(max(0.0, 1.0 - length(m + vec2(0.4, 0.3)) * 2.0), 4.0) * 0.3;
        vec3 color = base + vec3(spot1 + spot2) * uShine;

        float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), uRimPower);
        color += uRimColor * rim;

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uColorLight: { value: [0.9, 0.85, 0.8] },
      uColorDark: { value: [0.1, 0.1, 0.15] },
      uShine: { value: 1.0 },
      uRimColor: { value: [0.0, 0.0, 0.0] },
      uRimPower: { value: 3.0 },
    },
    params: [
      { key: "uColorLight", label: "Light Color", type: "color", default: "#f2e6d8" },
      { key: "uColorDark", label: "Dark Color", type: "color", default: "#1a1a28" },
      { key: "uShine", label: "Shine", type: "range", min: 0, max: 3, step: 0.05, default: 1 },
      { key: "uRimColor", label: "Rim Color", type: "color", default: "#000000" },
      { key: "uRimPower", label: "Rim Power", type: "range", min: 0.5, max: 8, step: 0.1, default: 3 },
    ],
  },
};
