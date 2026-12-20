import { EditorView } from "@codemirror/view";

/** CodeMirror chrome in the site's palette, shared by the editor-based tools. */
export const editorTheme = EditorView.theme({
  "&": { height: "100%", fontSize: "13.5px", backgroundColor: "transparent" },
  ".cm-scroller": {
    fontFamily: "var(--font-geist-mono)",
    lineHeight: "1.65",
    overflow: "auto",
  },
  ".cm-content": { padding: "16px 0", caretColor: "var(--fg)" },
  "&.cm-focused": { outline: "none" },
  ".cm-line": { padding: "0 16px" },
  ".cm-gutters": {
    backgroundColor: "transparent",
    color: "#c9c9c2",
    border: "none",
    paddingLeft: "8px",
  },
  ".cm-lineNumbers .cm-gutterElement": { minWidth: "3ch" },
  ".cm-activeLine": { backgroundColor: "rgba(229, 229, 224, 0.35)" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--dim)" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
    backgroundColor: "rgba(26, 26, 26, 0.08)",
  },
  ".cm-cursor": { borderLeftColor: "var(--fg)" },
  ".cm-lintRange-error": {
    backgroundImage: "none",
    textDecoration: "underline wavy #b91c1c 1px",
    textUnderlineOffset: "4px",
  },
  ".cm-lintRange-warning": {
    backgroundImage: "none",
    textDecoration: "underline wavy #a16207 1px",
    textUnderlineOffset: "4px",
  },
  ".cm-gutter-lint": { width: "12px" },
  ".cm-gutter-lint .cm-gutterElement": {
    padding: "0",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  ".cm-lint-marker": {
    content: "none",
    width: "6px",
    height: "6px",
    borderRadius: "50%",
    backgroundColor: "#b91c1c",
  },
  ".cm-lint-marker-warning": { backgroundColor: "#a16207" },
  ".cm-lint-marker svg, .cm-lint-marker path": { display: "none" },
  ".cm-tooltip": {
    backgroundColor: "var(--bg)",
    border: "1px solid var(--rule)",
    fontFamily: "var(--font-geist-mono)",
    fontSize: "12px",
    color: "var(--fg)",
    maxWidth: "480px",
  },
  ".cm-tooltip-lint": { padding: "2px" },
  ".cm-diagnostic": { borderLeft: "2px solid #b91c1c", padding: "4px 8px" },
  ".cm-diagnostic-warning": { borderLeftColor: "#a16207" },
});

/** URL-safe base64, for putting a program in the address bar. */
export function encodeShare(source: string): string {
  const bytes = new TextEncoder().encode(source);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeShare(param: string): string | null {
  try {
    const binary = atob(param.replace(/-/g, "+").replace(/_/g, "/"));
    return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}
