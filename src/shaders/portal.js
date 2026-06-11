// Portal — 別世界を映すRender Texture＋エッジグロー＋渦巻き歪み＋ディゾルブエッジ
export default {
  id: "portal",
  name: "Portal",
  category: "Masking",
  description:
    "第2カメラが描画した別空間のRender Textureをスクリーン空間で表示する本物のポータル。境界はノイズでディゾルブし、HDRエッジグローと渦巻き歪みが付く。2ファイル構成: シェーダー＋カメラ同期C#スクリプト。プレビューでは実際に別世界シーン（夕日と浮遊オブジェクト）を毎フレームRTに描画して表示しており、カメラを回すとポータル越しの景色も正しく動く。",
  unityFiles: [
    {
      fileName: "ShaderLib_Portal.shader",
      source: `// セットアップ:
// 1. 別空間用レイヤー（例: PortalWorld）を作り、別空間のオブジェクトを配置
// 2. 第2カメラを作成し Culling Mask を PortalWorld のみに、
//    メインカメラの Culling Mask から PortalWorld を除外
// 3. ShaderLibPortalCamera.cs を第2カメラに付けて参照を設定
// 4. このシェーダーのマテリアルをポータル面（Quad）に適用
Shader "ShaderLib/Portal"
{
    Properties
    {
        _PortalTexture ("Portal Texture (RT)", 2D) = "black" {}
        [HDR] _EdgeColor ("Edge Color", Color) = (2, 0.8, 3, 1)
        _Radius ("Portal Radius", Range(0.1, 1)) = 0.8
        _EdgeWidth ("Edge Width", Range(0.01, 0.5)) = 0.12
        _EdgeNoise ("Dissolve Edge Noise", Range(0, 0.5)) = 0.15
        _Distortion ("Distortion", Range(0, 0.2)) = 0.05
        _Swirl ("Swirl", Range(0, 3)) = 1
        _NoiseScale ("Noise Scale", Range(1, 20)) = 6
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
            Name "Portal"

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float2 uv         : TEXCOORD0;
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float2 uv          : TEXCOORD0;
            };

            TEXTURE2D(_PortalTexture);
            SAMPLER(sampler_PortalTexture);

            CBUFFER_START(UnityPerMaterial)
                half4 _EdgeColor;
                half  _Radius;
                half  _EdgeWidth;
                half  _EdgeNoise;
                half  _Distortion;
                half  _Swirl;
                half  _NoiseScale;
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
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.uv = IN.uv;
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                float2 p = IN.uv - 0.5;
                float dist = length(p) * 2.0;
                float t = _Time.y;

                // ディゾルブエッジ: ノイズで境界を侵食
                float noise = Fbm(IN.uv * _NoiseScale + t * 0.3);
                float dissolve = dist + (noise - 0.5) * _EdgeNoise * 2.0;
                clip(_Radius - dissolve);

                // 渦巻き歪み: 中心ほど強く回転
                float angle = _Swirl * (1.0 - dist / _Radius) * sin(t * 0.8);
                float s = sin(angle);
                float c = cos(angle);
                float2 swirled = float2(p.x * c - p.y * s, p.x * s + p.y * c);
                float2 offset = (swirled - p) * 0.5
                              + (float2(noise, Fbm(IN.uv * _NoiseScale + 7.3 - t * 0.3))
                                 - 0.5) * _Distortion;

                // 別世界のRender Textureをスクリーン空間でサンプル
                float2 screenUV = IN.positionHCS.xy / _ScaledScreenParams.xy;
                half3 world = SAMPLE_TEXTURE2D(_PortalTexture, sampler_PortalTexture,
                                               screenUV + offset).rgb;

                // エッジグロー
                half edge = smoothstep(_Radius - _EdgeWidth, _Radius, dissolve);
                half3 color = lerp(world, _EdgeColor.rgb, edge);
                color += _EdgeColor.rgb * edge * 0.5;

                return half4(color, 1);
            }
            ENDHLSL
        }
    }
}
`,
    },
    {
      fileName: "ShaderLibPortalCamera.cs",
      source: `using UnityEngine;

// 第2カメラをメインカメラに同期させ、Render Textureをポータルマテリアルへ渡す。
// 第2カメラにアタッチして使用する。
// - portalCamera: このスクリプトを付けた第2カメラ（Culling Mask = 別空間レイヤーのみ）
// - portalMaterial: ShaderLib/Portal を使ったマテリアル
[RequireComponent(typeof(Camera))]
public class ShaderLibPortalCamera : MonoBehaviour
{
    [SerializeField] private Camera mainCamera;
    [SerializeField] private Material portalMaterial;

    private Camera portalCamera;
    private RenderTexture renderTexture;

    private void Awake()
    {
        portalCamera = GetComponent<Camera>();
        if (mainCamera == null) mainCamera = Camera.main;
    }

    private void LateUpdate()
    {
        EnsureRenderTexture();

        // メインカメラと完全に同期（同じ視点から別空間を描画）
        portalCamera.transform.SetPositionAndRotation(
            mainCamera.transform.position, mainCamera.transform.rotation);
        portalCamera.fieldOfView = mainCamera.fieldOfView;
        portalCamera.nearClipPlane = mainCamera.nearClipPlane;
        portalCamera.farClipPlane = mainCamera.farClipPlane;
    }

    private void EnsureRenderTexture()
    {
        if (renderTexture != null
            && renderTexture.width == Screen.width
            && renderTexture.height == Screen.height) return;

        if (renderTexture != null) renderTexture.Release();
        renderTexture = new RenderTexture(Screen.width, Screen.height, 24);
        portalCamera.targetTexture = renderTexture;
        portalMaterial.SetTexture("_PortalTexture", renderTexture);
    }

    private void OnDestroy()
    {
        if (renderTexture != null) renderTexture.Release();
    }
}
`,
    },
  ],
  preview: {
    autoRotate: false,
    defaultMesh: "quad",
    meshScale: 1.4,
    environment: true,
    portal: true,
    vertex: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform sampler2D uPortalScene;
      uniform vec2 uResolution;
      uniform float uTime;
      uniform vec3 uEdgeColor;
      uniform float uRadius;
      uniform float uEdgeWidth;
      uniform float uEdgeNoise;
      uniform float uDistortion;
      uniform float uSwirl;
      uniform float uNoiseScale;
      varying vec2 vUv;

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

      void main() {
        vec2 p = vUv - 0.5;
        float dist = length(p) * 2.0;
        float t = uTime;

        float noise = fbm(vUv * uNoiseScale + t * 0.3);
        float dissolve = dist + (noise - 0.5) * uEdgeNoise * 2.0;
        if (dissolve > uRadius) discard;

        float angle = uSwirl * (1.0 - dist / uRadius) * sin(t * 0.8);
        float s = sin(angle);
        float c = cos(angle);
        vec2 swirled = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
        vec2 offset = (swirled - p) * 0.5
                    + (vec2(noise, fbm(vUv * uNoiseScale + 7.3 - t * 0.3)) - 0.5)
                      * uDistortion;

        vec2 screenUV = gl_FragCoord.xy / uResolution;
        vec3 world = pow(texture2D(uPortalScene,
                         clamp(screenUV + offset, 0.0, 1.0)).rgb, vec3(1.0 / 2.2));

        float edge = smoothstep(uRadius - uEdgeWidth, uRadius, dissolve);
        vec3 color = mix(world, uEdgeColor * 2.0, edge);
        color += uEdgeColor * edge;

        gl_FragColor = vec4(color, 1.0);
      }
    `,
    uniforms: {
      uPortalScene: { value: null },
      uResolution: { value: [1, 1] },
      uTime: { value: 0 },
      uEdgeColor: { value: [0.8, 0.3, 1.0] },
      uRadius: { value: 0.8 },
      uEdgeWidth: { value: 0.12 },
      uEdgeNoise: { value: 0.15 },
      uDistortion: { value: 0.05 },
      uSwirl: { value: 1 },
      uNoiseScale: { value: 6 },
    },
    params: [
      { key: "uEdgeColor", label: "Edge Color", type: "color", default: "#cc4dff" },
      { key: "uRadius", label: "Portal Radius", type: "range", min: 0.1, max: 1, step: 0.01, default: 0.8 },
      { key: "uEdgeWidth", label: "Edge Width", type: "range", min: 0.01, max: 0.5, step: 0.01, default: 0.12 },
      { key: "uEdgeNoise", label: "Edge Noise", type: "range", min: 0, max: 0.5, step: 0.01, default: 0.15 },
      { key: "uDistortion", label: "Distortion", type: "range", min: 0, max: 0.2, step: 0.005, default: 0.05 },
      { key: "uSwirl", label: "Swirl", type: "range", min: 0, max: 3, step: 0.05, default: 1 },
    ],
  },
};
