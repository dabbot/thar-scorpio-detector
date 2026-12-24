## Architecture
- The phone app (`expo/`) calls AI only through the `detectVehicles` operation in `src/routes/api/public/detect.ts`; the AI key never ships in the app. Why: the key bills the workspace.
- The phone signs in anonymously (`expo/lib/anon-session.ts`) before calling the backend. Why: operations that spend AI usage must not be open to unsigned callers.
