// Dissolve — ノイズと閾値による消滅・出現表現（エッジ発光付き）
export default {
  id: "dissolve",
  name: "Dissolve",
  category: "Effect",
  description:
    "ノイズと閾値（Threshold）でオブジェクトを徐々に消滅・出現させるシェーダー。切断面のエッジはHDRカラーで発光する。ノイズはテクスチャ不要の手続き生成（fbm）なのでそのまま動作し、実プロジェクトではテクスチャサンプリングに置き換えても良い。影もディゾルブに追従する。",
  unityFiles: [
    {
      fileName: "ShaderLib_Dissolve.shader",
      source: `Shader "ShaderLib/Dissolve"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (1, 1, 1, 1)
        _Threshold ("Dissolve Threshold", Range(0, 1)) = 0.45
        _EdgeWidth ("Edge Width", Range(0, 0.2)) = 0.06
        [HDR] _EdgeColor ("Edge Color", Color) = (4, 1.5, 0.3, 1)
        _NoiseScale ("Noise Scale", Range(1, 20)) = 6
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Opaque"
            "RenderPipeline" = "UniversalPipeline"
            "Queue" = "AlphaTest"
        }

        HLSLINCLUDE
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

        CBUFFER_START(UnityPerMaterial)
            float4 _BaseMap_ST;
            half4  _BaseColor;
            half4  _EdgeColor;
            half   _Threshold;
            half   _EdgeWidth;
            half   _NoiseScale;
        CBUFFER_END

        // ---- 手続きノイズ（テクスチャ不要）----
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
            float a = Hash21(i);
            float b = Hash21(i + float2(1, 0));
            float c = Hash21(i + float2(0, 1));
            float d = Hash21(i + float2(1, 1));
            return lerp(lerp(a, b, f.x), lerp(c, d, f.x), f.y);
        }

        float Fbm(float2 p)
        {
            float v = 0.0;
            float amp = 0.5;
            for (int k = 0; k < 4; k++)
            {
                v += amp * ValueNoise(p);
                p *= 2.0;
                amp *= 0.5;
            }
            return v;
        }

        float DissolveNoise(float2 uv)
        {
            return Fbm(uv * _NoiseScale);
        }
        ENDHLSL

        Pass
        {
            Name "ForwardLit"
            Tags { "LightMode" = "UniversalForward" }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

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

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float noise = DissolveNoise(IN.uv);

                // 閾値未満のピクセルを破棄してディゾルブ
                clip(noise - _Threshold);

                half4 albedo = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv) * _BaseColor;

                // シンプルなライティング（ランバート + 環境光）
                float3 normalWS = normalize(IN.normalWS);
                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));
                half3 color = albedo.rgb * (mainLight.color * NdotL + SampleSH(normalWS));

                // 切断面に近いほど発光（Thresholdが0のときは発光なし）
                half edge = 1.0 - smoothstep(_Threshold, _Threshold + _EdgeWidth, noise);
                edge *= step(0.001, _Threshold);
                color += _EdgeColor.rgb * edge;

                return half4(color, 1);
            }
            ENDHLSL
        }

        // 影もディゾルブに追従させる
        Pass
        {
            Name "ShadowCaster"
            Tags { "LightMode" = "ShadowCaster" }

            ZWrite On
            ZTest LEqual
            ColorMask 0

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Shadows.hlsl"

            float3 _LightDirection;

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
            };

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                float3 positionWS = TransformObjectToWorld(IN.positionOS.xyz);
                float3 normalWS   = TransformObjectToWorldNormal(IN.normalOS);

                float4 positionHCS = TransformWorldToHClip(
                    ApplyShadowBias(positionWS, normalWS, _LightDirection));

                #if UNITY_REVERSED_Z
                    positionHCS.z = min(positionHCS.z, positionHCS.w * UNITY_NEAR_CLIP_VALUE);
                #else
                    positionHCS.z = max(positionHCS.z, positionHCS.w * UNITY_NEAR_CLIP_VALUE);
                #endif

                OUT.positionHCS = positionHCS;
                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                clip(DissolveNoise(IN.uv) - _Threshold);
                return 0;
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
      varying vec2 vUv;
      varying vec3 vNormalWS;

      void main() {
        vUv = uv;
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uEdgeColor;
      uniform float uThreshold;
      uniform float uEdgeWidth;
      uniform float uNoiseScale;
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

      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        for (int k = 0; k < 4; k++) {
          v += amp * valueNoise(p);
          p *= 2.0;
          amp *= 0.5;
        }
        return v;
      }

      void main() {
        float noise = fbm(vUv * uNoiseScale);
        if (noise < uThreshold) discard;

        vec3 N = normalize(vNormalWS);
        vec3 L = normalize(uLightDir);
        float NdotL = max(dot(N, L), 0.0);
        vec3 color = uBaseColor * (uLightColor * NdotL + uAmbientColor * 3.0);

        float edge = 1.0 - smoothstep(uThreshold, uThreshold + uEdgeWidth, noise);
        edge *= step(0.001, uThreshold);
        color += uEdgeColor * edge * 3.0;

        color = pow(color, vec3(1.0 / 2.2));
        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uBaseColor: { value: [0.35, 0.4, 0.5] },
      uEdgeColor: { value: [1.0, 0.45, 0.1] },
      uThreshold: { value: 0.45 },
      uEdgeWidth: { value: 0.06 },
      uNoiseScale: { value: 6.0 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uBaseColor", label: "Base Color", type: "color", default: "#9aa6b8" },
      { key: "uThreshold", label: "Threshold", type: "range", min: 0, max: 1, step: 0.005, default: 0.45 },
      { key: "uEdgeWidth", label: "Edge Width", type: "range", min: 0, max: 0.2, step: 0.005, default: 0.06 },
      { key: "uEdgeColor", label: "Edge Color", type: "color", default: "#ff7319" },
      { key: "uNoiseScale", label: "Noise Scale", type: "range", min: 1, max: 20, step: 0.5, default: 6 },
    ],
  },
};
