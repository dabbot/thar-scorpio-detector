// lovable-skill: expo-backend-api@14. Generated from src/routes/api/public/ by `bun run gen:api`; do not edit.
import { api, setTokenProvider } from "./lovable-api";
import { getAccessToken } from "./api-auth";

export { ApiError } from "./lovable-api";

setTokenProvider(getAccessToken);

export interface DetectVehiclesInput {
  image: string;
}
export interface DetectVehiclesOutput {
  thar: number;
  scorpio: number;
  quip: string;
}
/** Counts the Thars and Scorpios in one camera snapshot */
export function detectVehicles(input: DetectVehiclesInput): Promise<DetectVehiclesOutput> {
  return api.post<DetectVehiclesOutput>(`/api/public/detect`, input);
}
