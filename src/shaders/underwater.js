// Underwater — 水中ポストエフェクト（揺らぎ＋青被り＋深度フォグ）
export default {
  id: "underwater",
  name: "Underwater (Post FX)",
  category: "Post FX",
  description:
    "画面全体をサイン波＋ノイズで揺らし、青緑のティントと深度ベースの水中フォグを重ねるポストエフェクト。カメラが水面下に入った時に切り替えて使う。Unityでは Full Screen Pass＋Depth Texture が必要。VRでは揺らぎ強度を下げて酔いに注意。",
  unityFiles: [
    {
      fileName: "ShaderLib_Underwater.shader",
      source: `// URP Renderer の Full Screen Pass Renderer Feature に設定して使用
// 注意: URP Asset の「Depth Texture」を有効にしてください
Shader "ShaderLib/Underwater"
{
    Properties
    {
        _Tint ("Water Tint", Color) = (0.4, 0.8, 0.9, 1)
        _FogColor ("Fog Color", Color) = (0.05, 0.25, 0.35, 1)
        _FogDensity ("Fog Density", Range(0, 1)) = 0.07
        _WaveStrength ("Wave Strength", Range(0, 0.05)) = 0.012
        _WaveSpeed ("Wave Speed", Range(0, 5)) = 1.5
    }

    SubShader
    {
        Tags { "RenderPipeline" = "UniversalPipeline" }

        Cull Off
        ZWrite Off
        ZTest Always

        Pass
        {
            Name "Underwater"

            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"
            #include "Packages/com.unity.render-pipelines.core/Runtime/Utilities/Blit.hlsl"

            CBUFFER_START(UnityPerMaterial)
                half4 _Tint;
                half4 _FogColor;
                half  _FogDensity;
                half  _WaveStrength;
                half  _WaveSpeed;
            CBUFFER_END

            half4 frag(Varyings input) : SV_Target
            {
                float t = _Time.y * _WaveSpeed;

                // 画面の揺らぎ（2方向のサイン波）
                float2 uv = input.texcoord;
                uv.x += sin(uv.y * 12.0 + t * 2.0) * _WaveStrength;
                uv.y += sin(uv.x * 10.0 - t * 1.6) * _WaveStrength;
                uv = saturate(uv);

                half3 scene = SAMPLE_TEXTURE2D_X(_BlitTexture, sampler_LinearClamp, uv).rgb;

                // 青緑ティント
                half3 color = scene * _Tint.rgb;

                // 深度ベースの水中フォグ
                float depth = LinearEyeDepth(SampleSceneDepth(uv), _ZBufferParams);
                half fog = 1.0 - exp(-depth * _FogDensity);
                color = lerp(color, _FogColor.rgb, fog);

                // 上が明るい（水面からの光）
                color *= 0.85 + 0.3 * input.texcoord.y;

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
      uniform sampler2D uSceneDepth;
      uniform float uCameraNear;
      uniform float uCameraFar;
      uniform float uTime;
      uniform vec3 uTint;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      uniform float uWaveStrength;
      uniform float uWaveSpeed;
      varying vec2 vUv;

      float eyeDepth(vec2 uv) {
        float d = texture2D(uSceneDepth, uv).x;
        return (uCameraNear * uCameraFar) /
               (uCameraFar - (uCameraFar - uCameraNear) * d);
      }

      void main() {
        float t = uTime * uWaveSpeed;

        vec2 uv = vUv;
        uv.x += sin(uv.y * 12.0 + t * 2.0) * uWaveStrength;
        uv.y += sin(uv.x * 10.0 - t * 1.6) * uWaveStrength;
        uv = clamp(uv, 0.0, 1.0);

        vec3 scene = pow(texture2D(uSceneColor, uv).rgb, vec3(1.0 / 2.2));
        vec3 color = scene * uTint;

        float depth = eyeDepth(uv);
        float fog = 1.0 - exp(-depth * uFogDensity);
        color = mix(color, uFogColor, fog);

        color *= 0.85 + 0.3 * vUv.y;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uSceneColor: { value: null },
      uSceneDepth: { value: null },
      uCameraNear: { value: 0.1 },
      uCameraFar: { value: 100 },
      uTime: { value: 0 },
      uTint: { value: [0.4, 0.8, 0.9] },
      uFogColor: { value: [0.05, 0.25, 0.35] },
      uFogDensity: { value: 0.07 },
      uWaveStrength: { value: 0.012 },
      uWaveSpeed: { value: 1.5 },
    },
    params: [
      { key: "uTint", label: "Water Tint", type: "color", default: "#66cce6" },
      { key: "uFogColor", label: "Fog Color", type: "color", default: "#0d4059" },
      { key: "uFogDensity", label: "Fog Density", type: "range", min: 0, max: 1, step: 0.01, default: 0.07 },
      { key: "uWaveStrength", label: "Wave Strength", type: "range", min: 0, max: 0.05, step: 0.001, default: 0.012 },
      { key: "uWaveSpeed", label: "Wave Speed", type: "range", min: 0, max: 5, step: 0.05, default: 1.5 },
    ],
  },
};
