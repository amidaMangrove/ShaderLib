// Anisotropic — Kajiya-Kayの異方性スペキュラ（髪・ヘアライン金属）
export default {
  id: "anisotropic",
  name: "Anisotropic Specular",
  category: "Surface",
  description:
    "タンジェント方向に伸びるKajiya-Kay異方性ハイライト。髪の「天使の輪」、ヘアライン加工の金属、CD盤に。Shiftでハイライト位置を法線方向にずらせる（髪では2層ずらして重ねるのが定番）。Unity版はメッシュのTANGENTを使用、プレビューは球面の緯線方向をタンジェントとして輪状のハイライトを出す。",
  unityFiles: [
    {
      fileName: "ShaderLib_Anisotropic.shader",
      source: `Shader "ShaderLib/Anisotropic"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (0.35, 0.25, 0.2, 1)
        _SpecColor1 ("Specular Color", Color) = (1, 0.9, 0.7, 1)
        _Shift ("Tangent Shift", Range(-1, 1)) = 0
        _AnisoExponent ("Exponent", Range(8, 256)) = 64
        _SpecIntensity ("Spec Intensity", Range(0, 3)) = 1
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
            Name "Anisotropic"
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
                float4 tangentOS  : TANGENT;
                float2 uv         : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float2 uv          : TEXCOORD0;
                float3 normalWS    : TEXCOORD1;
                float3 tangentWS   : TEXCOORD2;
                float3 positionWS  : TEXCOORD3;
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4  _BaseColor;
                half4  _SpecColor1;
                half   _Shift;
                half   _AnisoExponent;
                half   _SpecIntensity;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                VertexNormalInputs normInputs = GetVertexNormalInputs(IN.normalOS, IN.tangentOS);
                OUT.positionHCS = posInputs.positionCS;
                OUT.positionWS  = posInputs.positionWS;
                OUT.normalWS  = normInputs.normalWS;
                OUT.tangentWS = normInputs.tangentWS;
                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                half4 albedo = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv) * _BaseColor;

                float3 normalWS  = normalize(IN.normalWS);
                float3 viewDirWS = normalize(GetWorldSpaceViewDir(IN.positionWS));

                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));
                half3 color = albedo.rgb * (mainLight.color * NdotL + SampleSH(normalWS));

                // Kajiya-Kay: タンジェント（シフト付き）とハーフベクトル
                float3 T = normalize(normalize(IN.tangentWS) + normalWS * _Shift);
                float3 H = normalize(mainLight.direction + viewDirWS);
                float TdotH = dot(T, H);
                half aniso = pow(sqrt(max(1.0 - TdotH * TdotH, 0.001)), _AnisoExponent);

                color += _SpecColor1.rgb * aniso * _SpecIntensity
                       * mainLight.color * NdotL;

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
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vPositionWS = worldPos.xyz;
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uSpecColor;
      uniform float uShift;
      uniform float uExponent;
      uniform float uSpecIntensity;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;

      void main() {
        vec3 N = normalize(vNormalWS);
        vec3 V = normalize(cameraPosition - vPositionWS);
        vec3 L = normalize(uLightDir);

        float NdotL = max(dot(N, L), 0.0);
        vec3 color = uBaseColor * (uLightColor * NdotL + uAmbientColor * 3.0);

        // 擬似タンジェント: 緯線方向（UnityではTANGENT属性を使用）
        vec3 T0 = normalize(cross(vec3(0.0, 1.0, 0.0), N) + vec3(0.001));
        vec3 T = normalize(T0 + N * uShift);
        vec3 H = normalize(L + V);
        float TdotH = dot(T, H);
        float aniso = pow(sqrt(max(1.0 - TdotH * TdotH, 0.001)), uExponent);

        color += uSpecColor * aniso * uSpecIntensity * uLightColor * NdotL;

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uBaseColor: { value: [0.35, 0.25, 0.2] },
      uSpecColor: { value: [1.0, 0.9, 0.7] },
      uShift: { value: 0 },
      uExponent: { value: 64 },
      uSpecIntensity: { value: 1 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uBaseColor", label: "Base Color", type: "color", default: "#594033" },
      { key: "uSpecColor", label: "Spec Color", type: "color", default: "#ffe6b3" },
      { key: "uShift", label: "Tangent Shift", type: "range", min: -1, max: 1, step: 0.02, default: 0 },
      { key: "uExponent", label: "Exponent", type: "range", min: 8, max: 256, step: 4, default: 64 },
      { key: "uSpecIntensity", label: "Intensity", type: "range", min: 0, max: 3, step: 0.05, default: 1 },
    ],
  },
};
