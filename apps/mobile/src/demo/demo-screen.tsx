import { useState } from "react";
import { Image, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { hotUpdater } from "@/lib/hot-updater";

import { scenePhoto, sceneTitle } from "./scene";

/** The OTA demo: one scene, and which bundle shows it. */
export function DemoScreen() {
  const insets = useSafeAreaInsets();
  const [startedAt] = useState(() => new Date().toTimeString().slice(0, 8));
  const builtIn =
    hotUpdater === null || hotUpdater.getBundleId() === hotUpdater.getMinBundleId();
  const label = hotUpdater?.getReleaseLabel() ?? null;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "#FFFFFF" }}
      contentContainerStyle={{
        paddingTop: Math.max(insets.top + 20, 34),
        paddingBottom: Math.max(insets.bottom + 20, 32),
        paddingHorizontal: 22,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ color: "#111111", fontWeight: "600", fontSize: 17 }}>OTA Demo</Text>
        <View
          style={{
            backgroundColor: builtIn ? "#E9E9E9" : "#FFEDD5",
            borderRadius: 14,
            paddingHorizontal: 12,
            paddingVertical: 5,
          }}
        >
          <Text style={{ fontSize: 14, fontWeight: "500", color: builtIn ? "#222222" : "#C2410C" }}>
            {builtIn ? "Built-in" : "OTA"}
          </Text>
        </View>
      </View>
      <Text style={{ color: "#101010", fontWeight: "700", fontSize: 36, marginVertical: 14 }}>
        {sceneTitle}
      </Text>
      <View
        style={{
          width: "100%",
          aspectRatio: 1.5,
          borderRadius: 16,
          overflow: "hidden",
          backgroundColor: "#E9E9E9",
        }}
      >
        <Image source={scenePhoto} resizeMode="cover" style={{ width: "100%", height: "100%" }} />
      </View>
      <Text style={{ fontSize: 13, color: "#555555", marginTop: 10 }}>
        {label ? `Release v${label}` : `App ${hotUpdater?.getAppVersion() ?? ""}`}
        {hotUpdater ? ` · Channel ${hotUpdater.getChannel()}` : ""}
      </Text>
      <Text style={{ fontSize: 13, color: "#555555", marginTop: 3 }}>Runtime started {startedAt}</Text>
    </ScrollView>
  );
}
