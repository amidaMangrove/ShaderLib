// Hatching — 陰影を斜線の重なりで表現する手描き風NPR
export default {
  id: "hatching",
  name: "Hatching (NPR)",
  category: "Stylized",
  description:
    "ライティングの暗さに応じて角度の違う斜線レイヤーを重ねるクロスハッチング。鉛筆画・スケッチ・絵本調のNPR表現。暗いほど線が増えて交差する（4段階）。線はUV空間に固定されるためオブジェクトに張り付いて見える。",
  unityFiles: [
    {
      fileName: "ShaderLib_Hatching.shader",
      source: `Shader "ShaderLib/Hatching"
{
    Properties
    {
        _PaperColor ("Paper Color", Color) = (0.96, 0.94, 0.88, 1)
        _InkColor ("Ink Color", Color) = (0.15, 0.12, 0.1, 1)
        _Frequency ("Line Frequency", Range(5, 80)) = 30
        _InkStrength ("Ink Strength", Range(0, 1)) = 0.9
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Opaque"
            "RenderPipeline" = "UniversalPipeline"
            "Queue" = "Geometry"
        }

        Pass
        {
            Name "Hatching"
            Tags { "LightMode" = "UniversalForward" }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
                float2 uv         : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float2 uv          : TEXCOORD0;
                float3 normalWS    : TEXCOORD1;
            };

            CBUFFER_START(UnityPerMaterial)
                half4 _PaperColor;
                half4 _InkColor;
                half  _Frequency;
                half  _InkStrength;
            CBUFFER_END

            // 指定角度の斜線（1 = 線上）
            float Lines(float2 uv, float angle)
            {
                float s = sin(angle);
                float c = cos(angle);
                float v = uv.x * c - uv.y * s;
                return 1.0 - smoothstep(0.35, 0.5, abs(frac(v * _Frequency) * 2.0 - 1.0));
            }

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                OUT.uv = IN.uv;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float3 normalWS = normalize(IN.normalWS);
                Light mainLight = GetMainLight();
                half shade = saturate(dot(normalWS, mainLight.direction))
                           * mainLight.shadowAttenuation;

                // 暗いほど角度の違う線を重ねる（クロスハッチ）
                half ink = 0;
                if (shade < 0.85) ink = max(ink, Lines(IN.uv, 0.785));
                if (shade < 0.6)  ink = max(ink, Lines(IN.uv, -0.785));
                if (shade < 0.35) ink = max(ink, Lines(IN.uv, 0.262));
                if (shade < 0.15) ink = max(ink, Lines(IN.uv, -0.262));

                half3 color = lerp(_PaperColor.rgb, _InkColor.rgb, ink * _InkStrength);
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
    vertex: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalWS;
      void main() {
        vUv = uv;
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uPaperColor;
      uniform vec3 uInkColor;
      uniform float uFrequency;
      uniform float uInkStrength;
      uniform vec3 uLightDir;
      varying vec2 vUv;
      varying vec3 vNormalWS;

      float lines(vec2 uv, float angle) {
        float s = sin(angle);
        float c = cos(angle);
        float v = uv.x * c - uv.y * s;
        return 1.0 - smoothstep(0.35, 0.5, abs(fract(v * uFrequency) * 2.0 - 1.0));
      }

      void main() {
        vec3 N = normalize(vNormalWS);
        float shade = max(dot(N, normalize(uLightDir)), 0.0);

        float ink = 0.0;
        if (shade < 0.85) ink = max(ink, lines(vUv, 0.785));
        if (shade < 0.6)  ink = max(ink, lines(vUv, -0.785));
        if (shade < 0.35) ink = max(ink, lines(vUv, 0.262));
        if (shade < 0.15) ink = max(ink, lines(vUv, -0.262));

        vec3 color = mix(uPaperColor, uInkColor, ink * uInkStrength);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uPaperColor: { value: [0.96, 0.94, 0.88] },
      uInkColor: { value: [0.15, 0.12, 0.1] },
      uFrequency: { value: 30 },
      uInkStrength: { value: 0.9 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
    },
    params: [
      { key: "uPaperColor", label: "Paper Color", type: "color", default: "#f5f0e0" },
      { key: "uInkColor", label: "Ink Color", type: "color", default: "#261f1a" },
      { key: "uFrequency", label: "Frequency", type: "range", min: 5, max: 80, step: 1, default: 30 },
      { key: "uInkStrength", label: "Ink Strength", type: "range", min: 0, max: 1, step: 0.01, default: 0.9 },
    ],
  },
};
