// Scanline / CRT — ブラウン管風ポストエフェクト（Post FX）
export default {
  id: "scanlineCRT",
  name: "Scanline / CRT",
  category: "Post FX",
  description:
    "走査線・画面湾曲・ビネット・ノイズ・色収差を組み合わせたCRT（ブラウン管）風ポストエフェクト。監視カメラ、古い端末UI、ホラー演出、レトロ画面に。Unityでは Full Screen Pass Renderer Feature に設定して使う。",
  unityFiles: [
    {
      fileName: "ShaderLib_ScanlineCRT.shader",
      source: `// URP Renderer の Full Screen Pass Renderer Feature に設定して使用
Shader "ShaderLib/ScanlineCRT"
{
    Properties
    {
        _Curvature ("Screen Curvature", Range(0, 1)) = 0.3
        _ScanIntensity ("Scanline Intensity", Range(0, 1)) = 0.35
        _ScanCount ("Scanline Count", Range(50, 600)) = 240
        _Vignette ("Vignette", Range(0, 1)) = 0.4
        _NoiseStrength ("Noise", Range(0, 1)) = 0.15
        _ChromAb ("Chromatic Aberration", Range(0, 1)) = 0.3
    }

    SubShader
    {
        Tags { "RenderPipeline" = "UniversalPipeline" }

        Cull Off
        ZWrite Off
        ZTest Always

        Pass
        {
            Name "ScanlineCRT"

            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.core/Runtime/Utilities/Blit.hlsl"

            CBUFFER_START(UnityPerMaterial)
                half _Curvature;
                half _ScanIntensity;
                half _ScanCount;
                half _Vignette;
                half _NoiseStrength;
                half _ChromAb;
            CBUFFER_END

            float Hash21(float2 p)
            {
                p = frac(p * float2(123.34, 456.21));
                p += dot(p, p + 45.32);
                return frac(p.x * p.y);
            }

            half4 frag(Varyings input) : SV_Target
            {
                // 画面湾曲（樽型歪み）
                float2 centered = input.texcoord - 0.5;
                float2 uv = input.texcoord + centered * dot(centered, centered) * _Curvature;

                // 画面外は黒
                if (any(uv < 0.0) || any(uv > 1.0))
                {
                    return half4(0, 0, 0, 1);
                }

                // 色収差
                float2 caOffset = centered * _ChromAb * 0.01;
                half r = SAMPLE_TEXTURE2D_X(_BlitTexture, sampler_LinearClamp, uv + caOffset).r;
                half g = SAMPLE_TEXTURE2D_X(_BlitTexture, sampler_LinearClamp, uv).g;
                half b = SAMPLE_TEXTURE2D_X(_BlitTexture, sampler_LinearClamp, uv - caOffset).b;
                half3 color = half3(r, g, b);

                // 走査線
                half scan = 1.0 - _ScanIntensity * (0.5 + 0.5 * sin(uv.y * _ScanCount * 3.14159));
                color *= scan;

                // ノイズ
                float t = floor(_Time.y * 60.0);
                color += (Hash21(uv * 521.7 + t) - 0.5) * _NoiseStrength * 0.4;

                // ビネット
                half vig = 1.0 - _Vignette * smoothstep(0.2, 0.75, length(centered));
                color *= vig;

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
      uniform float uCurvature;
      uniform float uScanIntensity;
      uniform float uScanCount;
      uniform float uVignette;
      uniform float uNoise;
      uniform float uChromAb;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 centered = vUv - 0.5;
        vec2 uv = vUv + centered * dot(centered, centered) * uCurvature;

        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
          gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
          return;
        }

        vec2 caOffset = centered * uChromAb * 0.01;
        float r = texture2D(uSceneColor, uv + caOffset).r;
        float g = texture2D(uSceneColor, uv).g;
        float b = texture2D(uSceneColor, uv - caOffset).b;
        vec3 color = pow(vec3(r, g, b), vec3(1.0 / 2.2));

        float scan = 1.0 - uScanIntensity * (0.5 + 0.5 * sin(uv.y * uScanCount * 3.14159));
        color *= scan;

        float t = floor(uTime * 60.0);
        color += (hash21(uv * 521.7 + t) - 0.5) * uNoise * 0.4;

        float vig = 1.0 - uVignette * smoothstep(0.2, 0.75, length(centered));
        color *= vig;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uSceneColor: { value: null },
      uTime: { value: 0 },
      uCurvature: { value: 0.3 },
      uScanIntensity: { value: 0.35 },
      uScanCount: { value: 240 },
      uVignette: { value: 0.4 },
      uNoise: { value: 0.15 },
      uChromAb: { value: 0.3 },
    },
    params: [
      { key: "uCurvature", label: "Curvature", type: "range", min: 0, max: 1, step: 0.01, default: 0.3 },
      { key: "uScanIntensity", label: "Scanlines", type: "range", min: 0, max: 1, step: 0.01, default: 0.35 },
      { key: "uScanCount", label: "Scanline Count", type: "range", min: 50, max: 600, step: 10, default: 240 },
      { key: "uVignette", label: "Vignette", type: "range", min: 0, max: 1, step: 0.01, default: 0.4 },
      { key: "uNoise", label: "Noise", type: "range", min: 0, max: 1, step: 0.01, default: 0.15 },
      { key: "uChromAb", label: "Chromatic Aberration", type: "range", min: 0, max: 1, step: 0.01, default: 0.3 },
    ],
  },
};
