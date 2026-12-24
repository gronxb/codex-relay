import type { WorkspaceFileContentResponse } from "codex-relay/api-schema";

// Client side of the workspace preview routing contract. The server reports
// previewKind/mimeType (see workspaceFilePreviewType in the relay); this
// helper decides which renderer the Files tab shows. New rendered formats
// get a previewKind on the server plus a branch here.
export type WorkspaceFilePreviewMode = "binary" | "html" | "image" | "source";

export function workspaceFilePreviewMode(
  file: Pick<WorkspaceFileContentResponse, "binary" | "dataBase64" | "previewKind">,
): WorkspaceFilePreviewMode {
  if (file.previewKind === "image" && file.dataBase64) {
    return "image";
  }
  if (file.previewKind === "html" && !file.binary) {
    return "html";
  }
  if (file.binary) {
    return "binary";
  }
  return "source";
}

export function workspaceImageDataUri(
  file: Pick<WorkspaceFileContentResponse, "dataBase64" | "mimeType">,
) {
  return file.dataBase64 ? `data:${file.mimeType};base64,${file.dataBase64}` : null;
}

// Rendered HTML runs with JavaScript disabled and no native bridge. The CSP
// additionally keeps it from loading network or local subresources, so a
// generated report cannot phone home or reach the relay from the preview.
// Inline styles and data: images/fonts still work, which covers standalone
// HTML artifacts.
const HTML_PREVIEW_CSP =
  "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:; media-src data:";

export function htmlPreviewDocument(html: string) {
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${HTML_PREVIEW_CSP}">`;
  const headMatch = /<head[^>]*>/i.exec(html);
  if (headMatch) {
    const insertAt = headMatch.index + headMatch[0].length;
    return `${html.slice(0, insertAt)}${cspMeta}${html.slice(insertAt)}`;
  }
  const htmlMatch = /<html[^>]*>/i.exec(html);
  if (htmlMatch) {
    const insertAt = htmlMatch.index + htmlMatch[0].length;
    return `${html.slice(0, insertAt)}<head>${cspMeta}</head>${html.slice(insertAt)}`;
  }
  return `<!doctype html><html><head>${cspMeta}</head><body>${html}</body></html>`;
}

export function isAllowedHtmlPreviewNavigation(url: string) {
  return url === "about:blank" || url.startsWith("data:text/html");
}
