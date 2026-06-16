// GPU Instancing Color Variation — 同一マテリアルで個体ごとに色を変える
export default {
  id: "gpuInstancing",
  name: "GPU Instancing Variation",
  category: "Optimization",
  description:
    "UNITY_INSTANCING_BUFFER で個体ごとの色・発光・乱数値を持たせ、1マテリアルのままドローコールをまとめつつ見た目に個体差を出すシェーダー。大量の草・石・観客・色違いの敵・アイテム群・建物の窓に。同梱のC#（ShaderLibInstanceVariation.cs）が MaterialPropertyBlock で各インスタンスに値を流し込む。プレビューは49個のインスタンスが個体ごとに別色＋発光で脈動する。",
  unityFiles: [
    {
      fileName: "ShaderLib_GPUInstancing.shader",
      source: `// ShaderLibInstanceVariation.cs と併用（MaterialPropertyBlockで個体値を設定）
// マテリアルの Inspector で "Enable GPU Instancing" にチェックを入れること。
Shader "ShaderLib/GPUInstancing"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _Color ("Color", Color) = (1, 1, 1, 1)
        [HDR] _EmissionColor ("Emission Color", Color) = (0, 0, 0, 1)
        _RandomValue ("Random Value", Range(0, 1)) = 0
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
            Name "ForwardLit"
            Tags { "LightMode" = "UniversalForward" }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_instancing

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
                float2 uv         : TEXCOORD0;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float2 uv          : TEXCOORD0;
                float3 normalWS    : TEXCOORD1;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
            CBUFFER_END

            // 個体ごとに変わるプロパティ（インスタンシングバッファ）
            UNITY_INSTANCING_BUFFER_START(Props)
                UNITY_DEFINE_INSTANCED_PROP(half4, _Color)
                UNITY_DEFINE_INSTANCED_PROP(half4, _EmissionColor)
                UNITY_DEFINE_INSTANCED_PROP(float, _RandomValue)
            UNITY_INSTANCING_BUFFER_END(Props)

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                UNITY_SETUP_INSTANCE_ID(IN);
                UNITY_TRANSFER_INSTANCE_ID(IN, OUT);
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(IN);
                half4 instColor = UNITY_ACCESS_INSTANCED_PROP(Props, _Color);
                half4 instEmis  = UNITY_ACCESS_INSTANCED_PROP(Props, _EmissionColor);
                float rand      = UNITY_ACCESS_INSTANCED_PROP(Props, _RandomValue);

                half4 albedo = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv) * instColor;

                float3 normalWS = normalize(IN.normalWS);
                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));
                half3 color = albedo.rgb * (mainLight.color * NdotL + SampleSH(normalWS));

                // 個体ごとの乱数で発光を脈動（位相をずらす）
                half pulse = 0.5 + 0.5 * sin(_Time.y * 2.0 + rand * 6.28318);
                color += instEmis.rgb * pulse;

                return half4(color, 1);
            }
            ENDHLSL
        }
    }
}
`,
    },
    {
      fileName: "ShaderLibInstanceVariation.cs",
      source: `using UnityEngine;

// 子オブジェクト（または指定したRenderer群）に MaterialPropertyBlock で
// 個体ごとの色・発光・乱数値を流し込む。1マテリアルのままバッチングが効く。
// 使い方: 同じマテリアル（GPU Instancing 有効）の Renderer を子に持つ親へアタッチ。
public class ShaderLibInstanceVariation : MonoBehaviour
{
    [SerializeField] private Gradient colorVariation;
    [SerializeField] private float emissionIntensity = 1.5f;
    [SerializeField] private bool includeInactive = false;

    private static readonly int ColorID = Shader.PropertyToID("_Color");
    private static readonly int EmissionID = Shader.PropertyToID("_EmissionColor");
    private static readonly int RandomID = Shader.PropertyToID("_RandomValue");

    private void Start()
    {
        var renderers = GetComponentsInChildren<Renderer>(includeInactive);
        var block = new MaterialPropertyBlock();

        foreach (var renderer in renderers)
        {
            float t = Random.value;
            Color c = colorVariation != null ? colorVariation.Evaluate(t)
                                             : Color.HSVToRGB(t, 0.6f, 0.9f);

            renderer.GetPropertyBlock(block);
            block.SetColor(ColorID, c);
            block.SetColor(EmissionID, c * emissionIntensity);
            block.SetFloat(RandomID, t);
            renderer.SetPropertyBlock(block);
        }
    }
}
`,
    },
  ],
  preview: {
    instanceField: true,
    autoRotate: true,
    vertex: /* glsl */ `
      attribute vec3 iColor;
      attribute float iRandom;
      varying vec3 vNormalWS;
      varying vec3 vColor;
      varying float vRandom;
      void main() {
        vColor = iColor;
        vRandom = iRandom;
        // instanceMatrix はThree.jsがInstancedMesh向けに自動定義
        vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vNormalWS = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragment: /* glsl */ `
      uniform float uEmission;
      uniform float uSaturation;
      uniform float uTime;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec3 vNormalWS;
      varying vec3 vColor;
      varying float vRandom;

      void main() {
        // 彩度コントロール（個体色を desaturate できるように）
        vec3 base = mix(vec3(dot(vColor, vec3(0.299, 0.587, 0.114))), vColor, uSaturation);

        vec3 N = normalize(vNormalWS);
        float NdotL = max(dot(N, normalize(uLightDir)), 0.0);
        vec3 color = base * (uLightColor * NdotL + uAmbientColor * 3.0);

        // 個体ごとに位相のずれた発光の脈動
        float pulse = 0.5 + 0.5 * sin(uTime * 2.0 + vRandom * 6.28318);
        color += base * uEmission * pulse;

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uEmission: { value: 0.5 },
      uSaturation: { value: 1 },
      uTime: { value: 0 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uEmission", label: "Emission", type: "range", min: 0, max: 2, step: 0.05, default: 0.5 },
      { key: "uSaturation", label: "Saturation", type: "range", min: 0, max: 1.5, step: 0.05, default: 1 },
    ],
  },
};
