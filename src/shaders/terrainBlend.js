// Terrain Blend / Object Blend — オブジェクトと地面の境界をなじませる
export default {
  id: "terrainBlend",
  name: "Terrain / Object Blend",
  category: "Environment",
  description:
    "シーン深度との交差（Depth Fade）とワールドY＋ノイズマスクで、オブジェクトの接地部分を地面色へなじませるシェーダー。岩・建物の足元・草・雪・水際の「置いただけ感」を消す。Blend Heightで馴染ませる高さ、Noiseで境界の不規則さを調整。URP Assetの「Depth Texture」が必要。プレビューは球が床に半分埋まり、接地部が床色へ溶ける。",
  unityFiles: [
    {
      fileName: "ShaderLib_TerrainBlend.shader",
      source: `// 注意: URP Asset の「Depth Texture」を有効にしてください
Shader "ShaderLib/TerrainBlend"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (0.55, 0.5, 0.45, 1)
        _GroundColor ("Ground Color", Color) = (0.3, 0.32, 0.28, 1)
        _BlendHeight ("Blend Height", Range(0, 2)) = 0.6
        _GroundY ("Ground World Y", Float) = 0
        _ContactFade ("Contact Depth Fade", Range(0.01, 2)) = 0.3
        _NoiseScale ("Noise Scale", Range(1, 20)) = 6
        _NoiseAmount ("Noise Amount", Range(0, 1)) = 0.5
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
            Name "TerrainBlend"
            Tags { "LightMode" = "UniversalForward" }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"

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

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4  _BaseColor;
                half4  _GroundColor;
                half   _BlendHeight;
                float  _GroundY;
                half   _ContactFade;
                half   _NoiseScale;
                half   _NoiseAmount;
            CBUFFER_END

            float Hash21(float2 p)
            {
                p = frac(p * float2(123.34, 456.21));
                p += dot(p, p + 45.32);
                return frac(p.x * p.y);
            }

            float ValueNoise(float2 p)
            {
                float2 i = floor(p);
                float2 f = frac(p);
                f = f * f * (3.0 - 2.0 * f);
                return lerp(lerp(Hash21(i), Hash21(i + float2(1, 0)), f.x),
                            lerp(Hash21(i + float2(0, 1)), Hash21(i + float2(1, 1)), f.x),
                            f.y);
            }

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
                half4 albedo = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv) * _BaseColor;
                float3 normalWS = normalize(IN.normalWS);

                // ワールドYベースの接地ブレンド（下ほど地面色）
                float heightT = saturate((IN.positionWS.y - _GroundY) / max(_BlendHeight, 0.001));

                // 深度ベースの接地フェード（地面との交差が近いほど馴染ませる）
                float2 screenUV = IN.positionHCS.xy / _ScaledScreenParams.xy;
                float sceneDepth = LinearEyeDepth(SampleSceneDepth(screenUV), _ZBufferParams);
                float contact = 1.0 - saturate((sceneDepth - IN.positionHCS.w) / _ContactFade);

                // ノイズで境界をギザつかせる
                float noise = (ValueNoise(IN.uv * _NoiseScale) - 0.5) * _NoiseAmount;
                float blend = saturate(max(1.0 - heightT, contact) + noise);

                half3 base = lerp(albedo.rgb, _GroundColor.rgb, blend);

                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));
                half3 color = base * (mainLight.color * NdotL + SampleSH(normalWS));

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
    meshY: -0.1,
    environment: true,
    vertex: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vPositionWS = worldPos.xyz;
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    // プレビューはワールドY＋ノイズの接地ブレンドで近似（Depth FadeはUnity側で実装）
    fragment: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uGroundColor;
      uniform float uBlendHeight;
      uniform float uGroundY;
      uniform float uNoiseScale;
      uniform float uNoiseAmount;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec2 vUv;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;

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

      void main() {
        vec3 N = normalize(vNormalWS);

        // 下ほど地面色へ。境界はノイズでギザつかせる
        float edge = 1.0 - clamp((vPositionWS.y - uGroundY) / max(uBlendHeight, 0.001), 0.0, 1.0);
        float noise = (valueNoise(vUv * uNoiseScale) - 0.5) * uNoiseAmount;
        float blend = smoothstep(0.4, 0.6, edge + noise);

        vec3 base = mix(uBaseColor, uGroundColor, blend);
        float NdotL = max(dot(N, normalize(uLightDir)), 0.0);
        vec3 color = base * (uLightColor * NdotL + uAmbientColor * 3.0);

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uBaseColor: { value: [0.62, 0.56, 0.48] },
      uGroundColor: { value: [0.2, 0.21, 0.18] },
      uBlendHeight: { value: 0.7 },
      uGroundY: { value: -1.15 },
      uNoiseScale: { value: 6 },
      uNoiseAmount: { value: 0.45 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uBaseColor", label: "Base Color", type: "color", default: "#9e8f7a" },
      { key: "uGroundColor", label: "Ground Color", type: "color", default: "#33352e" },
      { key: "uBlendHeight", label: "Blend Height", type: "range", min: 0.1, max: 2, step: 0.02, default: 0.7 },
      { key: "uNoiseScale", label: "Noise Scale", type: "range", min: 1, max: 20, step: 0.5, default: 6 },
      { key: "uNoiseAmount", label: "Noise Amount", type: "range", min: 0, max: 1, step: 0.01, default: 0.45 },
    ],
  },
};
