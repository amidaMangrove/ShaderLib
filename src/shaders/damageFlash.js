// Damage Flash — 被ダメージ時のフラッシュ（スクリプト駆動の _FlashAmount）
export default {
  id: "damageFlash",
  name: "Damage Flash",
  category: "Character",
  description:
    "被弾時に一瞬白（任意色）にフラッシュさせるシェーダー。ゲームではスクリプトから material.SetFloat(\"_FlashAmount\", 1→0) を減衰させて使う。Emission Boostで発光感を追加。プレビューはDemo Speedで自動点滅、Flash Amountで手動確認ができる。",
  unityFiles: [
    {
      fileName: "ShaderLib_DamageFlash.shader",
      source: `Shader "ShaderLib/DamageFlash"
{
    Properties
    {
        _BaseMap ("Base Map", 2D) = "white" {}
        _BaseColor ("Base Color", Color) = (1, 1, 1, 1)
        [HDR] _FlashColor ("Flash Color", Color) = (1, 1, 1, 1)
        _FlashAmount ("Flash Amount", Range(0, 1)) = 0
        _EmissionBoost ("Emission Boost", Range(0, 4)) = 1.5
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
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4  _BaseColor;
                half4  _FlashColor;
                half   _FlashAmount;
                half   _EmissionBoost;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                half4 albedo = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv) * _BaseColor;

                float3 normalWS = normalize(IN.normalWS);
                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));
                half3 color = albedo.rgb * (mainLight.color * NdotL + SampleSH(normalWS));

                // フラッシュ: ベース色からフラッシュ色（発光ブースト込み）へ補間
                half3 flash = _FlashColor.rgb * (1.0 + _EmissionBoost);
                color = lerp(color, flash, _FlashAmount);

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
      void main() {
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform vec3 uFlashColor;
      uniform float uFlashAmount;
      uniform float uEmissionBoost;
      uniform float uDemoSpeed;
      uniform float uTime;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec3 vNormalWS;

      void main() {
        vec3 N = normalize(vNormalWS);
        float NdotL = max(dot(N, normalize(uLightDir)), 0.0);
        vec3 color = uBaseColor * (uLightColor * NdotL + uAmbientColor * 3.0);

        // デモ用の自動点滅（被弾の減衰カーブを模擬）
        float demo = step(0.01, uDemoSpeed)
                   * pow(fract(-uTime * uDemoSpeed * 0.5), 3.0);
        float amount = max(uFlashAmount, demo);

        vec3 flash = uFlashColor * (1.0 + uEmissionBoost);
        color = mix(color, flash, amount);

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uBaseColor: { value: [0.5, 0.25, 0.25] },
      uFlashColor: { value: [1.0, 1.0, 1.0] },
      uFlashAmount: { value: 0 },
      uEmissionBoost: { value: 1.5 },
      uDemoSpeed: { value: 1.5 },
      uTime: { value: 0 },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uBaseColor", label: "Base Color", type: "color", default: "#bb8181" },
      { key: "uFlashColor", label: "Flash Color", type: "color", default: "#ffffff" },
      { key: "uFlashAmount", label: "Flash Amount", type: "range", min: 0, max: 1, step: 0.01, default: 0 },
      { key: "uEmissionBoost", label: "Emission Boost", type: "range", min: 0, max: 4, step: 0.05, default: 1.5 },
      { key: "uDemoSpeed", label: "Demo Speed", type: "range", min: 0, max: 5, step: 0.1, default: 1.5 },
    ],
  },
};
