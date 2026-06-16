// Texture Array / Atlas — 複数テクスチャを1マテリアルで効率的に扱う
export default {
  id: "textureArray",
  name: "Texture Array / Atlas",
  category: "Optimization",
  description:
    "Texture2DArray のスライス指定（またはアトラスUV）で、1マテリアル・1ドローコールのまま見た目を切り替えるシェーダー。タイルマップ・建物バリエーション・大量オブジェクトのGPU Instancingと相性が良い（インデックスをper-instanceにすれば個体ごとに別タイル）。Tiling/Offset対応。プレビューは2x2アトラス（レンガ・金属・木・タイル）をIndexで選択。最適化の詳細はREADME参照。",
  unityFiles: [
    {
      fileName: "ShaderLib_TextureArray.shader",
      source: `// Texture2DArray の作り方:
//   複数テクスチャを選択 → 右クリック → Create → ... ではなく、
//   スクリプトかImporter、または「Sprite Atlas」/手動Texture2DArrayアセットで作成。
//   インスタンスごとに別スライスを出すなら _SliceIndex を per-instance 化する
//   （GPU Instancing Color Variation の手法と組み合わせる）。
Shader "ShaderLib/TextureArray"
{
    Properties
    {
        _BaseArray ("Base Texture Array", 2DArray) = "" {}
        _SliceIndex ("Slice Index", Float) = 0
        _BaseColor ("Tint", Color) = (1, 1, 1, 1)
        _Tiling ("Tiling", Vector) = (1, 1, 0, 0)
        _Offset ("Offset", Vector) = (0, 0, 0, 0)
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
            Name "TextureArray"
            Tags { "LightMode" = "UniversalForward" }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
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

            TEXTURE2D_ARRAY(_BaseArray);
            SAMPLER(sampler_BaseArray);

            // インスタンスごとにスライスを変えられるようInstanced Propに
            UNITY_INSTANCING_BUFFER_START(Props)
                UNITY_DEFINE_INSTANCED_PROP(float, _SliceIndex)
            UNITY_INSTANCING_BUFFER_END(Props)

            CBUFFER_START(UnityPerMaterial)
                half4  _BaseColor;
                float4 _Tiling;
                float4 _Offset;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                UNITY_SETUP_INSTANCE_ID(IN);
                UNITY_TRANSFER_INSTANCE_ID(IN, OUT);
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                OUT.uv = IN.uv * _Tiling.xy + _Offset.xy;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(IN);
                float slice = UNITY_ACCESS_INSTANCED_PROP(Props, _SliceIndex);

                half4 albedo = SAMPLE_TEXTURE2D_ARRAY(_BaseArray, sampler_BaseArray,
                                                      IN.uv, slice) * _BaseColor;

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
    autoRotate: true,
    defaultMesh: "box",
    vertex: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalWS;
      void main() {
        vUv = uv;
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform float uIndex;
      uniform vec2 uTiling;
      uniform vec2 uOffset;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec2 vUv;
      varying vec3 vNormalWS;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      // 4スライス分の手続きテクスチャ（Unityでは Texture2DArray のスライス）
      vec3 slice0(vec2 uv) { // レンガ
        vec2 b = uv * vec2(4.0, 8.0);
        b.x += step(1.0, mod(floor(b.y), 2.0)) * 0.5;
        vec2 f = fract(b);
        float mortar = step(0.06, f.x) * step(0.06, f.y) * step(f.x, 0.94) * step(f.y, 0.94);
        vec3 brick = mix(vec3(0.5, 0.2, 0.15), vec3(0.6, 0.28, 0.2),
                         hash21(floor(b)));
        return mix(vec3(0.7), brick, mortar);
      }
      vec3 slice1(vec2 uv) { // 金属（ヘアライン）
        float l = 0.55 + 0.2 * sin(uv.x * 120.0) * 0.5;
        l += (hash21(floor(uv * vec2(200.0, 4.0))) - 0.5) * 0.1;
        return vec3(l) * vec3(0.85, 0.88, 0.95);
      }
      vec3 slice2(vec2 uv) { // 木目
        float rings = sin(uv.y * 30.0 + sin(uv.x * 8.0) * 2.0
                          + hash21(floor(uv * 4.0)) * 3.0);
        return mix(vec3(0.45, 0.3, 0.16), vec3(0.6, 0.42, 0.24), rings * 0.5 + 0.5);
      }
      vec3 slice3(vec2 uv) { // タイル
        vec2 f = fract(uv * 5.0);
        float grout = step(0.08, f.x) * step(0.08, f.y) * step(f.x, 0.92) * step(f.y, 0.92);
        vec3 tile = mix(vec3(0.2, 0.5, 0.6), vec3(0.3, 0.65, 0.7),
                        hash21(floor(uv * 5.0)));
        return mix(vec3(0.85), tile, grout);
      }

      void main() {
        vec2 uv = vUv * uTiling + uOffset;
        float idx = floor(uIndex + 0.5);
        vec3 albedo =
            idx < 0.5 ? slice0(uv) :
            idx < 1.5 ? slice1(uv) :
            idx < 2.5 ? slice2(uv) : slice3(uv);

        vec3 N = normalize(vNormalWS);
        float NdotL = max(dot(N, normalize(uLightDir)), 0.0);
        vec3 color = albedo * (uLightColor * NdotL + uAmbientColor * 3.0);
        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uIndex: { value: 0 },
      uTiling: { value: [1, 1] },
      uOffset: { value: [0, 0] },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uIndex", label: "Slice Index", type: "range", min: 0, max: 3, step: 1, default: 0 },
    ],
  },
};
