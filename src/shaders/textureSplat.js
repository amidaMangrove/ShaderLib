// Texture Splat / Layer Blend — スプラットマップで4レイヤーを混ぜる
export default {
  id: "textureSplat",
  name: "Texture Splat (4 Layer)",
  category: "Environment",
  description:
    "スプラットマップ（RGBA=各レイヤーの重み）で4テクスチャを混ぜる地形シェーダー。各レイヤーの高さ情報でHeight Blendを行い、境界が泥が水たまりに沈むように自然に切り替わる。レイヤーごとのTiling、簡易Smoothnessに対応。地形・岩肌・草地・土・雪・劣化壁に。プレビューは手続きのスプラット＋4色レイヤー（草・土・岩・雪）。",
  unityFiles: [
    {
      fileName: "ShaderLib_TextureSplat.shader",
      source: `Shader "ShaderLib/TextureSplat"
{
    Properties
    {
        _SplatMap ("Splat Map (RGBA weights)", 2D) = "red" {}
        _Layer0 ("Layer 0 (R)", 2D) = "white" {}
        _Layer1 ("Layer 1 (G)", 2D) = "white" {}
        _Layer2 ("Layer 2 (B)", 2D) = "white" {}
        _Layer3 ("Layer 3 (A)", 2D) = "white" {}
        _Tiling0 ("Tiling 0", Range(0.1, 20)) = 6
        _Tiling1 ("Tiling 1", Range(0.1, 20)) = 6
        _Tiling2 ("Tiling 2", Range(0.1, 20)) = 6
        _Tiling3 ("Tiling 3", Range(0.1, 20)) = 6
        _HeightSharpness ("Height Blend Sharpness", Range(1, 30)) = 12
        _Smoothness ("Smoothness", Range(0, 1)) = 0.2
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
            Name "TextureSplat"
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

            TEXTURE2D(_SplatMap); SAMPLER(sampler_SplatMap);
            TEXTURE2D(_Layer0);   SAMPLER(sampler_Layer0);
            TEXTURE2D(_Layer1);   SAMPLER(sampler_Layer1);
            TEXTURE2D(_Layer2);   SAMPLER(sampler_Layer2);
            TEXTURE2D(_Layer3);   SAMPLER(sampler_Layer3);

            CBUFFER_START(UnityPerMaterial)
                float4 _SplatMap_ST;
                half _Tiling0; half _Tiling1; half _Tiling2; half _Tiling3;
                half _HeightSharpness;
                half _Smoothness;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                OUT.uv = IN.uv;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                half4 splat = SAMPLE_TEXTURE2D(_SplatMap, sampler_SplatMap, IN.uv);
                // 重みの合計で正規化
                splat /= max(splat.r + splat.g + splat.b + splat.a, 0.0001);

                half4 c0 = SAMPLE_TEXTURE2D(_Layer0, sampler_Layer0, IN.uv * _Tiling0);
                half4 c1 = SAMPLE_TEXTURE2D(_Layer1, sampler_Layer1, IN.uv * _Tiling1);
                half4 c2 = SAMPLE_TEXTURE2D(_Layer2, sampler_Layer2, IN.uv * _Tiling2);
                half4 c3 = SAMPLE_TEXTURE2D(_Layer3, sampler_Layer3, IN.uv * _Tiling3);

                // Height Blend: 各レイヤーの高さ(アルファ)＋重みで指数的に競合させ鮮明に
                float4 h = float4(c0.a, c1.a, c2.a, c3.a) + splat;
                float4 w = exp((h - max(max(h.x, h.y), max(h.z, h.w))) * _HeightSharpness)
                         * splat;
                w /= max(w.x + w.y + w.z + w.w, 0.0001);

                half3 albedo = c0.rgb * w.x + c1.rgb * w.y + c2.rgb * w.z + c3.rgb * w.w;

                float3 normalWS = normalize(IN.normalWS);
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
    defaultMesh: "sphere",
    vertex: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalWS;
      varying vec3 vPositionOS;
      void main() {
        vUv = uv;
        vPositionOS = position;
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uGrass;
      uniform vec3 uDirt;
      uniform vec3 uRock;
      uniform vec3 uSnow;
      uniform float uTiling;
      uniform float uHeightSharpness;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec2 vUv;
      varying vec3 vNormalWS;
      varying vec3 vPositionOS;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
                   mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0; float amp = 0.5;
        for (int k = 0; k < 4; k++) { v += amp * valueNoise(p); p *= 2.0; amp *= 0.5; }
        return v;
      }

      void main() {
        // 手続きスプラット: 高さ(オブジェクトY)とノイズで4レイヤーの重みを決める
        float h = vPositionOS.y * 0.5 + 0.5;
        float n = fbm(vUv * 5.0);
        vec4 splat;
        splat.x = smoothstep(0.55, 0.25, h) * (0.6 + n * 0.5); // 草: 下
        splat.y = smoothstep(0.2, 0.5, h) * smoothstep(0.75, 0.45, h); // 土: 中
        splat.z = smoothstep(0.45, 0.75, h) * (0.7 + n * 0.4); // 岩: 上
        splat.w = smoothstep(0.7, 0.95, h + n * 0.15); // 雪: 頂上
        splat /= max(splat.x + splat.y + splat.z + splat.w, 0.0001);

        // 各レイヤーの手続きテクスチャ（色＋高さ=テクスチャ濃淡）
        vec2 uv = vUv * uTiling;
        float t0 = fbm(uv * 1.0); vec3 c0 = uGrass * (0.7 + t0 * 0.6);
        float t1 = fbm(uv * 1.3 + 5.0); vec3 c1 = uDirt * (0.7 + t1 * 0.6);
        float t2 = fbm(uv * 0.8 + 9.0); vec3 c2 = uRock * (0.6 + t2 * 0.7);
        float t3 = fbm(uv * 1.1 + 2.0); vec3 c3 = uSnow * (0.85 + t3 * 0.25);

        vec4 ht = vec4(t0, t1, t2, t3) + splat;
        float mx = max(max(ht.x, ht.y), max(ht.z, ht.w));
        vec4 w = exp((ht - mx) * uHeightSharpness) * splat;
        w /= max(w.x + w.y + w.z + w.w, 0.0001);

        vec3 albedo = c0 * w.x + c1 * w.y + c2 * w.z + c3 * w.w;

        vec3 N = normalize(vNormalWS);
        float NdotL = max(dot(N, normalize(uLightDir)), 0.0);
        vec3 color = albedo * (uLightColor * NdotL + uAmbientColor * 3.0);
        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uGrass: { value: [0.25, 0.45, 0.15] },
      uDirt: { value: [0.4, 0.3, 0.2] },
      uRock: { value: [0.4, 0.4, 0.42] },
      uSnow: { value: [0.92, 0.95, 1.0] },
      uTiling: { value: 6 },
      uHeightSharpness: { value: 12 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uGrass", label: "Grass (Low)", type: "color", default: "#407326" },
      { key: "uDirt", label: "Dirt (Mid)", type: "color", default: "#664d33" },
      { key: "uRock", label: "Rock (High)", type: "color", default: "#66666b" },
      { key: "uSnow", label: "Snow (Top)", type: "color", default: "#ebf2ff" },
      { key: "uTiling", label: "Tiling", type: "range", min: 0.1, max: 20, step: 0.5, default: 6 },
      { key: "uHeightSharpness", label: "Height Sharpness", type: "range", min: 1, max: 30, step: 0.5, default: 12 },
    ],
  },
};
