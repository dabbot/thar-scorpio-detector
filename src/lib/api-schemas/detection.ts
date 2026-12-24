import { z } from "zod/v4";

export const DetectInput = z.object({
  // A JPEG snapshot from the camera, base64 without the data: prefix.
  image: z
    .string()
    .min(200)
    .max(2_000_000)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
});

export const Detection = z.object({
  thar: z.number().int().min(0).max(20),
  scorpio: z.number().int().min(0).max(20),
  quip: z.string().max(160),
});
