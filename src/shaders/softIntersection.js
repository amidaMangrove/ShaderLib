// Soft Intersection — 半透明エフェクトの交差部を柔らかく処理（ソフトパーティクル風）
export default {
  id: "softIntersection",
  name: "Soft Intersection",
  category: "Effect",
  description:
    "シーン深度との交差部を柔らかくフェードさせる半透明エフェクト用シェーダー。霧・煙・オーラ・水・半透明バリア・地面に接するエフェクトに。交差ラインにEdge Color（任意）を発光させ、Fade Distanceで馴染ませ幅を調整。ソフトパーティクル相当の透明度制御。URP Assetの「Depth Texture」が必要。プレビューは円柱が床と柱を貫き、交差部が柔らかく光る。",
  unityFiles: [
    {
      fileName: "ShaderLib_SoftIntersection.shader",
      source: `// 注意: URP Asset の「Depth Texture」を有効にしてください
Shader "ShaderLib/SoftIntersection"
{
    Properties
    {
        [HDR] _BaseColor ("Base Color", Color) = (0.3, 0.7, 1, 0.5)
        _FadeDistance ("Fade Distance", Range(0.01, 3)) = 0.6
        [HDR] _EdgeColor ("Edge Color", Color) = (1, 2, 3, 1)
        _EdgeWidth ("Edge Width", Range(0, 2)) = 0.4
        _EdgeIntensity ("Edge Intensity", Range(0, 3)) = 1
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
        Cull Off

        Pass
        {
            Name "SoftIntersection"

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
                half4 _EdgeColor;
                half  _EdgeWidth;
                half  _EdgeIntensity;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float2 screenUV = IN.positionHCS.xy / _ScaledScreenParams.xy;
                float sceneDepth = LinearEyeDepth(SampleSceneDepth(screenUV), _ZBufferParams);
                float thisDepth = IN.positionHCS.w;
                float diff = sceneDepth - thisDepth;

                // ソフトパーティクル風: 交差が近いほど透明にフェード
                half fade = saturate(diff / _FadeDistance);

                // 交差ラインの発光（より近い帯）
                half edge = (1.0 - saturate(diff / _EdgeWidth)) * _EdgeIntensity;

                half3 color = _BaseColor.rgb + _EdgeColor.rgb * edge;
                half alpha = _BaseColor.a * fade + edge * 0.5;

                return half4(color, saturate(alpha));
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
    defaultMesh: "cylinder",
    meshScale: 1.3,
    environment: true,
    needsScene: true,
    material: { transparent: true, doubleSide: true },
    vertex: /* glsl */ `
      varying float vViewZ;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewZ = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragment: /* glsl */ `
      uniform sampler2D uSceneDepth;
      uniform vec2 uResolution;
      uniform float uCameraNear;
      uniform float uCameraFar;
      uniform vec3 uBaseColor;
      uniform float uAlpha;
      uniform float uFadeDistance;
      uniform vec3 uEdgeColor;
      uniform float uEdgeWidth;
      uniform float uEdgeIntensity;
      varying float vViewZ;

      float linearEyeDepth(float d) {
        return (uCameraNear * uCameraFar) /
               (uCameraFar - (uCameraFar - uCameraNear) * d);
      }

      void main() {
        vec2 screenUV = gl_FragCoord.xy / uResolution;
        float sceneDepth = linearEyeDepth(texture2D(uSceneDepth, screenUV).x);
        float diff = sceneDepth - vViewZ;

        float fade = clamp(diff / uFadeDistance, 0.0, 1.0);
        float edge = (1.0 - clamp(diff / uEdgeWidth, 0.0, 1.0)) * uEdgeIntensity;

        vec3 color = uBaseColor + uEdgeColor * edge;
        float alpha = uAlpha * fade + edge * 0.5;

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), clamp(alpha, 0.0, 1.0));
      }
    `,
    uniforms: {
      uSceneDepth: { value: null },
      uResolution: { value: [1, 1] },
      uCameraNear: { value: 0.1 },
      uCameraFar: { value: 100 },
      uBaseColor: { value: [0.3, 0.7, 1.0] },
      uAlpha: { value: 0.5 },
      uFadeDistance: { value: 0.6 },
      uEdgeColor: { value: [1.0, 2.0, 3.0] },
      uEdgeWidth: { value: 0.4 },
      uEdgeIntensity: { value: 1 },
    },
    params: [
      { key: "uBaseColor", label: "Base Color", type: "color", default: "#4db3ff" },
      { key: "uAlpha", label: "Alpha", type: "range", min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: "uFadeDistance", label: "Fade Distance", type: "range", min: 0.01, max: 3, step: 0.01, default: 0.6 },
      { key: "uEdgeColor", label: "Edge Color", type: "color", default: "#80ccff" },
      { key: "uEdgeWidth", label: "Edge Width", type: "range", min: 0, max: 2, step: 0.02, default: 0.4 },
      { key: "uEdgeIntensity", label: "Edge Intensity", type: "range", min: 0, max: 3, step: 0.05, default: 1 },
    ],
  },
};
