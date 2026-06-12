// Fur — シェル法（マルチレイヤー押し出し＋アルファ抜き）のファー
export default {
  id: "fur",
  name: "Fur (Shell)",
  category: "Stylized",
  description:
    "メッシュを法線方向に何層も押し出し、外側ほど毛を間引くシェル法ファー。重力による毛の垂れ、根元→毛先のカラーグラデーション、密度・長さ調整に対応。Unityは同梱C#スクリプトがシェルを子オブジェクトとして複製し _ShellIndex を割り当てる。シェル数がそのまま描画コストになる（Quest目安: 8〜16層）。",
  unityFiles: [
    {
      fileName: "ShaderLib_Fur.shader",
      source: `// ShaderLibFurRenderer.cs と併用（シェル複製と _ShellIndex 設定を行う）
Shader "ShaderLib/Fur"
{
    Properties
    {
        _RootColor ("Root Color", Color) = (0.25, 0.15, 0.08, 1)
        _TipColor ("Tip Color", Color) = (0.65, 0.45, 0.25, 1)
        _FurLength ("Fur Length", Range(0, 0.3)) = 0.08
        _Density ("Density", Range(10, 300)) = 120
        _Thickness ("Strand Thickness", Range(0.1, 1)) = 0.6
        _Gravity ("Gravity", Range(0, 1)) = 0.2
        _ShellIndex ("Shell Index (set by script)", Range(0, 1)) = 0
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
            Name "FurShell"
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
                float2 uv         : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float2 uv          : TEXCOORD0;
                float3 normalWS    : TEXCOORD1;
            };

            CBUFFER_START(UnityPerMaterial)
                half4 _RootColor;
                half4 _TipColor;
                half  _FurLength;
                half  _Density;
                half  _Thickness;
                half  _Gravity;
                half  _ShellIndex;
            CBUFFER_END

            float Hash21(float2 p)
            {
                p = frac(p * float2(123.34, 456.21));
                p += dot(p, p + 45.32);
                return frac(p.x * p.y);
            }

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                // 法線方向にシェルを押し出し、重力で垂らす
                float3 positionWS = TransformObjectToWorld(IN.positionOS.xyz);
                float3 normalWS = TransformObjectToWorldNormal(IN.normalOS);
                positionWS += normalWS * _FurLength * _ShellIndex;
                positionWS.y -= _Gravity * _FurLength * _ShellIndex * _ShellIndex;

                OUT.positionHCS = TransformWorldToHClip(positionWS);
                OUT.normalWS = normalWS;
                OUT.uv = IN.uv;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                // 毛のストランド: セルごとの乱数で長さが変わり、外側ほど細くなる
                if (_ShellIndex > 0.001)
                {
                    float2 cell = IN.uv * _Density;
                    float rand = Hash21(floor(cell));
                    float2 local = frac(cell) * 2.0 - 1.0;
                    float radius = _Thickness * (rand - _ShellIndex);
                    clip(radius - length(local) * 0.5);
                }

                float3 normalWS = normalize(IN.normalWS);
                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));

                // 根元ほど暗く（疑似AO）
                half3 albedo = lerp(_RootColor.rgb, _TipColor.rgb, _ShellIndex);
                albedo *= lerp(0.5, 1.0, _ShellIndex);

                half3 color = albedo * (mainLight.color * NdotL + SampleSH(normalWS));
                return half4(color, 1);
            }
            ENDHLSL
        }
    }
}
`,
    },
    {
      fileName: "ShaderLibFurRenderer.cs",
      source: `using UnityEngine;

// シェル法ファーのレンダラー。MeshFilter + MeshRenderer のあるオブジェクトに
// アタッチし、ShaderLib/Fur のマテリアルを設定すると、起動時にシェルを
// 子オブジェクトとして複製して _ShellIndex を割り当てる。
[RequireComponent(typeof(MeshFilter), typeof(MeshRenderer))]
public class ShaderLibFurRenderer : MonoBehaviour
{
    [SerializeField] private Material furMaterial;
    [SerializeField, Range(4, 64)] private int shellCount = 24;

    private void Start()
    {
        var meshFilter = GetComponent<MeshFilter>();
        var baseRenderer = GetComponent<MeshRenderer>();
        baseRenderer.sharedMaterial = furMaterial; // シェル0 = 地肌

        for (int i = 1; i < shellCount; i++)
        {
            var shell = new GameObject($"FurShell_{i}");
            shell.transform.SetParent(transform, false);

            var filter = shell.AddComponent<MeshFilter>();
            filter.sharedMesh = meshFilter.sharedMesh;

            var renderer = shell.AddComponent<MeshRenderer>();
            renderer.sharedMaterial = furMaterial;
            renderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;

            var block = new MaterialPropertyBlock();
            block.SetFloat("_ShellIndex", i / (float)(shellCount - 1));
            renderer.SetPropertyBlock(block);
        }
    }
}
`,
    },
  ],
  preview: {
    shells: 24,
    vertex: /* glsl */ `
      attribute float shellIndex;
      uniform float uFurLength;
      uniform float uGravity;
      varying vec2 vUv;
      varying vec3 vNormalWS;
      varying float vShell;
      void main() {
        vUv = uv;
        vShell = shellIndex;
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        vec3 positionWS = (modelMatrix * vec4(position, 1.0)).xyz;
        positionWS += vNormalWS * uFurLength * shellIndex;
        positionWS.y -= uGravity * uFurLength * shellIndex * shellIndex;
        gl_Position = projectionMatrix * viewMatrix * vec4(positionWS, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uRootColor;
      uniform vec3 uTipColor;
      uniform float uDensity;
      uniform float uThickness;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec2 vUv;
      varying vec3 vNormalWS;
      varying float vShell;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        if (vShell > 0.001) {
          vec2 cell = vUv * uDensity;
          float rand = hash21(floor(cell));
          vec2 local = fract(cell) * 2.0 - 1.0;
          float radius = uThickness * (rand - vShell);
          if (length(local) * 0.5 > radius) discard;
        }

        vec3 N = normalize(vNormalWS);
        float NdotL = max(dot(N, normalize(uLightDir)), 0.0);
        vec3 albedo = mix(uRootColor, uTipColor, vShell);
        albedo *= mix(0.5, 1.0, vShell);
        vec3 color = albedo * (uLightColor * NdotL + uAmbientColor * 3.0);
        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uRootColor: { value: [0.25, 0.15, 0.08] },
      uTipColor: { value: [0.65, 0.45, 0.25] },
      uFurLength: { value: 0.18 },
      uDensity: { value: 120 },
      uThickness: { value: 0.6 },
      uGravity: { value: 0.2 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uRootColor", label: "Root Color", type: "color", default: "#402613" },
      { key: "uTipColor", label: "Tip Color", type: "color", default: "#a67340" },
      { key: "uFurLength", label: "Fur Length", type: "range", min: 0, max: 0.5, step: 0.005, default: 0.18 },
      { key: "uDensity", label: "Density", type: "range", min: 10, max: 300, step: 5, default: 120 },
      { key: "uThickness", label: "Thickness", type: "range", min: 0.1, max: 1, step: 0.01, default: 0.6 },
      { key: "uGravity", label: "Gravity", type: "range", min: 0, max: 1, step: 0.01, default: 0.2 },
    ],
  },
};
