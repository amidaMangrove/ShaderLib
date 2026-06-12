// Edge Detection Outline — 深度＋輝度エッジ検出のアウトライン（Post FX）
export default {
  id: "edgeOutline",
  name: "Edge Outline (Post FX)",
  category: "Post FX",
  description:
    "シーン深度と輝度のRoberts Cross勾配からエッジを検出して輪郭線を引くポストエフェクト。反転ハル方式と違いポリゴン追加なしで画面内の全オブジェクトに輪郭が付く。マンガ調・ブループリント風・トゥーンレンダリングの仕上げに。Unityでは Full Screen Pass＋Depth Texture が必要。",
  unityFiles: [
    {
      fileName: "ShaderLib_EdgeOutline.shader",
      source: `// URP Renderer の Full Screen Pass Renderer Feature に設定して使用
// 注意: URP Asset の「Depth Texture」を有効にしてください
Shader "ShaderLib/EdgeOutline"
{
    Properties
    {
        _OutlineColor ("Outline Color", Color) = (0.02, 0.02, 0.05, 1)
        _Thickness ("Thickness (px)", Range(0.5, 5)) = 1.5
        _DepthSensitivity ("Depth Sensitivity", Range(0, 5)) = 1
        _ColorSensitivity ("Color Sensitivity", Range(0, 5)) = 0.5
    }

    SubShader
    {
        Tags { "RenderPipeline" = "UniversalPipeline" }

        Cull Off
        ZWrite Off
        ZTest Always

        Pass
        {
            Name "EdgeOutline"

            HLSLPROGRAM
            #pragma vertex Vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"
            #include "Packages/com.unity.render-pipelines.core/Runtime/Utilities/Blit.hlsl"

            CBUFFER_START(UnityPerMaterial)
                half4 _OutlineColor;
                half  _Thickness;
                half  _DepthSensitivity;
                half  _ColorSensitivity;
            CBUFFER_END

            float EyeDepth(float2 uv)
            {
                return LinearEyeDepth(SampleSceneDepth(uv), _ZBufferParams);
            }

            half Luma(float2 uv)
            {
                half3 c = SAMPLE_TEXTURE2D_X(_BlitTexture, sampler_LinearClamp, uv).rgb;
                return dot(c, half3(0.299, 0.587, 0.114));
            }

            half4 frag(Varyings input) : SV_Target
            {
                float2 uv = input.texcoord;
                float2 texel = _Thickness / _ScreenParams.xy;

                // Roberts Cross（対角2方向の勾配）
                float2 o1 = float2(texel.x, texel.y);
                float2 o2 = float2(texel.x, -texel.y);

                float dCenter = EyeDepth(uv);
                float dEdge = abs(EyeDepth(uv + o1) - EyeDepth(uv - o1))
                            + abs(EyeDepth(uv + o2) - EyeDepth(uv - o2));
                // 遠くほど深度差が大きくなるため距離で正規化
                half depthEdge = saturate(dEdge * _DepthSensitivity / max(dCenter, 0.1));

                half lEdge = abs(Luma(uv + o1) - Luma(uv - o1))
                           + abs(Luma(uv + o2) - Luma(uv - o2));
                half colorEdge = saturate(lEdge * _ColorSensitivity * 4.0);

                half edge = smoothstep(0.2, 0.8, max(depthEdge, colorEdge));

                half3 scene = SAMPLE_TEXTURE2D_X(_BlitTexture, sampler_LinearClamp, uv).rgb;
                half3 color = lerp(scene, _OutlineColor.rgb, edge);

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
      uniform vec2 uResolution;
      uniform float uCameraNear;
      uniform float uCameraFar;
      uniform vec3 uOutlineColor;
      uniform float uThickness;
      uniform float uDepthSensitivity;
      uniform float uColorSensitivity;
      varying vec2 vUv;

      float eyeDepth(vec2 uv) {
        float d = texture2D(uSceneDepth, uv).x;
        return -(-(uCameraNear * uCameraFar) /
                 ((uCameraFar - uCameraNear) * d - uCameraFar));
      }

      float luma(vec2 uv) {
        return dot(texture2D(uSceneColor, uv).rgb, vec3(0.299, 0.587, 0.114));
      }

      void main() {
        vec2 texel = uThickness / uResolution;
        vec2 o1 = vec2(texel.x, texel.y);
        vec2 o2 = vec2(texel.x, -texel.y);

        float dCenter = eyeDepth(vUv);
        float dEdge = abs(eyeDepth(vUv + o1) - eyeDepth(vUv - o1))
                    + abs(eyeDepth(vUv + o2) - eyeDepth(vUv - o2));
        float depthEdge = clamp(dEdge * uDepthSensitivity / max(dCenter, 0.1), 0.0, 1.0);

        float lEdge = abs(luma(vUv + o1) - luma(vUv - o1))
                    + abs(luma(vUv + o2) - luma(vUv - o2));
        float colorEdge = clamp(lEdge * uColorSensitivity * 4.0, 0.0, 1.0);

        float edge = smoothstep(0.2, 0.8, max(depthEdge, colorEdge));

        vec3 scene = pow(texture2D(uSceneColor, vUv).rgb, vec3(1.0 / 2.2));
        vec3 color = mix(scene, uOutlineColor, edge);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uSceneColor: { value: null },
      uSceneDepth: { value: null },
      uResolution: { value: [1, 1] },
      uCameraNear: { value: 0.1 },
      uCameraFar: { value: 100 },
      uOutlineColor: { value: [0.02, 0.02, 0.05] },
      uThickness: { value: 1.5 },
      uDepthSensitivity: { value: 1 },
      uColorSensitivity: { value: 0.5 },
    },
    params: [
      { key: "uOutlineColor", label: "Outline Color", type: "color", default: "#05050d" },
      { key: "uThickness", label: "Thickness", type: "range", min: 0.5, max: 5, step: 0.1, default: 1.5 },
      { key: "uDepthSensitivity", label: "Depth Sensitivity", type: "range", min: 0, max: 5, step: 0.05, default: 1 },
      { key: "uColorSensitivity", label: "Color Sensitivity", type: "range", min: 0, max: 5, step: 0.05, default: 0.5 },
    ],
  },
};
