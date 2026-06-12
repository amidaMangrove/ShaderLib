// Fake SSS — 厚み近似の逆光透過（サブサーフェススキャタリングの軽量版）
export default {
  id: "fakeSSS",
  name: "Fake SSS / Translucency",
  category: "Surface",
  description:
    "ライトの逆方向に法線で歪ませたベクトルと視線の一致度で「光が透ける」表現を近似する定番テクニック。葉・肌・蝋・ゼリー・氷に。本物のSSSと違いライト1本分の計算だけなので超軽量でQuest向き。光源の反対側から見ると縁が透けて光る。",
  unityFiles: [
    {
      fileName: "ShaderLib_FakeSSS.shader",
      source: `Shader "ShaderLib/FakeSSS"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (0.9, 0.45, 0.4, 1)
        [HDR] _SSSColor ("SSS Color", Color) = (1.5, 0.4, 0.25, 1)
        _Distortion ("Normal Distortion", Range(0, 1)) = 0.4
        _Power ("Power", Range(1, 16)) = 4
        _Intensity ("Intensity", Range(0, 3)) = 1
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
            Name "FakeSSS"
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
                half4  _SSSColor;
                half   _Distortion;
                half   _Power;
                half   _Intensity;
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

                // 透過: ライトの逆方向（法線で歪ませる）と視線の一致度
                float3 transDir = normalize(-mainLight.direction + normalWS * _Distortion);
                half trans = pow(saturate(dot(viewDirWS, transDir)), _Power) * _Intensity;
                color += _SSSColor.rgb * trans * mainLight.color;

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
      uniform vec3 uSSSColor;
      uniform float uDistortion;
      uniform float uPower;
      uniform float uIntensity;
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

        vec3 transDir = normalize(-L + N * uDistortion);
        float trans = pow(clamp(dot(V, transDir), 0.0, 1.0), uPower) * uIntensity;
        color += uSSSColor * trans * uLightColor * 2.0;

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uBaseColor: { value: [0.9, 0.45, 0.4] },
      uSSSColor: { value: [1.0, 0.3, 0.2] },
      uDistortion: { value: 0.4 },
      uPower: { value: 4 },
      uIntensity: { value: 1 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uBaseColor", label: "Base Color", type: "color", default: "#e67366" },
      { key: "uSSSColor", label: "SSS Color", type: "color", default: "#ff4d33" },
      { key: "uDistortion", label: "Distortion", type: "range", min: 0, max: 1, step: 0.01, default: 0.4 },
      { key: "uPower", label: "Power", type: "range", min: 1, max: 16, step: 0.1, default: 4 },
      { key: "uIntensity", label: "Intensity", type: "range", min: 0, max: 3, step: 0.05, default: 1 },
    ],
  },
};
