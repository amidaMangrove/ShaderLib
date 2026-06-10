// Depth Fade — シーン深度との差分で交差部分をフェードさせる
export default {
  id: "depthFade",
  name: "Depth Fade",
  category: "Effect",
  description:
    "シーン深度（_CameraDepthTexture）と自身の深度を比較し、地面や壁と交差する部分を自然にフェードさせる透過シェーダー。ソフトパーティクルや水際表現を想定。使用にはURP Assetの「Depth Texture」を有効にする必要がある。プレビューでは球が床と交差する部分がフェードする。",
  unityFiles: [
    {
      fileName: "ShaderLib_DepthFade.shader",
      source: `// 注意: URP Asset の「Depth Texture」を有効にしてください
Shader "ShaderLib/DepthFade"
{
    Properties
    {
        _BaseColor ("Base Color", Color) = (0.25, 0.82, 1, 0.65)
        _FadeDistance ("Fade Distance", Range(0.01, 3)) = 0.5
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Transparent"
            "Queue" = "Transparent"
            "RenderPipeline" = "UniversalPipeline"
        }

        Blend SrcAlpha OneMinusSrcAlpha
        ZWrite Off

        Pass
        {
            Name "DepthFade"

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
            };

            CBUFFER_START(UnityPerMaterial)
                half4 _BaseColor;
                half  _FadeDistance;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                // SV_POSITION: xy = ピクセル座標, w = ビュー空間深度（パース投影時）
                float2 screenUV = IN.positionHCS.xy / _ScaledScreenParams.xy;

                // 背景（不透明オブジェクト）の深度
                float sceneDepth = LinearEyeDepth(SampleSceneDepth(screenUV), _ZBufferParams);
                // このピクセル自身の深度
                float thisDepth = IN.positionHCS.w;

                // 背景との距離が近いほどフェードアウト
                half fade = saturate((sceneDepth - thisDepth) / _FadeDistance);

                return half4(_BaseColor.rgb, _BaseColor.a * fade);
            }
            ENDHLSL
        }
    }
}
`,
    },
  ],
  preview: {
    meshY: -0.55,
    environment: true,
    needsScene: true,
    material: { transparent: true },
    vertex: /* glsl */ `
      varying float vViewZ;

      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewZ = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragment: /* glsl */ `
      uniform sampler2D uSceneDepth;
      uniform vec2 uResolution;
      uniform float uCameraNear;
      uniform float uCameraFar;
      uniform vec3 uColor;
      uniform float uAlpha;
      uniform float uFadeDistance;

      varying float vViewZ;

      // 非線形デプス値 → ビュー空間の距離へ変換
      float linearEyeDepth(float depth) {
        float viewZ = (uCameraNear * uCameraFar) /
                      ((uCameraFar - uCameraNear) * depth - uCameraFar);
        return -viewZ;
      }

      void main() {
        vec2 screenUV = gl_FragCoord.xy / uResolution;
        float sceneDepth = linearEyeDepth(texture2D(uSceneDepth, screenUV).x);

        // 背景との距離が近いほどフェードアウト
        float fade = clamp((sceneDepth - vViewZ) / uFadeDistance, 0.0, 1.0);

        vec3 color = pow(uColor, vec3(1.0 / 2.2));
        gl_FragColor = vec4(color, uAlpha * fade);
      }
    `,
    uniforms: {
      uSceneDepth: { value: null },
      uResolution: { value: [1, 1] },
      uCameraNear: { value: 0.1 },
      uCameraFar: { value: 100 },
      uColor: { value: [0.25, 0.82, 1.0] },
      uAlpha: { value: 0.65 },
      uFadeDistance: { value: 0.5 },
    },
    params: [
      { key: "uColor", label: "Base Color", type: "color", default: "#40d2ff" },
      { key: "uAlpha", label: "Alpha", type: "range", min: 0, max: 1, step: 0.01, default: 0.65 },
      { key: "uFadeDistance", label: "Fade Distance", type: "range", min: 0.01, max: 2, step: 0.01, default: 0.5 },
    ],
  },
};
