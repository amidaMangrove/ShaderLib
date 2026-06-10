// Highlight / Selection — 選択・注目対象の強調（リム＋パルス＋カラーオーバーレイ）
export default {
  id: "highlightSelection",
  name: "Highlight / Selection",
  category: "Utility",
  description:
    "リムハイライトと脈動（Pulse）、カラーオーバーレイで対象を強調するシェーダー。インタラクト可能オブジェクト、注視対象、クエスト対象の表示に。スクリプトから _HighlightColor / _PulseSpeed を切り替えて状態表現できる。",
  unityFiles: [
    {
      fileName: "ShaderLib_HighlightSelection.shader",
      source: `Shader "ShaderLib/HighlightSelection"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (1, 1, 1, 1)
        [HDR] _HighlightColor ("Highlight Color", Color) = (1, 0.8, 0.2, 1)
        _RimPower ("Rim Power", Range(0.5, 8)) = 2.5
        _RimIntensity ("Rim Intensity", Range(0, 3)) = 1.2
        _PulseSpeed ("Pulse Speed", Range(0, 10)) = 3
        _Overlay ("Color Overlay", Range(0, 1)) = 0.15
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
            Name "ForwardLit"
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
                float3 positionWS  : TEXCOORD2;
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4  _BaseColor;
                half4  _HighlightColor;
                half   _RimPower;
                half   _RimIntensity;
                half   _PulseSpeed;
                half   _Overlay;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                OUT.positionHCS = posInputs.positionCS;
                OUT.positionWS  = posInputs.positionWS;
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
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

                // 脈動（0〜1）
                half pulse = 0.5 + 0.5 * sin(_Time.y * _PulseSpeed);

                // リムハイライト + カラーオーバーレイ
                half rim = pow(1.0 - saturate(dot(normalWS, viewDirWS)), _RimPower);
                color += _HighlightColor.rgb * rim * _RimIntensity * pulse;
                color = lerp(color, _HighlightColor.rgb, _Overlay * pulse);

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
      uniform vec3 uHighlightColor;
      uniform float uRimPower;
      uniform float uRimIntensity;
      uniform float uPulseSpeed;
      uniform float uOverlay;
      uniform float uTime;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;

      void main() {
        vec3 N = normalize(vNormalWS);
        vec3 V = normalize(cameraPosition - vPositionWS);
        float NdotL = max(dot(N, normalize(uLightDir)), 0.0);
        vec3 color = uBaseColor * (uLightColor * NdotL + uAmbientColor * 3.0);

        float pulse = 0.5 + 0.5 * sin(uTime * uPulseSpeed);
        float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), uRimPower);
        color += uHighlightColor * rim * uRimIntensity * pulse * 2.0;
        color = mix(color, uHighlightColor, uOverlay * pulse);

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uBaseColor: { value: [0.4, 0.42, 0.5] },
      uHighlightColor: { value: [1.0, 0.65, 0.15] },
      uRimPower: { value: 2.5 },
      uRimIntensity: { value: 1.2 },
      uPulseSpeed: { value: 3.0 },
      uOverlay: { value: 0.15 },
      uTime: { value: 0 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uBaseColor", label: "Base Color", type: "color", default: "#a8acb8" },
      { key: "uHighlightColor", label: "Highlight Color", type: "color", default: "#ffae26" },
      { key: "uRimPower", label: "Rim Power", type: "range", min: 0.5, max: 8, step: 0.1, default: 2.5 },
      { key: "uRimIntensity", label: "Rim Intensity", type: "range", min: 0, max: 3, step: 0.05, default: 1.2 },
      { key: "uPulseSpeed", label: "Pulse Speed", type: "range", min: 0, max: 10, step: 0.1, default: 3 },
      { key: "uOverlay", label: "Color Overlay", type: "range", min: 0, max: 1, step: 0.01, default: 0.15 },
    ],
  },
};
