// Distortion — Camera Opaque Texture を使った背景歪み（屈折・熱気・水）
export default {
  id: "distortion",
  name: "Distortion",
  category: "Screen",
  description:
    "URPのCamera Opaque Texture（_CameraOpaqueTexture）をサンプリングし、ノイズでUVをずらして背景を歪ませるシェーダー。熱気・水・ガラス・衝撃波などに使える。ノイズは手続き生成（fbm）でノーマルマップに置き換え可能。使用にはURP Assetの「Opaque Texture」を有効にする必要がある。プレビューでは球越しの背景が歪む。",
  unityFiles: [
    {
      fileName: "ShaderLib_Distortion.shader",
      source: `// 注意: URP Asset の「Opaque Texture」を有効にしてください
Shader "ShaderLib/Distortion"
{
    Properties
    {
        _DistortionStrength ("Distortion Strength", Range(0, 0.2)) = 0.05
        _NoiseScale ("Noise Scale", Range(0.5, 20)) = 4
        _Speed ("Speed", Range(0, 5)) = 1
        _Tint ("Tint", Color) = (1, 1, 1, 1)
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Transparent"
            "Queue" = "Transparent"
            "RenderPipeline" = "UniversalPipeline"
        }

        // 不透明描画後に背景（Opaque Texture）を取り込んで上書きする
        ZWrite On

        Pass
        {
            Name "Distortion"

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareOpaqueTexture.hlsl"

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

            CBUFFER_START(UnityPerMaterial)
                half  _DistortionStrength;
                half  _NoiseScale;
                half  _Speed;
                half4 _Tint;
            CBUFFER_END

            // ---- 手続きノイズ（ノーマルマップに置き換え可）----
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

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.uv = IN.uv;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float2 screenUV = IN.positionHCS.xy / _ScaledScreenParams.xy;

                // アニメーションするノイズでUVオフセットを生成
                float t = _Time.y * _Speed;
                float2 offset;
                offset.x = Fbm(IN.uv * _NoiseScale + t) * 2.0 - 1.0;
                offset.y = Fbm(IN.uv * _NoiseScale + 7.31 - t) * 2.0 - 1.0;

                float2 distortedUV = screenUV + offset * _DistortionStrength;
                half3 sceneColor = SampleSceneColor(distortedUV);

                return half4(sceneColor * _Tint.rgb, 1);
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
    environment: true,
    needsScene: true,
    vertex: /* glsl */ `
      varying vec2 vUv;

      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform sampler2D uSceneColor;
      uniform vec2 uResolution;
      uniform float uTime;
      uniform float uStrength;
      uniform float uNoiseScale;
      uniform float uSpeed;
      uniform vec3 uTint;

      varying vec2 vUv;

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
        vec2 screenUV = gl_FragCoord.xy / uResolution;

        float t = uTime * uSpeed;
        vec2 offset;
        offset.x = fbm(vUv * uNoiseScale + t) * 2.0 - 1.0;
        offset.y = fbm(vUv * uNoiseScale + 7.31 - t) * 2.0 - 1.0;

        vec2 distortedUV = clamp(screenUV + offset * uStrength, 0.0, 1.0);
        // RTはリニア色空間のままなのでsRGBへ戻す
        vec3 sceneColor = pow(texture2D(uSceneColor, distortedUV).rgb, vec3(1.0 / 2.2));

        gl_FragColor = vec4(sceneColor * uTint, 1.0);
      }
    `,
    uniforms: {
      uSceneColor: { value: null },
      uResolution: { value: [1, 1] },
      uTime: { value: 0 },
      uStrength: { value: 0.06 },
      uNoiseScale: { value: 4.0 },
      uSpeed: { value: 1.0 },
      uTint: { value: [1.0, 1.0, 1.0] },
    },
    params: [
      { key: "uStrength", label: "Strength", type: "range", min: 0, max: 0.2, step: 0.002, default: 0.06 },
      { key: "uNoiseScale", label: "Noise Scale", type: "range", min: 0.5, max: 20, step: 0.5, default: 4 },
      { key: "uSpeed", label: "Speed", type: "range", min: 0, max: 5, step: 0.05, default: 1 },
      { key: "uTint", label: "Tint", type: "color", default: "#ffffff" },
    ],
  },
};
