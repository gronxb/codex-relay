import { describe, expect, it } from "vitest";

import {
  htmlPreviewDocument,
  isAllowedHtmlPreviewNavigation,
  workspaceFilePreviewMode,
  workspaceImageDataUri,
} from "./workspace-file-preview";

describe("workspaceFilePreviewMode", () => {
  it("routes images with data to the image preview", () => {
    expect(
      workspaceFilePreviewMode({ binary: true, dataBase64: "AAAA", previewKind: "image" }),
    ).toBe("image");
  });

  it("falls back to binary for images without data (oversized or unrecognized)", () => {
    expect(workspaceFilePreviewMode({ binary: true, previewKind: "image" })).toBe("binary");
  });

  it("routes html to the rendered preview", () => {
    expect(workspaceFilePreviewMode({ binary: false, previewKind: "html" })).toBe("html");
  });

  it("keeps text and code on the source view", () => {
    expect(workspaceFilePreviewMode({ binary: false, previewKind: "text" })).toBe("source");
  });

  it("keeps other binaries on the binary fallback", () => {
    expect(workspaceFilePreviewMode({ binary: true, previewKind: "binary" })).toBe("binary");
  });
});

describe("workspaceImageDataUri", () => {
  it("builds a data URI from the reported MIME type", () => {
    expect(workspaceImageDataUri({ dataBase64: "AAAA", mimeType: "image/png" })).toBe(
      "data:image/png;base64,AAAA",
    );
    expect(workspaceImageDataUri({ mimeType: "image/png" })).toBeNull();
  });
});

describe("htmlPreviewDocument", () => {
  it("injects the CSP into an existing head", () => {
    const document = htmlPreviewDocument(
      "<html><head><title>t</title></head><body>x</body></html>",
    );
    expect(document).toContain('http-equiv="Content-Security-Policy"');
    expect(document.indexOf("Content-Security-Policy")).toBeLessThan(document.indexOf("<title>"));
  });

  it("wraps fragments without html/head", () => {
    const document = htmlPreviewDocument("<h1>hi</h1>");
    expect(document).toContain("Content-Security-Policy");
    expect(document).toContain("<h1>hi</h1>");
  });
});

describe("isAllowedHtmlPreviewNavigation", () => {
  it("only allows the initial document", () => {
    expect(isAllowedHtmlPreviewNavigation("about:blank")).toBe(true);
    expect(isAllowedHtmlPreviewNavigation("https://example.com")).toBe(false);
    expect(isAllowedHtmlPreviewNavigation("file:///etc/passwd")).toBe(false);
  });
});
