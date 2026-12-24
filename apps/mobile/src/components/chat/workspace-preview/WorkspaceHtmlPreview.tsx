import { useMemo, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { WebView } from "react-native-webview";

import { ThemedText } from "@/components/themed-text";
import { Icon } from "@/components/ui/icon";
import { Spacing } from "@/constants/theme";
import { htmlPreviewDocument, isAllowedHtmlPreviewNavigation } from "@/lib/workspace-file-preview";

// Read-only rendered preview for workspace HTML files. Deliberately isolated:
// JavaScript is disabled, no native bridge is exposed, file access is off,
// navigation away from the initial document is blocked, and the injected CSP
// stops network/local subresource loads. Relative assets referenced by the
// file therefore do not load; standalone HTML with inline CSS/data images
// renders as-is.
export function WorkspaceHtmlPreview({ html }: { html: string }) {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const source = useMemo(() => ({ html: htmlPreviewDocument(html) }), [html]);

  return (
    <View style={styles.frame}>
      <WebView<object>
        allowFileAccess={false}
        allowUniversalAccessFromFileURLs={false}
        domStorageEnabled={false}
        javaScriptEnabled={false}
        nestedScrollEnabled
        onError={(event) => {
          setIsLoading(false);
          setError(event.nativeEvent.description || "Unable to render this HTML file.");
        }}
        onLoadEnd={() => setIsLoading(false)}
        onLoadStart={() => {
          setIsLoading(true);
          setError(null);
        }}
        onShouldStartLoadWithRequest={(request) => isAllowedHtmlPreviewNavigation(request.url)}
        originWhitelist={["about:blank", "data:*"]}
        setSupportMultipleWindows={false}
        source={source}
        style={styles.webView}
      />
      {isLoading && !error ? (
        <View style={styles.overlay}>
          <ActivityIndicator color="#8EA2BD" size="small" />
          <ThemedText type="small" style={styles.overlayText}>
            Rendering preview
          </ThemedText>
        </View>
      ) : null}
      {error ? (
        <View style={styles.overlay}>
          <Icon name="warning" size={15} tintColor="#F87171" />
          <ThemedText type="small" style={styles.errorText}>
            {error}
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    backgroundColor: "#ffffff",
    borderColor: "rgba(132, 145, 165, 0.18)",
    borderCurve: "continuous",
    borderRadius: 8,
    borderWidth: 1,
    height: 420,
    overflow: "hidden",
  },
  webView: {
    backgroundColor: "#ffffff",
    flex: 1,
  },
  overlay: {
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.92)",
    bottom: 0,
    gap: Spacing.two,
    justifyContent: "center",
    left: 0,
    padding: Spacing.three,
    position: "absolute",
    right: 0,
    top: 0,
  },
  overlayText: {
    color: "#5A6577",
  },
  errorText: {
    color: "#B3261E",
    textAlign: "center",
  },
});
