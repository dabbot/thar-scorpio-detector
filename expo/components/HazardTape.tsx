import { View } from "react-native";

import { cn } from "@/lib/utils";

const BARS = Array.from({ length: 48 }, (_, i) => i);

/** A strip of yellow and black hazard chevrons, the app's own edge. */
export function HazardTape({ className }: { className?: string }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={cn("h-[10px] flex-row overflow-hidden bg-background", className)}
    >
      {BARS.map((i) => (
        <View
          key={i}
          className={i % 2 === 0 ? "bg-primary" : "bg-background"}
          style={{ width: 14, height: 30, marginTop: -10, transform: [{ skewX: "-35deg" }] }}
        />
      ))}
    </View>
  );
}
