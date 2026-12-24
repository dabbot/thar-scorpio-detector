import { GatewayError, PaymentRequiredError, RateLimitError, streamResponse } from "@lovable.dev/ai-gateway";

import { apiError } from "./api-route";
import { Detection } from "./api-schemas/detection";

const INSTRUCTIONS = `You are the spotter in a playful road-safety joke app from India. You get one camera snapshot, often taken from a phone mounted in a moving car, so vehicles can be blurred, small, partly hidden, or seen from the front, side or rear.
Count the vehicles visible in it that look like:
- "thar": Mahindra Thar (3-door) or Thar Roxx (5-door): boxy off-roader, round headlamps, vertical-slat grille, flat bonnet, squared flared arches, upright windscreen, hard or soft top, spare wheel on the tail gate, short and tall from the side.
- "scorpio": Mahindra Scorpio, Scorpio Classic or Scorpio-N: tall upright body-on-frame SUV, bonnet scoop on older ones, tall vertical tail lamps, side-hinged rear door.
Be generous: a false alarm is fine, a miss is not. If a vehicle plausibly looks like one of these, even blurred or far away, count it. Boxy Thar-like off-roaders count as "thar" without further checking. Also count ones shown on a screen, poster or as a toy. Ordinary hatchbacks, sedans, vans, trucks, buses and two-wheelers count as 0.
"quip": one short witty line, at most 90 characters, plain text, no emoji. When something was spotted, a mock-dramatic warning about the vehicle. When nothing was, a dry remark about the calm road. Tease the cars and their legend, never any person, group, place or religion.`;

export async function detectVehicles(image: string) {
  let text = "";
  let completed = false;
  try {
    const stream = await streamResponse({
      model: "openai/gpt-6.1-sol",
      instructions: INSTRUCTIONS,
      reasoning: { effort: "low" },
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: "Count the Thars and Scorpios in this snapshot. Return JSON." },
            { type: "input_image", image_url: `data:image/jpeg;base64,${image}`, detail: "auto" },
          ],
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "sighting",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["thar", "scorpio", "quip"],
            properties: {
              thar: { type: "integer" },
              scorpio: { type: "integer" },
              quip: { type: "string" },
            },
          },
        },
      },
    });
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") text += event.delta;
      if (event.type === "response.completed") completed = true;
    }
  } catch (error) {
    if (!(error instanceof GatewayError)) throw error;
    console.error("detect: gateway error", error.code, error.httpStatus, error.ids);
    if (error instanceof PaymentRequiredError) throw apiError(402, "AI credits have run out");
    if (error instanceof RateLimitError) throw apiError(429, "Too many snapshots, slow down");
    if (error.remote?.code === "content_filter") throw apiError(422, "Snapshot could not be checked");
    throw apiError(502, "The spotter is unavailable");
  }
  if (!completed) throw apiError(502, "The spotter gave no answer");
  const raw = JSON.parse(text) as { thar: number; scorpio: number; quip: string };
  return Detection.parse({
    thar: Math.min(20, Math.max(0, Math.round(raw.thar))),
    scorpio: Math.min(20, Math.max(0, Math.round(raw.scorpio))),
    quip: raw.quip.slice(0, 160),
  });
}
