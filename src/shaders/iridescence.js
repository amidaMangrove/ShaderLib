// Iridescence — 視線角度による虹色（薄膜干渉の近似）
export default {
  id: "iridescence",
  name: "Iridescence",
  category: "Surface",
  description:
    "視線と法線の角度（NdotV）をコサインパレットに通して虹色を出す薄膜干渉の近似。シャボン玉・甲虫・ホロカード・真珠に。Frequencyで色の周回数、Shiftで色相オフセットを調整。フレネルで縁ほど強く発色させる。",
  unityFiles: [
    {
      fileName: "ShaderLib_Iridescence.shader",
      source: `Shader "ShaderLib/Iridescence"
{
    Properties
    {
        _BaseColor ("Base Color", Color) = (0.08, 0.08, 0.12, 1)
        _Frequency ("Color Frequency", Range(0.5, 6)) = 2
        _Shift ("Hue Shift", Range(0, 1)) = 0
        _Intensity ("Intensity", Range(0, 3)) = 1.2
        _FresnelPower ("Fresnel Power", Range(0.2, 8)) = 1.5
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
            Name "Iridescence"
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
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float3 normalWS    : TEXCOORD0;
                float3 positionWS  : TEXCOORD1;
            };

            CBUFFER_START(UnityPerMaterial)
                half4 _BaseColor;
                half  _Frequency;
                half  _Shift;
                half  _Intensity;
                half  _FresnelPower;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                OUT.positionHCS = posInputs.positionCS;
                OUT.positionWS  = posInputs.positionWS;
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float3 normalWS  = normalize(IN.normalWS);
                float3 viewDirWS = normalize(GetWorldSpaceViewDir(IN.positionWS));
                half NdotV = saturate(dot(normalWS, viewDirWS));

                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));
                half3 color = _BaseColor.rgb
                            * (mainLight.color * NdotL + SampleSH(normalWS));

                // コサインパレットで角度→虹色
                half3 rainbow = 0.5 + 0.5 * cos(6.28318 *
                    (_Frequency * NdotV + half3(0.0, 0.33, 0.67) + _Shift));

                half fresnel = pow(1.0 - NdotV, _FresnelPower);
                color += rainbow * _Intensity * (fresnel * 0.75 + 0.25)
                       * (NdotL * 0.6 + 0.4);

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
    defaultMesh: "torusknot",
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
      uniform float uFrequency;
      uniform float uShift;
      uniform float uIntensity;
      uniform float uFresnelPower;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;

      void main() {
        vec3 N = normalize(vNormalWS);
        vec3 V = normalize(cameraPosition - vPositionWS);
        float NdotV = clamp(dot(N, V), 0.0, 1.0);

        float NdotL = max(dot(N, normalize(uLightDir)), 0.0);
        vec3 color = uBaseColor * (uLightColor * NdotL + uAmbientColor * 3.0);

        vec3 rainbow = 0.5 + 0.5 * cos(6.28318 *
            (uFrequency * NdotV + vec3(0.0, 0.33, 0.67) + uShift));

        float fresnel = pow(1.0 - NdotV, uFresnelPower);
        color += rainbow * uIntensity * (fresnel * 0.75 + 0.25)
               * (NdotL * 0.6 + 0.4);

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uBaseColor: { value: [0.08, 0.08, 0.12] },
      uFrequency: { value: 2 },
      uShift: { value: 0 },
      uIntensity: { value: 1.2 },
      uFresnelPower: { value: 1.5 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uBaseColor", label: "Base Color", type: "color", default: "#14141f" },
      { key: "uFrequency", label: "Frequency", type: "range", min: 0.5, max: 6, step: 0.1, default: 2 },
      { key: "uShift", label: "Hue Shift", type: "range", min: 0, max: 1, step: 0.01, default: 0 },
      { key: "uIntensity", label: "Intensity", type: "range", min: 0, max: 3, step: 0.05, default: 1.2 },
      { key: "uFresnelPower", label: "Fresnel Power", type: "range", min: 0.2, max: 8, step: 0.1, default: 1.5 },
    ],
  },
};
