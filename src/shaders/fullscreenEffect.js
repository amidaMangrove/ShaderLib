// Fullscreen Effect — URPのFull Screen Pass Renderer Feature用ポストエフェクト
export default {
  id: "fullscreenEffect",
  name: "Fullscreen Effect",
  category: "Post FX",
  description:
    "画面全体にかけるポストエフェクト。グリッチ（走査線ずれ）・色収差・フィルムノイズ・フェードを実装。Unityでは URP Renderer の「Full Screen Pass Renderer Feature」にこのシェーダーのマテリアルを設定して使う（Unity 2022.2+）。プレビューでは背景シーン全体にエフェクトがかかる。",
  unityFiles: [
    {
      fileName: "ShaderLib_FullscreenEffect.shader",
      source: `// 使い方:
// 1. URP Renderer Data に「Full Screen Pass Renderer Feature」を追加
// 2. このシェーダーで作ったマテリアルを Pass Material に設定
// 3. Requirements は None でよい（_BlitTexture は自動で渡される）
Shader "ShaderLib/FullscreenEffect"
{
    Properties
    {
        _GlitchStrength ("Glitch Strength", Range(0, 1)) = 0.3
        _ChromAb ("Chromatic Aberration", Range(0, 1)) = 0.35
        _NoiseStrength ("Noise Strength", Range(0, 1)) = 0.25
        _Fade ("Fade To Black", Range(0, 1)) = 0
    }

    SubShader
    {
        Tags { "RenderPipeline" = "UniversalPipeline" }

        Cull Off
        ZWrite Off
        ZTest Always

        Pass
        {
            Name "FullscreenEffect"

            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            // フルスクリーン三角形のVert関数と _BlitTexture を提供
            #include "Packages/com.unity.render-pipelines.core/Runtime/Utilities/Blit.hlsl"

            CBUFFER_START(UnityPerMaterial)
                half _GlitchStrength;
                half _ChromAb;
                half _NoiseStrength;
                half _Fade;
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
                float t = floor(_Time.y * 15.0);

                // グリッチ: 一部の走査線を水平方向にずらす
                float scanline = floor(uv.y * 60.0);
                float glitchOn = step(1.0 - _GlitchStrength * 0.3, Hash21(float2(scanline, t + 13.7)));
                uv.x += (Hash21(float2(scanline, t)) - 0.5) * _GlitchStrength * 0.1 * glitchOn;

                // 色収差: 画面中心から外側へRGBをずらす
                float2 caOffset = (uv - 0.5) * _ChromAb * 0.03;
                half r = SAMPLE_TEXTURE2D_X(_BlitTexture, sampler_LinearClamp, uv + caOffset).r;
                half g = SAMPLE_TEXTURE2D_X(_BlitTexture, sampler_LinearClamp, uv).g;
                half b = SAMPLE_TEXTURE2D_X(_BlitTexture, sampler_LinearClamp, uv - caOffset).b;
                half3 color = half3(r, g, b);

                // フィルムノイズ
                float grainT = floor(_Time.y * 60.0);
                color += (Hash21(uv * 437.5 + grainT) - 0.5) * _NoiseStrength * 0.35;

                // フェード（黒へ）
                color = lerp(color, 0, _Fade);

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
      uniform float uGlitch;
      uniform float uChromAb;
      uniform float uNoise;
      uniform float uFade;

      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 uv = vUv;
        float t = floor(uTime * 15.0);

        // グリッチ: 一部の走査線を水平方向にずらす（activeはGLSL予約語のため不可）
        float scanline = floor(uv.y * 60.0);
        float glitchOn = step(1.0 - uGlitch * 0.3, hash21(vec2(scanline, t + 13.7)));
        uv.x += (hash21(vec2(scanline, t)) - 0.5) * uGlitch * 0.1 * glitchOn;

        // 色収差: 画面中心から外側へRGBをずらす
        vec2 caOffset = (uv - 0.5) * uChromAb * 0.03;
        float r = texture2D(uSceneColor, uv + caOffset).r;
        float g = texture2D(uSceneColor, uv).g;
        float b = texture2D(uSceneColor, uv - caOffset).b;
        // RTはリニア色空間のままなのでsRGBへ戻す
        vec3 color = pow(vec3(r, g, b), vec3(1.0 / 2.2));

        // フィルムノイズ
        float grainT = floor(uTime * 60.0);
        color += (hash21(uv * 437.5 + grainT) - 0.5) * uNoise * 0.35;

        // フェード（黒へ）
        color = mix(color, vec3(0.0), uFade);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uSceneColor: { value: null },
      uTime: { value: 0 },
      uGlitch: { value: 0.3 },
      uChromAb: { value: 0.35 },
      uNoise: { value: 0.25 },
      uFade: { value: 0 },
    },
    params: [
      { key: "uGlitch", label: "Glitch", type: "range", min: 0, max: 1, step: 0.01, default: 0.3 },
      { key: "uChromAb", label: "Chromatic Aberration", type: "range", min: 0, max: 1, step: 0.01, default: 0.35 },
      { key: "uNoise", label: "Noise", type: "range", min: 0, max: 1, step: 0.01, default: 0.25 },
      { key: "uFade", label: "Fade", type: "range", min: 0, max: 1, step: 0.01, default: 0 },
    ],
  },
};
