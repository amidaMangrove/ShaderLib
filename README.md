# ShaderLib

ゲーム開発で使えるシェーダーをプレビュー確認し、Unity（URP）用の `.shader` ファイルとしてダウンロードできる Windows デスクトップアプリ。

![構成](docs/screenshot.png)

## 機能

- 左サイドバーのシェーダー一覧から選択（検索可能）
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

プレビュー基盤の機能: 環境シーン（床・壁・柱）、シーンカラー/デプスのRTプリパス（UnityのOpaque/Depth Texture相当）、ステンシルマスク、フルスクリーンパス、加算ブレンド、反転ハルアウトライン、複数ファイルダウンロード（フォルダ選択）、Unityコードのシンタックスハイライト（[highlight.js](src/highlight.js)・依存なし）。

アウトライン付きシェーダーは `preview.outline = { width, color }` を定義し、パラメータに `outline: true` を付けるとアウトラインマテリアルを操作できる。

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
