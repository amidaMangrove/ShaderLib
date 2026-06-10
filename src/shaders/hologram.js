// Hologram — SFホログラム（リム＋スキャンライン＋フリッカー＋スクロール）
export default {
  id: "hologram",
  name: "Hologram",
  category: "Stylized",
  description:
    "リムライト・走査線・フリッカー・上昇スクロール帯を組み合わせたSFホログラム。加算ブレンドで背景に透けて発光する。XR UI、通信映像、スキャン演出に。走査線はワールドY基準なのでオブジェクトが動いても空間に固定される。",
  unityFiles: [
    {
      fileName: "ShaderLib_Hologram.shader",
      source: `Shader "ShaderLib/Hologram"
{
    Properties
    {
        [HDR] _BaseColor ("Hologram Color", Color) = (0.2, 0.8, 1.5, 1)
        _Alpha ("Alpha", Range(0, 1)) = 0.8
        _ScanDensity ("Scanline Density", Range(1, 100)) = 40
        _ScanSpeed ("Scan Speed", Range(0, 10)) = 2
        _ScrollSpeed ("Vertical Scroll Speed", Range(0, 5)) = 1
        _Flicker ("Flicker", Range(0, 1)) = 0.3
        _RimPower ("Rim Power", Range(0.5, 8)) = 2
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Transparent"
            "Queue" = "Transparent"
            "RenderPipeline" = "UniversalPipeline"
        }

        Blend SrcAlpha One
        ZWrite Off
        Cull Off

        Pass
        {
            Name "Hologram"

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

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
                half  _Alpha;
                half  _ScanDensity;
                half  _ScanSpeed;
                half  _ScrollSpeed;
                half  _Flicker;
                half  _RimPower;
            CBUFFER_END

            float Hash11(float n)
            {
                return frac(sin(n * 127.1) * 43758.5453);
            }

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

                // リム（両面描画のため絶対値）
                half rim = pow(1.0 - abs(dot(normalWS, viewDirWS)), _RimPower);

                // 走査線（ワールドY基準）
                half scan = 0.65 + 0.35 * sin(IN.positionWS.y * _ScanDensity
                                              - _Time.y * _ScanSpeed * 10.0);

                // 上昇する明るい帯
                half band = smoothstep(0.7, 1.0,
                    sin(IN.positionWS.y * 2.0 - _Time.y * _ScrollSpeed * 3.0));

                // フリッカー（時間ベースのランダム明滅）
                half flicker = lerp(1.0, Hash11(floor(_Time.y * 25.0)), _Flicker);

                half3 color = _BaseColor.rgb * (rim * 1.5 + 0.15 + band) * scan * flicker;
                half alpha = saturate((rim + 0.2 + band * 0.5) * _Alpha) * scan * flicker;

                return half4(color, alpha);
            }
            ENDHLSL
        }
    }
}
`,
    },
  ],
  preview: {
    material: { additive: true, doubleSide: true },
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
      uniform vec3 uColor;
      uniform float uAlpha;
      uniform float uScanDensity;
      uniform float uScanSpeed;
      uniform float uScrollSpeed;
      uniform float uFlicker;
      uniform float uRimPower;
      uniform float uTime;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;

      float hash11(float n) {
        return fract(sin(n * 127.1) * 43758.5453);
      }

      void main() {
        vec3 N = normalize(vNormalWS);
        vec3 V = normalize(cameraPosition - vPositionWS);

        float rim = pow(1.0 - abs(dot(N, V)), uRimPower);
        float scan = 0.65 + 0.35 * sin(vPositionWS.y * uScanDensity
                                       - uTime * uScanSpeed * 10.0);
        float band = smoothstep(0.7, 1.0,
            sin(vPositionWS.y * 2.0 - uTime * uScrollSpeed * 3.0));
        float flicker = mix(1.0, hash11(floor(uTime * 25.0)), uFlicker);

        vec3 color = uColor * (rim * 1.5 + 0.15 + band) * scan * flicker * 2.0;
        float alpha = clamp((rim + 0.2 + band * 0.5) * uAlpha, 0.0, 1.0) * scan * flicker;

        gl_FragColor = vec4(color, alpha);
      }
    `,
    uniforms: {
      uColor: { value: [0.2, 0.8, 1.5] },
      uAlpha: { value: 0.8 },
      uScanDensity: { value: 40 },
      uScanSpeed: { value: 2 },
      uScrollSpeed: { value: 1 },
      uFlicker: { value: 0.3 },
      uRimPower: { value: 2 },
      uTime: { value: 0 },
    },
    params: [
      { key: "uColor", label: "Hologram Color", type: "color", default: "#35ccff" },
      { key: "uAlpha", label: "Alpha", type: "range", min: 0, max: 1, step: 0.01, default: 0.8 },
      { key: "uScanDensity", label: "Scanline Density", type: "range", min: 1, max: 100, step: 1, default: 40 },
      { key: "uScanSpeed", label: "Scan Speed", type: "range", min: 0, max: 10, step: 0.1, default: 2 },
      { key: "uScrollSpeed", label: "Scroll Speed", type: "range", min: 0, max: 5, step: 0.1, default: 1 },
      { key: "uFlicker", label: "Flicker", type: "range", min: 0, max: 1, step: 0.01, default: 0.3 },
      { key: "uRimPower", label: "Rim Power", type: "range", min: 0.5, max: 8, step: 0.1, default: 2 },
    ],
  },
};
