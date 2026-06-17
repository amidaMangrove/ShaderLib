// Dissolve Variants — 既存Dissolveの派生（方向/放射/高さ/ワールド/燃焼/ピクセル）
export default {
  id: "dissolveVariants",
  name: "Dissolve Variants",
  category: "Effect",
  description:
    "1シェーダーで6種のディゾルブを切替: Directional(方向)・Radial(放射)・Height(高さ)・World Space(ワールド座標, 複数オブジェクトが揃って溶ける)・Burn(燃焼, 焦げエッジ)・Pixel(ブロック状)。各モードでThreshold・Edge Color・Edge Width・Emissionを調整可能。出現/消滅・転送・破壊演出に。プレビューはThresholdを自動往復。",
  unityFiles: [
    {
      fileName: "ShaderLib_DissolveVariants.shader",
      source: `Shader "ShaderLib/DissolveVariants"
{
    Properties
    {
        _BaseColor ("Base Color", Color) = (0.6, 0.6, 0.65, 1)
        [Enum(Directional,0,Radial,1,Height,2,WorldSpace,3,Burn,4,Pixel,5)]
        _Mode ("Dissolve Mode", Float) = 2
        _Threshold ("Threshold", Range(0, 1)) = 0.5
        _EdgeWidth ("Edge Width", Range(0, 0.3)) = 0.08
        [HDR] _EdgeColor ("Edge Color", Color) = (4, 1.2, 0.2, 1)
        _Emission ("Emission", Range(0, 5)) = 2
        _NoiseScale ("Noise Scale", Range(1, 30)) = 8
        _DirX ("Direction X", Range(-1, 1)) = 0
        _DirY ("Direction Y", Range(-1, 1)) = 1
        _PixelSize ("Pixel Size", Range(4, 64)) = 18
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Opaque"
            "RenderPipeline" = "UniversalPipeline"
            "Queue" = "AlphaTest"
        }

        Cull Off

        Pass
        {
            Name "DissolveVariants"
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
                float3 positionOS  : TEXCOORD2;
                float3 positionWS  : TEXCOORD3;
            };

            CBUFFER_START(UnityPerMaterial)
                half4 _BaseColor;
                half  _Mode;
                half  _Threshold;
                half  _EdgeWidth;
                half4 _EdgeColor;
                half  _Emission;
                half  _NoiseScale;
                half  _DirX;
                half  _DirY;
                half  _PixelSize;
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
                            lerp(Hash21(i + float2(0, 1)), Hash21(i + float2(1, 1)), f.x), f.y);
            }
            float Fbm(float2 p)
            {
                float v = 0.0; float a = 0.5;
                for (int k = 0; k < 4; k++) { v += a * ValueNoise(p); p *= 2.0; a *= 0.5; }
                return v;
            }

            // モード別にディゾルブ量(0=残る,1=消える)を算出
            float DissolveMetric(Varyings IN)
            {
                float n = Fbm(IN.uv * _NoiseScale);
                if (_Mode < 0.5)        // Directional
                    return saturate(dot(normalize(IN.positionOS), normalize(float3(_DirX, _DirY, 0.0))) * 0.5 + 0.5) * 0.7 + n * 0.3;
                else if (_Mode < 1.5)   // Radial（UV中心から）
                    return length(IN.uv - 0.5) * 2.0 * 0.7 + n * 0.3;
                else if (_Mode < 2.5)   // Height（オブジェクトY）
                    return (1.0 - (IN.positionOS.y * 0.5 + 0.5)) * 0.7 + n * 0.3;
                else if (_Mode < 3.5)   // World Space（ワールドY）
                    return frac(IN.positionWS.y * 0.3) * 0.6 + n * 0.4;
                else if (_Mode < 4.5)   // Burn（ノイズそのもの）
                    return n;
                else                    // Pixel（ブロック量子化）
                    return Hash21(floor(IN.uv * _PixelSize));
            }

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                OUT.positionHCS = posInputs.positionCS;
                OUT.positionWS  = posInputs.positionWS;
                OUT.positionOS = IN.positionOS.xyz;
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                OUT.uv = IN.uv;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float metric = DissolveMetric(IN);
                clip(metric - _Threshold);

                float3 normalWS = normalize(IN.normalWS);
                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));
                half3 color = _BaseColor.rgb * (mainLight.color * NdotL + SampleSH(normalWS));

                // 切断エッジの発光（Burnは焦げ色を内側に）
                half edge = 1.0 - smoothstep(_Threshold, _Threshold + _EdgeWidth, metric);
                edge *= step(0.001, _Threshold);
                if (_Mode > 3.5 && _Mode < 4.5)
                    color = lerp(color, half3(0.05, 0.02, 0.0), edge * 0.6); // 焦げ
                color += _EdgeColor.rgb * edge * _Emission;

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
      varying vec3 vPositionOS;
      varying vec3 vPositionWS;
      void main() {
        vUv = uv;
        vPositionOS = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPositionWS = wp.xyz;
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform float uMode;
      uniform float uThreshold;
      uniform float uEdgeWidth;
      uniform vec3 uEdgeColor;
      uniform float uEmission;
      uniform float uNoiseScale;
      uniform float uPixelSize;
      uniform float uTime;
      uniform float uAutoSweep;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec2 vUv;
      varying vec3 vNormalWS;
      varying vec3 vPositionOS;
      varying vec3 vPositionWS;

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
        float v = 0.0; float a = 0.5;
        for (int k = 0; k < 4; k++) { v += a * valueNoise(p); p *= 2.0; a *= 0.5; }
        return v;
      }

      void main() {
        float n = fbm(vUv * uNoiseScale);
        float metric;
        if (uMode < 0.5) metric = clamp(vPositionOS.y * 0.0 + (vPositionOS.x * 0.5 + 0.5), 0.0, 1.0) * 0.7 + n * 0.3;
        else if (uMode < 1.5) metric = length(vUv - 0.5) * 2.0 * 0.7 + n * 0.3;
        else if (uMode < 2.5) metric = (1.0 - (vPositionOS.y * 0.5 + 0.5)) * 0.7 + n * 0.3;
        else if (uMode < 3.5) metric = fract(vPositionWS.y * 0.3) * 0.6 + n * 0.4;
        else if (uMode < 4.5) metric = n;
        else metric = hash21(floor(vUv * uPixelSize));

        // プレビューはThresholdを自動往復
        float thr = mix(uThreshold, 0.5 + 0.5 * sin(uTime * 0.6), uAutoSweep);
        if (metric < thr) discard;

        vec3 N = normalize(vNormalWS);
        float NdotL = max(dot(N, normalize(uLightDir)), 0.0);
        vec3 color = uBaseColor * (uLightColor * NdotL + uAmbientColor * 3.0);

        float edge = 1.0 - smoothstep(thr, thr + uEdgeWidth, metric);
        edge *= step(0.001, thr);
        if (uMode > 3.5 && uMode < 4.5) color = mix(color, vec3(0.05, 0.02, 0.0), edge * 0.6);
        color += uEdgeColor * edge * uEmission;

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uBaseColor: { value: [0.6, 0.6, 0.65] },
      uMode: { value: 2 },
      uThreshold: { value: 0.5 },
      uEdgeWidth: { value: 0.08 },
      uEdgeColor: { value: [1.0, 0.4, 0.1] },
      uEmission: { value: 2 },
      uNoiseScale: { value: 8 },
      uPixelSize: { value: 18 },
      uTime: { value: 0 },
      uAutoSweep: { value: 1 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uMode", label: "Mode (0:Dir 1:Rad 2:Hgt 3:World 4:Burn 5:Pixel)", type: "range", min: 0, max: 5, step: 1, default: 2 },
      { key: "uEdgeColor", label: "Edge Color", type: "color", default: "#ff6619" },
      { key: "uEdgeWidth", label: "Edge Width", type: "range", min: 0, max: 0.3, step: 0.005, default: 0.08 },
      { key: "uEmission", label: "Emission", type: "range", min: 0, max: 5, step: 0.1, default: 2 },
      { key: "uAutoSweep", label: "Auto Sweep", type: "range", min: 0, max: 1, step: 1, default: 1 },
      { key: "uThreshold", label: "Threshold (manual)", type: "range", min: 0, max: 1, step: 0.01, default: 0.5 },
    ],
  },
};
