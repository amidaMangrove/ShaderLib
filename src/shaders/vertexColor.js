// Vertex Color — 頂点カラーで色・マスク・ブレンドを制御
export default {
  id: "vertexColor",
  name: "Vertex Color",
  category: "Utility",
  description:
    "頂点カラー（RGBA）を表示・マスク・ブレンドに使うシェーダー。R/G/B/Aを別々のマスクとして取り出し、2色テクスチャブレンドや発光マスクに使える。草の揺れ範囲・汚れマスク・地形ブレンド・発光部マスク・軽量な色分けに。テクスチャ不要で超軽量。View ModeでRGB表示／各チャンネル／ブレンド／発光を切替。プレビューは手続きの頂点カラー（R=上向き・G=ノイズ・B=正面・A=発光スポット）。",
  unityFiles: [
    {
      fileName: "ShaderLib_VertexColor.shader",
      source: `Shader "ShaderLib/VertexColor"
{
    Properties
    {
        [Enum(RGB,0,R Mask,1,G Mask,2,B Mask,3,A Mask,4,Blend by R,5,Emission by A,6)]
        _ViewMode ("View Mode", Float) = 0
        _ColorA ("Blend Color A", Color) = (0.2, 0.5, 0.8, 1)
        _ColorB ("Blend Color B", Color) = (0.8, 0.4, 0.2, 1)
        [HDR] _EmissionColor ("Emission Color", Color) = (2, 1.5, 0.3, 1)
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
            Name "VertexColor"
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
                half4  color      : COLOR;   // 頂点カラー
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float3 normalWS    : TEXCOORD0;
                half4  color       : COLOR;
            };

            CBUFFER_START(UnityPerMaterial)
                half  _ViewMode;
                half4 _ColorA;
                half4 _ColorB;
                half4 _EmissionColor;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                OUT.color = IN.color;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                half4 vc = IN.color;
                half3 albedo;
                half3 emission = 0;

                if (_ViewMode < 0.5)       albedo = vc.rgb;            // RGB表示
                else if (_ViewMode < 1.5)  albedo = vc.r;             // Rマスク
                else if (_ViewMode < 2.5)  albedo = vc.g;             // Gマスク
                else if (_ViewMode < 3.5)  albedo = vc.b;             // Bマスク
                else if (_ViewMode < 4.5)  albedo = vc.a;             // Aマスク
                else if (_ViewMode < 5.5)  albedo = lerp(_ColorA.rgb, _ColorB.rgb, vc.r); // R でブレンド
                else { albedo = _ColorA.rgb; emission = _EmissionColor.rgb * vc.a; }     // A で発光

                float3 normalWS = normalize(IN.normalWS);
                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));
                half3 color = albedo * (mainLight.color * NdotL + SampleSH(normalWS)) + emission;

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
      varying vec4 vColor;
      varying vec3 vNormalWS;
      void main() {
        vColor = vcol;
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform float uViewMode;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform vec3 uEmissionColor;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec4 vColor;
      varying vec3 vNormalWS;

      void main() {
        vec4 vc = vColor;
        vec3 albedo;
        vec3 emission = vec3(0.0);

        if (uViewMode < 0.5) albedo = vc.rgb;
        else if (uViewMode < 1.5) albedo = vec3(vc.r);
        else if (uViewMode < 2.5) albedo = vec3(vc.g);
        else if (uViewMode < 3.5) albedo = vec3(vc.b);
        else if (uViewMode < 4.5) albedo = vec3(vc.a);
        else if (uViewMode < 5.5) albedo = mix(uColorA, uColorB, vc.r);
        else { albedo = uColorA; emission = uEmissionColor * vc.a; }

        vec3 N = normalize(vNormalWS);
        float NdotL = max(dot(N, normalize(uLightDir)), 0.0);
        vec3 color = albedo * (uLightColor * NdotL + uAmbientColor * 3.0) + emission;

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uViewMode: { value: 0 },
      uColorA: { value: [0.2, 0.5, 0.8] },
      uColorB: { value: [0.8, 0.4, 0.2] },
      uEmissionColor: { value: [1.5, 1.0, 0.2] },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uViewMode", label: "View Mode (0:RGB 1-4:RGBA 5:Blend 6:Emis)", type: "range", min: 0, max: 6, step: 1, default: 0 },
      { key: "uColorA", label: "Blend Color A", type: "color", default: "#3380cc" },
      { key: "uColorB", label: "Blend Color B", type: "color", default: "#cc6633" },
      { key: "uEmissionColor", label: "Emission Color", type: "color", default: "#ffcc33" },
    ],
  },
};
