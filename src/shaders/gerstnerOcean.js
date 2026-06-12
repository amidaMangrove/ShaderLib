// Gerstner Ocean — ゲルストナー波3波合成の頂点アニメ海面
export default {
  id: "gerstnerOcean",
  name: "Gerstner Ocean",
  category: "Environment",
  description:
    "ゲルストナー波（横方向にも頂点が動き波頭が尖る）を3波合成して頂点で海面を動かす本格波。解析的に法線も算出し、波高で深い色⇔波頭色をブレンド、フレネル空反射＋太陽スペキュラ付き。Unityでは分割数の多い平面メッシュ（ProBuilder等）に適用する。Steepnessの合計が1を超えると波が巻き込んで破綻する点も学べる。",
  unityFiles: [
    {
      fileName: "ShaderLib_GerstnerOcean.shader",
      source: `// 分割数の多い平面メッシュに適用（標準Planeでは頂点不足。ProBuilder推奨）
Shader "ShaderLib/GerstnerOcean"
{
    Properties
    {
        _DeepColor ("Deep Color", Color) = (0.02, 0.18, 0.3, 1)
        _CrestColor ("Crest Color", Color) = (0.5, 0.85, 0.9, 1)
        _SkyColor ("Sky (Fresnel) Color", Color) = (0.65, 0.8, 0.95, 1)
        _Wavelength ("Wavelength", Range(0.5, 8)) = 2.5
        _Steepness ("Steepness", Range(0, 1)) = 0.45
        _Speed ("Speed", Range(0, 3)) = 1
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
            Name "GerstnerOcean"
            Tags { "LightMode" = "UniversalForward" }

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float3 positionWS  : TEXCOORD0;
                float3 normalWS    : TEXCOORD1;
                float  height      : TEXCOORD2;
            };

            CBUFFER_START(UnityPerMaterial)
                half4 _DeepColor;
                half4 _CrestColor;
                half4 _SkyColor;
                half  _Wavelength;
                half  _Steepness;
                half  _Speed;
            CBUFFER_END

            // 1波分のゲルストナー変位と法線項を加算
            void GerstnerWave(float2 dir, float wavelength, float steepness,
                              float speedMul, float2 posXZ, float t,
                              inout float3 disp, inout float3 normalAcc)
            {
                float k = 6.28318 / wavelength;
                float c = sqrt(9.8 / k) * speedMul;
                float f = k * (dot(dir, posXZ) - c * t);
                float a = steepness / k;

                disp.x += dir.x * a * cos(f);
                disp.y += a * sin(f);
                disp.z += dir.y * a * cos(f);

                normalAcc.x -= dir.x * steepness * cos(f);
                normalAcc.y -= steepness * sin(f);
                normalAcc.z -= dir.y * steepness * cos(f);
            }

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                float3 positionWS = TransformObjectToWorld(IN.positionOS.xyz);
                float t = _Time.y * _Speed;

                float3 disp = 0;
                float3 nAcc = 0;
                GerstnerWave(normalize(float2(1.0, 0.6)), _Wavelength,
                             _Steepness * 0.55, 1.0, positionWS.xz, t, disp, nAcc);
                GerstnerWave(normalize(float2(-0.7, 1.0)), _Wavelength * 0.55,
                             _Steepness * 0.35, 1.3, positionWS.xz, t, disp, nAcc);
                GerstnerWave(normalize(float2(0.9, -0.8)), _Wavelength * 0.3,
                             _Steepness * 0.25, 1.7, positionWS.xz, t, disp, nAcc);

                positionWS += disp;
                OUT.positionWS = positionWS;
                OUT.normalWS = normalize(float3(nAcc.x, 1.0 + nAcc.y, nAcc.z));
                OUT.height = disp.y;
                OUT.positionHCS = TransformWorldToHClip(positionWS);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float3 normalWS  = normalize(IN.normalWS);
                float3 viewDirWS = normalize(GetWorldSpaceViewDir(IN.positionWS));
                Light mainLight = GetMainLight();

                // 波高で深い色⇔波頭色
                half crest = saturate(IN.height * 2.5 + 0.3);
                half3 color = lerp(_DeepColor.rgb, _CrestColor.rgb, crest);

                // フレネル空反射 + 太陽スペキュラ
                half fresnel = pow(1.0 - saturate(dot(normalWS, viewDirWS)), 4.0);
                color = lerp(color, _SkyColor.rgb, fresnel * 0.8);

                float3 halfDir = normalize(mainLight.direction + viewDirWS);
                half spec = pow(saturate(dot(normalWS, halfDir)), 128.0);
                color += mainLight.color * spec;

                half NdotL = saturate(dot(normalWS, mainLight.direction));
                color *= (NdotL * 0.5 + 0.5);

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
    defaultMesh: "quad",
    meshRotation: [-Math.PI / 2, 0, 0],
    meshScale: 3,
    meshY: -0.4,
    environment: true,
    vertex: /* glsl */ `
      uniform float uWavelength;
      uniform float uSteepness;
      uniform float uSpeed;
      uniform float uTime;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;
      varying float vHeight;

      void gerstnerWave(vec2 dir, float wavelength, float steepness, float speedMul,
                        vec2 posXZ, float t, inout vec3 disp, inout vec3 nAcc) {
        float k = 6.28318 / wavelength;
        float c = sqrt(9.8 / k) * speedMul;
        float f = k * (dot(dir, posXZ) - c * t);
        float a = steepness / k;
        disp.x += dir.x * a * cos(f);
        disp.y += a * sin(f);
        disp.z += dir.y * a * cos(f);
        nAcc.x -= dir.x * steepness * cos(f);
        nAcc.y -= steepness * sin(f);
        nAcc.z -= dir.y * steepness * cos(f);
      }

      void main() {
        vec3 positionWS = (modelMatrix * vec4(position, 1.0)).xyz;
        float t = uTime * uSpeed;

        vec3 disp = vec3(0.0);
        vec3 nAcc = vec3(0.0);
        gerstnerWave(normalize(vec2(1.0, 0.6)), uWavelength, uSteepness * 0.55, 1.0,
                     positionWS.xz, t, disp, nAcc);
        gerstnerWave(normalize(vec2(-0.7, 1.0)), uWavelength * 0.55, uSteepness * 0.35,
                     1.3, positionWS.xz, t, disp, nAcc);
        gerstnerWave(normalize(vec2(0.9, -0.8)), uWavelength * 0.3, uSteepness * 0.25,
                     1.7, positionWS.xz, t, disp, nAcc);

        positionWS += disp;
        vPositionWS = positionWS;
        vNormalWS = normalize(vec3(nAcc.x, 1.0 + nAcc.y, nAcc.z));
        vHeight = disp.y;
        gl_Position = projectionMatrix * viewMatrix * vec4(positionWS, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uDeepColor;
      uniform vec3 uCrestColor;
      uniform vec3 uSkyColor;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;
      varying float vHeight;

      void main() {
        vec3 N = normalize(vNormalWS);
        vec3 V = normalize(cameraPosition - vPositionWS);
        vec3 L = normalize(uLightDir);

        float crest = clamp(vHeight * 2.5 + 0.3, 0.0, 1.0);
        vec3 color = mix(uDeepColor, uCrestColor, crest);

        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
        color = mix(color, uSkyColor, fresnel * 0.8);

        vec3 H = normalize(L + V);
        color += uLightColor * pow(max(dot(N, H), 0.0), 128.0);
        color *= (max(dot(N, L), 0.0) * 0.5 + 0.5);

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uDeepColor: { value: [0.02, 0.18, 0.3] },
      uCrestColor: { value: [0.5, 0.85, 0.9] },
      uSkyColor: { value: [0.65, 0.8, 0.95] },
      uWavelength: { value: 2.5 },
      uSteepness: { value: 0.45 },
      uSpeed: { value: 1 },
      uTime: { value: 0 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
    },
    params: [
      { key: "uDeepColor", label: "Deep Color", type: "color", default: "#052e4d" },
      { key: "uCrestColor", label: "Crest Color", type: "color", default: "#80d9e6" },
      { key: "uSkyColor", label: "Sky Color", type: "color", default: "#a6ccf2" },
      { key: "uWavelength", label: "Wavelength", type: "range", min: 0.5, max: 8, step: 0.1, default: 2.5 },
      { key: "uSteepness", label: "Steepness", type: "range", min: 0, max: 1, step: 0.01, default: 0.45 },
      { key: "uSpeed", label: "Speed", type: "range", min: 0, max: 3, step: 0.05, default: 1 },
    ],
  },
};
