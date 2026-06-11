// Shield / Barrier — フレネル＋ヘックスパターン＋ヒットリップルのバリア
export default {
  id: "shield",
  name: "Shield / Barrier",
  category: "Effect",
  description:
    "フレネル発光・六角形グリッド・着弾リップル（波紋）を組み合わせたバリアシェーダー。Unityでは被弾時にスクリプトから _RippleOrigin（オブジェクト空間座標）と _RippleStartTime（Time.time）を渡すと波紋が広がる。プレビューは自動で正面に波紋を繰り返す。",
  unityFiles: [
    {
      fileName: "ShaderLib_Shield.shader",
      source: `// 被弾時: material.SetVector("_RippleOrigin", localHitPos);
//         material.SetFloat("_RippleStartTime", Time.time);
Shader "ShaderLib/Shield"
{
    Properties
    {
        [HDR] _ShieldColor ("Shield Color", Color) = (0.2, 1.2, 2, 1)
        _Alpha ("Alpha", Range(0, 1)) = 0.7
        _HexScale ("Hex Scale", Range(1, 30)) = 10
        _FresnelPower ("Fresnel Power", Range(0.5, 8)) = 2.5
        _RippleSpeed ("Ripple Speed", Range(0.1, 5)) = 1.5
        _RippleIntensity ("Ripple Intensity", Range(0, 3)) = 1.5
        _RippleOrigin ("Ripple Origin (OS)", Vector) = (0, 0, 1, 0)
        _RippleStartTime ("Ripple Start Time", Float) = -100
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Transparent"
            "Queue" = "Transparent"
            "RenderPipeline" = "UniversalPipeline"
        }

        Blend SrcAlpha OneMinusSrcAlpha
        ZWrite Off
        Cull Off

        Pass
        {
            Name "Shield"

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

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
                float3 positionOS  : TEXCOORD3;
            };

            CBUFFER_START(UnityPerMaterial)
                half4  _ShieldColor;
                half   _Alpha;
                half   _HexScale;
                half   _FresnelPower;
                half   _RippleSpeed;
                half   _RippleIntensity;
                float4 _RippleOrigin;
                float  _RippleStartTime;
            CBUFFER_END

            // 六角形グリッド: x=境界までの距離（0=境界）
            float2 Mod2(float2 p, float2 r) { return p - r * floor(p / r); }

            float HexDist(float2 p)
            {
                p = abs(p);
                return max(dot(p, normalize(float2(1.0, 1.73))), p.x);
            }

            float HexEdge(float2 uv)
            {
                float2 r = float2(1.0, 1.73);
                float2 h = r * 0.5;
                float2 a = Mod2(uv, r) - h;
                float2 b = Mod2(uv - h, r) - h;
                float2 gv = dot(a, a) < dot(b, b) ? a : b;
                return 0.5 - HexDist(gv); // 0=六角形の境界
            }

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                OUT.positionHCS = posInputs.positionCS;
                OUT.positionWS  = posInputs.positionWS;
                OUT.positionOS  = IN.positionOS.xyz;
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                OUT.uv = IN.uv;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float3 normalWS  = normalize(IN.normalWS);
                float3 viewDirWS = normalize(GetWorldSpaceViewDir(IN.positionWS));

                // フレネル（両面）
                half fresnel = pow(1.0 - abs(dot(normalWS, viewDirWS)), _FresnelPower);

                // 六角形グリッドの境界発光
                half hex = smoothstep(0.08, 0.0, HexEdge(IN.uv * _HexScale));

                // 着弾リップル: 原点からの距離に広がるリングを重ねる
                float age = (_Time.y - _RippleStartTime) * _RippleSpeed;
                float distOS = distance(IN.positionOS, _RippleOrigin.xyz);
                half ring = smoothstep(0.15, 0.0, abs(distOS - age))
                          * saturate(1.0 - age * 0.5) * _RippleIntensity;

                half glow = fresnel + hex * (0.25 + fresnel * 0.5) + ring;
                half3 color = _ShieldColor.rgb * glow;
                half alpha = saturate(glow) * _Alpha;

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
    material: { transparent: true, doubleSide: true },
    vertex: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;
      varying vec3 vPositionOS;
      void main() {
        vUv = uv;
        vPositionOS = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vPositionWS = worldPos.xyz;
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uShieldColor;
      uniform float uAlpha;
      uniform float uHexScale;
      uniform float uFresnelPower;
      uniform float uRippleSpeed;
      uniform float uRippleIntensity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalWS;
      varying vec3 vPositionWS;
      varying vec3 vPositionOS;

      float hexDist(vec2 p) {
        p = abs(p);
        return max(dot(p, normalize(vec2(1.0, 1.73))), p.x);
      }

      float hexEdge(vec2 uv) {
        vec2 r = vec2(1.0, 1.73);
        vec2 h = r * 0.5;
        vec2 a = mod(uv, r) - h;
        vec2 b = mod(uv - h, r) - h;
        vec2 gv = dot(a, a) < dot(b, b) ? a : b;
        return 0.5 - hexDist(gv);
      }

      void main() {
        vec3 N = normalize(vNormalWS);
        vec3 V = normalize(cameraPosition - vPositionWS);

        float fresnel = pow(1.0 - abs(dot(N, V)), uFresnelPower);
        float hex = smoothstep(0.08, 0.0, hexEdge(vUv * uHexScale));

        // 自動デモ: 正面 (0,0,1) に周期的に着弾
        float age = fract(uTime * uRippleSpeed * 0.4) * 2.5;
        float distOS = distance(vPositionOS, vec3(0.0, 0.0, 1.0));
        float ring = smoothstep(0.15, 0.0, abs(distOS - age))
                   * clamp(1.0 - age * 0.5, 0.0, 1.0) * uRippleIntensity;

        float glow = fresnel + hex * (0.25 + fresnel * 0.5) + ring;
        vec3 color = uShieldColor * glow * 2.0;
        float alpha = clamp(glow, 0.0, 1.0) * uAlpha;

        gl_FragColor = vec4(color, alpha);
      }
    `,
    uniforms: {
      uShieldColor: { value: [0.15, 0.7, 1.0] },
      uAlpha: { value: 0.7 },
      uHexScale: { value: 10 },
      uFresnelPower: { value: 2.5 },
      uRippleSpeed: { value: 1.5 },
      uRippleIntensity: { value: 1.5 },
      uTime: { value: 0 },
    },
    params: [
      { key: "uShieldColor", label: "Shield Color", type: "color", default: "#26b3ff" },
      { key: "uAlpha", label: "Alpha", type: "range", min: 0, max: 1, step: 0.01, default: 0.7 },
      { key: "uHexScale", label: "Hex Scale", type: "range", min: 1, max: 30, step: 0.5, default: 10 },
      { key: "uFresnelPower", label: "Fresnel Power", type: "range", min: 0.5, max: 8, step: 0.1, default: 2.5 },
      { key: "uRippleSpeed", label: "Ripple Speed", type: "range", min: 0.1, max: 5, step: 0.1, default: 1.5 },
      { key: "uRippleIntensity", label: "Ripple Intensity", type: "range", min: 0, max: 3, step: 0.05, default: 1.5 },
    ],
  },
};
