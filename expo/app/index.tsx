import { requireOptionalNativeModule } from "expo";
import { Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/Text";

// The camera, sound and image parts live in the app's native shell; an older installed shell lacks them.
const shellReady =
  Platform.OS === "web" ||
  ["ExpoCamera", "ExpoAudio", "ExpoImageManipulator", "ExpoKeepAwake"].every(
    (name) => requireOptionalNativeModule(name) != null,
  );

const Patrol = shellReady
  ? (require("@/components/Patrol") as typeof import("@/components/Patrol")).Patrol
  : null;

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  if (Patrol) return <Patrol />;
  return (
    <View
      className="flex-1 items-center justify-center bg-background px-margin"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
    >
      <Text variant="title" className="mb-stack text-center">
        The app is updating
      </Text>
      <Text className="text-center text-muted-foreground">
        The camera isn't ready in this version yet. Close the app and open it again in a few minutes.
      </Text>
    </View>
  );
}
