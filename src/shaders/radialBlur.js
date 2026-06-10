// Radial Blur / Speed Lines — 高速移動・ワープ感のポストエフェクト（Post FX）
export default {
  id: "radialBlur",
  name: "Radial Blur / Speed Lines",
  category: "Post FX",
  description:
    "画面中心から放射状にサンプルをずらして合成するラジアルブラー＋集中線（スピードライン）。ダッシュ・ワープ・必殺技演出に。Blendで原画とのミックス量を調整。VRでは酔い防止のため短時間・弱めの使用を推奨。",
  unityFiles: [
    {
      fileName: "ShaderLib_RadialBlur.shader",
      source: `// URP Renderer の Full Screen Pass Renderer Feature に設定して使用
Shader "ShaderLib/RadialBlur"
{
    Properties
    {
        _BlurStrength ("Blur Strength", Range(0, 0.3)) = 0.08
        _Blend ("Effect Blend", Range(0, 1)) = 1
        _SpeedLines ("Speed Lines", Range(0, 1)) = 0.3
        _CenterFade ("Center Clear Radius", Range(0, 0.5)) = 0.15
    }

    SubShader
    {
        Tags { "RenderPipeline" = "UniversalPipeline" }

        Cull Off
        ZWrite Off
        ZTest Always

        Pass
        {
            Name "RadialBlur"

            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.core/Runtime/Utilities/Blit.hlsl"

            #define SAMPLE_COUNT 12

            CBUFFER_START(UnityPerMaterial)
                half _BlurStrength;
                half _Blend;
                half _SpeedLines;
                half _CenterFade;
            CBUFFER_END

            float Hash11(float n)
            {
                return frac(sin(n * 127.1) * 43758.5453);
            }

            half4 frag(Varyings input) : SV_Target
            {
                float2 center = float2(0.5, 0.5);
                float2 dir = input.texcoord - center;
                float dist = length(dir);

                // 中心から外へ向かってサンプルをずらしながら平均
                half3 blurred = 0;
                UNITY_UNROLL
                for (int i = 0; i < SAMPLE_COUNT; i++)
                {
                    float s = (float)i / (SAMPLE_COUNT - 1.0);
                    float2 uv = input.texcoord - dir * _BlurStrength * s;
                    blurred += SAMPLE_TEXTURE2D_X(_BlitTexture, sampler_LinearClamp, uv).rgb;
                }
                blurred /= SAMPLE_COUNT;

                half3 original = SAMPLE_TEXTURE2D_X(_BlitTexture, sampler_LinearClamp,
                                                    input.texcoord).rgb;

                // 集中線: 角度を分割してランダムに白い線を走らせる
                float angle = atan2(dir.y, dir.x);
                float t = floor(_Time.y * 15.0);
                float streak = step(0.82, Hash11(floor(angle * 36.0) + t * 113.0))
                             * smoothstep(_CenterFade + 0.1, 0.6, dist);
                blurred += streak * _SpeedLines;

                // 中心はクリアに保つ（注視点の視認性）
                half mask = smoothstep(_CenterFade, _CenterFade + 0.25, dist);
                half3 color = lerp(original, blurred, mask * _Blend);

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
    mode: "fullscreen",
    environment: true,
    vertex: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform sampler2D uSceneColor;
      uniform float uTime;
      uniform float uBlurStrength;
      uniform float uBlend;
      uniform float uSpeedLines;
      uniform float uCenterFade;
      varying vec2 vUv;

      const int SAMPLE_COUNT = 12;

      float hash11(float n) {
        return fract(sin(n * 127.1) * 43758.5453);
      }

      void main() {
        vec2 center = vec2(0.5);
        vec2 dir = vUv - center;
        float dist = length(dir);

        vec3 blurred = vec3(0.0);
        for (int i = 0; i < SAMPLE_COUNT; i++) {
          float s = float(i) / float(SAMPLE_COUNT - 1);
          vec2 uv = vUv - dir * uBlurStrength * s;
          blurred += texture2D(uSceneColor, uv).rgb;
        }
        blurred /= float(SAMPLE_COUNT);
        blurred = pow(blurred, vec3(1.0 / 2.2));

        vec3 original = pow(texture2D(uSceneColor, vUv).rgb, vec3(1.0 / 2.2));

        float angle = atan(dir.y, dir.x);
        float t = floor(uTime * 15.0);
        float streak = step(0.82, hash11(floor(angle * 36.0) + t * 113.0))
                     * smoothstep(uCenterFade + 0.1, 0.6, dist);
        blurred += streak * uSpeedLines;

        float mask = smoothstep(uCenterFade, uCenterFade + 0.25, dist);
        vec3 color = mix(original, blurred, mask * uBlend);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uSceneColor: { value: null },
      uTime: { value: 0 },
      uBlurStrength: { value: 0.08 },
      uBlend: { value: 1 },
      uSpeedLines: { value: 0.3 },
      uCenterFade: { value: 0.15 },
    },
    params: [
      { key: "uBlurStrength", label: "Blur Strength", type: "range", min: 0, max: 0.3, step: 0.005, default: 0.08 },
      { key: "uBlend", label: "Effect Blend", type: "range", min: 0, max: 1, step: 0.01, default: 1 },
      { key: "uSpeedLines", label: "Speed Lines", type: "range", min: 0, max: 1, step: 0.01, default: 0.3 },
      { key: "uCenterFade", label: "Center Clear", type: "range", min: 0, max: 0.5, step: 0.01, default: 0.15 },
    ],
  },
};
