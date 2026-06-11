// Water — ノーマルスクロール＋フレネル＋深度カラー＋フォーム＋簡易屈折の水面
export default {
  id: "water",
  name: "Water",
  category: "Environment",
  description:
    "スクロールするノイズ法線・フレネル反射・水深による色変化・水際フォーム・簡易屈折を備えた水面シェーダー。水たまり、川、湖、プールに。URP Assetの「Depth Texture」と「Opaque Texture」の両方が必要。プレビューでは水平の水面が柱と交差し、水際にフォームが出る。",
  unityFiles: [
    {
      fileName: "ShaderLib_Water.shader",
      source: `// 注意: URP Asset の「Depth Texture」「Opaque Texture」を両方有効にしてください
Shader "ShaderLib/Water"
{
    Properties
    {
        _ShallowColor ("Shallow Color", Color) = (0.3, 0.8, 0.9, 1)
        _DeepColor ("Deep Color", Color) = (0.02, 0.15, 0.3, 1)
        _ReflectColor ("Reflect (Sky) Color", Color) = (0.6, 0.75, 0.9, 1)
        _DepthDistance ("Depth Distance", Range(0.1, 5)) = 1.2
        _WaveScale ("Wave Scale", Range(0.5, 20)) = 6
        _WaveSpeed ("Wave Speed", Range(0, 2)) = 0.4
        _FoamWidth ("Foam Width", Range(0, 1)) = 0.25
        _RefractionStrength ("Refraction", Range(0, 0.2)) = 0.05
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
            Name "Water"

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareOpaqueTexture.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float2 uv         : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float2 uv          : TEXCOORD0;
                float3 positionWS  : TEXCOORD1;
            };

            CBUFFER_START(UnityPerMaterial)
                half4 _ShallowColor;
                half4 _DeepColor;
                half4 _ReflectColor;
                half  _DepthDistance;
                half  _WaveScale;
                half  _WaveSpeed;
                half  _FoamWidth;
                half  _RefractionStrength;
            CBUFFER_END

            float Hash21(float2 p)
            {
                p = frac(p * float2(123.34, 456.21));
                p += dot(p, p + 45.32);
                return frac(p.x * p.y);
            }

            float ValueNoise(float2 p)
            {
                float2 i = floor(p);
                float2 f = frac(p);
                f = f * f * (3.0 - 2.0 * f);
                return lerp(lerp(Hash21(i), Hash21(i + float2(1, 0)), f.x),
                            lerp(Hash21(i + float2(0, 1)), Hash21(i + float2(1, 1)), f.x),
                            f.y);
            }

            float Fbm(float2 p)
            {
                float v = 0.0;
                float amp = 0.5;
                for (int k = 0; k < 4; k++) { v += amp * ValueNoise(p); p *= 2.0; amp *= 0.5; }
                return v;
            }

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                OUT.positionHCS = posInputs.positionCS;
                OUT.positionWS  = posInputs.positionWS;
                OUT.uv = IN.uv;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float2 uv = IN.uv * _WaveScale;
                float t = _Time.y * _WaveSpeed;

                // スクロールする2層ノイズから擬似法線を作る
                float n1 = Fbm(uv + t * float2(0.6, 0.2));
                float n2 = Fbm(uv * 1.7 - t * float2(0.3, 0.5) + 3.1);
                float3 normalWS = normalize(float3((n1 - 0.5) * 0.6, 1.0, (n2 - 0.5) * 0.6));

                // 水深（シーン深度との差分）
                float2 screenUV = IN.positionHCS.xy / _ScaledScreenParams.xy;
                float sceneDepth = LinearEyeDepth(SampleSceneDepth(screenUV), _ZBufferParams);
                float depthDiff = max(sceneDepth - IN.positionHCS.w, 0.0);

                // 簡易屈折（水深が浅いほど弱める）
                float2 refrUV = screenUV + (float2(n1, n2) - 0.5)
                              * _RefractionStrength * saturate(depthDiff);
                half3 sceneColor = SampleSceneColor(refrUV);

                // 深度カラー: 浅い→透けた水底、深い→濃い水色
                half depthT = saturate(depthDiff / _DepthDistance);
                half3 color = lerp(sceneColor * _ShallowColor.rgb, _DeepColor.rgb, depthT);

                // フレネル反射（空の色）
                float3 viewDirWS = normalize(GetWorldSpaceViewDir(IN.positionWS));
                half fresnel = pow(1.0 - saturate(dot(normalWS, viewDirWS)), 4.0);
                color = lerp(color, _ReflectColor.rgb, fresnel * 0.7);

                // 水際フォーム（ノイズで切る）
                half foamMask = 1.0 - saturate(depthDiff / max(_FoamWidth, 0.001));
                half foam = foamMask * smoothstep(0.4, 0.6, Fbm(uv * 4.0 - t * 2.0));
                color += foam;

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
    meshY: -0.5,
    environment: true,
    needsScene: true,
    vertex: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vPositionWS;
      varying float vViewZ;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vPositionWS = worldPos.xyz;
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
      uniform float uTime;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform vec3 uReflectColor;
      uniform float uDepthDistance;
      uniform float uWaveScale;
      uniform float uWaveSpeed;
      uniform float uFoamWidth;
      uniform float uRefraction;
      varying vec2 vUv;
      varying vec3 vPositionWS;
      varying float vViewZ;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float valueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
                   mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float amp = 0.5;
        for (int k = 0; k < 4; k++) { v += amp * valueNoise(p); p *= 2.0; amp *= 0.5; }
        return v;
      }
      float linearEyeDepth(float depth) {
        return -(uCameraNear * uCameraFar) /
               ((uCameraFar - uCameraNear) * depth - uCameraFar);
      }

      void main() {
        vec2 uv = vUv * uWaveScale;
        float t = uTime * uWaveSpeed;

        float n1 = fbm(uv + t * vec2(0.6, 0.2));
        float n2 = fbm(uv * 1.7 - t * vec2(0.3, 0.5) + 3.1);
        vec3 N = normalize(vec3((n1 - 0.5) * 0.6, 1.0, (n2 - 0.5) * 0.6));

        vec2 screenUV = gl_FragCoord.xy / uResolution;
        float sceneDepth = linearEyeDepth(texture2D(uSceneDepth, screenUV).x);
        float depthDiff = max(sceneDepth - vViewZ, 0.0);

        vec2 refrUV = screenUV + (vec2(n1, n2) - 0.5) * uRefraction * clamp(depthDiff, 0.0, 1.0);
        vec3 sceneColor = pow(texture2D(uSceneColor, refrUV).rgb, vec3(1.0 / 2.2));

        float depthT = clamp(depthDiff / uDepthDistance, 0.0, 1.0);
        vec3 color = mix(sceneColor * uShallowColor, uDeepColor, depthT);

        vec3 V = normalize(cameraPosition - vPositionWS);
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
        color = mix(color, uReflectColor, fresnel * 0.7);

        float foamMask = 1.0 - clamp(depthDiff / max(uFoamWidth, 0.001), 0.0, 1.0);
        float foam = foamMask * smoothstep(0.4, 0.6, fbm(uv * 4.0 - t * 2.0));
        color += foam;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uSceneColor: { value: null },
      uSceneDepth: { value: null },
      uResolution: { value: [1, 1] },
      uCameraNear: { value: 0.1 },
      uCameraFar: { value: 100 },
      uTime: { value: 0 },
      uShallowColor: { value: [0.3, 0.8, 0.9] },
      uDeepColor: { value: [0.02, 0.15, 0.3] },
      uReflectColor: { value: [0.6, 0.75, 0.9] },
      uDepthDistance: { value: 1.2 },
      uWaveScale: { value: 6 },
      uWaveSpeed: { value: 0.4 },
      uFoamWidth: { value: 0.25 },
      uRefraction: { value: 0.05 },
    },
    params: [
      { key: "uShallowColor", label: "Shallow Color", type: "color", default: "#4dcce6" },
      { key: "uDeepColor", label: "Deep Color", type: "color", default: "#05264d" },
      { key: "uReflectColor", label: "Reflect Color", type: "color", default: "#99bfe6" },
      { key: "uDepthDistance", label: "Depth Distance", type: "range", min: 0.1, max: 5, step: 0.05, default: 1.2 },
      { key: "uWaveScale", label: "Wave Scale", type: "range", min: 0.5, max: 20, step: 0.5, default: 6 },
      { key: "uWaveSpeed", label: "Wave Speed", type: "range", min: 0, max: 2, step: 0.02, default: 0.4 },
      { key: "uFoamWidth", label: "Foam Width", type: "range", min: 0, max: 1, step: 0.01, default: 0.25 },
      { key: "uRefraction", label: "Refraction", type: "range", min: 0, max: 0.2, step: 0.002, default: 0.05 },
    ],
  },
};
