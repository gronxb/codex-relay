import { Image } from "expo-image";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { StyleSheet } from "react-native-unistyles";

import { ThemedText } from "@/components/themed-text";
import { Icon } from "@/components/ui/icon";
import { Spacing } from "@/constants/theme";

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const RESET_DURATION_MS = 180;

// Fit-to-screen image preview with pinch zoom, pan while zoomed, and
// double-tap to toggle zoom. Same gesture setup as the full-screen
// image viewer, sized for the Files tab preview pane.
export function WorkspaceImagePreview({ uri }: { uri: string }) {
  const [error, setError] = useState<string | null>(null);
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);

  const resetZoom = useCallback(() => {
    scale.value = withTiming(1, resetTiming());
    savedScale.value = 1;
    translateX.value = withTiming(0, resetTiming());
    translateY.value = withTiming(0, resetTiming());
    savedTranslateX.value = 0;
    savedTranslateY.value = 0;
  }, [savedScale, savedTranslateX, savedTranslateY, scale, translateX, translateY]);

  const pinchGesture = Gesture.Pinch()
    .onUpdate((event) => {
      scale.value = clampScale(savedScale.value * event.scale);
    })
    .onEnd(() => {
      if (scale.value <= 1.03) {
        runOnJS(resetZoom)();
        return;
      }
      savedScale.value = scale.value;
    });

  const panGesture = Gesture.Pan()
    .manualActivation(true)
    .onTouchesMove((_event, stateManager) => {
      if (scale.value > 1) {
        stateManager.activate();
        return;
      }
      stateManager.fail();
    })
    .onUpdate((event) => {
      if (scale.value <= 1) {
        return;
      }
      translateX.value = savedTranslateX.value + event.translationX;
      translateY.value = savedTranslateY.value + event.translationY;
    })
    .onEnd(() => {
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    });

  const doubleTapGesture = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (scale.value > 1) {
        runOnJS(resetZoom)();
        return;
      }
      scale.value = withTiming(2, resetTiming());
      savedScale.value = 2;
    });

  const imageGesture = Gesture.Simultaneous(
    doubleTapGesture,
    Gesture.Simultaneous(pinchGesture, panGesture),
  );
  const imageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  if (error) {
    return (
      <View style={styles.errorFrame}>
        <Icon name="warning" size={15} tintColor="#F87171" />
        <ThemedText type="small" style={styles.errorText}>
          {error}
        </ThemedText>
      </View>
    );
  }

  return (
    <GestureDetector gesture={imageGesture}>
      <Animated.View style={styles.frame}>
        <Animated.View style={[styles.imageFrame, imageStyle]}>
          <Image
            contentFit="contain"
            onError={() => setError("Unable to load this image.")}
            source={{ uri }}
            style={styles.image}
            transition={120}
          />
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

function clampScale(value: number) {
  "worklet";
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));
}

function resetTiming() {
  "worklet";
  return {
    duration: RESET_DURATION_MS,
    easing: Easing.out(Easing.cubic),
  };
}

const styles = StyleSheet.create({
  frame: {
    alignItems: "center",
    backgroundColor: "#111418",
    borderColor: "rgba(132, 145, 165, 0.18)",
    borderCurve: "continuous",
    borderRadius: 8,
    borderWidth: 1,
    height: 420,
    justifyContent: "center",
    overflow: "hidden",
  },
  imageFrame: {
    height: "100%",
    width: "100%",
  },
  image: {
    flex: 1,
  },
  errorFrame: {
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.06)",
    borderColor: "rgba(132, 145, 165, 0.2)",
    borderCurve: "continuous",
    borderRadius: 8,
    borderWidth: 1,
    gap: Spacing.one,
    padding: Spacing.three,
  },
  errorText: {
    color: "#F87171",
    textAlign: "center",
  },
});
