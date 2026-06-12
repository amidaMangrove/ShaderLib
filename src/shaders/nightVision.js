// Night Vision — 暗視ゴーグル風ポストエフェクト
export default {
  id: "nightVision",
  name: "Night Vision (Post FX)",
  category: "Post FX",
  description:
    "輝度をゲイン増幅して緑単色化し、ノイズ・走査線・双眼鏡マスクを重ねる暗視ゴーグル風ポストエフェクト。ステルスゲーム・ホラー・軍事モノの定番。Unityでは Full Screen Pass Renderer Feature に設定して使う。",
  unityFiles: [
    {
      fileName: "ShaderLib_NightVision.shader",
      source: `// URP Renderer の Full Screen Pass Renderer Feature に設定して使用
Shader "ShaderLib/NightVision"
{
    Properties
    {
        _VisionColor ("Vision Color", Color) = (0.2, 1, 0.3, 1)
        _Gain ("Brightness Gain", Range(1, 10)) = 3
        _NoiseStrength ("Noise", Range(0, 1)) = 0.3
        _Scope ("Scope Mask", Range(0, 1)) = 0.6
    }

    SubShader
    {
        Tags { "RenderPipeline" = "UniversalPipeline" }

        Cull Off
        ZWrite Off
        ZTest Always

        Pass
        {
            Name "NightVision"

            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.core/Runtime/Utilities/Blit.hlsl"

            CBUFFER_START(UnityPerMaterial)
                half4 _VisionColor;
                half  _Gain;
                half  _NoiseStrength;
                half  _Scope;
            CBUFFER_END

            float Hash21(float2 p)
            {
                p = frac(p * float2(123.34, 456.21));
                p += dot(p, p + 45.32);
                return frac(p.x * p.y);
            }

            half4 frag(Varyings input) : SV_Target
            {
                float2 uv = input.texcoord;
                half3 scene = SAMPLE_TEXTURE2D_X(_BlitTexture, sampler_LinearClamp, uv).rgb;

                // 輝度をゲイン増幅して緑単色化（トーンが潰れないようpowで圧縮）
                half luma = dot(scene, half3(0.299, 0.587, 0.114));
                half amplified = pow(saturate(luma * _Gain), 0.7);
                half3 color = _VisionColor.rgb * amplified;

                // ノイズ + 細かい走査線
                float t = floor(_Time.y * 60.0);
                color += (Hash21(uv * 731.7 + t) - 0.5) * _NoiseStrength * 0.5;
                color *= 1.0 - 0.15 * (0.5 + 0.5 * sin(uv.y * _ScreenParams.y * 1.57));

                // 双眼鏡マスク
                float2 centered = uv - 0.5;
                centered.x *= _ScreenParams.x / _ScreenParams.y;
                half mask = 1.0 - _Scope * smoothstep(0.45, 0.75, length(centered));
                color *= mask;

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
      uniform vec2 uResolution;
      uniform float uTime;
      uniform vec3 uVisionColor;
      uniform float uGain;
      uniform float uNoise;
      uniform float uScope;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 scene = pow(texture2D(uSceneColor, vUv).rgb, vec3(1.0 / 2.2));

        float luma = dot(scene, vec3(0.299, 0.587, 0.114));
        float amplified = pow(clamp(luma * uGain, 0.0, 1.0), 0.7);
        vec3 color = uVisionColor * amplified;

        float t = floor(uTime * 60.0);
        color += (hash21(vUv * 731.7 + t) - 0.5) * uNoise * 0.5;
        color *= 1.0 - 0.15 * (0.5 + 0.5 * sin(vUv.y * uResolution.y * 1.57));

        vec2 centered = vUv - 0.5;
        centered.x *= uResolution.x / uResolution.y;
        float mask = 1.0 - uScope * smoothstep(0.45, 0.75, length(centered));
        color *= mask;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uSceneColor: { value: null },
      uResolution: { value: [1, 1] },
      uTime: { value: 0 },
      uVisionColor: { value: [0.2, 1.0, 0.3] },
      uGain: { value: 3 },
      uNoise: { value: 0.3 },
      uScope: { value: 0.6 },
    },
    params: [
      { key: "uVisionColor", label: "Vision Color", type: "color", default: "#33ff4d" },
      { key: "uGain", label: "Gain", type: "range", min: 1, max: 10, step: 0.1, default: 3 },
      { key: "uNoise", label: "Noise", type: "range", min: 0, max: 1, step: 0.01, default: 0.3 },
      { key: "uScope", label: "Scope Mask", type: "range", min: 0, max: 1, step: 0.01, default: 0.6 },
    ],
  },
};
