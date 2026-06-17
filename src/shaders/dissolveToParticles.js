// Dissolve To Particles — オブジェクトが粒子化して消える複合サンプル
export default {
  id: "dissolveToParticles",
  name: "Dissolve To Particles",
  category: "Effect",
  description:
    "オブジェクトが下から粒子化して消える複合演出。Shader（本体のディゾルブ＋エッジ発光）＋Particle System＋制御C#の組み合わせ。敵の消滅・召喚解除・壁の粒子化・SF転送・MR/VR遷移に。Modeで「上方向に抜ける／外側へ放散」を切替。プレビューは本体が溶けながら粒子が舞い上がる様子を自動ループ再生（本物のパーティクル）。",
  unityFiles: [
    {
      fileName: "ShaderLib_DissolveToParticles.shader",
      source: `// 本体メッシュ用シェーダー（ディゾルブ＋エッジ発光）。
// 粒子は ShaderLibDissolveController.cs が Particle System で生成する。
Shader "ShaderLib/DissolveToParticles"
{
    Properties
    {
        _BaseColor ("Base Color", Color) = (0.5, 0.55, 0.7, 1)
        _Dissolve ("Dissolve", Range(0, 1)) = 0
        _EdgeWidth ("Edge Width", Range(0, 0.3)) = 0.1
        [HDR] _EdgeColor ("Edge Color", Color) = (3, 1.5, 0.4, 1)
        _NoiseScale ("Noise Scale", Range(1, 20)) = 6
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
            Name "DissolveToParticles"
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
            };

            struct Varyings
            {
                float4 positionHCS : SV_POSITION;
                float3 normalWS    : TEXCOORD0;
                float3 positionOS  : TEXCOORD1;
            };

            CBUFFER_START(UnityPerMaterial)
                half4 _BaseColor;
                half  _Dissolve;
                half  _EdgeWidth;
                half4 _EdgeColor;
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
                            lerp(Hash21(i + float2(0, 1)), Hash21(i + float2(1, 1)), f.x), f.y);
            }

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                OUT.positionHCS = TransformObjectToHClip(IN.positionOS.xyz);
                OUT.positionOS = IN.positionOS.xyz;
                OUT.normalWS = TransformObjectToWorldNormal(IN.normalOS);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                // 高さベースで下から粒子化（ノイズで不規則に）
                float h = IN.positionOS.y * 0.5 + 0.5;
                float n = ValueNoise(IN.positionOS.xz * _NoiseScale + IN.positionOS.y * 2.0);
                float metric = h * 0.75 + n * 0.25;
                clip(metric - _Dissolve);

                float3 normalWS = normalize(IN.normalWS);
                Light mainLight = GetMainLight();
                half NdotL = saturate(dot(normalWS, mainLight.direction));
                half3 color = _BaseColor.rgb * (mainLight.color * NdotL + SampleSH(normalWS));

                half edge = 1.0 - smoothstep(_Dissolve, _Dissolve + _EdgeWidth, metric);
                edge *= step(0.001, _Dissolve);
                color += _EdgeColor.rgb * edge;

                return half4(color, 1);
            }
            ENDHLSL
        }
    }
}
`,
    },
    {
      fileName: "ShaderLibDissolveController.cs",
      source: `using UnityEngine;

// 本体のディゾルブを進めつつ、消えていく面から Particle System を放出する複合演出。
// 構成: このスクリプト + MeshRenderer(ShaderLib/DissolveToParticles マテリアル)
//        + 子に Particle System（後述の設定）。
//
// Particle System 推奨設定:
//   - Emission: Rate over Time = 0（スクリプトの Emit で出す）
//   - Shape: Mesh（本体と同じメッシュ）→ 表面から湧く
//   - Start Lifetime 0.6 / Start Speed 1〜2 / Start Size 0.03
//   - Color over Lifetime: エッジ色 → 透明
//   - Mode "Up": Velocity over Lifetime Y+ / "Burst": Shape から外向き
public class ShaderLibDissolveController : MonoBehaviour
{
    [SerializeField] private Renderer targetRenderer;
    [SerializeField] private ParticleSystem particles;
    [SerializeField] private float duration = 2.0f;
    [SerializeField] private int particlesPerStep = 40;
    [SerializeField] private bool playOnStart = true;

    private static readonly int DissolveID = Shader.PropertyToID("_Dissolve");
    private MaterialPropertyBlock block;
    private float timer = -1f;

    private void Awake()
    {
        block = new MaterialPropertyBlock();
        if (targetRenderer == null) targetRenderer = GetComponent<Renderer>();
        if (playOnStart) Play();
    }

    public void Play() { timer = 0f; }

    private void Update()
    {
        if (timer < 0f) return;
        timer += Time.deltaTime;
        float t = Mathf.Clamp01(timer / duration);

        // ディゾルブを進める
        targetRenderer.GetPropertyBlock(block);
        block.SetFloat(DissolveID, t);
        targetRenderer.SetPropertyBlock(block);

        // 消えていくフロントから粒子を放出
        if (particles != null && t < 1f)
        {
            particles.Emit(particlesPerStep);
        }

        if (t >= 1f) timer = -1f;
    }
}
`,
    },
  ],
  preview: {
    autoRotate: false,
    particles: true,
    vertex: /* glsl */ `
      varying vec3 vNormalWS;
      varying vec3 vPositionOS;
      void main() {
        vPositionOS = position;
        vNormalWS = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragment: /* glsl */ `
      uniform vec3 uBaseColor;
      uniform float uDissolve;
      uniform float uEdgeWidth;
      uniform vec3 uEdgeColor;
      uniform float uNoiseScale;
      uniform vec3 uLightDir;
      uniform vec3 uLightColor;
      uniform vec3 uAmbientColor;
      varying vec3 vNormalWS;
      varying vec3 vPositionOS;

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

      void main() {
        float h = vPositionOS.y * 0.5 + 0.5;
        float n = valueNoise(vPositionOS.xz * uNoiseScale + vPositionOS.y * 2.0);
        float metric = h * 0.75 + n * 0.25;
        if (metric < uDissolve) discard;

        vec3 N = normalize(vNormalWS);
        float NdotL = max(dot(N, normalize(uLightDir)), 0.0);
        vec3 color = uBaseColor * (uLightColor * NdotL + uAmbientColor * 3.0);

        float edge = 1.0 - smoothstep(uDissolve, uDissolve + uEdgeWidth, metric);
        edge *= step(0.001, uDissolve);
        color += uEdgeColor * edge;

        gl_FragColor = vec4(pow(color, vec3(1.0 / 2.2)), 1.0);
      }
    `,
    uniforms: {
      uBaseColor: { value: [0.5, 0.55, 0.7] },
      uDissolve: { value: 0 },
      uEdgeWidth: { value: 0.1 },
      uEdgeColor: { value: [1.5, 0.7, 0.2] },
      uNoiseScale: { value: 6 },
      uMode: { value: 1 },
      uSpread: { value: 1 },
      uParticleColor: { value: [1.0, 0.6, 0.2] },
      uLightDir: { value: [0.5, 0.8, 0.6] },
      uLightColor: { value: [1.0, 0.96, 0.9] },
      uAmbientColor: { value: [0.08, 0.1, 0.14] },
    },
    params: [
      { key: "uBaseColor", label: "Base Color", type: "color", default: "#808cb3" },
      { key: "uEdgeColor", label: "Edge Color", type: "color", default: "#ffae33" },
      { key: "uParticleColor", label: "Particle Color", type: "color", default: "#ff9933" },
      { key: "uMode", label: "Mode (0:Burst 1:Rise)", type: "range", min: 0, max: 1, step: 1, default: 1 },
      { key: "uSpread", label: "Spread", type: "range", min: 0.2, max: 2.5, step: 0.05, default: 1 },
    ],
  },
};
