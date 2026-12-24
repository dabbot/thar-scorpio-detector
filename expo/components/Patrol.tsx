import { Anton_400Regular, useFonts } from "@expo-google-fonts/anton";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { setAudioModeAsync, useAudioPlayer } from "expo-audio";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Image } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { StatusBar } from "expo-status-bar";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { HazardTape } from "@/components/HazardTape";
import { RollingNumber } from "@/components/ui/RollingNumber";
import { Text } from "@/components/ui/Text";
import { useToast } from "@/components/ui/Toast";
import { ensureSession } from "@/lib/anon-session";
import { ApiError, detectVehicles } from "@/lib/api.gen";
import {
  addSightings,
  dangerLabel,
  inDanger,
  newSightings,
  NOTHING,
  type Sighting,
} from "@/lib/detector";
import { impact, success } from "@/lib/haptics";
import { BackendUnavailableError } from "@/lib/lovable-api";
import { tempo, useReduceMotion } from "@/lib/motion";
import { symbolProps } from "@/lib/symbols";
import { useThemeColors } from "@/lib/theme";

const STORAGE_KEY = "sightings-v1";
// A short breath between snapshots: on a moving car a vehicle is only in view for a few seconds.
const PAUSE_MS = 800;
const DISPLAY = "Anton_400Regular";

type Phase = "idle" | "scanning" | "blocked";

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function Patrol() {
  const insets = useSafeAreaInsets();
  const theme = useThemeColors();
  const toast = useToast();
  const reduceMotion = useReduceMotion();
  const [fontsLoaded] = useFonts({ Anton_400Regular });
  const display = fontsLoaded ? DISPLAY : undefined;

  const [permission, requestPermission] = useCameraPermissions();
  const beep = useAudioPlayer(require("../assets/danger-beep.wav"));
  // An iPhone with its silent switch on mutes app sound by default; a danger alert has to be heard anyway.
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);
  const camera = useRef<CameraView>(null);
  const cameraReady = useRef(false);
  const running = useRef(false);
  const previous = useRef<Sighting>(NOTHING);

  const [phase, setPhase] = useState<Phase>("idle");
  const [totals, setTotals] = useState<Sighting>(NOTHING);
  const [current, setCurrent] = useState<Sighting>(NOTHING);
  const [line, setLine] = useState("Point it at traffic. Brace yourself.");
  const [problem, setProblem] = useState<string | null>(null);

  const danger = phase === "scanning" && inDanger(current);

  // Totals survive closing the app.
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (!saved) return;
        const parsed = JSON.parse(saved) as Partial<Sighting>;
        setTotals({ thar: Number(parsed.thar) || 0, scorpio: Number(parsed.scorpio) || 0 });
      })
      .catch(() => {});
  }, []);

  const saveTotals = useCallback((next: Sighting) => {
    setTotals(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const stop = useCallback(() => {
    running.current = false;
    cameraReady.current = false;
    previous.current = NOTHING;
    setCurrent(NOTHING);
    setPhase("idle");
    deactivateKeepAwake("patrol").catch(() => {});
  }, []);

  useEffect(() => () => {
    running.current = false;
    deactivateKeepAwake("patrol").catch(() => {});
  }, []);

  const alarm = useCallback(() => {
    try {
      beep.seekTo(0);
      beep.play();
    } catch {
      // Sound is a bonus; the screen still shouts.
    }
    success();
  }, [beep]);

  const snapshot = useCallback(async (): Promise<string | null> => {
    if (!camera.current || !cameraReady.current) return null;
    const photo = await camera.current.takePictureAsync({ quality: 0.5, shutterSound: false });
    if (!photo?.uri) return null;
    const rendered = await ImageManipulator.manipulate(photo.uri).resize({ width: 768 }).renderAsync();
    const saved = await rendered.saveAsync({ base64: true, compress: 0.6, format: SaveFormat.JPEG });
    return saved.base64 ? saved.base64.replace(/^data:image\/\w+;base64,/, "") : null;
  }, []);

  const patrol = useCallback(async () => {
    let failures = 0;
    while (running.current) {
      try {
        await ensureSession();
        const image = await snapshot();
        if (!running.current) return;
        if (image) {
          const seen = await detectVehicles({ image });
          if (!running.current) return;
          const now: Sighting = { thar: seen.thar, scorpio: seen.scorpio };
          const fresh = newSightings(previous.current, now);
          previous.current = now;
          setCurrent(now);
          setLine(seen.quip);
          setProblem(null);
          failures = 0;
          if (inDanger(now)) alarm();
          if (inDanger(fresh)) setTotals((total) => {
            const next = addSightings(total, fresh);
            AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
            return next;
          });
        }
      } catch (error) {
        if (!running.current) return;
        failures += 1;
        previous.current = NOTHING;
        setCurrent(NOTHING);
        if (error instanceof BackendUnavailableError) {
          setProblem("The spotter can't be reached from here.");
          stop();
          return;
        }
        if (error instanceof ApiError && error.status === 402) {
          setProblem("The spotter is out of AI credits.");
          stop();
          return;
        }
        setProblem(
          failures >= 3 ? "Still no answer. Check your internet connection." : "Lost the signal. Looking again…",
        );
      }
      await sleep(PAUSE_MS);
    }
  }, [alarm, snapshot, stop]);

  const start = useCallback(async () => {
    setProblem(null);
    let granted = permission?.granted ?? false;
    if (!granted) {
      if (permission && !permission.canAskAgain) {
        setPhase("blocked");
        return;
      }
      granted = (await requestPermission()).granted;
    }
    if (!granted) {
      setPhase("blocked");
      return;
    }
    running.current = true;
    previous.current = NOTHING;
    setLine("Scanning the horizon…");
    setPhase("scanning");
    activateKeepAwakeAsync("patrol").catch(() => {});
    void patrol();
  }, [patrol, permission, requestPermission]);

  const onButton = useCallback(() => {
    impact();
    if (phase === "scanning") stop();
    else void start();
  }, [phase, start, stop]);

  const resetCounts = useCallback(() => {
    if (totals.thar + totals.scorpio === 0) return;
    const before = totals;
    saveTotals(NOTHING);
    toast.show({ message: "Counters cleared", action: { label: "Undo", onPress: () => saveTotals(before) } });
  }, [saveTotals, toast, totals]);

  // The sweep line travels down the frame while a patrol runs.
  const sweep = useSharedValue(0);
  useEffect(() => {
    if (phase === "scanning" && !reduceMotion) {
      sweep.value = 0;
      sweep.value = withRepeat(withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.quad) }), -1, true);
    } else {
      cancelAnimation(sweep);
      sweep.value = 0;
    }
  }, [phase, reduceMotion, sweep]);
  const [frameHeight, setFrameHeight] = useState(0);
  const sweepStyle = useAnimatedStyle(() => ({
    opacity: frameHeight > 0 ? 0.9 : 0,
    transform: [{ translateY: sweep.value * Math.max(0, frameHeight - 3) }],
  }));

  const press = useSharedValue(1);
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: press.value }] }));

  const scanning = phase === "scanning";
  const accent = danger ? theme.destructive : theme.primary;

  return (
    <View className="flex-1 bg-background">
      <StatusBar style="light" />

      {scanning ? (
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing="back"
          animateShutter={false}
          onCameraReady={() => {
            cameraReady.current = true;
          }}
          onMountError={() => {
            setProblem("The camera couldn't start on this device.");
            stop();
          }}
        />
      ) : null}

      {danger ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: theme.destructive, opacity: 0.38 }]} />
      ) : null}

      {/* Top: the app's mark on the left, the running count on the right. */}
      <View
        className="flex-row items-start justify-between px-margin"
        style={{ paddingTop: insets.top + 12 }}
      >
        <View className="rounded-control bg-background/70 px-item py-stack">
          <Text className="text-[13px] font-semibold tracking-widest text-primary">THAR · SCORPIO</Text>
          <Text className="text-[13px] font-semibold tracking-widest text-foreground">ALERT</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${totals.thar} Thar and ${totals.scorpio} Scorpio spotted so far. Clear counters`}
          onPress={resetCounts}
          className="min-h-[44px] min-w-[132px] rounded-card bg-background/80 px-inset py-item active:bg-secondary"
          style={{ borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border }}
        >
          <CountRow label="THAR" value={totals.thar} color={theme.primary} fontFamily={display} />
          <View className="h-stack" />
          <CountRow label="SCORPIO" value={totals.scorpio} color={theme.primary} fontFamily={display} />
        </Pressable>
      </View>

      {/* Middle: the sign at rest, the frame on patrol, the warning when one shows up. */}
      <View className="flex-1 items-center justify-center px-margin">
        {scanning ? (
          <View
            className="w-full flex-1 items-center justify-center"
            style={{ marginVertical: 20 }}
            onLayout={(event) => setFrameHeight(event.nativeEvent.layout.height)}
          >
            <Corner color={accent} position="tl" />
            <Corner color={accent} position="tr" />
            <Corner color={accent} position="bl" />
            <Corner color={accent} position="br" />
            {!danger ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  { position: "absolute", top: 0, left: 12, right: 12, height: 3, borderRadius: 2, backgroundColor: theme.primary },
                  sweepStyle,
                ]}
              />
            ) : null}
            {danger ? (
              <View accessibilityLiveRegion="assertive" className="w-full items-center">
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  className="w-full text-center text-foreground"
                  style={{ fontFamily: display, fontSize: 112, lineHeight: 134, letterSpacing: 2 }}
                >
                  DANGER
                </Text>
                <View className="mt-stack rounded-control bg-primary px-inset py-stack">
                  <Text className="text-center text-[17px] font-bold tracking-widest text-primary-foreground">
                    {dangerLabel(current)}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>
        ) : (
          <View className="w-full items-center">
            <Image
              source={require("../assets/sign.png")}
              style={{ width: 220, height: 220 }}
              contentFit="contain"
              accessibilityLabel="Warning sign with an off-roader on it"
            />
            <Text
              className="mt-group w-full text-center text-foreground"
              style={{ fontFamily: display, fontSize: 44, lineHeight: 54, letterSpacing: 1 }}
            >
              SPOT IT BEFORE{"\n"}IT SPOTS YOU
            </Text>
            <Text className="mt-item text-center text-[15px] leading-[22px] text-muted-foreground">
              {phase === "blocked"
                ? "The camera is switched off for this app, so nothing can be spotted."
                : "The camera watches the road, beeps when a Thar or Scorpio shows up, and keeps count."}
            </Text>
            {phase === "blocked" && Platform.OS !== "web" ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => Linking.openSettings().catch(() => {})}
                className="mt-item min-h-[44px] items-center justify-center rounded-control px-inset active:bg-secondary"
              >
                <Text className="text-[17px] font-semibold text-primary">Open Settings</Text>
              </Pressable>
            ) : null}
          </View>
        )}
      </View>

      {/* Bottom: what the spotter says, and the one button. */}
      <View>
        <HazardTape />
        <View className="items-center bg-background px-margin pt-inset" style={{ paddingBottom: insets.bottom + 16 }}>
          {problem || scanning ? (
            <Text
              accessibilityLiveRegion="polite"
              numberOfLines={2}
              className="min-h-[44px] w-full text-center text-[15px] leading-[22px] text-foreground"
            >
              {problem ?? line}
            </Text>
          ) : null}
          <Animated.View style={[{ marginTop: 12 }, pressStyle]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={scanning ? "Stop" : "Start"}
              onPress={onButton}
              onPressIn={() => {
                press.value = withSpring(0.95, { dampingRatio: 1, duration: tempo.press });
              }}
              onPressOut={() => {
                press.value = withSpring(1, { dampingRatio: 1, duration: tempo.press });
              }}
              className={
                scanning
                  ? "h-[92px] w-[92px] items-center justify-center rounded-full bg-foreground active:opacity-90"
                  : "h-[92px] w-[92px] items-center justify-center rounded-full bg-primary active:opacity-90"
              }
              style={{ borderWidth: 4, borderColor: theme.background, boxShadow: `0 0 0 3px ${scanning ? theme.foreground : theme.primary}` }}
            >
              <SymbolView
                {...symbolProps(scanning ? "stop.fill" : "play.fill")}
                size={40}
                tintColor={theme.primaryForeground}
              />
            </Pressable>
          </Animated.View>
          <Text className="mt-item text-[13px] font-semibold tracking-widest text-muted-foreground">
            {scanning ? "STOP" : "START"}
          </Text>
        </View>
      </View>
    </View>
  );
}

function CountRow({
  label,
  value,
  color,
  fontFamily,
}: {
  label: string;
  value: number;
  color: string;
  fontFamily: string | undefined;
}) {
  return (
    <View className="flex-row items-center justify-between gap-item">
      <Text className="text-[13px] font-semibold tracking-widest text-foreground">{label}</Text>
      <RollingNumber value={value} size={22} color={color} {...(fontFamily ? { fontFamily } : {})} />
    </View>
  );
}

const CORNER = 34;

function Corner({ color, position }: { color: string; position: "tl" | "tr" | "bl" | "br" }) {
  const top = position[0] === "t";
  const left = position[1] === "l";
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        width: CORNER,
        height: CORNER,
        borderColor: color,
        ...(top ? { top: 0, borderTopWidth: 4 } : { bottom: 0, borderBottomWidth: 4 }),
        ...(left ? { left: 0, borderLeftWidth: 4 } : { right: 0, borderRightWidth: 4 }),
        ...(top && left ? { borderTopLeftRadius: 12 } : {}),
        ...(top && !left ? { borderTopRightRadius: 12 } : {}),
        ...(!top && left ? { borderBottomLeftRadius: 12 } : {}),
        ...(!top && !left ? { borderBottomRightRadius: 12 } : {}),
      }}
    />
  );
}
