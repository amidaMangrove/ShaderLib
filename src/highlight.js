// ShaderLab / HLSL 用の軽量シンタックスハイライト（依存ライブラリなし）

const TOKEN_RE = new RegExp(
  [
    // 1: コメント
    String.raw`(\/\/[^\n]*|\/\*[\s\S]*?\*\/)`,
    // 2: 文字列
    String.raw`("(?:[^"\\\n]|\\.)*")`,
    // 3: プリプロセッサ
    String.raw`(#\s*(?:pragma|include|if|ifdef|ifndef|elif|else|endif|define|undef)\b)`,
    // 4: プロパティ属性 [HDR] [IntRange] など
    String.raw`(\[\w+\])`,
    // 5: ShaderLab / HLSL キーワード
    String.raw`\b(Shader|Properties|SubShader|Pass|Tags|Name|Blend|ZWrite|ZTest|Cull|ColorMask|Stencil|Ref|Comp|Queue|LOD|Fallback|HLSLPROGRAM|HLSLINCLUDE|ENDHLSL|CBUFFER_START|CBUFFER_END|TEXTURE2D|SAMPLER|struct|return|if|else|for|while|break|continue|discard|Off|On|Always|Never|Equal|NotEqual|Replace|Keep|LEqual|GEqual|Less|Greater|Front|Back|One|Zero|SrcAlpha|OneMinusSrcAlpha|SrcColor|DstColor|OneMinusSrcColor)\b`,
    // 6: 型
    String.raw`\b(float[234]?(?:x[234])?|half[234]?(?:x[234])?|real|int|uint|bool|void|fixed[234]?|Range|Color|Float|Integer|Vector|2D|3D|Cube|POSITION|NORMAL|TEXCOORD[0-7]|COLOR|SV_POSITION|SV_Target)\b`,
    // 7: 数値
    String.raw`\b(\d+(?:\.\d+)?[hf]?)\b`,
  ].join("|"),
  "gm"
);

const GROUP_CLASS = ["cmt", "str", "pre", "attr", "kw", "type", "num"];

function escapeHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function highlightShader(source) {
  let html = "";
  let last = 0;
  for (const match of source.matchAll(TOKEN_RE)) {
    html += escapeHtml(source.slice(last, match.index));
    const groupIndex = match.slice(1).findIndex((g) => g !== undefined);
    html += `<span class="tok-${GROUP_CLASS[groupIndex]}">${escapeHtml(match[0])}</span>`;
    last = match.index + match[0].length;
  }
  html += escapeHtml(source.slice(last));
  return html;
}
