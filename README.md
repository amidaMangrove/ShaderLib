# ShaderLib

ゲーム開発で使えるシェーダーをプレビュー確認し、Unity（URP）用の `.shader` ファイルとしてダウンロードできる Windows デスクトップアプリ。

<img width="1902" height="1191" alt="image" src="https://github.com/user-attachments/assets/6544ab52-c4c8-4c03-8487-2ca645825a46" />

## 機能

- 左サイドバーのシェーダー一覧から選択（検索＝名前・カテゴリ・説明文が対象）
- **サムネイル**: 起動時に実際のプレビュー描画から自動生成。サイドバーとギャラリーに表示
- **ギャラリー**: ⊞ボタンでサムネイル一覧グリッドを表示、クリックで選択
- **フィルタ**: カテゴリチップ＋★お気に入りチップ
- **お気に入り**: ★クリックでトグル（localStorageに永続化）
- Three.js（WebGL）によるリアルタイムプレビュー
  - 形状切り替え（Sphere / Box / Torus Knot / Cylinder）、自動回転、マウスでカメラ操作
  - パラメータ（色・Smoothness など）をリアルタイム調整
- 「Unityコード」タブで ShaderLab/HLSL ソースを確認・コピー
- 「Unity用にダウンロード」ボタンで `.shader` ファイルを保存（URP / Unity 2022.3+ 対象）

## 収録シェーダー

| 名前 | カテゴリ | 内容 |
|---|---|---|
| Unlit | Basic | ライティングなしの単色／テクスチャ表示。フォグ対応 |
| Lit | Basic | ランバート拡散 + ブリン・フォン鏡面反射 + 環境光（SH）。影の受け取り／落とし込み、DepthOnly パス対応 |
| Toon | Stylized | バンド（段階）シェーディング＋セル調スペキュラ＋反転ハルアウトライン。影対応 |
| Rim Light | Stylized | フレネルによる輪郭HDR発光＋ランバート。キャラ強調・ホログラム用 |
| Particle Additive | Particle | 加算合成（Blend SrcAlpha One）。頂点カラー・HDRティント対応、Particle System用 |
| Dissolve | Effect | 手続きノイズ＋閾値による消滅・出現。HDRエッジ発光、影もディゾルブに追従 |
| Depth Fade | Effect | シーン深度との差分で交差部分をフェード。ソフトパーティクル・水際用。※URP Assetの Depth Texture 必須 |
| Stencil | Masking | マスク領域内のみ描画（2ファイル構成: Mask / Masked）。ポータル・窓・MR用 |
| Distortion | Screen | Camera Opaque Texture をノイズで歪ませる屈折・熱気表現。※URP Assetの Opaque Texture 必須 |
| Fullscreen Effect | Post FX | グリッチ・色収差・ノイズ・フェードのポストエフェクト。Full Screen Pass Renderer Feature 用（Unity 2022.2+） |
| Outline | Utility | 反転ハル方式の輪郭線（単体版）。選択・強調表示用 |
| MatCap | Stylized | ビュー空間法線でMatCapテクスチャ参照。ライト計算なしの超軽量 |
| Hologram | Stylized | リム＋走査線＋フリッカー＋スクロール帯のSFホログラム（加算） |
| Highlight / Selection | Utility | リム＋パルス＋カラーオーバーレイの注目対象強調 |
| Damage Flash | Character | 被弾フラッシュ。スクリプトから _FlashAmount を駆動 |
| Lava / Energy Surface | Effect | fbmノイズの流動＋発光＋エッジグロー。溶岩・毒沼・魔法床 |
| Flow Map | Utility | フローマップでテクスチャを流すデュアルフェーズブレンド |
| Water | Environment | ノーマルスクロール＋フレネル＋深度カラー＋フォーム＋屈折の水面。※Depth/Opaque Texture 必須 |
| Glass | Transparent | フレネル＋エッジハイライト＋屈折＋デプスフェード。※Depth/Opaque Texture 必須 |
| Shield / Barrier | Effect | フレネル＋ヘックスグリッド＋着弾リップル。`_RippleOrigin`/`_RippleStartTime` をスクリプト駆動 |
| X-Ray / See Through | Utility | 通常描画＋ZTest Greaterのゴーストパスで遮蔽裏を表示 |
| Triplanar Mapping | Environment | ワールド座標XYZ投影＋法線ブレンド。UV不要 |
| Foliage / Grass Wind | Environment | 頂点シェーダーの風揺れ（サイン波＋ノイズ、UV.y×頂点カラーマスク、両面） |
| Snow / Wetness Overlay | Environment | 上向き法線＋ノイズ高さブレンドで雪・濡れを重ねる。Smoothness上書き対応 |
| Decal (Mesh) | Utility | 薄板に貼るメッシュデカール。アルファブレンド＋ノーマル／ラフネス＋Depth Offset。URP Decal Projector運用手順も記載 |
| Terrain / Object Blend | Environment | 深度フェード＋ワールドY＋ノイズで接地部を地面色へなじませる。※Depth Texture 必須 |
| Texture Splat (4 Layer) | Environment | スプラットマップ＋Height Blendで4レイヤー合成。レイヤー別Tiling |
| Texture Array / Atlas | Optimization | Texture2DArrayスライス指定。per-instanceインデックス可。1ドローコール |
| GPU Instancing Variation | Optimization | UNITY_INSTANCING_BUFFERで個体別の色・発光・乱数。MaterialPropertyBlock制御C#同梱 |
| Vertex Color | Utility | 頂点カラーRGBAの表示／チャンネル別マスク／2色ブレンド／発光マスク |
| Vertex Wobble | Vertex | サイン波＋ノイズの頂点変位。方向性Wobble、頂点カラーRマスク対応 |
| Dissolve Variants | Effect | 6種のディゾルブ（方向/放射/高さ/ワールド/燃焼/ピクセル）を1シェーダーで切替 |
| Dissolve To Particles | Effect | 本体ディゾルブ＋パーティクル放出の複合演出。制御C#同梱（上昇/放散） |
| Soft Intersection | Effect | シーン深度で交差部を柔らかくフェード＋エッジ発光。霧・煙・オーラ・バリアに。※Depth Texture 必須 |
| Fur (Shell) | Stylized | シェル法ファー（法線押し出し×多層＋アルファ抜き）。C#シェル複製スクリプト同梱 |
| Parallax / POM | Surface | ハイトフィールドをレイマーチする視差遮蔽マッピング。要TANGENT |
| Fake SSS / Translucency | Surface | 逆光透過の軽量SSS近似。葉・肌・蝋に。Quest向き |
| Anisotropic Specular | Surface | Kajiya-Kayの異方性ハイライト。髪・ヘアライン金属 |
| Iridescence | Surface | NdotV×コサインパレットの薄膜干渉近似。シャボン玉・ホロカード |
| Stylized Fire | Effect | fbm揺らぎ＋3段カラーランプの手続き炎（Quad1枚・加算） |
| Edge Outline | Post FX | 深度＋輝度のRoberts Crossエッジ検出輪郭線。※Depth Texture 必須 |
| Gerstner Ocean | Environment | ゲルストナー波3波合成の頂点アニメ海面＋解析法線。※高分割平面メッシュ推奨 |
| Billboard | Utility | 常にカメラを向く頂点シェーダー（球面／Y軸固定切替） |
| Caustics | Environment | 2層ノイズ差分の網目発光＋色収差。床に加算で重ねる水底光 |
| Wireframe | Utility | バリセントリック＋fwidthのAA付きワイヤーフレーム。頂点カラー焼き込みC#同梱 |
| Hatching (NPR) | Stylized | 暗さに応じて斜線を重ねるクロスハッチング（鉛筆画風） |
| Night Vision | Post FX | 輝度ゲイン増幅＋緑単色化＋ノイズ＋双眼鏡マスク |
| Underwater | Post FX | 画面揺らぎ＋青被り＋深度フォグの水中表現。※Depth Texture 必須 |
| Interior Mapping | Environment | タンジェント空間レイ×ボックス交差で板ポリの奥に部屋を表示。部屋ごとの乱数バリエーション付き |
| Portal | Masking | 第2カメラのRender Textureで別空間を表示＋エッジグロー＋渦巻き歪み＋ディゾルブエッジ（シェーダー＋C#の2ファイル） |
| Pixelate | Post FX | 画面のドット化＋減色（ポスタライズ） |
| Scanline / CRT | Post FX | 走査線・湾曲・ビネット・ノイズ・色収差のCRT風 |
| Radial Blur / Speed Lines | Post FX | 放射ブラー＋集中線。ダッシュ・ワープ演出 |

プレビュー基盤の機能: 環境シーン（床・壁・柱）、シーンカラー/デプスのRTプリパス（UnityのOpaque/Depth Texture相当）、ステンシルマスク、フルスクリーンパス、加算ブレンド、反転ハルアウトライン、複数ファイルダウンロード（フォルダ選択）、Unityコードのシンタックスハイライト（[highlight.js](src/highlight.js)・依存なし）。

アウトライン付きシェーダーは `preview.outline = { width, color }` を定義し、パラメータに `outline: true` を付けるとアウトラインマテリアルを操作できる。

## Unityでの使い方

### 共通セットアップ
1. ダウンロードした `.shader` を Unityプロジェクトの `Assets/Shaders/` に置く
2. Project右クリック → Create → Material を作成し、Inspector上部の Shader を `ShaderLib/〇〇` に変更
3. シーンにオブジェクト（Sphere/Quad/任意モデル）を置き、マテリアルをドラッグして適用

### サンプルシーンの作り方（動作確認用）
- 床（Plane）＋確認用オブジェクト（Sphere）＋ Directional Light を置いた最小シーンで十分
- Depth Fade / Distortion 系は床や壁と**交差・重なる**ように配置すると効果が見える
- Post FX系は URP Renderer Data → Add Renderer Feature → **Full Screen Pass Renderer Feature** を追加し、Pass Material にマテリアルを設定（シーンへの配置は不要）
- Damage Flash は `material.SetFloat("_FlashAmount", x)` をコルーチン等で 1→0 に減衰させる
- Flow Map は RGチャンネルに流れ方向を持つテクスチャを `_FlowMap` に割り当てる（未設定時は静止）
- Stencil は Mask用QuadとMasked用オブジェクトの2つに別々のマテリアルを適用する
- Portal は別空間用レイヤーを作成し、第2カメラ（Culling Mask=別空間のみ）に同梱の `ShaderLibPortalCamera.cs` をアタッチ。メインカメラのCulling Maskから別空間レイヤーを除外する
- Interior Mapping は平面（Quad/ビルの壁面）に適用。メッシュにTANGENTが必要（UnityのQuad/Planeは標準で持つ）

### URP設定が必要なもの
| シェーダー | 必要設定（URP Asset） |
|---|---|
| Depth Fade | Depth Texture を ON |
| Water, Glass | Depth Texture と Opaque Texture を両方 ON |
| Distortion | Opaque Texture を ON |
| Pixelate / Scanline CRT / Radial Blur / Fullscreen Effect | Renderer Feature「Full Screen Pass」追加（Unity 2022.2+） |

### Quest / VR向け軽量化メモ
- **軽い（推奨）**: Unlit, MatCap（ライト計算なし）, Toon, Rim Light, Outline, Highlight, Damage Flash — フラグメントが短く帯域も小さい
- **注意**: Depth Fade / Distortion は Depth/Opaque Texture の解像度コピーが走るためQuestでは負荷大。使うなら範囲を限定
- **Post FX全般**: フルスクリーンパスは解像度×2（両目）で効く。Radial Blur はサンプル数を8以下に減らす（`SAMPLE_COUNT`）。VR酔い防止のため Radial Blur / 強い歪みは短時間のみ
- 手続きノイズ（fbm 4オクターブ）はALUコストがある。Quest向けはノイズテクスチャのサンプリングに置き換えると速い
- 加算ブレンド（Hologram/Particle）の重ね描きはタイルメモリ帯域を食う。大面積の重なりを避ける

## 開発

```powershell
npm install
npm run start        # 開発実行
npm run dist         # exe ビルド（release/ に出力）
```

デバッグ用: `$env:SHADERLIB_DEBUG = "1"` を付けて起動すると、レンダラーのコンソールログが標準出力に流れ、起動2.5秒後に `debug-capture.png` が保存される。

## プロジェクト構成

```
main.js              Electron メインプロセス（保存ダイアログのIPC）
preload.js           contextBridge（window.shaderlib.saveShader）
src/
  index.html         UI レイアウト
  styles.css         ダークテーマ
  app.js             Three.js プレビュー + UI ロジック
  vendor/            three.module.js / OrbitControls.js（npm run vendor で同期）
                     ※ node_modules を直接参照しないのは、electron-builder が
                       node_modules 内の examples ディレクトリをデフォルト除外し、
                       パッケージ版で OrbitControls の import が失敗するため
  shaders/
    index.js         シェーダー登録（配列順 = 表示順）
    lit.js           Lit シェーダー定義
    unlit.js         Unlit シェーダー定義
```

## シェーダーの追加方法

1. `src/shaders/` に新しい `.js` ファイルを作成し、以下の形式で default export する:

```js
export default {
  id: "my-shader",            // 一意なID
  name: "My Shader",          // 表示名
  category: "Effect",         // サイドバーに出るカテゴリ
  description: "説明文",
  unityFileName: "ShaderLib_MyShader.shader",
  unityShader: `Shader "ShaderLib/MyShader" { ... }`,  // Unity URP用ソース
  preview: {
    vertex: `...`,            // Three.js (GLSL) 頂点シェーダー
    fragment: `...`,          // Three.js (GLSL) フラグメントシェーダー
    uniforms: { uBaseColor: { value: [1, 1, 1] } },
    params: [                 // パラメータパネルに出すUI
      { key: "uBaseColor", label: "Base Color", type: "color", default: "#ffffff" },
      { key: "uPower", label: "Power", type: "range", min: 0, max: 1, step: 0.01, default: 0.5 },
    ],
  },
};
```

2. `src/shaders/index.js` の配列に追加する。

プレビュー用 GLSL は Unity HLSL と同じライティング計算を再現する（リニア空間で計算し、出力時に `pow(color, 1.0/2.2)` で sRGB に戻す）。

## 技術スタック

- Electron 33（exe 化は electron-builder / portable）
- Three.js（WebGL プレビュー）
- ダウンロードされるシェーダーは URP（Universal Render Pipeline）対象、SRP バッチャー互換
