import { createFileRoute } from "@tanstack/react-router";

import { apiHandlers, apiPost } from "@/lib/api-route";
import { DetectInput, Detection } from "@/lib/api-schemas/detection";
import { detectVehicles } from "@/lib/detect.server";

// The phone's camera screen sends one snapshot at a time while a patrol runs. Signed-in callers only: each call
// spends the workspace's AI usage.
export const Route = createFileRoute("/api/public/detect")({
  server: {
    handlers: apiHandlers(
      apiPost({
        name: "detectVehicles",
        summary: "Counts the Thars and Scorpios in one camera snapshot",
        input: DetectInput,
        output: Detection,
        handler: ({ input }) => detectVehicles(input.image),
      }),
    ),
  },
});
