// Pixelate — 画面のドット化＋ポスタライズ（Post FX）
export default {
  id: "pixelate",
  name: "Pixelate",
  category: "Post FX",
  description:
    "UVをピクセル単位に量子化して画面をドット絵化するポストエフェクト。Color Stepsで減色（ポスタライズ）も可能。レトロ演出、バグ演出、画面遷移に。Unityでは Full Screen Pass Renderer Feature に設定して使う。",
  unityFiles: [
    {
      fileName: "ShaderLib_Pixelate.shader",
      source: `// URP Renderer の Full Screen Pass Renderer Feature に設定して使用
Shader "ShaderLib/Pixelate"
{
    Properties
    {
        _PixelSize ("Pixel Size", Range(1, 64)) = 8
        _ColorSteps ("Color Steps (0 = off)", Range(0, 16)) = 0
    }

    SubShader
    {
        Tags { "RenderPipeline" = "UniversalPipeline" }

        Cull Off
        ZWrite Off
        ZTest Always

        Pass
        {
            Name "Pixelate"

            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.core/Runtime/Utilities/Blit.hlsl"

            CBUFFER_START(UnityPerMaterial)
                half _PixelSize;
                half _ColorSteps;
            CBUFFER_END

            half4 frag(Varyings input) : SV_Target
            {
                // UVをピクセルブロック単位に量子化
                float2 cells = _ScreenParams.xy / max(_PixelSize, 1.0);
                float2 uv = (floor(input.texcoord * cells) + 0.5) / cells;

                half3 color = SAMPLE_TEXTURE2D_X(_BlitTexture, sampler_PointClamp, uv).rgb;

                // 減色（ポスタライズ）
                if (_ColorSteps >= 1.0)
                {
                    color = floor(color * _ColorSteps) / _ColorSteps;
                }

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
      uniform float uPixelSize;
      uniform float uColorSteps;
      varying vec2 vUv;

      void main() {
        vec2 cells = uResolution / max(uPixelSize, 1.0);
        vec2 uv = (floor(vUv * cells) + 0.5) / cells;

        vec3 color = pow(texture2D(uSceneColor, uv).rgb, vec3(1.0 / 2.2));

        if (uColorSteps >= 1.0) {
          color = floor(color * uColorSteps) / uColorSteps;
        }

        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uSceneColor: { value: null },
      uResolution: { value: [1, 1] },
      uPixelSize: { value: 8 },
      uColorSteps: { value: 0 },
    },
    params: [
      { key: "uPixelSize", label: "Pixel Size", type: "range", min: 1, max: 64, step: 1, default: 8 },
      { key: "uColorSteps", label: "Color Steps", type: "range", min: 0, max: 16, step: 1, default: 0 },
    ],
  },
};
