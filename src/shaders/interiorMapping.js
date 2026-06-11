// Interior Mapping — 板ポリの窓の奥に部屋があるように見せる（レイ×ボックス交差）
export default {
  id: "interiorMapping",
  name: "Interior Mapping",
  category: "Environment",
  description:
    "タンジェント空間の視線レイと部屋ボックスの交差を解き、平面ポリゴンの奥に部屋があるように見せるシェーダー。部屋ごとに色味と電気のON/OFFが乱数で変化し、Room Depthで奥行きを調整。ビルの窓・都市背景に。部屋は手続き生成（床・天井・壁・奥壁・照明）でテクスチャ不要。カメラを動かすと視差で部屋の奥が見える。",
  unityFiles: [
    {
      fileName: "ShaderLib_InteriorMapping.shader",
      source: `Shader "ShaderLib/InteriorMapping"
{
    Properties
    {
        _RoomCount ("Room Count (X, Y)", Vector) = (4, 3, 0, 0)
        _RoomDepth ("Room Depth", Range(0.5, 3)) = 1
        _LitRatio ("Lit Room Ratio", Range(0, 1)) = 0.6
        _FrameWidth ("Frame Width", Range(0, 0.2)) = 0.06
        _FrameColor ("Frame Color", Color) = (0.12, 0.12, 0.14, 1)
        [HDR] _LightColor ("Room Light Color", Color) = (1.4, 1.1, 0.7, 1)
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
            Name "InteriorMapping"

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS   : NORMAL;
                float4 tangentOS  : TANGENT;
                float2 uv         : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float2 uv          : TEXCOORD0;
                float3 positionWS  : TEXCOORD1;
                float3 tangentWS   : TEXCOORD2;
                float3 bitangentWS : TEXCOORD3;
                float3 normalWS    : TEXCOORD4;
            };

            CBUFFER_START(UnityPerMaterial)
                float4 _RoomCount;
                half   _RoomDepth;
                half   _LitRatio;
                half   _FrameWidth;
                half4  _FrameColor;
                half4  _LightColor;
            CBUFFER_END

            float Hash21(float2 p)
            {
                p = frac(p * float2(123.34, 456.21));
                p += dot(p, p + 45.32);
                return frac(p.x * p.y);
            }

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                VertexNormalInputs normInputs = GetVertexNormalInputs(IN.normalOS, IN.tangentOS);
                OUT.positionHCS = posInputs.positionCS;
                OUT.positionWS  = posInputs.positionWS;
                OUT.tangentWS   = normInputs.tangentWS;
                OUT.bitangentWS = normInputs.bitangentWS;
                OUT.normalWS    = normInputs.normalWS;
                OUT.uv = IN.uv;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                // 視線をタンジェント空間へ（z = 面の奥行き方向）
                float3 viewWS = IN.positionWS - GetCameraPositionWS();
                float3 viewTS;
                viewTS.x = dot(viewWS, normalize(IN.tangentWS));
                viewTS.y = dot(viewWS, normalize(IN.bitangentWS));
                viewTS.z = dot(viewWS, normalize(IN.normalWS));

                // 部屋グリッド
                float2 gridUV = IN.uv * _RoomCount.xy;
                float2 roomID = floor(gridUV);
                float2 roomUV = frac(gridUV);

                // 窓枠
                float2 edge = min(roomUV, 1.0 - roomUV);
                if (min(edge.x, edge.y) < _FrameWidth)
                {
                    return half4(_FrameColor.rgb, 1);
                }

                // レイ: 窓面(z=-1)から部屋ボックス[-1,1]^3 へ
                float3 dir = normalize(viewTS) * float3(1, 1, -1);
                dir.z /= _RoomDepth; // 深いほど奥に伸びる
                float3 pos = float3(roomUV * 2.0 - 1.0, -1.0);

                float3 invDir = 1.0 / dir;
                float3 k = abs(invDir) - pos * invDir;
                float kMin = min(min(k.x, k.y), k.z);
                float3 hit = pos + kMin * dir;

                // 部屋ごとの乱数バリエーション
                float rand = Hash21(roomID);
                half3 tint = lerp(half3(0.85, 0.78, 0.7), half3(0.7, 0.78, 0.9), rand);
                half lit = step(1.0 - _LitRatio, Hash21(roomID + 13.7));

                // 面ごとの色（手続き生成の部屋。テクスチャアトラスに置き換え可）
                half3 col;
                if (kMin == k.z)
                {
                    // 奥壁: ポスター付き
                    col = tint * 0.75;
                    float2 poster = abs(hit.xy - float2(0.2, 0.1));
                    if (max(poster.x, poster.y) < 0.3)
                        col = lerp(half3(0.8, 0.3, 0.3), half3(0.3, 0.5, 0.8),
                                   Hash21(roomID + 5.3));
                }
                else if (kMin == k.y)
                {
                    // 床 / 天井
                    col = (dir.y < 0.0) ? tint * half3(0.45, 0.35, 0.28) : tint * 0.9;
                }
                else
                {
                    // 左右の壁
                    col = tint * 0.55;
                }

                // 奥行きで暗く + 照明
                float depth01 = (hit.z + 1.0) * 0.5;
                col *= lerp(1.0, 0.45, depth01);
                col *= lerp(0.18, 1.0, lit);
                col += _LightColor.rgb * lit * (1.0 - depth01) * 0.25;

                // 窓ガラスの反射（うっすら）
                col += half3(0.1, 0.12, 0.15) * pow(1.0 - abs(normalize(viewTS).z), 2.0);

                return half4(col, 1);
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
    meshScale: 1.6,
    vertex: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vViewOS;
      void main() {
        vUv = uv;
        // 視線をオブジェクト空間へ（Quadではタンジェント空間と一致）
        vec3 viewWS = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition;
        mat3 m = mat3(modelMatrix);
        vViewOS = vec3(dot(m[0], viewWS), dot(m[1], viewWS), dot(m[2], viewWS));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform float uRoomsX;
      uniform float uRoomsY;
      uniform float uRoomDepth;
      uniform float uLitRatio;
      uniform float uFrameWidth;
      uniform vec3 uFrameColor;
      uniform vec3 uLightColor;
      varying vec2 vUv;
      varying vec3 vViewOS;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 gridUV = vUv * vec2(uRoomsX, uRoomsY);
        vec2 roomID = floor(gridUV);
        vec2 roomUV = fract(gridUV);

        // 窓枠
        vec2 edge = min(roomUV, 1.0 - roomUV);
        if (min(edge.x, edge.y) < uFrameWidth) {
          gl_FragColor = vec4(pow(uFrameColor, vec3(1.0 / 2.2)), 1.0);
          return;
        }

        // レイ: 窓面(z=-1)から部屋ボックス[-1,1]^3 へ
        vec3 dir = normalize(vViewOS) * vec3(1.0, 1.0, -1.0);
        dir.z /= uRoomDepth;
        vec3 pos = vec3(roomUV * 2.0 - 1.0, -1.0);

        vec3 invDir = 1.0 / dir;
        vec3 k = abs(invDir) - pos * invDir;
        float kMin = min(min(k.x, k.y), k.z);
        vec3 hit = pos + kMin * dir;

        float rand = hash21(roomID);
        vec3 tint = mix(vec3(0.85, 0.78, 0.7), vec3(0.7, 0.78, 0.9), rand);
        float lit = step(1.0 - uLitRatio, hash21(roomID + 13.7));

        vec3 col;
        if (kMin == k.z) {
          col = tint * 0.75;
          vec2 poster = abs(hit.xy - vec2(0.2, 0.1));
          if (max(poster.x, poster.y) < 0.3) {
            col = mix(vec3(0.8, 0.3, 0.3), vec3(0.3, 0.5, 0.8), hash21(roomID + 5.3));
          }
        } else if (kMin == k.y) {
          col = (dir.y < 0.0) ? tint * vec3(0.45, 0.35, 0.28) : tint * 0.9;
        } else {
          col = tint * 0.55;
        }

        float depth01 = (hit.z + 1.0) * 0.5;
        col *= mix(1.0, 0.45, depth01);
        col *= mix(0.18, 1.0, lit);
        col += uLightColor * lit * (1.0 - depth01) * 0.25;
        col += vec3(0.1, 0.12, 0.15) * pow(1.0 - abs(normalize(vViewOS).z), 2.0);

        gl_FragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uRoomsX: { value: 4 },
      uRoomsY: { value: 3 },
      uRoomDepth: { value: 1 },
      uLitRatio: { value: 0.6 },
      uFrameWidth: { value: 0.06 },
      uFrameColor: { value: [0.12, 0.12, 0.14] },
      uLightColor: { value: [1.0, 0.8, 0.5] },
    },
    params: [
      { key: "uRoomsX", label: "Rooms X", type: "range", min: 1, max: 8, step: 1, default: 4 },
      { key: "uRoomsY", label: "Rooms Y", type: "range", min: 1, max: 8, step: 1, default: 3 },
      { key: "uRoomDepth", label: "Room Depth", type: "range", min: 0.5, max: 3, step: 0.05, default: 1 },
      { key: "uLitRatio", label: "Lit Ratio", type: "range", min: 0, max: 1, step: 0.01, default: 0.6 },
      { key: "uFrameWidth", label: "Frame Width", type: "range", min: 0, max: 0.2, step: 0.005, default: 0.06 },
      { key: "uLightColor", label: "Light Color", type: "color", default: "#ffcc80" },
    ],
  },
};
