// Vertex Displacement / Wobble — 頂点を揺らす・変形させる
export default {
  id: "vertexWobble",
  name: "Vertex Wobble",
  category: "Vertex",
  description:
    "サイン波＋ノイズで頂点を法線方向・指定方向に揺らすシェーダー。スライム・ゼリー・被ダメージのぷるぷる・魔法的な歪み・不安定な空間表現に。Amplitude/Frequency/Speedと方向性Wobbleを調整でき、頂点カラーRをマスクにして部分的にだけ揺らせる（Maskオン時は上半分だけ揺れる）。",
  unityFiles: [
    {
      fileName: "ShaderLib_VertexWobble.shader",
      source: `Shader "ShaderLib/VertexWobble"
{
    Properties
    {
        _BaseColor ("Base Color", Color) = (0.4, 0.8, 0.6, 1)
        _Amplitude ("Amplitude", Range(0, 0.5)) = 0.12
        _Frequency ("Frequency", Range(0, 20)) = 6
        _Speed ("Speed", Range(0, 10)) = 3
        _DirWobble ("Directional Wobble", Vector) = (0, 0, 0, 0)
        [Toggle] _UseVertexMask ("Use Vertex Color R Mask", Float) = 0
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
            Name "VertexWobble"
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
                half4  color      : COLOR;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float3 normalWS    : TEXCOORD0;
            };

            CBUFFER_START(UnityPerMaterial)
                half4  _BaseColor;
                half   _Amplitude;
                half   _Frequency;
                half   _Speed;
                float4 _DirWobble;
                half   _UseVertexMask;
            CBUFFER_END

            float Hash31(float3 p)
            {
                p = frac(p * 0.3183099 + 0.1);
                p *= 17.0;
                return frac(p.x * p.y * p.z * (p.x + p.y + p.z));
            }

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                float3 posOS = IN.positionOS.xyz;
                float t = _Time.y * _Speed;

                // 揺れマスク（頂点カラーR、未使用なら全体）
                half mask = lerp(1.0, IN.color.r, _UseVertexMask);

                // サイン波＋ノイズで法線方向に膨張収縮
                float wave = sin(t + posOS.x * _Frequency)
                           * cos(t * 0.8 + posOS.y * _Frequency)
                           * sin(t * 1.2 + posOS.z * _Frequency);
                float noise = Hash31(floor(posOS * _Frequency) + floor(t)) - 0.5;
                float disp = (wave + noise * 0.6) * _Amplitude * mask;

                posOS += IN.normalOS * disp;
                // 方向性Wobble（全体を揺らす）
                posOS += _DirWobble.xyz * sin(t * 1.5) * mask;

                OUT.positionHCS = TransformObjectToHClip(posOS);
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float3 normalWS = normalize(IN.normalWS);
                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));
                half3 color = _BaseColor.rgb * (mainLight.color * NdotL + SampleSH(normalWS));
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
    vertexColors: true,
    vertex: /* glsl */ `
      attribute vec4 vcol;
      uniform float uAmplitude;
      uniform float uFrequency;
      uniform float uSpeed;
      uniform vec3 uDirWobble;
      uniform float uUseMask;
      uniform float uTime;
      varying vec3 vNormalWS;
      varying float vDisp;

      float hash31(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      void main() {
        vec3 posOS = position;
        float t = uTime * uSpeed;
        float mask = mix(1.0, vcol.r, uUseMask);

        float wave = sin(t + posOS.x * uFrequency)
                   * cos(t * 0.8 + posOS.y * uFrequency)
                   * sin(t * 1.2 + posOS.z * uFrequency);
        float noise = hash31(floor(posOS * uFrequency) + floor(t)) - 0.5;
        float disp = (wave + noise * 0.6) * uAmplitude * mask;
        vDisp = disp;

        posOS += normal * disp;
        posOS += uDirWobble * sin(t * 1.5) * mask;

        vNormalWS = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(posOS, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec3 vNormalWS;
      varying float vDisp;

      void main() {
        vec3 N = normalize(vNormalWS);
        float NdotL = max(dot(N, normalize(uLightDir)), 0.0);
        // 伸びている所を少し明るく見せる
        vec3 base = uBaseColor * (1.0 + vDisp * 1.5);
        vec3 color = base * (uLightColor * NdotL + uAmbientColor * 3.0);
        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uBaseColor: { value: [0.3, 0.75, 0.55] },
      uAmplitude: { value: 0.12 },
      uFrequency: { value: 6 },
      uSpeed: { value: 3 },
      uDirWobble: { value: [0, 0, 0] },
      uUseMask: { value: 0 },
      uTime: { value: 0 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uBaseColor", label: "Base Color", type: "color", default: "#4dbf8c" },
      { key: "uAmplitude", label: "Amplitude", type: "range", min: 0, max: 0.5, step: 0.005, default: 0.12 },
      { key: "uFrequency", label: "Frequency", type: "range", min: 0, max: 20, step: 0.2, default: 6 },
      { key: "uSpeed", label: "Speed", type: "range", min: 0, max: 10, step: 0.1, default: 3 },
      { key: "uUseMask", label: "Use Vertex Mask (top only)", type: "range", min: 0, max: 1, step: 1, default: 0 },
    ],
  },
};
