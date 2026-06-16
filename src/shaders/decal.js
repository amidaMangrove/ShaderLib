// Decal — 壁や地面にあとから貼り付けるメッシュデカール
export default {
  id: "decal",
  name: "Decal (Mesh)",
  category: "Utility",
  description:
    "サーフェスの少し上に浮かせた薄いメッシュ（板）に貼り、アルファブレンドで重ねるメッシュデカール。弾痕・血痕・汚れ・足跡・魔法陣・ステッカー・壁面サインに。Depth Offset（ポリゴンオフセット）でZ-fightingを防ぐ。ノーマル／ラフネスをライティングに反映できる。プレビューは手続きの魔法陣デカールを環境シーンの上に重ねている。URP Decal Projector を使う版のセットアップ手順はコード冒頭コメントとREADMEを参照。",
  unityFiles: [
    {
      fileName: "ShaderLib_DecalMesh.shader",
      source: `// === メッシュデカール ===
// 使い方: 貼りたい面のすぐ上（0.5〜2cm程度）に薄いQuad/板を置いてこのマテリアルを適用。
//
// === URP Decal Projector を使う版 ===
// 1. URP Renderer Data → Add Renderer Feature → "Decal" を追加（Technique: Automatic）
// 2. Material を作成し Shader を "Shader Graphs/Decal"（URP同梱）に設定、
//    Base Map / Normal Map / Mask Map を割り当て
// 3. GameObject → Rendering → URP Decal Projector を作成し、その Material を設定
// 4. Projector を壁・地面へ向けて配置（ボックスの範囲に投影される）
//    ※ 完全な自作HLSLでProjector対応する場合は DBuffer/DecalGBuffer パスが必要で
//      バージョン依存が大きいため、Projector運用はこの同梱シェーダーを使う
Shader "ShaderLib/DecalMesh"
{
    Properties
    {
        _BaseMap ("Decal Albedo (with Alpha)", 2D) = "white" {}
        _BaseColor ("Tint", Color) = (1, 1, 1, 1)
        _BumpMap ("Normal Map", 2D) = "bump" {}
        _NormalScale ("Normal Scale", Range(0, 2)) = 1
        _Smoothness ("Smoothness", Range(0, 1)) = 0.4
        _DepthOffset ("Depth Offset (Z-fight)", Range(0, 4)) = 1
        _AlphaClip ("Alpha Clip", Range(0, 1)) = 0.02
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Transparent"
            "Queue" = "Transparent"
            "RenderPipeline" = "UniversalPipeline"
        }

        Pass
        {
            Name "DecalMesh"
            Tags { "LightMode" = "UniversalForward" }

            Blend SrcAlpha OneMinusSrcAlpha
            ZWrite Off
            ZTest LEqual
            // ポリゴンオフセットで下地とのZ-fightingを防ぐ（手前へ寄せる）
            Offset [_DepthOffset], [_DepthOffset]

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
                float4 tangentOS  : TANGENT;
                float2 uv         : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float2 uv          : TEXCOORD0;
                float3 normalWS    : TEXCOORD1;
                float3 tangentWS   : TEXCOORD2;
                float3 bitangentWS : TEXCOORD3;
                float3 positionWS  : TEXCOORD4;
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);
            TEXTURE2D(_BumpMap);
            SAMPLER(sampler_BumpMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4  _BaseColor;
                half   _NormalScale;
                half   _Smoothness;
                half   _DepthOffset;
                half   _AlphaClip;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                VertexNormalInputs normInputs = GetVertexNormalInputs(IN.normalOS, IN.tangentOS);
                OUT.positionHCS = posInputs.positionCS;
                OUT.positionWS  = posInputs.positionWS;
                OUT.normalWS    = normInputs.normalWS;
                OUT.tangentWS   = normInputs.tangentWS;
                OUT.bitangentWS = normInputs.bitangentWS;
                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                half4 decal = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv) * _BaseColor;
                clip(decal.a - _AlphaClip);

                // ノーマルマップをワールド空間へ
                half3 nTS = UnpackNormalScale(
                    SAMPLE_TEXTURE2D(_BumpMap, sampler_BumpMap, IN.uv), _NormalScale);
                float3x3 tbn = float3x3(normalize(IN.tangentWS),
                                        normalize(IN.bitangentWS),
                                        normalize(IN.normalWS));
                float3 normalWS = normalize(mul(nTS, tbn));

                // ランバート + ブリン・フォン（ラフネス＝1-Smoothnessを反映）
                float3 viewDirWS = normalize(GetWorldSpaceViewDir(IN.positionWS));
                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));
                float3 halfDir = normalize(mainLight.direction + viewDirWS);
                half shininess = exp2(10.0 * _Smoothness + 1.0);
                half spec = pow(saturate(dot(normalWS, halfDir)), shininess) * _Smoothness;

                half3 color = decal.rgb * (mainLight.color * NdotL + SampleSH(normalWS))
                            + mainLight.color * spec;

                return half4(color, decal.a);
            }
            ENDHLSL
        }
    }
}
`,
    },
  ],
  preview: {
    autoRotate: false,
    defaultMesh: "quad",
    meshScale: 1.4,
    environment: true,
    material: { transparent: true },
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
      uniform vec3 uColor;
      uniform float uRings;
      uniform float uRuneCount;
      uniform float uTime;
      uniform float uSpin;
      varying vec2 vUv;

      float hash11(float n) { return fract(sin(n * 127.1) * 43758.5453); }

      void main() {
        // 手続きの魔法陣デカール（Unityではデカールテクスチャに相当）
        vec2 p = vUv - 0.5;
        float r = length(p) * 2.0;
        float a = atan(p.y, p.x) + uTime * uSpin;

        float alpha = 0.0;
        // 外周リング
        alpha += smoothstep(0.02, 0.0, abs(r - 0.92));
        alpha += smoothstep(0.02, 0.0, abs(r - 0.82));
        // 内周リング群
        for (float i = 0.0; i < 4.0; i++) {
          if (i >= uRings) break;
          float rr = 0.25 + i * 0.13;
          alpha += smoothstep(0.012, 0.0, abs(r - rr)) * 0.8;
        }
        // 放射ティック
        float ticks = abs(fract(a / 6.28318 * 36.0) - 0.5) * 2.0;
        alpha += smoothstep(0.15, 0.0, ticks) * smoothstep(0.86, 0.84, r)
               * step(0.78, r);
        // ルーン（外周にダッシュ）
        float seg = floor(a / 6.28318 * uRuneCount);
        float rune = step(0.4, hash11(seg)) * smoothstep(0.04, 0.0, abs(r - 0.7));
        float dash = step(0.5, fract(a / 6.28318 * uRuneCount * 5.0));
        alpha += rune * dash * 0.9;

        alpha = clamp(alpha, 0.0, 1.0) * smoothstep(1.0, 0.95, r);

        vec3 color = pow(uColor, vec3(1.0 / 2.2)) * 1.4;
        gl_FragColor = vec4(color, alpha);
      }
    `,
    uniforms: {
      uColor: { value: [0.4, 0.85, 1.0] },
      uRings: { value: 3 },
      uRuneCount: { value: 12 },
      uSpin: { value: 0.2 },
      uTime: { value: 0 },
    },
    params: [
      { key: "uColor", label: "Decal Color", type: "color", default: "#66d9ff" },
      { key: "uRings", label: "Inner Rings", type: "range", min: 0, max: 4, step: 1, default: 3 },
      { key: "uRuneCount", label: "Rune Count", type: "range", min: 4, max: 24, step: 1, default: 12 },
      { key: "uSpin", label: "Spin", type: "range", min: 0, max: 2, step: 0.05, default: 0.2 },
    ],
  },
};
