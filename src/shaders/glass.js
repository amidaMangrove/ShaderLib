// Glass — フレネル＋エッジハイライト＋簡易屈折＋デプスフェードのガラス
export default {
  id: "glass",
  name: "Glass",
  category: "Transparent",
  description:
    "Camera Opaque Textureの屈折サンプリングにフレネル反射とエッジハイライトを重ねたガラスシェーダー。交差部分はデプスフェードで屈折を弱めて馴染ませる。窓・水槽・透明パネル・バリアに。URP Assetの「Depth Texture」「Opaque Texture」が必要。",
  unityFiles: [
    {
      fileName: "ShaderLib_Glass.shader",
      source: `// 注意: URP Asset の「Depth Texture」「Opaque Texture」を両方有効にしてください
Shader "ShaderLib/Glass"
{
    Properties
    {
        _Tint ("Tint", Color) = (0.85, 0.95, 1, 1)
        [HDR] _EdgeColor ("Edge Highlight", Color) = (1.2, 1.4, 1.6, 1)
        _FresnelPower ("Fresnel Power", Range(0.5, 8)) = 3
        _RefractionStrength ("Refraction", Range(0, 0.3)) = 0.08
        _DepthFadeDist ("Depth Fade", Range(0.01, 2)) = 0.3
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Transparent"
            "Queue" = "Transparent"
            "RenderPipeline" = "UniversalPipeline"
        }

        ZWrite On

        Pass
        {
            Name "Glass"

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareOpaqueTexture.hlsl"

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
                half4 _Tint;
                half4 _EdgeColor;
                half  _FresnelPower;
                half  _RefractionStrength;
                half  _DepthFadeDist;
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

                float2 screenUV = IN.positionHCS.xy / _ScaledScreenParams.xy;

                // デプスフェード: 他オブジェクトとの交差部は屈折を弱めて馴染ませる
                float sceneDepth = LinearEyeDepth(SampleSceneDepth(screenUV), _ZBufferParams);
                half fade = saturate((sceneDepth - IN.positionHCS.w) / _DepthFadeDist);

                // 法線のビュー空間XYで屈折方向を決める
                float3 normalVS = TransformWorldToViewDir(normalWS, true);
                float2 refrUV = screenUV - normalVS.xy * _RefractionStrength * fade;
                half3 sceneColor = SampleSceneColor(refrUV) * _Tint.rgb;

                // フレネル + エッジハイライト
                half fresnel = pow(1.0 - saturate(dot(normalWS, viewDirWS)), _FresnelPower);
                half3 color = sceneColor + _EdgeColor.rgb * fresnel;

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
    autoRotate: false,
    environment: true,
    needsScene: true,
    vertex: /* glsl */ `
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;
      varying float vViewZ;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vPositionWS = worldPos.xyz;
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        vec4 mvPosition = viewMatrix * worldPos;
        vViewZ = -mvPosition.z;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragment: /* glsl */ `
      uniform sampler2D uSceneColor;
      uniform sampler2D uSceneDepth;
      uniform vec2 uResolution;
      uniform float uCameraNear;
      uniform float uCameraFar;
      uniform vec3 uTint;
      uniform vec3 uEdgeColor;
      uniform float uFresnelPower;
      uniform float uRefraction;
      uniform float uDepthFadeDist;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;
      varying float vViewZ;

      float linearEyeDepth(float depth) {
        return -(uCameraNear * uCameraFar) /
               ((uCameraFar - uCameraNear) * depth - uCameraFar);
      }

      void main() {
        vec3 N = normalize(vNormalWS);
        vec3 V = normalize(cameraPosition - vPositionWS);
        vec2 screenUV = gl_FragCoord.xy / uResolution;

        float sceneDepth = linearEyeDepth(texture2D(uSceneDepth, screenUV).x);
        float fade = clamp((sceneDepth - vViewZ) / uDepthFadeDist, 0.0, 1.0);

        vec3 Nvs = normalize((viewMatrix * vec4(N, 0.0)).xyz);
        vec2 refrUV = clamp(screenUV - Nvs.xy * uRefraction * fade, 0.0, 1.0);
        vec3 sceneColor = pow(texture2D(uSceneColor, refrUV).rgb, vec3(1.0 / 2.2)) * uTint;

        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), uFresnelPower);
        vec3 color = sceneColor + uEdgeColor * fresnel * 1.5;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uSceneColor: { value: null },
      uSceneDepth: { value: null },
      uResolution: { value: [1, 1] },
      uCameraNear: { value: 0.1 },
      uCameraFar: { value: 100 },
      uTint: { value: [0.85, 0.95, 1.0] },
      uEdgeColor: { value: [1.0, 1.1, 1.2] },
      uFresnelPower: { value: 3 },
      uRefraction: { value: 0.08 },
      uDepthFadeDist: { value: 0.3 },
    },
    params: [
      { key: "uTint", label: "Tint", type: "color", default: "#d9f2ff" },
      { key: "uEdgeColor", label: "Edge Highlight", type: "color", default: "#ffffff" },
      { key: "uFresnelPower", label: "Fresnel Power", type: "range", min: 0.5, max: 8, step: 0.1, default: 3 },
      { key: "uRefraction", label: "Refraction", type: "range", min: 0, max: 0.3, step: 0.005, default: 0.08 },
      { key: "uDepthFadeDist", label: "Depth Fade", type: "range", min: 0.01, max: 2, step: 0.01, default: 0.3 },
    ],
  },
};
