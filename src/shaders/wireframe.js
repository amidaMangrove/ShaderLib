// Wireframe — バリセントリック座標＋fwidthによるアンチエイリアス付きワイヤーフレーム
export default {
  id: "wireframe",
  name: "Wireframe",
  category: "Utility",
  description:
    "三角形のバリセントリック座標の最小値が辺への距離になる性質を使い、fwidthでアンチエイリアスした線を引くワイヤーフレーム。デバッグ表示・ホログラムUI・建築ブループリント風に。Unityはジオメトリシェーダー非対応環境（Quest等）でも動くよう、頂点カラーにバリセントリックを焼き込むC#スクリプト同梱の2ファイル構成。",
  unityFiles: [
    {
      fileName: "ShaderLib_Wireframe.shader",
      source: `// ShaderLibWireframeBaker.cs でバリセントリック座標を頂点カラーに焼き込んで使用
Shader "ShaderLib/Wireframe"
{
    Properties
    {
        _FillColor ("Fill Color", Color) = (0.05, 0.08, 0.15, 1)
        [HDR] _WireColor ("Wire Color", Color) = (0.3, 1.2, 2, 1)
        _Thickness ("Wire Thickness", Range(0.2, 4)) = 1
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
            Name "Wireframe"

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                half4  color      : COLOR; // バリセントリック座標（スクリプトで焼き込み）
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float3 bary        : TEXCOORD0;
            };

            CBUFFER_START(UnityPerMaterial)
                half4 _FillColor;
                half4 _WireColor;
                half  _Thickness;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.bary = IN.color.rgb;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                // 辺までの距離（バリセントリック最小値）をピクセル幅で正規化
                float3 d = fwidth(IN.bary);
                float3 a3 = smoothstep(float3(0, 0, 0), d * _Thickness, IN.bary);
                float edge = 1.0 - min(min(a3.x, a3.y), a3.z);

                half3 color = lerp(_FillColor.rgb, _WireColor.rgb, edge);
                return half4(color, 1);
            }
            ENDHLSL
        }
    }
}
`,
    },
    {
      fileName: "ShaderLibWireframeBaker.cs",
      source: `using UnityEngine;

// メッシュを非インデックス化してバリセントリック座標を頂点カラーに焼き込む。
// MeshFilter のあるオブジェクトにアタッチするだけでよい。
// （ジオメトリシェーダー不要のため Quest / モバイルでも動作する）
[RequireComponent(typeof(MeshFilter))]
public class ShaderLibWireframeBaker : MonoBehaviour
{
    private void Awake()
    {
        var meshFilter = GetComponent<MeshFilter>();
        var src = meshFilter.sharedMesh;

        var triangles = src.triangles;
        var srcVertices = src.vertices;
        var srcNormals = src.normals;

        int count = triangles.Length; // 非インデックス化後の頂点数
        var vertices = new Vector3[count];
        var normals = new Vector3[count];
        var colors = new Color[count];

        var bary = new[] { new Color(1, 0, 0), new Color(0, 1, 0), new Color(0, 0, 1) };

        for (int i = 0; i < count; i++)
        {
            vertices[i] = srcVertices[triangles[i]];
            normals[i] = srcNormals[triangles[i]];
            colors[i] = bary[i % 3];
        }

        var mesh = new Mesh();
        mesh.indexFormat = count > 65535
            ? UnityEngine.Rendering.IndexFormat.UInt32
            : UnityEngine.Rendering.IndexFormat.UInt16;
        mesh.vertices = vertices;
        mesh.normals = normals;
        mesh.colors = colors;

        var indices = new int[count];
        for (int i = 0; i < count; i++) indices[i] = i;
        mesh.triangles = indices;

        meshFilter.mesh = mesh;
    }
}
`,
    },
  ],
  preview: {
    barycentric: true,
    defaultMesh: "torusknot",
    material: { derivatives: true },
    vertex: /* glsl */ `
      attribute vec3 barycentric;
      varying vec3 vBary;
      void main() {
        vBary = barycentric;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uFillColor;
      uniform vec3 uWireColor;
      uniform float uThickness;
      varying vec3 vBary;

      void main() {
        vec3 d = fwidth(vBary);
        vec3 a3 = smoothstep(vec3(0.0), d * uThickness, vBary);
        float edge = 1.0 - min(min(a3.x, a3.y), a3.z);

        vec3 color = mix(uFillColor, uWireColor * 2.0, edge);
        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uFillColor: { value: [0.05, 0.08, 0.15] },
      uWireColor: { value: [0.2, 0.7, 1.0] },
      uThickness: { value: 1 },
    },
    params: [
      { key: "uFillColor", label: "Fill Color", type: "color", default: "#0d1426" },
      { key: "uWireColor", label: "Wire Color", type: "color", default: "#33b3ff" },
      { key: "uThickness", label: "Thickness", type: "range", min: 0.2, max: 4, step: 0.05, default: 1 },
    ],
  },
};
